#!/usr/bin/env node
'use strict';

/**
 * Idempotent publisher for the 2026-12-25 NEWOTEG product visual batch.
 *
 * Defaults to --dry-run (strictly read-only).
 * Pass --apply ONLY after explicit user validation of the contact sheets.
 *
 * Usage:
 *   node scripts/publish-product-visuals-batch.cjs --dir /path/to/final_webp
 *   node scripts/publish-product-visuals-batch.cjs --apply --dir /path/to/final_webp
 */

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { v2: cloudinary } = require('cloudinary');

const DEFAULT_MANIFEST = path.join(__dirname, 'visual-batch-2026-12-25.manifest.json');

function parseArgs(argv) {
  const args = {
    apply: false,
    manifest: DEFAULT_MANIFEST,
    dir: null,
    snapshotDir: path.join(__dirname, 'snapshots'),
  };
  for (let i = 2; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--apply') args.apply = true;
    else if (token === '--dry-run') args.apply = false;
    else if (token === '--manifest' && argv[i + 1]) args.manifest = path.resolve(argv[++i]);
    else if (token === '--dir' && argv[i + 1]) args.dir = path.resolve(argv[++i]);
    else if (token === '--snapshot-dir' && argv[i + 1]) args.snapshotDir = path.resolve(argv[++i]);
    else throw new Error(`Argument inconnu: ${token}`);
  }
  return args;
}

function assertEnv(names) {
  const missing = names.filter((n) => !process.env[n]);
  if (missing.length) {
    throw new Error(`Variables d'environnement manquantes: ${missing.join(', ')}`);
  }
}

async function headCheck(url) {
  const res = await fetch(url, { method: 'HEAD' });
  const contentType = res.headers.get('content-type') || '';
  return { ok: res.ok && contentType.startsWith('image/'), status: res.status, contentType };
}

function uploadWebp(filePath, publicId) {
  return new Promise((resolve, reject) => {
    cloudinary.uploader.upload(
      filePath,
      {
        folder: 'produits',
        public_id: publicId,
        overwrite: true,
        resource_type: 'image',
        format: 'webp',
      },
      (err, result) => {
        if (err) return reject(err);
        if (!result?.secure_url) return reject(new Error(`Upload Cloudinary vide pour ${publicId}`));
        resolve(result.secure_url);
      },
    );
  });
}

async function main() {
  const args = parseArgs(process.argv);
  const manifest = JSON.parse(fs.readFileSync(args.manifest, 'utf8'));
  const replacements = manifest.replacements || [];
  const pending = manifest.pendingReplacements || [];
  const clearSecondary = manifest.clearSecondarySourceIds || [];

  console.log(`=== NEWOTEG Visual Batch: ${manifest.batch} (${args.apply ? 'APPLY' : 'DRY-RUN'}) ===`);
  console.log(`Prêts à remplacer (image_url) : ${replacements.length}`);
  console.log(`En attente Lot 2              : ${pending.length}`);
  console.log(`Nettoyages image_url2 (-source): ${clearSecondary.length}`);

  if (args.dir) {
    const missingFiles = [];
    for (const item of replacements) {
      const fullPath = path.join(args.dir, item.localWebpFilename);
      if (!fs.existsSync(fullPath)) missingFiles.push(fullPath);
    }
    if (missingFiles.length) {
      throw new Error(`Fichiers WebP manquants:\n${missingFiles.join('\n')}`);
    }
    console.log(`Tous les ${replacements.length} fichiers WebP sont présents dans ${args.dir}`);
  } else if (args.apply) {
    throw new Error('--dir <dossier_final_webp> est requis avec --apply');
  }

  assertEnv(['DATABASE_URL']);
  if (args.apply) {
    assertEnv(['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']);
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });
  }

  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();

  try {
    const replacementIds = replacements.map((r) => r.id);
    const secondaryIds = clearSecondary.map((r) => r.id);
    const allIds = Array.from(new Set([...replacementIds, ...secondaryIds]));

    const { rows: currentRows } = await db.query(
      `SELECT id, code, nom_produit, image_url, image_url2, photo_revision
       FROM produit
       WHERE id = ANY($1::text[])`,
      [allIds],
    );
    const byId = new Map(currentRows.map((r) => [r.id, r]));

    const toReplace = [];
    for (const item of replacements) {
      const row = byId.get(item.id);
      if (!row) {
        console.warn(`[WARN] Produit introuvable en base: ${item.code} (${item.id})`);
        continue;
      }
      toReplace.push({ item, row });
    }

    const toClearSecondary = [];
    for (const item of clearSecondary) {
      const row = byId.get(item.id);
      if (!row) continue;
      if (row.image_url2 && row.image_url2.toLowerCase().includes('-source')) {
        toClearSecondary.push({ item, row });
      }
    }

    console.log(`\nPlan vérifié en base:`);
    console.log(`- Remplacements image_url effectifs : ${toReplace.length}`);
    for (const { item, row } of toReplace) {
      console.log(`  * ${item.code} (${item.category}) — ${row.nom_produit}`);
      console.log(`      avant: ${row.image_url || 'NULL'}`);
      console.log(`      après: cloudinary://produits/newoteg-studio-${item.code}.webp`);
    }
    console.log(`- Nettoyages image_url2 effectifs  : ${toClearSecondary.length}`);

    if (!args.apply) {
      console.log('\n[DRY-RUN] Aucune écriture effectuée (ni Cloudinary ni PostgreSQL).');
      return;
    }

    // 1. Save rollback snapshot before mutating anything
    fs.mkdirSync(args.snapshotDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const snapshotPath = path.join(args.snapshotDir, `visual-batch-rollback-${stamp}.json`);
    fs.writeFileSync(
      snapshotPath,
      JSON.stringify(
        {
          createdAt: new Date().toISOString(),
          batch: manifest.batch,
          rows: currentRows,
        },
        null,
        2,
      ),
      'utf8',
    );
    console.log(`\nSnapshot de rollback enregistré : ${snapshotPath}`);

    // 2. Upload all WebP assets to Cloudinary first
    const uploaded = [];
    for (const { item } of toReplace) {
      const filePath = path.join(args.dir, item.localWebpFilename);
      const publicId = `newoteg-studio-${item.code}`;
      const secureUrl = await uploadWebp(filePath, publicId);
      uploaded.push({ item, secureUrl });
      console.log(`[UPLOAD OK] ${item.code} -> ${secureUrl}`);
    }

    // 3. Apply all database changes atomically in a single transaction
    await db.query('BEGIN');
    try {
      for (const { item, secureUrl } of uploaded) {
        await db.query(
          `UPDATE produit
           SET image_url = $1,
               photo_revision = COALESCE(photo_revision, 1) + 1
           WHERE id = $2`,
          [secureUrl, item.id],
        );
      }
      if (toClearSecondary.length > 0) {
        const idsToClear = toClearSecondary.map((x) => x.item.id);
        await db.query(
          `UPDATE produit
           SET image_url2 = NULL,
               photo_revision = COALESCE(photo_revision, 1) + 1
           WHERE id = ANY($1::text[])
             AND image_url2 ILIKE '%-source%'`,
          [idsToClear],
        );
      }
      await db.query('COMMIT');
      console.log('\n[DB COMMIT OK] Mises à jour PostgreSQL appliquées.');
    } catch (err) {
      await db.query('ROLLBACK');
      throw err;
    }

    // 4. Verify every uploaded URL serves HTTP 200 image/*
    const failedChecks = [];
    for (const { item, secureUrl } of uploaded) {
      const check = await headCheck(secureUrl);
      console.log(`[HEAD ${check.status}] ${item.code} (${check.contentType})`);
      if (!check.ok) failedChecks.push({ code: item.code, secureUrl, check });
    }
    if (failedChecks.length) {
      throw new Error(`Vérification HTTP échouée pour: ${JSON.stringify(failedChecks)}`);
    }
    console.log('\nTous les nouveaux visuels répondent HTTP 200 image/*.');
  } finally {
    await db.end();
  }
}

main().catch((err) => {
  console.error('[ERREUR]', err?.message || err);
  process.exit(1);
});

#!/usr/bin/env node
'use strict';

/**
 * Idempotent publisher for the 2026-12-25 NEWOTEG product visual batch.
 *
 * Supports two publishing modes:
 *   - --mode storefront (default when no --dir is passed): uses already-deployed
 *     static assets at `<baseUrl>/studio-<code>.webp` (verifies HTTP 200 image/webp
 *     BEFORE mutating PostgreSQL).
 *   - --mode cloudinary: uploads WebP files from `--dir <folder>` to Cloudinary
 *     and updates PostgreSQL with the returned secure URLs.
 *
 * Defaults to --dry-run (strictly read-only).
 * Pass --apply ONLY after explicit user validation of the contact sheets.
 *
 * Usage:
 *   node scripts/publish-product-visuals-batch.cjs --mode storefront
 *   node scripts/publish-product-visuals-batch.cjs --apply --mode storefront --snapshot-dir /path/to/snapshots
 *   node scripts/publish-product-visuals-batch.cjs --apply --mode cloudinary --dir /path/to/final_webp
 */

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const DEFAULT_MANIFEST = path.join(__dirname, 'visual-batch-2026-12-25.manifest.json');
const DEFAULT_BASE_URL = 'https://newoteg.com/product-images';

function parseArgs(argv) {
  const args = {
    apply: false,
    mode: 'storefront',
    baseUrl: DEFAULT_BASE_URL,
    manifest: DEFAULT_MANIFEST,
    dir: null,
    snapshotDir: path.join(__dirname, 'snapshots'),
  };
  for (let i = 2; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--apply') args.apply = true;
    else if (token === '--dry-run') args.apply = false;
    else if (token === '--mode' && argv[i + 1]) args.mode = argv[++i];
    else if (token === '--base-url' && argv[i + 1]) args.baseUrl = argv[++i].replace(/\/+$/, '');
    else if (token === '--manifest' && argv[i + 1]) args.manifest = path.resolve(argv[++i]);
    else if (token === '--dir' && argv[i + 1]) args.dir = path.resolve(argv[++i]);
    else if (token === '--snapshot-dir' && argv[i + 1]) args.snapshotDir = path.resolve(argv[++i]);
    else throw new Error(`Argument inconnu: ${token}`);
  }
  if (!['storefront', 'cloudinary'].includes(args.mode)) {
    throw new Error(`Mode invalide: ${args.mode} (attendu: storefront | cloudinary)`);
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
  return {
    ok: res.ok && contentType.startsWith('image/'),
    status: res.status,
    contentType,
  };
}

function uploadWebp(cloudinary, filePath, publicId) {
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

function isLocalhostDb(connectionString) {
  return /@(?:localhost|127\.0\.0\.1)(?::|\/)/i.test(connectionString);
}

async function main() {
  const args = parseArgs(process.argv);
  const manifest = JSON.parse(fs.readFileSync(args.manifest, 'utf8'));
  const replacements = manifest.replacements || [];
  const pending = manifest.pendingReplacements || [];
  const clearSecondary = manifest.clearSecondarySourceIds || [];

  console.log(`=== NEWOTEG Visual Batch: ${manifest.batch} (${args.apply ? 'APPLY' : 'DRY-RUN'}, mode=${args.mode}) ===`);
  console.log(`Prêts à remplacer (image_url) : ${replacements.length}`);
  console.log(`En attente Lot 2              : ${pending.length}`);
  console.log(`Nettoyages image_url2 (-source): ${clearSecondary.length}`);

  if (args.mode === 'cloudinary') {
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
      throw new Error('--dir <dossier_final_webp> est requis avec --mode cloudinary --apply');
    }
  }

  assertEnv(['DATABASE_URL']);
  let cloudinary = null;
  if (args.mode === 'cloudinary' && args.apply) {
    assertEnv(['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']);
    ({ v2: cloudinary } = require('cloudinary'));
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });
  }

  const db = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: isLocalhostDb(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false },
  });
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
      const targetUrl =
        args.mode === 'storefront'
          ? `${args.baseUrl}/studio-${item.code}.webp`
          : `cloudinary://produits/newoteg-studio-${item.code}.webp`;
      toReplace.push({ item, row, targetUrl });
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
    for (const { item, row, targetUrl } of toReplace) {
      console.log(`  * ${item.code} (${item.category}) — ${row.nom_produit}`);
      console.log(`      avant: ${row.image_url || 'NULL'}`);
      console.log(`      après: ${targetUrl}`);
    }
    console.log(`- Nettoyages image_url2 effectifs  : ${toClearSecondary.length}`);

    if (!args.apply) {
      console.log('\n[DRY-RUN] Aucune écriture effectuée (ni stockage ni PostgreSQL).');
      return;
    }

    // 1. Resolve final URLs and verify availability BEFORE mutating PostgreSQL
    const finalUpdates = [];
    if (args.mode === 'storefront') {
      console.log('\nVérification HTTP HEAD préalable des assets déployés...');
      const failedChecks = [];
      for (const { item, targetUrl } of toReplace) {
        const check = await headCheck(targetUrl);
        console.log(`[HEAD ${check.status}] ${item.code} -> ${targetUrl} (${check.contentType})`);
        if (!check.ok) failedChecks.push({ code: item.code, targetUrl, check });
        finalUpdates.push({ item, secureUrl: targetUrl });
      }
      if (failedChecks.length) {
        throw new Error(`Assets storefront non disponibles (rollback évité): ${JSON.stringify(failedChecks)}`);
      }
    } else {
      for (const { item } of toReplace) {
        const filePath = path.join(args.dir, item.localWebpFilename);
        const publicId = `newoteg-studio-${item.code}`;
        const secureUrl = await uploadWebp(cloudinary, filePath, publicId);
        finalUpdates.push({ item, secureUrl });
        console.log(`[UPLOAD OK] ${item.code} -> ${secureUrl}`);
      }
    }

    // 2. Save rollback snapshot before mutating anything
    fs.mkdirSync(args.snapshotDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const snapshotPath = path.join(args.snapshotDir, `visual-batch-rollback-${stamp}.json`);
    fs.writeFileSync(
      snapshotPath,
      JSON.stringify(
        {
          createdAt: new Date().toISOString(),
          batch: manifest.batch,
          mode: args.mode,
          rows: currentRows,
        },
        null,
        2,
      ),
      'utf8',
    );
    console.log(`\nSnapshot de rollback enregistré : ${snapshotPath}`);

    // 3. Apply all database changes atomically in a single transaction
    let updatedPrimary = 0;
    let clearedSecondary = 0;
    await db.query('BEGIN');
    try {
      for (const { item, secureUrl } of finalUpdates) {
        const res = await db.query(
          `UPDATE produit
           SET image_url = $1,
               photo_revision = COALESCE(photo_revision, 1) + 1
           WHERE id = $2`,
          [secureUrl, item.id],
        );
        updatedPrimary += res.rowCount || 0;
      }
      if (toClearSecondary.length > 0) {
        const idsToClear = toClearSecondary.map((x) => x.item.id);
        const res = await db.query(
          `UPDATE produit
           SET image_url2 = NULL,
               photo_revision = COALESCE(photo_revision, 1) + 1
           WHERE id = ANY($1::text[])
             AND image_url2 ILIKE '%-source%'`,
          [idsToClear],
        );
        clearedSecondary = res.rowCount || 0;
      }
      await db.query('COMMIT');
      console.log(`\n[DB COMMIT OK] ${updatedPrimary} image_url mis à jour, ${clearedSecondary} image_url2 nettoyés.`);
    } catch (err) {
      await db.query('ROLLBACK');
      throw err;
    }

    // 4. Post-commit HTTP verification for Cloudinary uploads
    if (args.mode === 'cloudinary') {
      const failedChecks = [];
      for (const { item, secureUrl } of finalUpdates) {
        const check = await headCheck(secureUrl);
        console.log(`[HEAD ${check.status}] ${item.code} (${check.contentType})`);
        if (!check.ok) failedChecks.push({ code: item.code, secureUrl, check });
      }
      if (failedChecks.length) {
        throw new Error(`Vérification HTTP échouée pour: ${JSON.stringify(failedChecks)}`);
      }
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

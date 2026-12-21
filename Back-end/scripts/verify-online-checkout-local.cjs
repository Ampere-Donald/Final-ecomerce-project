// Run after generating Prisma and building the API. Never reads or upgrades an existing shop database.
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const { Client } = require('pg');
const {
  readStructure,
  readReleaseContract,
  compareStructure,
} = require('./release-schema-contract.cjs');
const url = new URL(process.env.NEWOTEG_E2E_TEST_DATABASE_URL);
assert.equal(url.protocol, 'postgresql:');
assert.equal(url.host, '127.0.0.1:55439');
assert.equal(url.username, 'quote_test');
assert.equal(url.pathname, '/postgres');
assert(!url.search && !url.hash);
const name = 'checkout_' + randomBytes(10).toString('hex');
const root = path.resolve(__dirname, '..');
const owner = new Client({ connectionString: url.toString() });
url.pathname = '/' + name;
for (const k of Object.keys(process.env))
  if (
    /^(PG|OM_|ORANGE_|DATABASE_|DIRECT_URL|SMTP_|GEMINI_|GOOGLE_|CLOUDINARY_)/.test(
      k,
    )
  )
    delete process.env[k];
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: url.href,
  JWT_SECRET: randomBytes(32).toString('hex'),
  NODE_PATH: path.join(root, 'dist'),
});
require('node:module').Module._initPaths();
const { DatabaseService } = require('../dist/src/database/database.service');
const { CommandeService } = require('../dist/src/commande/commande.service');
const { VenteService } = require('../dist/src/vente/vente.service');
async function verify() {
  const client = new Client({ connectionString: url.href });
  const db = new DatabaseService();
  await client.connect();
  try {
    const baseline = execFileSync(
      'git',
      [
        'show',
        '0fb5137618a84afe2c2a7774cfa4d59defba5115:Back-end/prisma/schema.prisma',
      ],
      { cwd: root },
    );
    const dir = fs.mkdtempSync(
      path.join(root, 'node_modules', 'tmp-checkout-'),
    );
    const schema = path.join(dir, 'old.prisma');
    try {
      fs.writeFileSync(schema, baseline);
      const sql = execFileSync(
        process.execPath,
        [
          'node_modules/prisma/build/index.js',
          'migrate',
          'diff',
          '--from-empty',
          '--to-schema',
          schema,
          '--script',
        ],
        { cwd: root, encoding: 'utf8' },
      );
      await client.query(sql);
    } finally {
      fs.rmSync(dir, { recursive: true });
    }
    const contract = readReleaseContract();
    const old = JSON.parse(
      execFileSync(
        'git',
        [
          'show',
          '0fb5137618a84afe2c2a7774cfa4d59defba5115:Back-end/scripts/release-schema.json',
        ],
        { cwd: root, encoding: 'utf8' },
      ),
    );
    const current = await readStructure(client);
    for (const r of old.structure.constraints) {
      if (
        current.constraints.some(
          (x) => x.name === r.name && x.table_name === r.table_name,
        )
      )
        continue;
      assert(['u', 'c'].includes(r.type));
      const clause =
        r.type === 'u' ? 'UNIQUE USING INDEX "' + r.name + '"' : r.definition;
      await client.query(
        'ALTER TABLE "' +
          r.table_name +
          '" ADD CONSTRAINT "' +
          r.name +
          '" ' +
          clause,
      );
    }
    assert.deepEqual(
      compareStructure(old.structure, await readStructure(client)),
      [],
    );
    const legacy = randomUUID();
    await client.query(
      "INSERT INTO commande(id,numero_suivi,nom_client,telephone,adresse_livraison,montant_total) VALUES ($1,'LEGACY','Fixture','000000000','test',1500)",
      [legacy],
    );
    const before = await client.query('SELECT * FROM commande');
    for (const migration of contract.sources.migrations.slice(
      old.sources.migrations.length,
    ))
      await client.query(
        fs.readFileSync(
          path.join(root, 'prisma/migrations', migration.name, 'migration.sql'),
          'utf8',
        ),
      );
    assert.deepEqual(
      compareStructure(contract.structure, await readStructure(client)),
      [],
    );
    assert.deepEqual(
      (await client.query('SELECT * FROM commande')).rows,
      before.rows,
    );
    assert.equal(await db.webCheckout.count(), 0);
    const category = randomUUID();
    await client.query("INSERT INTO categorie(id,nom) VALUES($1,'Fixtures')", [
      category,
    ]);
    const notifications = { create: async () => {} };
    const web = new CommandeService(db, notifications, {}),
      pos = new VenteService(db, notifications, {});
    for (const opponent of ['web', 'pos']) {
      const id = randomUUID();
      await client.query(
        "INSERT INTO produit(id,id_categorie,nom_produit,prix_detail,quantite_stock,cmup_actuel) VALUES($1,$2,'Ventilateur',1500,1,500)",
        [id, category],
      );
      const item = { produitId: id, quantite: 1, prixUnitaire: 1500 };
      const order = () =>
        web.create({
          requestId: randomUUID(),
          nomClient: 'Guest',
          telephone: '000000000',
          modeReception: 'RETRAIT_MAGASIN',
          adresseLivraison: 'Akwa',
          montantTotal: 1500,
          lignes: [{ ...item, nomProduit: 'Ventilateur' }],
        });
      if (opponent === 'web') {
        const { Settlement } = require('../dist/src/online/settlement');
        const { PaymentVault } = require('../dist/src/online/orange');
        const payer = '600000000';
        const token = 'MOCK_' + randomUUID();
        let calls = 0,
          checks = 0;
        const provider = {
          merchant: '600000001',
          init: async () => token,
          pay: async () => {
            calls++;
            throw Error('response lost');
          },
          status: async (payToken) => ({
            payToken,
            orderId: intent.orderId,
            amount: 1500,
            txnid: 'MOCK.1',
            status: ++checks === 1 ? 'PENDING' : 'SUCCESSFULL',
          }),
        };
        const config = {
          channel: 'simulation',
          vault: new PaymentVault(randomBytes(32).toString('base64')),
          provider,
          allowNew: () => true,
        };
        const engine = new Settlement(db, config);
        const isolated = randomUUID();
        await client.query(
          "INSERT INTO produit(id,id_categorie,nom_produit,prix_detail,quantite_stock,cmup_actuel) VALUES($1,$2,'Paid',1500,1,500)",
          [isolated, category],
        );
        const paidOrder = await web.create({
          requestId: randomUUID(),
          nomClient: 'Fixture',
          telephone: '000000000',
          modeReception: 'RETRAIT_MAGASIN',
          adresseLivraison: 'Akwa',
          montantTotal: 1500,
          lignes: [{ ...item, produitId: isolated, nomProduit: 'Paid' }],
        });
        const commandeId = paidOrder.id;
        await db.webCheckout.create({
          data: {
            commandeId,
            requestId: randomUUID(),
            actionHash: 'A'.repeat(64),
            actionExpiresAt: new Date(Date.now() + 600000),
            itemsXaf: 1500,
            deliveryXaf: 0,
            totalXaf: 1500,
            shipping: { kind: 'PICKUP' },
            reservedUntil: new Date(Date.now() + 600000),
          },
        });
        const reserve = () =>
          db.$transaction((tx) =>
            engine.reserve(tx, commandeId, randomUUID(), payer),
          );
        const reservations = await Promise.all([reserve(), reserve()]);
        assert.equal(reservations.filter(Boolean).length, 1);
        const intent = reservations.find(Boolean);
        await Promise.all([
          engine.send(intent, payer),
          engine.send(intent, payer),
        ]);
        assert.equal(calls, 1);
        await assert.rejects(
          web.processPickup(commandeId, { paiementSurPlace: true }),
          (e) => e.status === 409,
        );
        await assert.rejects(
          web.update(commandeId, { statut: 'LIVREE' }),
          (e) => e.status === 409,
        );
        const restored = new Settlement(db, config);
        for (const expected of [0, 1]) {
          await db.webPaymentAttempt.update({
            where: { orderId: intent.orderId },
            data: { nextCheckAt: new Date(0) },
          });
          await Promise.all([restored.tick(), restored.tick()]);
          assert.equal(
            await db.webReceipt.count({ where: { commandeId } }),
            expected,
          );
        }
        await Promise.all([restored.wake(token), restored.wake(token)]);
        await restored.tick();
        assert.equal(calls, 1);
        assert.equal(checks, 2);
        assert.equal(
          (await db.webCheckout.findUnique({ where: { commandeId } })).state,
          'PAID',
        );
        assert.equal(await db.caisse.count(), 0);
        assert.equal(
          await db.mouvementStock.count({ where: { produitId: isolated } }),
          1,
        );
        console.log(
          'PASS concurrent payment, lost response, restart, pending then paid, no duplicate receipt or cash',
        );
      }
      const sale = () =>
        pos.create({
          idempotencyKey: randomUUID(),
          montantTotal: 1500,
          methodePaiement: 'ESPECES',
          lignesVente: [item],
        });
      const attempts = await Promise.allSettled([
        order(),
        opponent === 'web' ? order() : sale(),
      ]);
      const rejected = attempts.filter((x) => x.status === 'rejected');
      if (rejected.length !== 1 || rejected[0].reason.status !== 409)
        throw Error(
          'Unexpected race result: ' +
            rejected.map((x) => x.reason.message).join(', '),
        );
      assert.equal(
        (await db.produit.findUnique({ where: { id } })).quantiteStock,
        0,
      );
      assert.equal(
        await db.mouvementStock.count({ where: { produitId: id } }),
        1,
      );
      console.log(
        'PASS web vs ' + opponent + ': one allocation and one conflict',
      );
    }
    await require('./online-http-fixture.cjs')({db,client,web,category});
    console.log('PASS restored baseline, legacy order and release structure');
  } finally {
    await db.onModuleDestroy();
    await client.end();
  }
}
(async () => {
  await owner.connect();
  try {
    await owner.query('CREATE DATABASE "' + name + '"');
    try {
      await verify();
    } finally {
      await owner.query('DROP DATABASE "' + name + '" WITH (FORCE)');
    }
  } finally {
    await owner.end();
  }
})().catch((e) => {
  console.error(e.message.replaceAll(url.password, '***'));
  process.exitCode = 1;
});

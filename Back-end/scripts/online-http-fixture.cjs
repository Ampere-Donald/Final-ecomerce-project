const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { Test } = require('@nestjs/testing');
const { ValidationPipe } = require('@nestjs/common');
const { CheckoutService } = require('../dist/src/online/checkout.service');
const {
  CheckoutController,
} = require('../dist/src/online/checkout.controller');
const { DatabaseService } = require('../dist/src/database/database.service');
const { CommandeService } = require('../dist/src/commande/commande.service');
const {
  OptionalClientAuthGuard,
} = require('../dist/src/auth/optional-client-auth.guard');
module.exports = async function exercise({ db, client, web, category }) {
  const target = new URL(process.env.DATABASE_URL);
  assert.equal(target.host, '127.0.0.1:55439');
  assert.match(target.pathname, /^\/checkout_[0-9a-f]{20}$/);
  assert.equal(process.env.NODE_ENV, 'test');
  Object.assign(process.env, {
    OM_ENVIRONMENT: 'simulation',
    OM_ACCEPT_NEW: 'true',
    OM_BENEFICIARY: 'Fixture',
    OM_DELIVERY: 'true',
    OM_VAULT_KEY: randomBytes(32).toString('base64'),
  });
  const mod = await Test.createTestingModule({
    controllers: [CheckoutController],
    providers: [
      CheckoutService,
      DatabaseService,
      { provide: CommandeService, useValue: web },
    ],
  })
    .overrideGuard(OptionalClientAuthGuard)
    .useValue({ canActivate: () => true })
    .compile();
  const app = mod.createNestApplication({ logger: false });
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
  await app.listen(0, '127.0.0.1');
  try {
    const point = { lat: 4, lng: 9 };
    const settings = {
      origin: point,
      maxMeters: 14000,
      maxWeight: 4,
      maxVolume: 40,
      fare: {
        baseXaf: 500,
        includedMeters: 2000,
        includedSeconds: 600,
        perKmXaf: 75,
        perMinuteXaf: 10,
        roundXaf: 50,
      },
      zones: [
        {
          id: 'test',
          label: 'Zone test',
          active: true,
          boundary: [
            { lat: 3, lng: 8 },
            { lat: 3, lng: 10 },
            { lat: 5, lng: 10 },
            { lat: 5, lng: 8 },
          ],
          stops: [{ id: 'one', label: 'Carrefour', point, priceXaf: 850 }],
        },
      ],
    };
    await db.motoTariff.create({
      data: { settings, actorId: 'test', revision: 1 },
    });
    const id = randomUUID();
    await client.query(
      "INSERT INTO produit(id,id_categorie,nom_produit,prix_detail,quantite_stock,cmup_actuel,poids,volume) VALUES($1,$2,'Ventilateur',1500,2,500,1,1)",
      [id, category],
    );
    const post = async (route, body, status = 200) => {
      const response = await fetch((await app.getUrl()) + '/online/' + route, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await response.json();
      assert.equal(
        response.status,
        status,
        route + ' ' + response.status + ' ' + (json.message ?? ''),
      );
      assert.match(response.headers.get('cache-control'), /no-store/);
      return json;
    };
    const lignes = [{ produitId: id, quantite: 1 }];
    const quote = await post('quote', {
      lignes,
      destination: { kind: 'STOP', zoneId: 'test', stopId: 'one', priceXaf: 1 },
    });
    assert.equal(quote.totalXaf, 2350);
    const access = {
      requestId: randomUUID(),
      actionKey: randomBytes(32).toString('base64url'),
    };
    const input = {
      ...access,
      guestAccessKey: randomBytes(32).toString('base64url'),
      name: 'Client test',
      phone: '600000001',
      payer: '600000002',
      quoteToken: quote.quoteToken,
      totalXaf: 2350,
    };
    await post('pay', { ...input, totalXaf: 1500 }, 409);
    await post('pay', { ...input, quoteToken: input.quoteToken + 'x' }, 409);
    const responses = await Promise.all([
      post('pay', input),
      post('pay', input),
    ]);
    assert.equal(responses[0].commandeId, responses[1].commandeId);
    const commandeId = responses[0].commandeId;
    const where = { commandeId };
    assert.equal(await db.webPaymentAttempt.count({ where }), 1);
    await post('status', { ...access, actionKey: input.guestAccessKey }, 404);
    await post(
      'orange/notify',
      { payToken: 'untrusted', status: 'SUCCESSFULL' },
      202,
    );
    assert.equal((await post('status', access)).state, 'AWAITING');
    process.env.OM_ACCEPT_NEW = 'false';
    await db.webPaymentAttempt.updateMany({
      where,
      data: { nextCheckAt: new Date(0) },
    });
    await mod.get(CheckoutService).tick();
    const paid = await post('status', access);
    assert.equal(paid.state, 'PAID');
    assert.equal(paid.totalXaf, 2350);
    assert(paid.receipt.id);
    assert.equal(await db.webReceipt.count({ where }), 1);
    assert.equal(
      await db.mouvementStock.count({ where: { produitId: id } }),
      1,
    );
    assert.equal(
      await db.caisse.count({ where: { motif: { contains: paid.reference } } }),
      0,
    );
    assert.equal(
      Number(
        (await db.commande.findUnique({ where: { id: commandeId } }))
          .montantTotal,
      ),
      2350,
    );
    assert(!JSON.stringify(paid).includes('sealedToken'));
    const { OnlineOperations } = require('../dist/src/online/operations');
    const ops = new OnlineOperations(db);
    const seller = { role: 'VENDEUR', id: 'seller' };
    const cashier = { role: 'CAISSIER', id: 'cashier' };
    const manager = { role: 'ADMIN', id: 'manager' };
    const change = (action, actor, fields = {}) =>
      ops.change(commandeId, { action, ...fields }, actor);
    await assert.rejects(change('prepare', cashier), (e) => e.status === 403);
    await change('prepare', seller);
    await change('dispatch', seller, { courier: 'Livreur 1' });
    await db.webCheckout.update({
      where,
      data: { actionExpiresAt: new Date(0) },
    });
    const ready = await post('status', access);
    assert.match(ready.handoverCode, /^\d{6}$/);
    await post(
      'retry',
      { ...access, payer: input.payer, attemptId: randomUUID() },
      404,
    );
    await assert.rejects(
      change('handover', cashier, { code: 'invalid' }),
      (e) => e.status === 400,
    );
    assert.equal(
      (await db.webCheckout.findUnique({ where })).handoverFailures,
      1,
    );
    const claim = () =>
      change('handover', cashier, { code: ready.handoverCode });
    const results = await Promise.allSettled([claim(), claim()]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal((await post('status', access)).handoverCode, null);
    await change('reconcile', manager, { feeXaf: 20 });
    await assert.rejects(
      change('reconcile', manager, { feeXaf: 20 }),
      (e) => e.status === 409,
    );
    const listed = await ops.list(cashier, 1, paid.reference);
    assert.equal(listed.rows[0].commande.statut, 'LIVREE');
    assert.equal(listed.rows[0].commande.telephone, undefined);
    assert.equal(listed.rows[0].receipt.feeXaf, undefined);
    assert.equal(
      await db.mouvementStock.count({ where: { produitId: id } }),
      1,
    );
    assert.equal(
      await db.caisse.count({ where: { motif: { contains: paid.reference } } }),
      0,
    );
    console.log(
      'PASS roles, code attempt limits, one handover, reconciliation and no cash entry',
    );
    await post('quote', { lignes, destination: { kind: 'PICKUP' } }, 503);
    console.log(
      'PASS simulated HTTP: 1500 + 850, tampered price, double submit, private guest, forged notification, pause, one receipt',
    );
  } finally {
    await app.close();
  }
};

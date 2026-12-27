const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { startPreproduction } = require('../../scripts/start-preproduction.cjs');
function simulate(statuses, calls) {
  return (_node, args, options) => {
    calls.push({ args, options });
    const child = new EventEmitter();
    queueMicrotask(() => child.emit('close', statuses[calls.length - 1], null));
    return child;
  };
}
test('stale source contract prevents any migration or server process', async () => {
  const calls = [];
  await assert.rejects(
    () =>
      startPreproduction(simulate([0], calls), new EventEmitter(), () => {
        throw Error('Release schema contract stale');
      }),
    /contract stale/,
  );
  assert.equal(calls.length, 0);
});
test('a divergent historical ledger prevents every migration and application startup', async () => {
  const calls = [];
  assert.equal(
    await startPreproduction(simulate([1], calls), new EventEmitter()),
    1,
  );
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].args.slice(1), ['--history-only']);
});
test('a failed migration never starts the application or a fallback repair', async () => {
  const calls = [];
  assert.equal(
    await startPreproduction(simulate([0, 1], calls), new EventEmitter()),
    1,
  );
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].args.slice(1), ['migrate', 'deploy']);
});
test('a schema check failure prevents server startup', async () => {
  const calls = [];
  assert.equal(
    await startPreproduction(simulate([0, 0, 1], calls), new EventEmitter()),
    1,
  );
  assert.equal(calls.length, 3);
  assert.match(calls[2].args[0], /verify-release-schema/);
});
test('server starts after both checks, with duplicate startup migrations disabled', async () => {
  const calls = [];
  assert.equal(
    await startPreproduction(simulate([0, 0, 0, 0], calls), new EventEmitter()),
    0,
  );
  assert.equal(calls.length, 4);
  assert.match(calls[3].args[0], /main.js$/);
  assert.equal(calls[3].options.env.RUN_PRISMA_MIGRATIONS, 'false');
});
test('Orange TLS adds the verified issuer only to the API and respects an existing CA bundle', async (t) => {
  const saved = { ...process.env };
  t.after(() => {
    for (const name of ['OM_ENVIRONMENT', 'NODE_EXTRA_CA_CERTS']) {
      if (saved[name] === undefined) delete process.env[name];
      else process.env[name] = saved[name];
    }
  });
  process.env.OM_ENVIRONMENT = 'production';
  delete process.env.NODE_EXTRA_CA_CERTS;
  const calls = [];
  await startPreproduction(simulate([0, 0, 0, 0], calls), new EventEmitter());
  for (const call of calls.slice(0, 3))
    assert.equal(call.options.env.NODE_EXTRA_CA_CERTS, undefined);
  const pem = require('node:fs').readFileSync(calls[3].options.env.NODE_EXTRA_CA_CERTS);
  const cert = new (require('node:crypto').X509Certificate)(pem);
  assert.equal(cert.ca, true);
  assert.match(cert.subject, /DigiCert Global G2 TLS RSA SHA256 2020 CA1/);
  process.env.NODE_EXTRA_CA_CERTS = '/custom.pem';
  const custom = [];
  await startPreproduction(simulate([0, 0, 0, 0], custom), new EventEmitter());
  assert.equal(custom[3].options.env.NODE_EXTRA_CA_CERTS, '/custom.pem');
});
for (const stage of [1, 2, 4]) {
  test(`SIGTERM reaches child during stage ${stage} and prevents further startup`, async () => {
    const signals = new EventEmitter();
    let calls = 0;
    const sent = [];
    const result = await startPreproduction(() => {
      calls++;
      const child = new EventEmitter();
      child.kill = (signal) => {
        sent.push(signal);
        queueMicrotask(() => child.emit('close', null, signal));
      };
      queueMicrotask(() =>
        calls === stage
          ? signals.emit('SIGTERM')
          : child.emit('close', 0, null),
      );
      return child;
    }, signals);
    assert.equal(result, 143);
    assert.equal(calls, stage);
    assert.deepEqual(sent, ['SIGTERM']);
    assert.equal(signals.listenerCount('SIGTERM'), 0);
    assert.equal(signals.listenerCount('SIGINT'), 0);
  });
}
test('spawn failure fails closed and releases signal handlers', async () => {
  const signals = new EventEmitter();
  let calls = 0;
  const result = await startPreproduction(() => {
    calls++;
    const child = new EventEmitter();
    queueMicrotask(() => child.emit('error', new Error('spawn unavailable')));
    return child;
  }, signals);
  assert.equal(result, 1);
  assert.equal(calls, 1);
  assert.equal(signals.listenerCount('SIGTERM'), 0);
});

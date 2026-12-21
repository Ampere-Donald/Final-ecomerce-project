import { randomBytes } from 'node:crypto';
import { OrangeGateway, PaymentVault, verifiedResult } from './orange';
const vault = new PaymentVault(randomBytes(32).toString('base64'));
const data = {
  orderId: 'ORDER1',
  amount: 2350,
  payToken: 'FAKE_TOKEN',
  txnid: 'TXN.1',
  subscriberMsisdn: '600000000',
  channelUserMsisdn: '600000001',
  status: 'SUCCESSFULL',
};
const intent = {
  orderId: data.orderId,
  totalXaf: 2350,
  providerId: data.txnid,
  payerHash: vault.hash('payer', data.subscriberMsisdn),
};
const read = (patch: Record<string, unknown>) =>
  verifiedResult(
    { ...data, ...patch },
    intent,
    data.payToken,
    data.channelUserMsisdn,
    vault,
  );
it('requires the documented exact final status and reconciled fields', () => {
  expect(read({})).toEqual({ status: 'PAID', providerId: data.txnid });
  expect(read({ status: 'PENDING' })).toEqual({ status: 'PENDING' });
  for (const patch of [
    { status: 'SUCCESS' },
    { status: 'SUCCESSFUL' },
    { amount: 2349 },
    { amount: undefined },
    { currency: 'USD' },
    { payToken: 'other' },
    { txnid: 'other' },
    { orderId: 'other' },
    { channelUserMsisdn: 'other' },
    { subscriberMsisdn: 'other' },
  ])
    expect(read(patch)).toEqual({ status: 'REVIEW' });
});
it('protects stored tokens and binds them to the attempt', () => {
  const sealed = vault.seal(data.orderId, data.payToken);
  expect(vault.open(data.orderId, sealed)).toBe(data.payToken);
  expect(() => vault.open('wrong', sealed)).toThrow();
});
it('does not retry pay or propagate provider error details; shares OAuth', async () => {
  const api = new OrangeGateway('sandbox', {
    OM_SANDBOX_CONSUMER_KEY: 'test',
    OM_SANDBOX_CONSUMER_SECRET: 'test',
    OM_SANDBOX_X_AUTH_TOKEN: 'test',
    OM_SANDBOX_CHANNEL_USER_MSISDN: data.channelUserMsisdn,
    OM_SANDBOX_PIN: 'fake',
    OM_SANDBOX_NOTIF_URL: 'https://test.invalid/callback',
  });
  const mock = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce(
      Response.json({ access_token: 'mock', expires_in: 3600 }),
    )
    .mockResolvedValueOnce(Response.json({ data }))
    .mockRejectedValueOnce(new Error('sensitive'))
    .mockResolvedValueOnce(Response.json({ data }));
  try {
    const token = await api.init();
    await expect(
      api.pay(token, data.orderId, 2350, data.subscriberMsisdn),
    ).rejects.toThrow('Service de paiement temporairement indisponible.');
    expect(await api.status(token)).toEqual(data);
    expect(mock.mock.calls.map(([u]) => String(u).split('/').pop())).toEqual([
      'token',
      'init',
      'pay',
      data.payToken,
    ]);
  } finally {
    mock.mockRestore();
  }
});

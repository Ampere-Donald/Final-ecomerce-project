import { randomBytes } from 'node:crypto';
import { OrangeGateway, OrangeProvider, PaymentVault } from './orange';
import type { PmtConfig } from './settlement';

// Never fall back to simulation when a live provider is misconfigured.
export class SimulatedOrange implements OrangeProvider {
  readonly merchant = '600000001';
  private readonly results = new Map<
    string,
    { orderId: string; amount: number; subscriberMsisdn: string; txnid: string }
  >();
  async init() {
    return 'SIM_' + randomBytes(12).toString('hex');
  }
  async pay(
    token: string,
    orderId: string,
    amount: number,
    subscriberMsisdn: string,
  ) {
    if (this.results.has(token)) throw Error('Duplicate simulation');
    const txnid = 'SIM.' + orderId;
    this.results.set(token, { orderId, amount, subscriberMsisdn, txnid });
    return txnid;
  }
  async status(token: string) {
    const tx = this.results.get(token);
    if (!tx) throw Error('Unknown simulation');
    return {
      ...tx,
      payToken: token,
      channelUserMsisdn: this.merchant,
      status: 'SUCCESSFULL',
    };
  }
}

export function runtime(
  env: NodeJS.ProcessEnv = process.env,
): PmtConfig | null {
  const channel = env.OM_ENVIRONMENT;
  if (!channel || channel === 'off') return null;
  if (!['sandbox', 'production', 'simulation'].includes(channel))
    throw Error('Invalid Orange environment');
  if (
    channel === 'simulation' &&
    (env.NODE_ENV !== 'test' ||
      !env.DATABASE_URL?.startsWith('postgresql://') ||
      new URL(env.DATABASE_URL).host !== '127.0.0.1:55439')
  )
    throw Error('Simulation requires isolated local tests');
  const vault = new PaymentVault(env.OM_VAULT_KEY ?? '');
  const provider =
    channel === 'simulation'
      ? new SimulatedOrange()
      : new OrangeGateway(channel as 'sandbox' | 'production', env);
  return {
    channel: channel as PmtConfig['channel'],
    vault,
    provider,
    allowNew(payer) {
      if (env.OM_ACCEPT_NEW !== 'true' || !env.OM_BENEFICIARY?.trim())
        return false;
      if (channel === 'simulation') return true;
      if (channel === 'sandbox')
        return payer === env.OM_SANDBOX_SUBSCRIBER_MSISDN;
      return (
        env.OM_PUBLIC === 'true' || (env.OM_PILOT_PAYER === payer && !!payer)
      );
    },
  };
}

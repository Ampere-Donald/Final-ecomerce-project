import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
} from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';

export type Channel = 'sandbox' | 'production' | 'simulation';
export type PaymentIntent = {
  orderId: string;
  totalXaf: number;
  payerHash: string;
  providerId?: string | null;
};
export type OrangeResult = {
  status: 'PAID' | 'PENDING' | 'FAILED' | 'CANCELLED' | 'EXPIRED' | 'REVIEW';
  providerId?: string;
};
export type OrangeData = Record<string, unknown>;
export const digest = (v: string) =>
  createHash('sha256').update(v).digest('hex');
const unavailable = () =>
  new ServiceUnavailableException(
    'Service de paiement temporairement indisponible.',
  );
const validToken = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Za-z0-9_-]{8,160}$/.test(v);

export class PaymentVault {
  private readonly key: Buffer;
  constructor(encoded: string) {
    this.key = Buffer.from(encoded, 'base64');
    if (this.key.length !== 32 || this.key.toString('base64') !== encoded)
      throw unavailable();
  }
  hash(scope: string, value: string) {
    return createHmac('sha256', this.key)
      .update(scope + '|' + value)
      .digest('hex');
  }
  seal(orderId: string, token: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(Buffer.from(orderId));
    const encrypted = Buffer.concat([
      cipher.update(token, 'utf8'),
      cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString(
      'base64url',
    );
  }
  open(orderId: string, sealed: string) {
    const encoded = Buffer.from(sealed, 'base64url');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.key,
      encoded.subarray(0, 12),
    );
    decipher.setAAD(Buffer.from(orderId));
    decipher.setAuthTag(encoded.subarray(12, 28));
    return Buffer.concat([
      decipher.update(encoded.subarray(28)),
      decipher.final(),
    ]).toString('utf8');
  }
}

// Only call this on the response to a server-authenticated status lookup.
// A callback body or /pay acknowledgement cannot authorize fulfilment.
export function verifiedResult(
  data: OrangeData,
  intent: PaymentIntent,
  token: string,
  merchant: string,
  vault: PaymentVault,
): OrangeResult {
  const review = { status: 'REVIEW' } as const;
  const providerId = data.txnid;
  if (
    data.payToken !== token ||
    data.orderId !== intent.orderId ||
    !Number.isSafeInteger(intent.totalXaf) ||
    intent.totalXaf <= 0 ||
    !(
      data.amount === intent.totalXaf || data.amount === String(intent.totalXaf)
    ) ||
    (data.currency !== undefined && data.currency !== 'XAF') ||
    (data.channelUserMsisdn !== undefined &&
      String(data.channelUserMsisdn) !== merchant) ||
    (data.subscriberMsisdn !== undefined &&
      vault.hash('payer', String(data.subscriberMsisdn)) !==
        intent.payerHash) ||
    (intent.providerId && intent.providerId !== providerId)
  )
    return review;
  if (data.status === 'PENDING') return { status: 'PENDING' };
  if (
    typeof providerId !== 'string' ||
    !/^[A-Za-z0-9._-]{1,128}$/.test(providerId)
  )
    return review;
  if (data.status === 'SUCCESSFULL') return { status: 'PAID', providerId };
  if (
    data.status === 'CANCELLED' ||
    data.status === 'EXPIRED' ||
    data.status === 'FAILED'
  )
    return { status: data.status, providerId };
  return review;
}

const gateway = 'https://apistore-gateway.orange.cm/omcoreapis/1.0.2/mp/';
export interface OrangeProvider {
  readonly merchant: string;
  init(): Promise<string>;
  pay(
    token: string,
    orderId: string,
    totalXaf: number,
    payer: string,
  ): Promise<string | undefined>;
  status(token: string): Promise<OrangeData>;
}
export class OrangeGateway implements OrangeProvider {
  private oauth?: { token: string; expires: number };
  private refresh?: Promise<string>;
  readonly merchant: string;
  private readonly config: Record<string, string> = {};
  constructor(
    readonly channel: Exclude<Channel, 'simulation'>,
    env: NodeJS.ProcessEnv = process.env,
  ) {
    for (const field of [
      'CONSUMER_KEY',
      'CONSUMER_SECRET',
      'X_AUTH_TOKEN',
      'CHANNEL_USER_MSISDN',
      'PIN',
      'NOTIF_URL',
    ]) {
      const value = env['OM_' + channel.toUpperCase() + '_' + field];
      if (!value) throw unavailable();
      this.config[field] = value;
    }
    this.merchant = this.config.CHANNEL_USER_MSISDN;
    const callback = new URL(this.config.NOTIF_URL);
    if (
      callback.protocol !== 'https:' ||
      callback.username ||
      callback.password ||
      callback.search ||
      callback.hash ||
      !/^6\d{8}$/.test(this.merchant)
    )
      throw unavailable();
  }
  private async json(url: string, options: RequestInit) {
    try {
      const response = await fetch(url, {
        ...options,
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      });
      if (response.status === 401) this.oauth = undefined;
      if (response.status !== 200) throw unavailable();
      return await response.json();
    } catch {
      throw unavailable();
    }
  }
  private async authorize() {
    if (this.oauth && this.oauth.expires > Date.now()) return this.oauth.token;
    if (!this.refresh)
      this.refresh = this.renew().finally(() => {
        this.refresh = undefined;
      });
    return this.refresh;
  }
  private async renew() {
    const basic = Buffer.from(
      this.config.CONSUMER_KEY + ':' + this.config.CONSUMER_SECRET,
    ).toString('base64');
    const response = await this.json(
      'https://apistore.orange.cm/oauth2/token',
      {
        method: 'POST',
        headers: {
          Authorization: 'Basic ' + basic,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: 'grant_type=client_credentials',
      },
    );
    if (
      typeof response?.access_token !== 'string' ||
      !response.access_token ||
      !Number.isFinite(Number(response.expires_in))
    )
      throw unavailable();
    this.oauth = {
      token: response.access_token,
      expires:
        Date.now() + 1000 * (Math.min(Number(response.expires_in), 3600) - 60),
    };
    return this.oauth.token;
  }
  private async request(
    path: string,
    method: 'POST' | 'GET',
    payload?: Record<string, string>,
  ): Promise<OrangeData> {
    const token = await this.authorize();
    const response = await this.json(gateway + path, {
      method,
      headers: {
        Authorization: 'Bearer ' + token,
        'X-AUTH-TOKEN': this.config.X_AUTH_TOKEN,
        'Content-Type': 'application/json',
      },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    if (!response?.data || typeof response.data !== 'object')
      throw unavailable();
    return response.data;
  }
  async init() {
    const data = await this.request('init', 'POST');
    if (!validToken(data.payToken)) throw unavailable();
    return data.payToken;
  }
  async pay(token: string, orderId: string, totalXaf: number, payer: string) {
    if (
      !validToken(token) ||
      !/^6\d{8}$/.test(payer) ||
      !Number.isSafeInteger(totalXaf) ||
      totalXaf < 1 ||
      !/^[A-Za-z0-9_-]{1,20}$/.test(orderId)
    )
      throw unavailable();
    const data = await this.request('pay', 'POST', {
      payToken: token,
      subscriberMsisdn: payer,
      channelUserMsisdn: this.merchant,
      pin: this.config.PIN,
      orderId,
      description: 'NEWOTEG ' + orderId,
      amount: String(totalXaf),
      notifUrl: this.config.NOTIF_URL,
    });
    if (
      data.payToken !== token ||
      data.orderId !== orderId ||
      String(data.amount) !== String(totalXaf)
    )
      throw unavailable();
    return typeof data.txnid === 'string' &&
      /^[A-Za-z0-9._-]{1,128}$/.test(data.txnid)
      ? data.txnid
      : undefined;
  }
  async status(token: string) {
    if (!validToken(token)) throw unavailable();
    return this.request('paymentstatus/' + token, 'GET');
  }
}

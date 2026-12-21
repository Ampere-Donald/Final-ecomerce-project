import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import {
  Channel,
  OrangeProvider,
  PaymentVault,
  verifiedResult,
  digest,
} from './orange';

const later = (seconds: number) => new Date(Date.now() + seconds * 1000);
const active = ['INIT', 'SENDING', 'PENDING', 'REVIEW', 'PAID'];
export type PmtConfig = {
  channel: Channel;
  vault: PaymentVault;
  provider: OrangeProvider;
  allowNew: (payer: string) => boolean;
};
type Tx = Prisma.TransactionClient;

export async function lockCheckout(tx: Tx, commandeId: string) {
  await tx.$queryRaw`SELECT commande_id FROM web_checkout WHERE commande_id = ${commandeId} FOR UPDATE`;
}

export async function recordEvent(
  tx: Tx,
  commandeId: string,
  kind: string,
  detail: Prisma.InputJsonObject,
  actorId?: string,
) {
  await tx.webPaymentEvent.create({
    data: { commandeId, kind, detail, actorId },
  });
}

// A durable intent precedes the network call. No network work takes place inside a database transaction.
export class Settlement {
  constructor(
    private readonly db: PrismaClient,
    readonly config: PmtConfig,
  ) {}
  async reserve(tx: Tx, commandeId: string, requestId: string, payer: string) {
    const { channel, vault, allowNew } = this.config;
    if (!allowNew(payer) || !/^6\d{8}$/.test(payer))
      throw new ServiceUnavailableException(
        'Nouveaux paiements indisponibles.',
      );
    await lockCheckout(tx, commandeId);
    const checkout = await tx.webCheckout.findUniqueOrThrow({
      where: { commandeId },
    });
    const payerHash = vault.hash('payer', payer);
    const seen = await tx.webPaymentAttempt.findUnique({
      where: { requestId },
    });
    if (seen) {
      if (seen.commandeId !== commandeId || seen.payerHash !== payerHash)
        throw new ConflictException('Tentative différente.');
      return null;
    }
    if (checkout.state !== 'AWAITING' || checkout.reservedUntil <= new Date())
      throw new ConflictException('Commande non payable.');
    const ongoing = await tx.webPaymentAttempt.findFirst({
      where: { commandeId, status: { in: active } },
    });
    if (ongoing) return null;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${'payer:' + payerHash}))::text`;
    const recent = await tx.webPaymentAttempt.count({
      where: {
        OR: [{ payerHash }, { commandeId }],
        createdAt: { gte: later(-600) },
      },
    });
    if (recent >= 3)
      throw new ConflictException(
        'Limite de demandes atteinte. Réessayez plus tard.',
      );
    const orderId = randomBytes(10).toString('hex');
    await tx.webPaymentAttempt.create({
      data: {
        orderId,
        commandeId,
        requestId,
        payerHash,
        payerSuffix: payer.slice(-3),
        environment: channel,
        nextCheckAt: later(90),
      },
    });
    await recordEvent(tx, commandeId, 'INIT', { orderId });
    return { orderId, totalXaf: checkout.totalXaf };
  }
  async send(intent: { orderId: string; totalXaf: number }, payer: string) {
    const { provider, vault, channel, allowNew } = this.config;
    const { orderId } = intent;
    const attempt = await this.db.webPaymentAttempt.findUniqueOrThrow({
      where: { orderId },
      include: { checkout: true },
    });
    if (
      attempt.status !== 'INIT' ||
      attempt.environment !== channel ||
      attempt.payerHash !== vault.hash('payer', payer) ||
      attempt.checkout.totalXaf !== intent.totalXaf
    )
      return;
    let token: string;
    try {
      if (!allowNew(payer)) return;
      token = await provider.init();
    } catch {
      await this.db.webPaymentAttempt.updateMany({
        where: { orderId, status: 'INIT' },
        data: { status: 'FAILED', nextCheckAt: null },
      });
      return;
    }
    if (!allowNew(payer)) return;
    const claim = await this.db.webPaymentAttempt.updateMany({
      where: {
        orderId,
        status: 'INIT',
        checkout: { state: 'AWAITING', reservedUntil: { gt: new Date() } },
      },
      data: {
        status: 'SENDING',
        sealedToken: vault.seal(orderId, token),
        tokenHash: digest(token),
        sentAt: new Date(),
        nextCheckAt: later(35),
      },
    });
    if (!claim.count) return;
    let providerId: string | undefined;
    try {
      providerId = await provider.pay(token, orderId, intent.totalXaf, payer);
    } catch {
      // A timeout after dispatch may hide a completed payment. Only the status API may decide.
      await this.db.webPaymentAttempt.updateMany({
        where: { orderId, status: 'SENDING' },
        data: { nextCheckAt: later(2) },
      });
      return;
    }
    await this.db.webPaymentAttempt.updateMany({
      where: { orderId, status: 'SENDING' },
      data: { status: 'PENDING', providerId, nextCheckAt: later(3) },
    });
  }
  // Notifications only wake the worker. No payment fields from the callback are trusted.
  async wake(token: unknown) {
    if (typeof token !== 'string' || token.length < 8 || token.length > 160)
      return;
    await this.db.webPaymentAttempt.updateMany({
      where: {
        tokenHash: digest(token),
        environment: this.config.channel,
        status: 'PENDING',
        checks: 0,
      },
      data: { nextCheckAt: new Date() },
    });
  }
  async check(orderId: string) {
    const { provider, vault, channel } = this.config;
    const now = new Date();
    const claim = await this.db.webPaymentAttempt.updateMany({
      where: {
        orderId,
        status: { in: ['PENDING', 'SENDING', 'REVIEW'] },
        environment: channel,
        nextCheckAt: { lte: now },
      },
      data: { nextCheckAt: later(60), checks: { increment: 1 } },
    });
    if (!claim.count) return;
    const attempt = await this.db.webPaymentAttempt.findUniqueOrThrow({
      where: { orderId },
      include: { checkout: true },
    });
    const { commandeId, checks } = attempt;
    let outcome;
    try {
      const token = vault.open(orderId, attempt.sealedToken!);
      const data = await provider.status(token);
      outcome = verifiedResult(
        data,
        { ...attempt, totalXaf: attempt.checkout.totalXaf },
        token,
        provider.merchant,
        vault,
      );
    } catch {
      outcome = { status: 'PENDING' as const };
    }
    const result = outcome;
    await this.db.$transaction(async (tx) => {
      await lockCheckout(tx, commandeId);
      const current = await tx.webPaymentAttempt.findUniqueOrThrow({
        where: { orderId },
        include: { checkout: { include: { commande: true } } },
      });
      const { checkout } = current;
      if (
        current.checks !== checks ||
        !['SENDING', 'PENDING', 'REVIEW'].includes(current.status)
      )
        return;
      let status: string = result.status;
      if (
        checkout.state !== 'AWAITING' ||
        checkout.commande.statut !== 'EN_ATTENTE' ||
        Number(checkout.commande.montantTotal) !== checkout.totalXaf ||
        (checks >= 15 && status === 'PENDING')
      )
        status = 'REVIEW';
      const providerId = 'providerId' in result ? result.providerId : undefined;
      if (providerId) {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${'orange:' + providerId}))::text`;
        const existing = await tx.webPaymentAttempt.findUnique({
          where: { providerId },
        });
        if (existing && existing.orderId !== orderId) status = 'REVIEW';
      }
      const nextCheckAt =
        status === 'PENDING'
          ? later(Math.min(120, 3 * 2 ** Math.min(6, checks)))
          : null;
      await tx.webPaymentAttempt.update({
        where: { orderId },
        data: {
          status,
          nextCheckAt,
          ...(status !== 'REVIEW' && providerId ? { providerId } : {}),
        },
      });
      if (status === 'PENDING') return;
      await recordEvent(tx, commandeId, status, { orderId, checks });
      if (status === 'REVIEW') {
        await tx.webCheckout.update({
          where: { commandeId },
          data: { state: 'REVIEW' },
        });
      } else if (status === 'PAID') {
        await tx.webReceipt.create({ data: { commandeId, orderId } });
        await tx.webCheckout.update({
          where: { commandeId },
          data: { state: 'PAID' },
        });
        await tx.commande.update({
          where: { id: commandeId },
          data: {
            statut: 'CONFIRMEE',
            dateConfirmation: new Date(),
            version: { increment: 1 },
          },
        });
      }
    });
  }
  async tick() {
    const where = {
      environment: this.config.channel,
      nextCheckAt: { lte: new Date() },
    };
    // INIT never reached /pay. A stale process has to win the INIT->SENDING claim before sending.
    await this.db.webPaymentAttempt.updateMany({
      where: { ...where, status: 'INIT' },
      data: { status: 'FAILED', nextCheckAt: null },
    });
    const due = await this.db.webPaymentAttempt.findMany({
      where: { ...where, status: { in: ['PENDING', 'SENDING'] } },
      orderBy: { nextCheckAt: 'asc' },
      select: { orderId: true },
      take: 10,
    });
    const results = await Promise.allSettled(
      due.map((t) => this.check(t.orderId)),
    );
    if (results.some((x) => x.status === 'rejected'))
      throw new Error('Un contrôle de règlement doit être repris.');
  }
}

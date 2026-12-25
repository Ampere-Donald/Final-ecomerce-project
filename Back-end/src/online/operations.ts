import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DatabaseService } from '../database/database.service';
import { returnOrderStock } from '../commande/order-transitions';
import { lockCheckout, recordEvent } from './settlement';
import { PaymentVault } from './orange';
import { Settings, validateSettings } from './moto';

type Actor = { id: string; role: string };
const conflict = () =>
  new ConflictException('Action impossible pour cet état de commande.');
const manager = (actor: Actor) => ['ADMIN', 'SUPER_ADMIN'].includes(actor.role);
export function handoverVault() {
  return new PaymentVault(process.env.OM_VAULT_KEY ?? '');
}
export function handoverCode(commandeId: string, expires: Date) {
  const hex = handoverVault().hash(
    'handover',
    commandeId + '|' + expires.getTime(),
  );
  return String(parseInt(hex.slice(0, 12), 16) % 1000000).padStart(6, '0');
}
const label = (value: unknown, max = 120): value is string =>
  typeof value === 'string' && value.trim().length > 1 && value.length <= max;
export type Operation = {
  action: string;
  code?: string;
  courier?: string;
  reason?: string;
  reference?: string;
  feeXaf?: number;
};
@Injectable()
export class OnlineOperations {
  constructor(private db: DatabaseService) {}
  async list(actor: Actor, page: number, search: string) {
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 10000 ||
      typeof search !== 'string' ||
      search.length > 100
    )
      throw new BadRequestException();
    const finance = manager(actor);
    const where: Prisma.WebCheckoutWhereInput = search
      ? {
          OR: [
            { commande: { numeroSuivi: search } },
            ...(finance
              ? [{ attempts: { some: { providerId: search } } }]
              : []),
          ],
        }
      : {};
    const rows = await this.db.webCheckout.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { commandeId: 'desc' }],
      take: 51,
      skip: (page - 1) * 50,
      select: {
        commandeId: true,
        state: true,
        createdAt: true,
        itemsXaf: true,
        deliveryXaf: true,
        totalXaf: true,
        preparedAt: true,
        courier: true,
        handoverFailures: true,
        shipping: actor.role !== 'CAISSIER',
        commande: {
          select: {
            numeroSuivi: true,
            nomClient: true,
            modeReception: true,
            statut: true,
            telephone: actor.role !== 'CAISSIER',
            dateLivraison: true,
            lignes: { select: { nomProduit: true, quantite: true } },
          },
        },
        receipt: {
          select: {
            id: true,
            paidAt: true,
            feeXaf: finance,
            reconciledAt: finance,
            refundedAt: true,
            refundXaf: finance,
          },
        },
        attempts: {
          take: 1,
          orderBy: { createdAt: 'desc' },
          select: {
            environment: true,
            status: true,
            providerId: finance,
            payerSuffix: finance,
          },
        },
      },
    });
    return { hasMore: rows.length > 50, rows: rows.slice(0, 50) };
  }
  async tariff() {
    return this.db.motoTariff.findFirst({ orderBy: { revision: 'desc' } });
  }
  async publish(actor: Actor, revision: number, settings: Settings) {
    if (!manager(actor)) throw new ForbiddenException();
    validateSettings(settings);
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('newoteg:moto-settings'))::text`;
      const previous = await tx.motoTariff.findFirst({
        orderBy: { revision: 'desc' },
      });
      if ((previous?.revision ?? 0) !== revision) throw conflict();
      return tx.motoTariff.create({
        data: { revision: revision + 1, actorId: actor.id, settings },
      });
    });
  }
  async change(id: string, input: Operation, actor: Actor) {
    const action = input?.action;
    const isManager = manager(actor);
    if (
      !isManager &&
      !(actor.role === 'VENDEUR' && ['prepare', 'dispatch'].includes(action)) &&
      !(actor.role === 'CAISSIER' && action === 'handover')
    )
      throw new ForbiddenException();
    const result = await this.db.$transaction(async (tx) => {
      await lockCheckout(tx, id);
      const row = await tx.webCheckout.findUnique({
        where: { commandeId: id },
        include: { commande: true, receipt: true },
      });
      if (!row) throw new NotFoundException();
      const { commande, receipt } = row;
      const now = new Date();
      const paid =
        row.state === 'PAID' &&
        !!receipt &&
        !receipt.refundedAt &&
        Number(commande.montantTotal) === row.totalXaf;
      const where = { commandeId: id };
      const orderWhere = { id, version: commande.version };
      const audit = (info: Prisma.InputJsonObject = {}) =>
        recordEvent(tx, id, action, info, actor.id);
      if (action === 'reconcile') {
        if (
          !receipt ||
          receipt.reconciledAt ||
          !Number.isSafeInteger(input.feeXaf) ||
          input.feeXaf! < 0 ||
          input.feeXaf! > row.totalXaf
        )
          throw conflict();
        await tx.webReceipt.update({
          where,
          data: { reconciledAt: now, feeXaf: input.feeXaf },
        });
        await audit({ feeXaf: input.feeXaf! });
      } else if (action === 'requestRefund') {
        if (
          !paid ||
          !label(input.reason) ||
          !['CONFIRMEE', 'EN_LIVRAISON'].includes(commande.statut)
        )
          throw conflict();
        await tx.webCheckout.update({
          where,
          data: { state: 'REFUND_PENDING', handoverHash: null },
        });
        await audit({ reason: input.reason });
      } else if (action === 'confirmRefund') {
        if (
          row.state !== 'REFUND_PENDING' ||
          !receipt ||
          receipt.refundedAt ||
          !label(input.reference) ||
          !label(input.reason)
        )
          throw conflict();
        // Full refunds only. The operator attests that all goods are back in stock.
        await tx.webReceipt.update({
          where,
          data: {
            refundReference: input.reference.trim(),
            refundXaf: row.totalXaf,
            refundedAt: now,
          },
        });
        await tx.webCheckout.update({ where, data: { state: 'REFUNDED' } });
        await tx.commande.update({
          where: orderWhere,
          data: {
            statut: 'ANNULEE',
            dateAnnulation: now,
            version: { increment: 1 },
          },
        });
        await returnOrderStock(tx, id);
        await audit({ reason: input.reason, amount: row.totalXaf });
      } else if (action === 'prepare' || action === 'renewCode') {
        if (
          !paid ||
          !['CONFIRMEE', 'EN_LIVRAISON'].includes(commande.statut) ||
          (action === 'prepare'
            ? !!row.preparedAt
            : !row.preparedAt || !label(input.reason))
        )
          throw conflict();
        const expiry = new Date(now.getTime() + 86400000);
        const code = handoverCode(id, expiry);
        const handoverHash = handoverVault().hash('proof:' + id, code);
        await tx.webCheckout.update({
          where,
          data: {
            preparedAt: row.preparedAt ?? now,
            handoverHash,
            handoverExpiresAt: expiry,
            handoverFailures: 0,
          },
        });
        await audit(action === 'prepare' ? {} : { reason: input.reason! });
      } else if (action === 'dispatch') {
        if (
          !paid ||
          !row.preparedAt ||
          commande.modeReception !== 'LIVRAISON' ||
          commande.statut !== 'CONFIRMEE' ||
          !label(input.courier)
        )
          throw conflict();
        await tx.webCheckout.update({
          where,
          data: { courier: input.courier.trim() },
        });
        await tx.commande.update({
          where: orderWhere,
          data: { statut: 'EN_LIVRAISON', version: { increment: 1 } },
        });
        await audit();
      } else if (action === 'handover') {
        if (
          !paid ||
          !row.preparedAt ||
          !row.handoverHash ||
          !row.handoverExpiresAt ||
          row.handoverExpiresAt <= now ||
          row.handoverFailures >= 5 ||
          commande.statut !==
            (commande.modeReception === 'LIVRAISON'
              ? 'EN_LIVRAISON'
              : 'CONFIRMEE')
        )
          throw conflict();
        if (
          typeof input.code !== 'string' ||
          !/^\d{6}$/.test(input.code) ||
          row.handoverHash !== handoverVault().hash('proof:' + id, input.code)
        ) {
          await tx.webCheckout.update({
            where,
            data: { handoverFailures: { increment: 1 } },
          });
          await recordEvent(tx, id, 'BAD_HANDOVER_CODE', {}, actor.id);
          return false;
        }
        await tx.webCheckout.update({
          where,
          data: { handoverHash: null, handoverExpiresAt: null },
        });
        await tx.commande.update({
          where: orderWhere,
          data: {
            statut: 'LIVREE',
            dateLivraison: now,
            version: { increment: 1 },
          },
        });
        await audit();
      } else throw new BadRequestException();
      return true;
    });
    if (!result) throw new BadRequestException('Code de remise incorrect.');
    return { ok: true };
  }
}

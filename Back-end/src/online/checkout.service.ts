import { handoverCode } from './operations';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  Logger,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { DatabaseService } from '../database/database.service';
import { CommandeService } from '../commande/commande.service';
import { quoteCatalogue } from '../commande/catalogue-quote';
import { guestTokenHash } from '../commande/guest-access';
import { returnOrderStock } from '../commande/order-transitions';
import { Settings, priceShipping, validateSettings } from './moto';
import { Settlement, lockCheckout, recordEvent } from './settlement';
import { runtime } from './runtime';
import { AccessDto, DeliveryQuoteDto, PayDto, RetryDto } from './checkout.dto';
import { digest } from './orange';

const dateAfter = (seconds: number) => new Date(Date.now() + 1000 * seconds);
const changed = () =>
  new ConflictException('Vérifiez le nouveau total de votre panier.');
const missing = () => new NotFoundException('Commande indisponible.');
type Db = Prisma.TransactionClient;
type Line = { produitId: string; quantite: number };
async function parcel(db: Db, lines: Line[]) {
  const products = await db.produit.findMany({
    where: { id: { in: lines.map((l) => l.produitId) } },
    select: { id: true, poids: true, volume: true },
  });
  return lines.map((line) => {
    const product = products.find((p) => p.id === line.produitId);
    if (!product) throw changed();
    return {
      poids: product.poids,
      volume: product.volume,
      quantite: line.quantite,
    };
  });
}
const latest = (db: Db) =>
  db.motoTariff.findFirst({ orderBy: { revision: 'desc' } });
@Injectable()
export class CheckoutService {
  private readonly engine: Settlement | null;
  private running = false;
  private logger = new Logger('Orange');
  constructor(
    private db: DatabaseService,
    private orders: CommandeService,
  ) {
    const config = runtime();
    this.engine = config ? new Settlement(db, config) : null;
  }
  private payments() {
    if (!this.engine)
      throw new ServiceUnavailableException('Paiement en ligne indisponible.');
    return this.engine;
  }
  async options() {
    if (
      !this.engine ||
      process.env.OM_ACCEPT_NEW !== 'true' ||
      !process.env.OM_BENEFICIARY?.trim()
    )
      return { enabled: false };
    const settings =
      process.env.OM_DELIVERY === 'true'
        ? ((await latest(this.db))?.settings as Settings | undefined)
        : undefined;
    if (settings) validateSettings(settings);
    return {
      enabled: true,
      environment: this.engine.config.channel,
      beneficiary: process.env.OM_BENEFICIARY,
      deliveryToAddress: !!settings && !!process.env.GRAPHHOPPER_KEY,
      zones:
        settings?.zones
          .filter((z) => z.active)
          .map((z) => ({
            id: z.id,
            label: z.label,
            stops: z.stops.map((s) => ({
              id: s.id,
              label: s.label,
              priceXaf: s.priceXaf,
            })),
          })) ?? [],
    };
  }
  async quote(dto: DeliveryQuoteDto, clientId?: string) {
    const { vault, channel } = this.payments().config;
    if (process.env.OM_ACCEPT_NEW !== 'true')
      throw new ServiceUnavailableException();
    const basket = await quoteCatalogue(this.db, dto.lignes);
    const isPickup = dto.destination.kind === 'PICKUP';
    const tariff =
      !isPickup && process.env.OM_DELIVERY === 'true'
        ? await latest(this.db)
        : null;
    if (!isPickup && !tariff) throw changed();
    const items = tariff ? await parcel(this.db, dto.lignes) : [];
    const shipping = tariff
      ? await priceShipping(tariff.settings as Settings, dto.destination, items)
      : { kind: 'PICKUP', label: 'Akwa • Camp Yabassi', priceXaf: 0 };
    const totalXaf = basket.montantArticles + shipping.priceXaf;
    if (
      !Number.isSafeInteger(totalXaf) ||
      totalXaf <= 0 ||
      totalXaf > 2147483647
    )
      throw changed();
    const expires = dateAfter(300).getTime();
    const data = {
      basket,
      shipping,
      totalXaf,
      expires,
      revision: tariff?.revision ?? 0,
      parcel: digest(JSON.stringify(items)),
      channel,
      beneficiary: process.env.OM_BENEFICIARY,
      clientId: clientId ?? null,
    };
    const encoded = Buffer.from(JSON.stringify(data)).toString('base64url');
    return {
      ...basket,
      fraisLivraison: shipping.priceXaf,
      shipping,
      totalXaf,
      expires,
      quoteToken: encoded + '.' + vault.hash('quote', encoded),
    };
  }
  async start(dto: PayDto, clientId?: string) {
    const engine = this.payments();
    const { vault, channel } = engine.config;
    const [encoded, mac, extra] = dto.quoteToken.split('.');
    if (!encoded || extra !== undefined || vault.hash('quote', encoded) !== mac)
      throw changed();
    const q = JSON.parse(Buffer.from(encoded, 'base64url').toString()) as {
      basket: Awaited<ReturnType<typeof quoteCatalogue>>;
      shipping: { kind: string; label: string; priceXaf: number };
      revision: number;
      parcel: string;
      totalXaf: number;
      expires: number;
      clientId: string | null;
      channel: string;
      beneficiary: string;
    };
    if (
      q.totalXaf !== dto.totalXaf ||
      q.channel !== channel ||
      q.clientId !== (clientId ?? null) ||
      q.beneficiary !== process.env.OM_BENEFICIARY
    )
      throw changed();
    const actionHash = guestTokenHash(dto.actionKey);
    if (
      !actionHash ||
      (!clientId &&
        (!dto.guestAccessKey || dto.actionKey === dto.guestAccessKey))
    )
      throw new BadRequestException('Accès privé requis.');
    const binding = vault.hash(
      'order',
      JSON.stringify([mac, actionHash, dto.payer]),
    );
    let intent: Awaited<ReturnType<Settlement['reserve']>> = null;
    await this.orders.create(
      {
        requestId: dto.requestId,
        nomClient: dto.name,
        telephone: dto.phone,
        clientId,
        ...(!clientId
          ? { guestEmail: dto.email, guestAccessKey: dto.guestAccessKey }
          : {}),
        modeReception:
          q.shipping.kind === 'PICKUP' ? 'RETRAIT_MAGASIN' : 'LIVRAISON',
        adresseLivraison: q.shipping.label,
        montantTotal: q.basket.montantArticles,
        lignes: q.basket.lignes,
      },
      {
        binding,
        deliveryXaf: q.shipping.priceXaf,
        attach: async (tx, commandeId) => {
          if (q.expires <= Date.now()) throw changed();
          if (q.shipping.kind !== 'PICKUP') {
            if (
              process.env.OM_DELIVERY !== 'true' ||
              (await latest(tx))?.revision !== q.revision ||
              digest(JSON.stringify(await parcel(tx, q.basket.lignes))) !==
                q.parcel
            )
              throw changed();
          }
          if (
            channel === 'production' &&
            process.env.OM_PUBLIC !== 'true' &&
            q.totalXaf !== Number(process.env.OM_PILOT_AMOUNT)
          )
            throw changed();
          await tx.webCheckout.create({
            data: {
              commandeId,
              requestId: dto.requestId,
              actionHash,
              actionExpiresAt: dateAfter(1800),
              itemsXaf: q.basket.montantArticles,
              deliveryXaf: q.shipping.priceXaf,
              totalXaf: q.totalXaf,
              shipping: { ...q.shipping, revision: q.revision },
              reservedUntil: dateAfter(900),
            },
          });
          intent = await engine.reserve(
            tx,
            commandeId,
            dto.requestId,
            dto.payer,
          );
        },
      },
    );
    if (intent) await engine.send(intent, dto.payer);
    return this.status(dto, clientId);
  }
  private async access(
    db: Db,
    dto: AccessDto,
    clientId?: string,
    paymentAction = false,
  ) {
    const row = await db.webCheckout.findUnique({
      where: { requestId: dto.requestId },
      include: {
        commande: {
          select: {
            numeroSuivi: true,
            clientId: true,
            statut: true,
            guestAccess: { select: { expiresAt: true, revokedAt: true } },
          },
        },
        receipt: true,
        attempts: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { status: true, payerSuffix: true, environment: true },
        },
      },
    });
    if (!row) throw missing();
    if (
      row.commande.clientId
        ? row.commande.clientId !== clientId
        : !dto.actionKey ||
          guestTokenHash(dto.actionKey) !== row.actionHash ||
          !row.commande.guestAccess ||
          row.commande.guestAccess.revokedAt ||
          row.commande.guestAccess.expiresAt <= new Date() ||
          (paymentAction && row.actionExpiresAt <= new Date())
    )
      throw missing();
    return row;
  }
  async status(dto: AccessDto, clientId?: string) {
    const row = await this.access(this.db, dto, clientId);
    return {
      handoverCode:
        row.state === 'PAID' &&
        row.handoverHash &&
        row.handoverExpiresAt &&
        row.handoverExpiresAt > new Date() &&
        row.handoverFailures < 5
          ? handoverCode(row.commandeId, row.handoverExpiresAt)
          : null,
      reference: row.commande.numeroSuivi,
      commandeId: row.commandeId,
      fulfilment: row.commande.statut,
      preparedAt: row.preparedAt,
      state: row.state,
      attempt: row.attempts[0],
      reservedUntil: row.reservedUntil,
      itemsXaf: row.itemsXaf,
      deliveryXaf: row.deliveryXaf,
      totalXaf: row.totalXaf,
      receipt: row.receipt
        ? {
            id: row.receipt.id,
            paidAt: row.receipt.paidAt,
            refundedAt: row.receipt.refundedAt,
          }
        : null,
    };
  }
  async retry(dto: RetryDto, clientId?: string) {
    const engine = this.payments();
    const intent = await this.db.$transaction(async (tx) => {
      const row = await this.access(tx, dto, clientId, true);
      if (row.attempts[0]?.environment !== engine.config.channel)
        throw changed();
      if (
        engine.config.channel === 'production' &&
        process.env.OM_PUBLIC !== 'true' &&
        row.totalXaf !== Number(process.env.OM_PILOT_AMOUNT)
      )
        throw changed();
      return engine.reserve(tx, row.commandeId, dto.attemptId, dto.payer);
    });
    if (intent) await engine.send(intent, dto.payer);
    return this.status(dto, clientId);
  }
  async wake(token: unknown) {
    await this.payments().wake(token);
  }
  async expire(id: string) {
    return this.db.$transaction(async (tx) => {
      await lockCheckout(tx, id);
      const pending = await tx.webCheckout.findFirst({
        where: {
          commandeId: id,
          state: 'AWAITING',
          reservedUntil: { lte: new Date() },
          receipt: null,
          attempts: {
            none: { status: { notIn: ['FAILED', 'CANCELLED', 'EXPIRED'] } },
          },
        },
      });
      if (!pending) return;
      const changed = await tx.commande.updateMany({
        where: { id, statut: 'EN_ATTENTE' },
        data: {
          statut: 'ANNULEE',
          dateAnnulation: new Date(),
          version: { increment: 1 },
        },
      });
      if (!changed.count) return;
      await tx.webCheckout.update({
        where: { commandeId: id },
        data: { state: 'CANCELLED' },
      });
      await returnOrderStock(tx, id);
      await recordEvent(tx, id, 'RESERVATION_RELEASED', {});
    });
  }
  @Interval(3000)
  async tick() {
    if (!this.engine || this.running) return;
    this.running = true;
    try {
      await this.engine.tick();
      const due = await this.db.webCheckout.findMany({
        where: {
          state: 'AWAITING',
          reservedUntil: { lte: new Date() },
          attempts: {
            none: { status: { notIn: ['FAILED', 'CANCELLED', 'EXPIRED'] } },
          },
        },
        select: { commandeId: true },
        take: 20,
      });
      for (const row of due) await this.expire(row.commandeId);
    } catch {
      this.logger.error(
        'Contrôle des paiements interrompu. Reprise automatique au prochain passage.',
      );
    } finally {
      this.running = false;
    }
  }
}

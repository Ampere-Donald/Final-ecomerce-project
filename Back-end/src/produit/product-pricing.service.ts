import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AdminRole, Prisma } from '@prisma/client';
import { DatabaseService } from '../database/database.service';
import {
  CompleteProductPricingDto,
  MissingPricingQueryDto,
} from './dto/complete-product-pricing.dto';

export const PRICING_STAFF_ROLES: AdminRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'MANAGER',
  'VENDEUR',
  'CAISSIER',
];
export const INITIAL_PRICE_ACTION = 'INITIAL_PRODUCT_PRICE_SET';
const RECENT_PURCHASE_DAYS = 30;
const canReadPurchaseCost = (role?: string) => role === 'ADMIN' || role === 'SUPER_ADMIN';
const missingPrice: Prisma.ProduitWhereInput = {
  OR: [{ prixDetail: null }, { prixDetail: { lte: 0 } }],
};
const productSelect = {
  id: true,
  version: true,
  nomProduit: true,
  marque: true,
  code: true,
  codeFamille: true,
  imageUrl: true,
  prixDetail: true,
  prixDemiGros: true,
  prixGros: true,
  quantiteStock: true,
  estActif: true,
  categorie: { select: { id: true, nom: true } },
} satisfies Prisma.ProduitSelect;

@Injectable()
export class ProductPricingService {
  constructor(private readonly db: DatabaseService) {}

  async list(query: MissingPricingQueryDto, role?: string) {
    const canSeePurchaseCost = canReadPurchaseCost(role);
    const lot = query.achatId ? await this.readPricingLot(query.achatId, role) : undefined;
    const scope = lot ? { id: { in: [...lot.items.keys()] } } : {};
    const catalogueScope = lot && query.missingOnly !== 'true'
      ? scope
      : { ...scope, ...missingPrice };
    const now = new Date();
    const recentSince = new Date(now.getTime() - RECENT_PURCHASE_DAYS * 86_400_000);
    const search = query.search?.trim();
    const where: Prisma.ProduitWhereInput = {
      AND: [catalogueScope],
      ...(query.visibility ? { estActif: query.visibility === 'active' } : {}),
      ...(query.categoryId ? { categorieId: query.categoryId } : {}),
      ...(query.inStock === 'true' ? { quantiteStock: { gt: 0 } } : {}),
      ...(query.recentPurchases === 'true'
        ? { dernierAchatAt: { gte: recentSince, lte: now } }
        : {}),
    };
    if (search)
      (where.AND as Prisma.ProduitWhereInput[]).push({
        OR: ['nomProduit', 'marque', 'code', 'codeFamille'].map((key) => ({
          [key]: { contains: search, mode: 'insensitive' },
        })),
      });
    const scopeSummary = lot ? scope : { estActif: true };
    const page = query.page || 1,
      limit = query.limit || 24;
    const [
      data,
      total,
      totalCount,
      missingCount,
      grouped,
      categories,
      activity,
    ] = await Promise.all([
      this.db.produit.findMany({
        where,
        select: {
          ...productSelect,
          dernierCoutAchatFcfa: canSeePurchaseCost,
          prixWeb: Boolean(lot),
          desactiveLe: Boolean(lot),
        },
        orderBy: [
          ...(query.recentPurchases === 'true' ? [{ dernierAchatAt: 'desc' as const }] : []),
          { estActif: 'desc' },
          { quantiteStock: 'desc' },
          { nomProduit: 'asc' },
          { id: 'asc' },
        ],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.db.produit.count({ where }),
      this.db.produit.count({ where: scopeSummary }),
      this.db.produit.count({ where: { AND: [missingPrice, scopeSummary] } }),
      this.db.produit.groupBy({
        by: ['categorieId'],
        where: catalogueScope,
        _count: { _all: true },
      }),
      this.db.categorie.findMany({
        where: { produits: { some: catalogueScope } },
        select: { id: true, nom: true },
        orderBy: { nom: 'asc' },
      }),
      this.db.activityLog.findMany({
        where: { action: INITIAL_PRICE_ACTION },
        take: 6,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          details: true,
          createdAt: true,
          adminUser: { select: { nom: true } },
        },
      }),
    ]);
    const counts = new Map(
      grouped.map((row) => [row.categorieId, row._count._all]),
    );
    return {
      data: lot ? data.map((product) => ({
        ...product,
        coutAchatLotFcfa: lot.items.get(product.id)?.cost ?? null,
        quantiteLot: lot.items.get(product.id)?.quantity ?? null,
      })) : data,
      ...(lot ? { lot: lot.details } : {}),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      summary: {
        totalCount,
        missingCount,
        pricedCount: totalCount - missingCount,
      },
      categories: categories.map((category) => ({
        ...category,
        count: counts.get(category.id) || 0,
      })),
      recentActivity: activity.map((row) => ({
        id: row.id,
        createdAt: row.createdAt,
        author: row.adminUser.nom,
        ...(row.details as Prisma.JsonObject),
      })),
    };
  }

  async purchaseCosts(ids: string[], role?: string) {
    if (!canReadPurchaseCost(role)) throw new ForbiddenException('Les coûts d’achat sont réservés aux administrateurs.');
    return this.db.produit.findMany({
      where: { id: { in: ids } },
      select: { id: true, dernierCoutAchatFcfa: true },
    });
  }

  private async readPricingLot(achatId: string, role?: string) {
    if (!canReadPurchaseCost(role)) throw new ForbiddenException('La tarification par lot est réservée aux administrateurs.');
    const achat = await this.db.achat.findFirst({
      where: { id: achatId, statutAchat: 'VALIDE' },
      select: {
        id: true,
        dateAchat: true,
        fournisseur: { select: { nomEntreprise: true } },
        lignesAchat: {
          select: { produitId: true, quantite: true, sousTotalFcfa: true, sousTotal: true, prixUnitaireFcfa: true, prixUnitaire: true },
        },
      },
    });
    if (!achat) throw new NotFoundException('Ce lot d’achat validé est introuvable.');

    const totals = new Map<string, { quantity: number; total: Prisma.Decimal }>();
    for (const line of achat.lignesAchat) {
      if (line.quantite <= 0) continue;
      const previous = totals.get(line.produitId) ?? { quantity: 0, total: new Prisma.Decimal(0) };
      // Older receipts may only have the historical FCFA columns populated.
      const total = [line.sousTotalFcfa, line.sousTotal].find((value) => value.gt(0))
        ?? ([line.prixUnitaireFcfa, line.prixUnitaire].find((value) => value.gt(0)) ?? new Prisma.Decimal(0)).mul(line.quantite);
      totals.set(line.produitId, { quantity: previous.quantity + line.quantite, total: previous.total.add(total) });
    }
    return {
      details: { id: achat.id, dateAchat: achat.dateAchat, fournisseur: achat.fournisseur.nomEntreprise },
      items: new Map([...totals].map(([id, { quantity, total }]) => [
        id, { quantity, cost: total.div(quantity).toNumber() },
      ])),
    };
  }

  async complete(
    id: string,
    input: CompleteProductPricingDto,
    actor: { id: string; nom: string; role: string },
  ) {
    if (!PRICING_STAFF_ROLES.some((role) => role === actor.role))
      throw new ForbiddenException(
        'Accès réservé au personnel de la boutique.',
      );
    if (!Number.isSafeInteger(input.prixDetail) || input.prixDetail <= 0)
      throw new BadRequestException(
        'Le prix détail est obligatoire et doit être positif.',
      );
    for (const value of [
      input.prixDetail,
      input.prixDemiGros,
      input.prixGros,
    ].filter((value) => value !== undefined)) {
      if (!Number.isSafeInteger(value) || value! <= 0 || value! > 1_000_000_000)
        throw new BadRequestException(
          'Saisissez un prix positif en FCFA, sans décimales.',
        );
    }
    return this.db.$transaction(async (tx) => {
      const product = await tx.produit.findUnique({
        where: { id },
        select: { ...productSelect, estActif: true },
      });
      if (!product) throw new NotFoundException('Cet article est introuvable.');
      if ((product.prixDetail ?? 0) > 0)
        throw new ConflictException(
          'Un prix a déjà été renseigné pour cet article. Il a été retiré de la liste ; aucun prix n’a été écrasé.',
        );
      if (product.version !== input.version)
        throw new ConflictException(
          'La fiche a été modifiée par un autre membre. Actualisez la liste avant de réessayer.',
        );
      const data: Prisma.ProduitUpdateManyMutationInput = {
        prixDetail: input.prixDetail,
        version: { increment: 1 },
      };
      for (const field of ['prixDemiGros', 'prixGros'] as const) {
        if (input[field] === undefined) continue;
        if ((product[field] ?? 0) > 0 && product[field] !== input[field])
          throw new ConflictException(
            'Un tarif dégressif existe déjà. Les tarifs existants sont conservés.',
          );
        if ((product[field] ?? 0) <= 0) data[field] = input[field];
      }
      const demi =
          input.prixDemiGros ??
          ((product.prixDemiGros ?? 0) > 0 ? product.prixDemiGros : null),
        gros =
          input.prixGros ??
          ((product.prixGros ?? 0) > 0 ? product.prixGros : null);
      if (
        (demi && demi > input.prixDetail) ||
        (gros && gros > (demi && demi > 0 ? demi : input.prixDetail))
      ) {
        throw new BadRequestException(
          'Le demi-gros doit être inférieur ou égal au détail, et le gros inférieur ou égal au demi-gros (ou au détail).',
        );
      }
      // The predicate is checked again by PostgreSQL after a concurrent writer finishes.
      const updated = await tx.produit.updateMany({
        where: { id, version: input.version, AND: [missingPrice] },
        data,
      });
      if (updated.count !== 1)
        throw new ConflictException(
          'Cet article vient d’être modifié. Actualisez la liste ; aucun prix n’a été écrasé.',
        );
      await tx.activityLog.create({
        data: {
          adminUserId: actor.id,
          action: INITIAL_PRICE_ACTION,
          details: {
            productId: id,
            productName: product.nomProduit,
            code: product.code,
            prixDetail: input.prixDetail,
            prixDemiGros: demi ?? null,
            prixGros: gros ?? null,
            previousPrixDetail: product.prixDetail,
            actorRole: actor.role,
            wasActive: product.estActif,
          },
        },
      });
      return {
        id,
        nomProduit: product.nomProduit,
        prixDetail: input.prixDetail,
        version: input.version + 1,
        author: actor.nom,
        estActif: product.estActif,
      };
    });
  }
}

import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { cataloguePriceSql } from '../pricing/catalogue-price.sql';
import { webListingSql } from '../pricing/web-listing';
import { withWebOfferReferences } from '../pricing/web-offer-reference';
import { documentedSearchMatch } from './documented-search';
import { technicalAttributesSelection } from '../equivalence/technical-context';
import {
  componentReferencePattern,
  normalizeSalesSearch,
  normalizedSearchSql,
  SearchColumn,
} from './search-normalization';

export interface PublicCatalogueParams {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  sousCategorieId?: string;
  codeFamille?: string;
  code?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  sort?: string;
}

const contains = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

export async function publicCatalogue(
  db: any,
  params: PublicCatalogueParams,
  now: Date,
  candidateIds?: string[],
  includeTechnicalSources = false,
) {
  const page = Number.isFinite(params.page)
    ? Math.max(1, Math.floor(params.page!))
    : 1;
  const limit = Number.isFinite(params.limit)
    ? Math.min(500, Math.max(1, Math.floor(params.limit!)))
    : 50;
  if (!Number.isSafeInteger((page - 1) * limit))
    throw new BadRequestException('Page hors limites.');
  for (const price of [params.minPrice, params.maxPrice]) {
    if (price !== undefined && (!Number.isFinite(price) || price < 0))
      throw new BadRequestException(
        'Les bornes de prix doivent être positives ou nulles.',
      );
  }
  if (
    params.minPrice !== undefined &&
    params.maxPrice !== undefined &&
    params.minPrice > params.maxPrice
  )
    throw new BadRequestException('Le prix minimum dépasse le prix maximum.');

  const conditions: Prisma.Sql[] = [webListingSql];
  if (params.categoryId)
    conditions.push(Prisma.sql`p.id_categorie = ${params.categoryId}`);
  if (params.sousCategorieId)
    conditions.push(Prisma.sql`p.sous_categorie_id = ${params.sousCategorieId}`);
  for (const [field, value] of [
    [Prisma.sql`p.code_famille`, params.codeFamille],
    [Prisma.sql`p.code`, params.code],
  ] as Array<[Prisma.Sql, string | undefined]>)
    if (value) conditions.push(Prisma.sql`${field} ILIKE ${contains(value)}`);
  const search = String(params.search || '').trim().slice(0, 120);
  const referencePattern = componentReferencePattern(search);
  const referenceMatch = referencePattern
    ? Prisma.sql`(btrim(p.nom_produit) ~* ${referencePattern} OR btrim(p.code) ~* ${referencePattern})`
    : Prisma.sql`FALSE`;
  if (candidateIds !== undefined) {
    conditions.push(
      candidateIds.length
        ? Prisma.sql`p.id IN (${Prisma.join(candidateIds)})`
        : Prisma.sql`FALSE`,
    );
  } else {
    if (search) {
      const normalized = normalizeSalesSearch(search);
      if (!normalized) conditions.push(Prisma.sql`FALSE`);
      else {
        const pattern = contains(normalized);
        const fields: SearchColumn[] = [
          'p.nom_produit',
          'p.designation_en',
          'p.marque',
          'p.code_famille',
          'p.code',
          'p.description',
          'c.nom',
        ];
        conditions.push(
          Prisma.sql`(${Prisma.join(
            fields.map(
              (field) =>
                Prisma.sql`${Prisma.raw(normalizedSearchSql(field))} LIKE ${pattern}`,
            ),
            ' OR ',
          )} OR ${referenceMatch} OR ${documentedSearchMatch(normalized, undefined, referencePattern)})`,
        );
      }
    }
  }
  const filters: Prisma.Sql[] = [Prisma.sql`TRUE`];
  if (params.minPrice !== undefined)
    filters.push(Prisma.sql`e.price >= ${params.minPrice}`);
  if (params.maxPrice !== undefined)
    filters.push(Prisma.sql`e.price <= ${params.maxPrice}`);
  if (process.env.WEB_SELLABLE_ONLY === 'true') {
    filters.push(Prisma.sql`e.available > 0 AND e.price > 0`);
  } else if (params.inStock) {
    filters.push(Prisma.sql`e.available > 0`);
  }
  const orders = new Map<string, Prisma.Sql>([
    ['price_asc', Prisma.sql`e.price ASC NULLS LAST, e.id ASC`],
    ['price_desc', Prisma.sql`e.price DESC NULLS LAST, e.id ASC`],
    ['name_asc', Prisma.sql`e.name ASC, e.id ASC`],
    ['name_desc', Prisma.sql`e.name DESC, e.id ASC`],
  ]);
  const normalizedQuery = normalizeSalesSearch(search);
  const searchRank = normalizedQuery
    ? Prisma.sql`CASE
    WHEN ${Prisma.raw(normalizedSearchSql('p.code'))} = ${normalizedQuery} THEN 0
    WHEN ${documentedSearchMatch(normalizedQuery, 'REFERENCE_FABRICANT', referencePattern)} THEN 1
    WHEN ${Prisma.raw(normalizedSearchSql('p.nom_produit'))} = ${normalizedQuery} OR ${referenceMatch} THEN 2
    WHEN ${documentedSearchMatch(normalizedQuery, 'ALIAS_RECHERCHE', referencePattern)} THEN 3
    ELSE 4 END`
    : Prisma.sql`4`;
  const relevance = candidateIds?.length
    ? Prisma.sql`array_position(ARRAY[${Prisma.join(candidateIds)}]::text[], e.id) ASC, e.id ASC`
    : Prisma.sql`e.search_rank ASC, e.added DESC, e.id ASC`;
  const order = orders.get(params.sort || '') || relevance;

  return await db.$transaction(
    async (tx: any) => {
      const [selection] = await tx.$queryRaw(Prisma.sql`
      WITH reserved AS (
        SELECT l.produit_id, sum(l.quantite) AS quantity
        FROM ligne_ticket l JOIN ticket_vente t ON t.id = l.ticket_id
        WHERE t.statut = 'EN_ATTENTE' AND t.expires_at > ${now}
        GROUP BY l.produit_id
      ), priced AS (
        SELECT p.id, p.nom_produit AS name, p.date_ajout AS added,
          ${searchRank} AS search_rank,
          ${cataloguePriceSql(now)} AS price,
          greatest(0, p.quantite_stock - coalesce(r.quantity, 0)) AS available
        FROM produit p JOIN categorie c ON c.id = p.id_categorie
        LEFT JOIN reserved r ON r.produit_id = p.id
        WHERE ${Prisma.join(conditions, ' AND ')}
      ), eligible AS (
        SELECT * FROM priced e WHERE ${Prisma.join(filters, ' AND ')}
      ), page AS (
        SELECT e.id, e.available, row_number() OVER (ORDER BY ${order}) AS position
        FROM eligible e ORDER BY ${order}
        LIMIT ${limit} OFFSET ${(page - 1) * limit}
      )
      SELECT (SELECT count(*) FROM eligible) AS total,
        coalesce((SELECT jsonb_agg(page ORDER BY position) FROM page), '[]'::jsonb) AS rows
    `);
      const ids = selection.rows.map((row: any) => row.id);
      const products = ids.length
        ? await tx.produit.findMany({
            where: { id: { in: ids } },
            include: {
              categorie: true,
              sousCategorie: true,
              attributs: includeTechnicalSources
                ? technicalAttributesSelection
                : true,
            },
          })
        : [];
      const byId = new Map(
        (await withWebOfferReferences(tx, products, now)).map((product: any) => [product.id, product]),
      );
      const total = Number(selection.total);
      return {
        data: selection.rows.map((row: any) => ({
          ...(byId.get(row.id) as any),
          quantiteDisponibleVente: Number(row.available),
        })),
        meta: { total, page, limit, lastPage: Math.ceil(total / limit) },
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
}

export async function publicPriceMetadata(db: any, now: Date) {
  const [row] = await db.$queryRaw(Prisma.sql`
    SELECT min(price) AS "minPrice", max(price) AS "maxPrice"
    FROM (SELECT ${cataloguePriceSql(now)} AS price FROM produit p WHERE ${webListingSql}) priced
  `);
  return { minPrice: row.minPrice ?? 0, maxPrice: row.maxPrice ?? 1000000 };
}

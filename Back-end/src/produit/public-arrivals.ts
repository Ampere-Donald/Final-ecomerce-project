import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { cataloguePriceSql } from '../pricing/catalogue-price.sql';
import { webListingSql } from '../pricing/web-listing';

const types = ['nouveautes', 'reapprovisionnements'] as const;

interface ArrivalsQuery {
  page?: string;
  limit?: string;
  category?: string;
  family?: string;
  type?: string;
}

function positiveInteger(value: string | undefined, fallback: number, maximum: number) {
  if (value === undefined) return fallback;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > maximum)
    throw new BadRequestException('Pagination des arrivages invalide.');
  return number;
}

export async function publicArrivals(db: any, query: ArrivalsQuery = {}, now = new Date()) {
  for (const key of ['page', 'limit', 'category', 'family', 'type'] as const)
    if (query[key] !== undefined && typeof query[key] !== 'string')
      throw new BadRequestException('Filtre des arrivages invalide.');
  const page = positiveInteger(query.page, 1, 10000);
  const limit = positiveInteger(query.limit, 24, 48);
  const category = query.category?.trim();
  const family = category ? null : query.family?.trim().slice(0, 100) || null;
  if (category && !/^[a-zA-Z0-9_-]{1,80}$/.test(category))
    throw new BadRequestException('Famille des arrivages invalide.');
  if (query.type && !types.some(type => type === query.type))
    throw new BadRequestException('Type d’arrivage invalide.');

  const since = new Date(now.getTime() - 30 * 86_400_000);
  return db.$transaction(async (tx: any) => {
    const [result] = await tx.$queryRaw(Prisma.sql`
      WITH recent AS (
        SELECT l.id_produit, max(a.validated_at) AS arrival
        FROM ligne_achat l JOIN achat a ON a.id = l.id_achat
        WHERE l.quantite > 0 AND a.statut_achat = 'VALIDE'
          AND a.validated_at BETWEEN ${since} AND ${now}
        GROUP BY l.id_produit
      ), history AS (
        SELECT l.id_produit, min(a.validated_at) AS first_arrival
        FROM recent r JOIN ligne_achat l USING (id_produit)
        JOIN achat a ON a.id = l.id_achat
        WHERE l.quantite > 0 AND a.statut_achat = 'VALIDE' AND a.validated_at <= ${now}
        GROUP BY l.id_produit
      ), reserved AS (
        SELECT l.produit_id, sum(l.quantite) AS quantity
        FROM ligne_ticket l JOIN ticket_vente t ON t.id = l.ticket_id
        JOIN recent r ON r.id_produit = l.produit_id
        WHERE t.statut = 'EN_ATTENTE' AND t.expires_at > ${now}
        GROUP BY l.produit_id
      ), eligible AS (
        SELECT p.id, r.arrival, extract(epoch from r.arrival) * 1000 AS arrival_ms, p.id_categorie AS category, c.nom AS category_name,
          p.quantite_stock - coalesce(reserved.quantity, 0) AS available,
          CASE WHEN h.first_arrival >= ${since}
            AND p.date_ajout >= h.first_arrival - interval '1 day'
            THEN 'nouveautes' ELSE 'reapprovisionnements' END AS type
        FROM recent r JOIN produit p ON p.id = r.id_produit
        JOIN categorie c ON c.id = p.id_categorie
        JOIN history h ON h.id_produit = p.id
        LEFT JOIN reserved ON reserved.produit_id = p.id
        WHERE ${webListingSql} AND p.quantite_stock > coalesce(reserved.quantity, 0)
          AND ${cataloguePriceSql(now)} > 0
      ), filtered AS (
        SELECT * FROM eligible e
        WHERE (${category || null}::text IS NULL OR e.category = ${category || null})
          AND (${family}::text IS NULL OR e.category_name = ${family})
          AND (${query.type || null}::text IS NULL OR e.type = ${query.type || null})
      ), selected AS (
        SELECT * FROM filtered ORDER BY arrival DESC, id ASC
        LIMIT ${limit} OFFSET ${(page - 1) * limit}
      ), categories AS (
        SELECT category AS id, category_name AS name, count(*)::int AS total
        FROM eligible GROUP BY category, category_name
      )
      SELECT
        (SELECT count(*) FROM filtered) AS total,
        coalesce((SELECT jsonb_agg(selected ORDER BY arrival DESC, id ASC) FROM selected), '[]'::jsonb) AS rows,
        coalesce((SELECT jsonb_agg(categories ORDER BY name, id) FROM categories), '[]'::jsonb) AS categories,
        (SELECT jsonb_build_object(
          'nouveautes', count(*) FILTER (WHERE type = 'nouveautes'),
          'reapprovisionnements', count(*) FILTER (WHERE type = 'reapprovisionnements')
         ) FROM eligible
           WHERE (${category || null}::text IS NULL OR eligible.category = ${category || null})
             AND (${family}::text IS NULL OR eligible.category_name = ${family})) AS counts
    `);
    const ids: string[] = result.rows.map((row: any) => row.id);
    const products = ids.length
      ? await tx.produit.findMany({ where: { id: { in: ids } }, include: { categorie: true, sousCategorie: true } })
      : [];
    const byId = new Map<string, any>(products.map((product: any) => [product.id, product]));
    const total = Number(result.total);
    return {
      data: result.rows.map((r: any) => ({
        ...byId.get(r.id), quantiteDisponibleVente: Number(r.available),
        arrivageAt: new Date(Number(r.arrival_ms)).toISOString(), typeArrivage: r.type,
      })),
      meta: { total, page, limit, lastPage: Math.max(1, Math.ceil(total / limit)) },
      categories: result.categories,
      counts: result.counts,
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

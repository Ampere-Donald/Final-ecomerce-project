import { Prisma } from '@prisma/client';
import { cataloguePricing } from './catalogue-price';

export async function withWebOfferReferences<T extends { id: string }>(db: any, products: T[], now: Date): Promise<T[]> {
  const offers = new Map(products.flatMap(product => {
    const { offre } = cataloguePricing(product, now);
    return offre ? [[product.id, offre.prixCatalogue] as const] : [];
  }));
  if (!offers.size) return products;

  const firstDay = new Date(now.getTime() - 30 * 86_400_000);
  const candidates = [...offers].map(([id, price]) => Prisma.sql`(${id}::text, ${price}::numeric)`);
  const history = await db.$queryRaw(Prisma.sql`
    SELECT DISTINCT ON (l.id_produit)
      l.id_produit AS id, c.date_commande AS at
    FROM ligne_commande l JOIN commande c ON c.id = l.id_commande
    JOIN (VALUES ${Prisma.join(candidates)}) AS wanted(id, price)
      ON wanted.id = l.id_produit AND wanted.price = l.prix_unitaire
    WHERE c.statut = 'LIVREE'
      AND c.date_commande BETWEEN ${firstDay} AND ${now}
      AND EXISTS (SELECT 1 FROM commande_request req WHERE req.commande_id = c.id)
      AND NOT EXISTS (SELECT 1 FROM demande_devis devis WHERE devis.commande_id = c.id)
    ORDER BY l.id_produit, c.date_commande DESC, c.id DESC, l.id DESC
  `) as Array<{ id: string; at: Date }>;
  const references = new Map(history.map(row => [row.id, row.at]));
  return products.map(product => references.has(product.id)
    ? { ...product, webOfferReferenceAt: references.get(product.id) }
    : product);
}

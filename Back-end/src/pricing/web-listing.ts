import { Prisma } from '@prisma/client';

type WebProduct = { estActif?: boolean; desactiveLe?: Date | string | null; prixWeb?: number | null };

export function hasWebPrice(product: WebProduct): boolean {
  return Number.isSafeInteger(product.prixWeb) && product.prixWeb! > 0;
}

export function isWebOnly(product: WebProduct): boolean {
  return product.estActif === false && product.desactiveLe == null && hasWebPrice(product);
}

export function isPublicProduct(product: WebProduct): boolean {
  return product.estActif === true || isWebOnly(product);
}

const dedicatedWebListing = { prixWeb: { gt: 0 }, desactiveLe: null } satisfies Prisma.ProduitWhereInput;
export const webListingWhere = { OR: [{ estActif: true }, dedicatedWebListing] } satisfies Prisma.ProduitWhereInput;
export const webOnlyWhere = { estActif: false, ...dedicatedWebListing } satisfies Prisma.ProduitWhereInput;
export const webListingCondition = '(p.est_actif = TRUE OR (p.prix_web > 0 AND p.desactive_le IS NULL))';
export const webListingSql = Prisma.raw(webListingCondition);
export const unpublishedWhere = {
  estActif: false,
  OR: [{ prixWeb: null }, { prixWeb: { lte: 0 } }, { desactiveLe: { not: null } }],
} satisfies Prisma.ProduitWhereInput;

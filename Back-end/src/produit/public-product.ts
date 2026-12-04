import { join } from 'node:path';
const { publicContent } = require(join(process.cwd(), 'scripts/documentary/content.cjs'));
import { cataloguePricing } from '../pricing/catalogue-price';
import { hasWebPrice, isPublicProduct } from '../pricing/web-listing';
import { publicDocumentation } from '../valeur-attribut/documentation-data';
import { technicalDictionaryEntries } from '../attribut/technical-dictionary';

/** Same projection for the public JSON API and the initial storefront HTML. */
export function masquerCouts(p: any, now = new Date(), publicView = true): any {
  if (!p || typeof p !== 'object') return p;
  const copie: any = { ...p };
  if (Array.isArray(copie.attributs))
    copie.attributs = copie.attributs.map((a: any) => ({
      ...a,
      ...(Object.hasOwn(technicalDictionaryEntries, a.cleTechnique)
        ? {
            libelleTechnique: {
              fr: technicalDictionaryEntries[
                a.cleTechnique as keyof typeof technicalDictionaryEntries
              ].fr,
              en: technicalDictionaryEntries[
                a.cleTechnique as keyof typeof technicalDictionaryEntries
              ].en,
            },
          }
        : {}),
      valeurs: Array.isArray(a.valeurs)
        ? a.valeurs.map((v: any) => ({
            ...v,
            documentation: publicDocumentation(v, a.version, copie.version),
          }))
        : a.valeurs,
    }));
  for (const field of [
    'cmupActuel',
    'dernierCoutAchatFcfa',
    'derniereDeviseAchat',
    'dernierFournisseurId',
    'dernierAchatAt',
  ])
    delete copie[field];
  const pricing = cataloguePricing(copie, now);
  if (publicView) {
    if (hasWebPrice(copie)) {
      copie.estActif = isPublicProduct(copie);
      copie.prixDetail = pricing.prixPublic;
      for (const key of ['prixDemiGros', 'prixGros', 'quantiteGros', 'prixPromo', 'finPromo'])
        delete copie[key];
    }
    if (pricing.offre && copie.webOfferReferenceAt instanceof Date)
      Object.assign(pricing.offre, { referenceAt: copie.webOfferReferenceAt.toISOString() });
    delete copie.prixWeb;
    copie.documentationProduit = publicContent(copie.documentaryPublished, copie);
    delete copie.documentaryPublished;
    for (const prefix of ['prix', 'classement', 'identification', 'photo']) {
      for (const suffix of ['Revision', 'VerifieRevision', 'VerifieAt', 'VerifiePar'])
        delete copie[`${prefix}${suffix}`];
    }
    delete copie.commercialRevision;
    delete copie.propositionsCatalogue;
    delete copie.documentary;
    delete copie.documentaryEvents;
    delete copie.presence;
    if (copie.quantiteDisponibleVente !== undefined)
      copie.quantiteStock = copie.quantiteDisponibleVente;
    delete copie.quantiteReservee;
  }
  delete copie.webOfferReferenceAt;
  return { ...copie, ...pricing };
}

import api from './api';

export interface PricingProduct {
  id: string;
  version: number;
  nomProduit: string;
  marque?: string | null;
  code?: string | null;
  codeFamille?: string | null;
  imageUrl?: string | null;
  prixDetail: number | null;
  dernierCoutAchatFcfa?: string | number | null;
  coutAchatLotFcfa?: number | null;
  quantiteLot?: number | null;
  prixWeb?: number | null;
  desactiveLe?: string | null;
  prixDemiGros: number | null;
  prixGros: number | null;
  estActif: boolean;
  quantiteStock: number;
  categorie: { id: string; nom: string };
}
export interface PricingSummary {
  totalCount: number;
  missingCount: number;
  pricedCount: number;
}
export interface PricingResult {
  data: PricingProduct[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  lot?: { id: string; dateAchat: string; fournisseur: string };
  summary: PricingSummary;
  categories: { id: string; nom: string; count: number }[];
  recentActivity: {
    id: string;
    author: string;
    productName: string;
    prixDetail: number;
    createdAt: string;
  }[];
}
export const cataloguePricingApi = {
  purchaseCosts: (ids: string[], signal: AbortSignal) => api
    .get<{ id: string; dernierCoutAchatFcfa: string | number | null }[]>('/catalogue-pricing/purchase-costs', {
      params: { ids: ids.join(',') },
      signal,
    })
    .then(({ data }) => data),
  list: (
    params: {
      page?: number;
      limit?: number;
      search?: string;
      categoryId?: string;
      inStock?: string;
      recentPurchases?: 'true';
      achatId?: string;
      missingOnly?: 'true';
      visibility?: string;
    } = {},
    signal?: AbortSignal,
  ) =>
    api
      .get<PricingResult>('/catalogue-pricing', { params, signal })
      .then((response) => response.data),
  complete: async (
    id: string,
    data: {
      version: number;
      prixDetail: number;
      prixDemiGros?: number;
      prixGros?: number;
    },
  ) => {
    const response = await api.patch(`/catalogue-pricing/${id}`, data);
    if (typeof caches !== 'undefined')
      await caches.delete('newoteg-offline-data-v1').catch(() => {});
    return response.data;
  },
};

export const formatFcfa = (value: number) =>
  new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(value) +
  ' FCFA';
export const parseFcfaInput = (value: string): number | null => {
  const compact = value.replace(/\s/g, '');
  if (!/^\d+$/.test(compact)) return null;
  const amount = Number(compact);
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 1_000_000_000
    ? amount
    : null;
};

export const purchaseCost = (value?: string | number | null): number | null =>
  value == null || value === '' || !Number.isFinite(Number(value)) || Number(value) < 0
    ? null
    : Number(value);

export const formatPurchaseCost = (cost: number | null) =>
  cost === null
    ? 'Non renseigné'
    : new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(cost) + ' FCFA';

export function priceWithMarkup(cost: number, markup: string): number | null {
  if (cost <= 0 || !/^\d+(?:[.,]\d{1,2})?$/.test(markup.trim())) return null;
  const amount = Math.round(cost * (100 + Number(markup.replace(',', '.'))) / 100);
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 1_000_000_000 ? amount : null;
}

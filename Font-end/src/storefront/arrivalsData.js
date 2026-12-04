import { readMerchandising } from "./offerData";

export function arrivalsPath({ page = 1, limit = 24, category = "", type = "", family = "" } = {}) {
  const params = new URLSearchParams({ page, limit });
  if (category) params.set("category", category);
  else if (family) params.set("family", family);
  if (type) params.set("type", type);
  return "/produits/arrivages/page?" + params;
}

export function readArrivals(response) {
  const { data, meta, categories, counts } = response ?? {};
  if (!Number.isSafeInteger(meta?.page) || meta.page < 1 ||
      !Number.isSafeInteger(meta.limit) || meta.limit < 1 || meta.limit > 48 ||
      !Number.isSafeInteger(meta.total) || meta.total < 0 ||
      meta.lastPage !== Math.max(1, Math.ceil(meta.total / meta.limit)) ||
      !Array.isArray(categories) || !counts)
    throw Error("Invalid arrivals pagination");
  const rows = readMerchandising(data, "arrivages", meta.limit);
  for (const row of rows) {
    if (!["nouveautes", "reapprovisionnements"].includes(row.typeArrivage) ||
        typeof row.prixPublic !== "number" || row.prixPublic <= 0)
      throw Error("Invalid arrival");
  }
  return { data: rows, meta, categories, counts };
}

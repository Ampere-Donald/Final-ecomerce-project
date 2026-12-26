import { shopContact } from "./shopContact.js";
import { formatFCFA } from "../utils/formatFCFA.js";

const normalize = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export const DOUALA_QUARTIERS = [
  "Akwa",
  "Bonanjo",
  "Deido",
  "Bonapriso",
  "Bali",
  "Makepe",
  "Bonamoussadi",
  "Logpom",
  "Ndokotti",
  "Bonabéri",
  "Kotto",
  "Bepanda",
  "Logbessou",
  "Cité des Palmiers",
  "Yassa",
  "PK8 – PK14",
];

export const CAMEROON_CITIES = [
  "Douala",
  "Yaoundé",
  "Bafoussam",
  "Bamenda",
  "Garoua",
  "Maroua",
  "Ngaoundéré",
  "Limbé",
  "Buea",
  "Kribi",
  "Ebolowa",
  "Bertoua",
  "Nkongsamba",
  "Kumba",
  "Dschang",
];

// Brands verified against the live public catalogue inventory and mapped to /marques/:slug.
export const BOUTIQUE_BRANDS = [
  { slug: "uni-t", name: "UNI-T", query: "UNI-T", labelFr: "Mesure & multimètres", labelEn: "Meters & testing" },
  { slug: "epica", name: "EPICA", query: "EPICA", labelFr: "Appareils & outillage", labelEn: "Devices & tools" },
  { slug: "stargold", name: "STARGOLD", query: "STARGOLD", labelFr: "TV & réception", labelEn: "TV & reception" },
  { slug: "panasonic", name: "PANASONIC", query: "PANASONIC", labelFr: "Cartes TV & circuits", labelEn: "TV boards & ICs" },
  { slug: "philips", name: "PHILIPS", query: "PHILIPS", labelFr: "Composants & audio", labelEn: "Parts & audio" },
  { slug: "toshiba", name: "TOSHIBA", query: "TOSHIBA", labelFr: "Transistors & stockage", labelEn: "Transistors & storage" },
  { slug: "sharp", name: "SHARP", query: "SHARP", labelFr: "Circuits intégrés", labelEn: "Integrated circuits" },
  { slug: "hiwatt", name: "HI-WATT", query: "HIWATT", labelFr: "Piles 9V & énergie", labelEn: "9V batteries & power" },
];

export function offerSavings(price, offer) {
  if (
    !offer ||
    !offer.referenceAt ||
    typeof price !== "number" ||
    !Number.isFinite(price) ||
    price <= 0 ||
    typeof offer.cataloguePrice !== "number" ||
    !Number.isFinite(offer.cataloguePrice) ||
    offer.cataloguePrice <= price
  ) {
    return null;
  }
  const amount = Math.round(offer.cataloguePrice - price);
  const percent = Math.round((1 - price / offer.cataloguePrice) * 100);
  if (amount <= 0 || percent <= 0) return null;
  return { percent, amount };
}

function productPageUrl(product, origin) {
  const path = "/product/" + encodeURIComponent(String(product?.id || ""));
  if (origin && /^https?:\/\//i.test(String(origin))) {
    try {
      return new URL(path, origin).href;
    } catch {
      return path;
    }
  }
  return path;
}

export function whatsappOrderMessage(product, quantity, lang, origin, deliveryNote = "") {
  const en = lang === "en";
  const count = Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 1;
  const name = (en && product?.englishName ? product.englishName : product?.model) || "";
  const unitPrice =
    typeof product?.retailPrice === "number" && Number.isFinite(product.retailPrice) && product.retailPrice > 0
      ? product.retailPrice
      : null;
  const cleanNote = String(deliveryNote || "").trim().slice(0, 240);
  const lines = [
    en
      ? "Hello X-Electronic, I would like to order:"
      : "Bonjour X-Electronic, je souhaite commander :",
    (en ? "Product: " : "Produit : ") + name,
    product?.reference ? (en ? "Reference: " : "Référence : ") + product.reference : null,
    (en ? "Quantity: " : "Quantité : ") + count,
    unitPrice !== null ? (en ? "Unit price: " : "Prix unitaire : ") + formatFCFA(unitPrice) : null,
    unitPrice !== null && count > 1
      ? (en ? "Items subtotal: " : "Sous-total articles : ") + formatFCFA(unitPrice * count)
      : null,
    cleanNote ? (en ? "Delivery / Pickup: " : "Réception : ") + cleanNote : null,
    product?.id ? productPageUrl(product, origin) : null,
    "",
    en
      ? "Please confirm stock availability and total."
      : "Merci de confirmer la disponibilité et le total.",
  ];
  return lines.filter((line) => line !== null).join("\n");
}

export function whatsappOrderHref(product, quantity, lang, origin, deliveryNote = "") {
  const full = whatsappOrderMessage(product, quantity, lang, origin, deliveryNote);
  const capped = full.length > 1800 ? full.slice(0, 1797).trimEnd() + "…" : full;
  return shopContact.whatsapp + "?text=" + encodeURIComponent(capped);
}

export function estimateDeliverySummary({
  mode = "PICKUP",
  city = "Douala",
  quartier = "Akwa",
  onlineOptions = null,
  zoneId = "",
  stopId = "",
  unitPrice = 0,
  quantity = 1,
  lang = "fr",
} = {}) {
  const en = lang === "en";
  const count = Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 1;
  const price = typeof unitPrice === "number" && Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : 0;
  const subtotal = price * count;
  const shareTip = subtotal > 0 && subtotal < 1500;

  if (mode === "PICKUP") {
    return {
      status: "free",
      feeXaf: 0,
      label: en ? "Free pickup at Akwa" : "Retrait gratuit à Akwa",
      detail: en
        ? "Camp Yabassi, Akwa, Douala. Confirm stock before travelling."
        : "Camp Yabassi, Akwa, Douala. Faites confirmer le stock avant votre passage.",
      shareTip: false,
      whatsappNote: en
        ? "Free pickup in shop (Akwa, Camp Yabassi)"
        : "Retrait gratuit en boutique (Akwa, Camp Yabassi)",
    };
  }

  const zones = onlineOptions?.enabled === true && Array.isArray(onlineOptions.zones)
    ? onlineOptions.zones
    : [];
  const selectedZone = zones.find((z) => z.id === zoneId) || zones[0] || null;
  const selectedStop = selectedZone && Array.isArray(selectedZone.stops)
    ? selectedZone.stops.find((s) => s.id === stopId) || selectedZone.stops[0] || null
    : null;

  if (normalize(city) === "douala" && selectedStop && Number.isFinite(Number(selectedStop.priceXaf))) {
    const feeXaf = Number(selectedStop.priceXaf);
    return {
      status: "exact",
      feeXaf,
      zoneLabel: selectedZone.label,
      stopLabel: selectedStop.label,
      label: en
        ? `Moto delivery (${selectedStop.label}): ${formatFCFA(feeXaf)}`
        : `Livraison moto (${selectedStop.label}) : ${formatFCFA(feeXaf)}`,
      detail: en
        ? `Zone: ${selectedZone.label}. Final quote confirmed at checkout.`
        : `Zone : ${selectedZone.label}. Tarif exact confirmé au paiement.`,
      shareTip,
      whatsappNote: en
        ? `Moto delivery Douala — ${selectedZone.label} / ${selectedStop.label} (${formatFCFA(feeXaf)})`
        : `Livraison moto Douala — ${selectedZone.label} / ${selectedStop.label} (${formatFCFA(feeXaf)})`,
    };
  }

  if (normalize(city) === "douala") {
    const district = String(quartier || "").trim() || "Douala";
    return {
      status: "confirm",
      feeXaf: null,
      label: en
        ? `Moto delivery in Douala (${district})`
        : `Livraison moto à Douala (${district})`,
      detail: en
        ? "Rider fee confirmed according to your exact drop-off point and cart before dispatch."
        : "Frais moto confirmés selon votre point exact et votre panier avant l’expédition.",
      shareTip,
      whatsappNote: en
        ? `Moto delivery Douala — ${district}`
        : `Livraison moto Douala — ${district}`,
    };
  }

  const targetCity = String(city || "").trim() || (en ? "another city" : "autre ville");
  return {
    status: "confirm",
    feeXaf: null,
    label: en
      ? `Intercity shipping to ${targetCity}`
      : `Expédition vers ${targetCity}`,
    detail: en
      ? "Sent via partner travel agency from Douala. Carrier fee and timing confirmed before dispatch."
      : "Envoi par agence de voyage depuis Douala. Frais et délai confirmés avant expédition.",
    shareTip,
    whatsappNote: en
      ? `Agency shipping to ${targetCity}`
      : `Expédition par agence vers ${targetCity}`,
  };
}

const COMPLEMENTARY_MAP = [
  { match: ["composants electroniques"], targets: ["Outillage", "Mesure & Test", "Câbles & Connectique"] },
  { match: ["outillage", "mesure & test"], targets: ["Composants Électroniques", "Câbles & Connectique", "Piles & Batteries"] },
  { match: ["cables & connectique"], targets: ["Alimentation & Energie", "Audio & Son", "Adaptateurs"] },
  { match: ["alimentation & energie", "chargeurs & power banks", "piles & batteries"], targets: ["Câbles & Connectique", "Outillage", "Mesure & Test"] },
  { match: ["audio & son", "satellite & tv", "telecommandes"], targets: ["Câbles & Connectique", "Piles & Batteries", "Outillage"] },
];

const DEFAULT_TARGETS = ["Câbles & Connectique", "Outillage", "Piles & Batteries", "Mesure & Test"];

export function crossSellQueryPaths(product, categories, maxPaths = 2) {
  if (!Array.isArray(categories) || categories.length === 0) return [];
  const currentId = String(product?.categoryId || "");
  const currentNorm = normalize(product?.categoryName);
  const rule = COMPLEMENTARY_MAP.find((entry) => entry.match.includes(currentNorm));
  const preferredNames = rule ? rule.targets : DEFAULT_TARGETS;
  const seen = new Set();
  const chosen = [];

  for (const name of preferredNames) {
    const match = categories.find(
      (c) => c && c.id && String(c.id) !== currentId && normalize(c.nom) === normalize(name),
    );
    if (match && !seen.has(match.id)) {
      seen.add(match.id);
      chosen.push(match);
    }
    if (chosen.length >= maxPaths) break;
  }

  if (chosen.length < maxPaths) {
    for (const c of categories) {
      if (!c || !c.id || String(c.id) === currentId || seen.has(c.id)) continue;
      seen.add(c.id);
      chosen.push(c);
      if (chosen.length >= maxPaths) break;
    }
  }

  return chosen.map(
    (c) =>
      `/produits?categoryId=${encodeURIComponent(c.id)}&inStock=true&limit=6&sort=price_asc`,
  );
}

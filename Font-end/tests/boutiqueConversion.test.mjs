import test from "node:test";
import assert from "node:assert/strict";
import {
  BOUTIQUE_BRANDS,
  CAMEROON_CITIES,
  DOUALA_QUARTIERS,
  crossSellQueryPaths,
  estimateDeliverySummary,
  offerSavings,
  whatsappOrderHref,
  whatsappOrderMessage,
} from "../src/storefront/boutiqueConversion.js";

test("offerSavings returns exact percent and amount only for verified active references", () => {
  assert.deepEqual(
    offerSavings(2000, { cataloguePrice: 2500, referenceAt: "2026-12-01T00:00:00Z" }),
    { percent: 20, amount: 500 },
  );
  assert.equal(offerSavings(2000, { cataloguePrice: 2500 }), null);
  assert.equal(offerSavings(2500, { cataloguePrice: 2500, referenceAt: "2026-12-01T00:00:00Z" }), null);
  assert.equal(offerSavings(3000, { cataloguePrice: 2500, referenceAt: "2026-12-01T00:00:00Z" }), null);
  assert.equal(offerSavings(0, { cataloguePrice: 2500, referenceAt: "2026-12-01T00:00:00Z" }), null);
  assert.equal(offerSavings(1000, null), null);
});

test("whatsappOrderMessage & href encode bilingual order details and stay capped", () => {
  const product = {
    id: "prod-1",
    model: "Multimètre UNI-T UT33A",
    englishName: "UNI-T UT33A Multimeter",
    reference: "UT33A",
    retailPrice: 12500,
  };
  const fr = whatsappOrderMessage(product, 2, "fr", "https://newoteg.com", "Livraison moto Douala — Akwa");
  assert.match(fr, /Bonjour X-Electronic/);
  assert.match(fr, /UT33A/);
  assert.match(fr, /Quantité : 2/);
  assert.match(fr, /Sous-total articles/);
  assert.match(fr, /Livraison moto Douala — Akwa/);
  assert.match(fr, /https:\/\/newoteg\.com\/product\/prod-1/);

  const en = whatsappOrderMessage(product, 1, "en", "https://newoteg.com");
  assert.match(en, /Hello X-Electronic/);
  assert.match(en, /UNI-T UT33A Multimeter/);

  const href = whatsappOrderHref(
    { ...product, model: "A".repeat(2200) },
    1,
    "fr",
    "https://newoteg.com",
  );
  assert.ok(href.startsWith("https://wa.me/237699966160?text="));
  const decoded = decodeURIComponent(href.split("?text=")[1]);
  assert.ok(decoded.length <= 1800);
});

test("estimateDeliverySummary handles pickup, disabled options, live stops, and shareTip", () => {
  const pickup = estimateDeliverySummary({ mode: "PICKUP", unitPrice: 500, quantity: 1, lang: "fr" });
  assert.equal(pickup.status, "free");
  assert.equal(pickup.feeXaf, 0);
  assert.equal(pickup.shareTip, false);

  const fallbackDouala = estimateDeliverySummary({
    mode: "DELIVERY",
    city: "Douala",
    quartier: "Bonamoussadi",
    onlineOptions: { enabled: false },
    unitPrice: 500,
    quantity: 1,
    lang: "fr",
  });
  assert.equal(fallbackDouala.status, "confirm");
  assert.equal(fallbackDouala.feeXaf, null);
  assert.equal(fallbackDouala.shareTip, true);
  assert.match(fallbackDouala.whatsappNote, /Bonamoussadi/);

  const liveDouala = estimateDeliverySummary({
    mode: "DELIVERY",
    city: "Douala",
    onlineOptions: {
      enabled: true,
      zones: [
        {
          id: "z1",
          label: "Douala Centre",
          stops: [{ id: "s1", label: "Carrefour Ndokotti", priceXaf: 1000 }],
        },
      ],
    },
    zoneId: "z1",
    stopId: "s1",
    unitPrice: 2500,
    quantity: 1,
    lang: "fr",
  });
  assert.equal(liveDouala.status, "exact");
  assert.equal(liveDouala.feeXaf, 1000);
  assert.equal(liveDouala.shareTip, false);
  assert.match(liveDouala.label, /Carrefour Ndokotti/);

  const intercity = estimateDeliverySummary({
    mode: "DELIVERY",
    city: "Yaoundé",
    unitPrice: 800,
    quantity: 1,
    lang: "en",
  });
  assert.equal(intercity.status, "confirm");
  assert.match(intercity.label, /Yaoundé/);
  assert.equal(intercity.shareTip, true);
});

test("crossSellQueryPaths picks two distinct complementary categories in stock", () => {
  const categories = [
    { id: "comp", nom: "Composants Électroniques" },
    { id: "tools", nom: "Outillage" },
    { id: "meter", nom: "Mesure & Test" },
    { id: "cables", nom: "Câbles & Connectique" },
  ];
  const paths = crossSellQueryPaths(
    { categoryId: "comp", categoryName: "Composants Électroniques" },
    categories,
  );
  assert.equal(paths.length, 2);
  assert.ok(paths[0].includes("categoryId=tools"));
  assert.ok(paths[1].includes("categoryId=meter"));
  assert.ok(paths.every((p) => p.includes("inStock=true") && p.includes("sort=price_asc")));
  assert.deepEqual(crossSellQueryPaths({ categoryId: "comp" }, []), []);
});

test("static conversion lists expose verified entries", () => {
  assert.ok(DOUALA_QUARTIERS.includes("Akwa"));
  assert.ok(CAMEROON_CITIES.includes("Douala"));
  assert.ok(CAMEROON_CITIES.includes("Yaoundé"));
  assert.equal(BOUTIQUE_BRANDS.length, 8);
  assert.ok(BOUTIQUE_BRANDS.some((b) => b.name === "UNI-T" && b.slug === "uni-t"));
  assert.ok(BOUTIQUE_BRANDS.every((b) => typeof b.slug === "string" && b.slug.length > 0));
});

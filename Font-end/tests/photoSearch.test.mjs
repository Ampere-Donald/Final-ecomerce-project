import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPhotoRefinementChips,
  clearPhotoSearchSession,
  loadPhotoSearchSession,
  PHOTO_SEARCH_MAX_RAW_BYTES,
  savePhotoSearchSession,
  searchProductsByPhoto,
  validatePhotoFile,
} from "../src/storefront/photoSearch.js";

test("validatePhotoFile accepts JPEG/PNG/WebP within limit and rejects invalid inputs", () => {
  assert.equal(validatePhotoFile(null).ok, false);
  assert.equal(validatePhotoFile({ type: "image/gif", size: 100 }).ok, false);
  assert.equal(validatePhotoFile({ type: "application/pdf", size: 100 }).ok, false);
  assert.equal(validatePhotoFile({ type: "image/jpeg", size: 0 }).ok, false);
  assert.equal(
    validatePhotoFile({ type: "image/jpeg", size: PHOTO_SEARCH_MAX_RAW_BYTES + 1 }).ok,
    false,
  );
  assert.equal(validatePhotoFile({ type: "image/jpeg", size: 1024 }).ok, true);
  assert.equal(validatePhotoFile({ type: "image/png", size: 2048 }).ok, true);
  assert.equal(validatePhotoFile({ type: "image/webp", size: 4096 }).ok, true);
});

test("buildPhotoRefinementChips prioritizes markings and deduplicates case-insensitively", () => {
  const chips = buildPhotoRefinementChips({
    label: "Multimètre UNI-T UT33C+",
    markings: ["UT33C+", "UNI-T"],
    searchTerms: ["ut33c+", "multimètre numérique", "testeur tension", "extra term"],
  }, 5);
  assert.deepEqual(chips, [
    "UT33C+",
    "UNI-T",
    "multimètre numérique",
    "testeur tension",
    "extra term",
  ]);
  assert.deepEqual(buildPhotoRefinementChips(null), []);
});

test("searchProductsByPhoto sends FormData and adapts results", async () => {
  let captured = null;
  const mockClient = {
    async post(url, body, config) {
      captured = { url, body, config };
      return {
        data: {
          analysis: { label: "Diode 1N4007", markings: ["1N4007"], searchTerms: [], confidence: "haute" },
          data: [{ id: "p-1", nomProduit: "1N4007" }],
          meta: { total: 1 },
        },
      };
    },
  };
  const fakeFile = new Blob(["abc"], { type: "image/jpeg" });
  const result = await searchProductsByPhoto(fakeFile, {
    client: mockClient,
    adapt: (raw) => ({ id: raw.id, title: raw.nomProduit }),
    inStock: true,
    limit: 8,
  });
  assert.equal(captured.url, "/produits/search-by-photo?inStock=true&limit=8");
  assert.ok(captured.body instanceof FormData);
  assert.equal(captured.config.timeout, 30000);
  assert.equal(result.total, 1);
  assert.deepEqual(result.products, [{ id: "p-1", title: "1N4007" }]);
});

test("photo search session helpers are SSR-safe and round-trip cleanly", () => {
  assert.equal(savePhotoSearchSession({ products: [] }, null), false);
  assert.equal(loadPhotoSearchSession(null), null);
  assert.doesNotThrow(() => clearPhotoSearchSession(null));

  const map = new Map();
  const storage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
  const ok = savePhotoSearchSession({
    analysis: { label: "TDA7294" },
    products: [{ id: "1" }],
    thumbnail: "data:image/jpeg;base64,AA==",
  }, storage);
  assert.equal(ok, true);
  const loaded = loadPhotoSearchSession(storage);
  assert.equal(loaded.analysis.label, "TDA7294");
  assert.equal(loaded.products.length, 1);
  clearPhotoSearchSession(storage);
  assert.equal(loadPhotoSearchSession(storage), null);
});

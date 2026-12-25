import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeCameroonPhone,
  buildDestination,
  validOnlineQuote,
  readOnlineSession,
  saveOnlineSession,
  forgetOnlineSession,
  classifyOnlineState,
} from "../src/storefront/onlineCheckout.js";

test("normalizeCameroonPhone accepts valid 9-digit and +237 formats", () => {
  assert.equal(normalizeCameroonPhone("690 00 00 01"), "690000001");
  assert.equal(normalizeCameroonPhone("+237 670-478-228"), "670478228");
  assert.equal(normalizeCameroonPhone("00237655112233"), "655112233");
  assert.equal(normalizeCameroonPhone("237655112233"), "655112233");
  assert.equal(normalizeCameroonPhone("555000000"), "");
  assert.equal(normalizeCameroonPhone("6900"), "");
});

test("buildDestination supports PICKUP, STOP and ADDRESS with validation", () => {
  const options = {
    deliveryToAddress: true,
    zones: [
      {
        id: "akwa",
        label: "Akwa",
        stops: [{ id: "camp-yabassi", label: "Camp Yabassi", priceXaf: 850 }],
      },
    ],
  };

  assert.deepEqual(buildDestination({ destinationKind: "PICKUP" }, options), {
    destination: { kind: "PICKUP" },
    error: "",
  });

  assert.deepEqual(
    buildDestination(
      { destinationKind: "STOP", zoneId: "akwa", stopId: "camp-yabassi" },
      options,
    ),
    {
      destination: { kind: "STOP", zoneId: "akwa", stopId: "camp-yabassi" },
      error: "",
    },
  );

  assert.ok(
    buildDestination({ destinationKind: "STOP", zoneId: "akwa" }, options).error,
  );

  assert.deepEqual(
    buildDestination(
      {
        destinationKind: "ADDRESS",
        zoneId: "akwa",
        lat: "4.05",
        lng: "9.70",
        landmark: "Carrefour Soudanaise",
      },
      options,
    ),
    {
      destination: {
        kind: "ADDRESS",
        zoneId: "akwa",
        point: { lat: 4.05, lng: 9.7 },
        landmark: "Carrefour Soudanaise",
      },
      error: "",
    },
  );

  assert.ok(
    buildDestination(
      {
        destinationKind: "ADDRESS",
        zoneId: "akwa",
        lat: "4.05",
        lng: "9.70",
        landmark: "Repère",
      },
      { ...options, deliveryToAddress: false },
    ).error,
  );
});

test("validOnlineQuote validates totals, token structure and expiration", () => {
  const cart = [{ id: "p1", quantity: 2 }];
  const now = 100000;
  const quote = {
    lignes: [
      {
        produitId: "p1",
        nomProduit: "Ventilateur",
        quantite: 2,
        prixUnitaire: 1500,
      },
    ],
    montantArticles: 3000,
    fraisLivraison: 850,
    totalXaf: 3850,
    quoteToken: "encoded.mac",
    expires: now + 60000,
  };

  assert.equal(validOnlineQuote(quote, cart, now), true);
  assert.equal(validOnlineQuote({ ...quote, totalXaf: 3000 }, cart, now), false);
  assert.equal(validOnlineQuote({ ...quote, expires: now - 1 }, cart, now), false);
  assert.equal(validOnlineQuote({ ...quote, quoteToken: "invalid" }, cart, now), false);
});

test("online session storage persists safely and strips unknown fields", () => {
  const map = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };

  saveOnlineSession({
    requestId: "11111111-1111-4111-8111-111111111111",
    actionKey: "a".repeat(43),
    guestKey: "b".repeat(43),
    payer: "+237 690 00 00 01",
    pin: "should-not-be-saved",
    lines: [{ produitId: "p1", quantite: 1 }],
    itemsXaf: 1500,
    deliveryXaf: 850,
    totalXaf: 2350,
  });

  const saved = readOnlineSession();
  assert.equal(saved.payer, "690000001");
  assert.equal(saved.pin, undefined);
  assert.ok(![...map.values()][0].includes("should-not-be-saved"));
  forgetOnlineSession();
  assert.equal(readOnlineSession(), null);
});

test("classifyOnlineState maps all backend states accurately", () => {
  assert.equal(classifyOnlineState({ state: "PAID" }), "PAID");
  assert.equal(classifyOnlineState({ state: "REFUND_PENDING" }), "REFUND_PENDING");
  assert.equal(classifyOnlineState({ state: "REFUNDED" }), "REFUNDED");
  assert.equal(classifyOnlineState({ state: "CANCELLED" }), "CANCELLED");
  assert.equal(
    classifyOnlineState({ state: "AWAITING", attempt: { status: "PENDING" } }),
    "PENDING",
  );
  assert.equal(
    classifyOnlineState({ state: "AWAITING", attempt: { status: "FAILED" } }),
    "RETRYABLE",
  );
  assert.equal(
    classifyOnlineState({ state: "AWAITING", attempt: { status: "EXPIRED" } }),
    "RETRYABLE",
  );
});

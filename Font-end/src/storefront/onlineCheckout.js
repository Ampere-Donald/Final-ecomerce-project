import { validQuote } from "./orderData.js";

const SESSION_KEY = "newoteg_online_checkout_v1";

export function normalizeCameroonPhone(raw) {
  if (typeof raw !== "string") return "";
  let cleaned = raw.replace(/[\s\-().]/g, "");
  if (cleaned.startsWith("+237")) cleaned = cleaned.slice(4);
  else if (cleaned.startsWith("00237")) cleaned = cleaned.slice(5);
  else if (cleaned.startsWith("237") && cleaned.length === 12)
    cleaned = cleaned.slice(3);
  return /^6\d{8}$/.test(cleaned) ? cleaned : "";
}

export function buildDestination(form, options) {
  const kind = form?.destinationKind || "PICKUP";
  if (kind === "PICKUP") return { destination: { kind: "PICKUP" }, error: "" };

  const zones = Array.isArray(options?.zones) ? options.zones : [];
  const zone = zones.find((item) => item.id === form.zoneId);
  if (!zone) {
    return {
      destination: null,
      error: "Choisissez une zone de livraison desservie.",
    };
  }

  if (kind === "STOP") {
    const stop = Array.isArray(zone.stops)
      ? zone.stops.find((item) => item.id === form.stopId)
      : null;
    if (!stop) {
      return {
        destination: null,
        error: "Choisissez un carrefour ou point de remise dans la zone.",
      };
    }
    return {
      destination: { kind: "STOP", zoneId: zone.id, stopId: stop.id },
      error: "",
    };
  }

  if (kind === "ADDRESS") {
    if (!options?.deliveryToAddress) {
      return {
        destination: null,
        error:
          "La livraison à l’adresse est indisponible. Choisissez un carrefour ou le retrait.",
      };
    }
    const landmark = (form.landmark || "").trim();
    const lat = Number(form.lat);
    const lng = Number(form.lng);
    if (!landmark || landmark.length > 120) {
      return {
        destination: null,
        error: "Indiquez un repère précis pour le livreur (120 caractères max).",
      };
    }
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180 ||
      form.lat === "" ||
      form.lng === ""
    ) {
      return {
        destination: null,
        error: "Renseignez des coordonnées GPS valides ou utilisez votre position.",
      };
    }
    return {
      destination: {
        kind: "ADDRESS",
        zoneId: zone.id,
        point: { lat, lng },
        landmark,
      },
      error: "",
    };
  }

  return { destination: null, error: "Mode de réception invalide." };
}

export function validOnlineQuote(quote, cartItems, now = Date.now()) {
  if (!validQuote(quote, cartItems)) return false;
  if (
    !Number.isSafeInteger(quote.fraisLivraison) ||
    quote.fraisLivraison < 0 ||
    !Number.isSafeInteger(quote.totalXaf) ||
    quote.totalXaf !== quote.montantArticles + quote.fraisLivraison
  )
    return false;
  if (
    typeof quote.quoteToken !== "string" ||
    quote.quoteToken.split(".").length !== 2 ||
    !quote.quoteToken.split(".")[0] ||
    !quote.quoteToken.split(".")[1]
  )
    return false;
  if (!Number.isFinite(quote.expires) || quote.expires <= now) return false;
  return true;
}

export function readOnlineSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (
      !value ||
      typeof value.requestId !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(value.requestId) ||
      !Array.isArray(value.lines)
    )
      return null;
    return value;
  } catch {
    return null;
  }
}

export function saveOnlineSession(session) {
  const safe = {
    requestId: session.requestId,
    actionKey: session.actionKey || "",
    guestKey: session.guestKey || "",
    userId: session.userId || null,
    beneficiary: session.beneficiary || "",
    environment: session.environment || "",
    payer: normalizeCameroonPhone(session.payer || ""),
    lines: Array.isArray(session.lines) ? session.lines : [],
    itemsXaf: Number.isSafeInteger(session.itemsXaf) ? session.itemsXaf : 0,
    deliveryXaf: Number.isSafeInteger(session.deliveryXaf)
      ? session.deliveryXaf
      : 0,
    totalXaf: Number.isSafeInteger(session.totalXaf) ? session.totalXaf : 0,
    shipping: session.shipping || null,
    status: session.status || null,
  };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(safe));
  return safe;
}

export function forgetOnlineSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* Storage may be unavailable. */
  }
}

export function classifyOnlineState(status) {
  const state = status?.state;
  if (state === "PAID") return "PAID";
  if (state === "REFUND_PENDING") return "REFUND_PENDING";
  if (state === "REFUNDED") return "REFUNDED";
  if (state === "CANCELLED") return "CANCELLED";
  const attemptStatus = status?.attempt?.status;
  if (
    state === "AWAITING" &&
    ["FAILED", "CANCELLED", "EXPIRED"].includes(attemptStatus)
  )
    return "RETRYABLE";
  return "PENDING";
}

function authHeaders(token) {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function fetchOnlineOptions(apiClient) {
  try {
    const { data } = await apiClient.get("/online/options", { timeout: 10000 });
    return data && data.enabled === true ? data : { enabled: false };
  } catch {
    return { enabled: false };
  }
}

export async function requestOnlineQuote(apiClient, body, token) {
  const { data } = await apiClient.post("/online/quote", body, {
    headers: authHeaders(token),
    timeout: 20000,
  });
  return data;
}

export async function startOnlinePayment(apiClient, body, token) {
  const { data } = await apiClient.post("/online/pay", body, {
    headers: authHeaders(token),
    timeout: 30000,
  });
  return data;
}

export async function fetchOnlineStatus(
  apiClient,
  { requestId, actionKey },
  token,
) {
  const body = actionKey ? { requestId, actionKey } : { requestId };
  const { data } = await apiClient.post("/online/status", body, {
    headers: authHeaders(token),
    timeout: 15000,
  });
  return data;
}

export async function retryOnlinePayment(
  apiClient,
  { requestId, actionKey, attemptId, payer },
  token,
) {
  const body = actionKey
    ? { requestId, actionKey, attemptId, payer }
    : { requestId, attemptId, payer };
  const { data } = await apiClient.post("/online/retry", body, {
    headers: authHeaders(token),
    timeout: 30000,
  });
  return data;
}

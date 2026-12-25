import { createElement, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Store, Truck, ArrowRight, MapPin, ShieldCheck, Smartphone } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { useI18n } from "../context/I18nContext";
import apiClient from "../utils/apiClient";
import { formatFCFA } from "../utils/formatFCFA";
import { Copy, Crumbs } from "./Elements";
import { apiMessage, validQuote } from "./orderData";
import Confirmation from "./Confirmation";
import OnlinePaymentStatus from "./OnlinePaymentStatus";
import {
  buildDestination,
  fetchOnlineOptions,
  forgetOnlineSession,
  normalizeCameroonPhone,
  readOnlineSession,
  requestOnlineQuote,
  saveOnlineSession,
  startOnlinePayment,
  validOnlineQuote,
} from "./onlineCheckout";
import { newGuestKey, rememberGuestKey } from "./guestAccess";
import {
  readAttempt,
  saveAttempt,
  forgetAttempt,
  sameCart,
  newRequestId,
} from "./orderAttempt";
import Cart from "./Cart";
import Footer from "./Footer";
import { newFeeObservation } from "./journey.js";
import { entryChannel } from './acquisition.js';
import { useVisibleFees } from "./useJourney.js";
import useReception, {
  setReception,
  getReceptionSnapshot,
} from "./useReception";

export default function Checkout() {
  const { loading } = useAuth();
  return loading ? (
    <div className="e-state" role="status">
      <Copy fr="Chargement de votre session…" en="Loading your session…" />
    </div>
  ) : (
    <CheckoutForm />
  );
}
function CheckoutForm() {
  const { cartItems, cartTotal, clearCart } = useCart();
  const { user, token, isAuthenticated, loginFromToken } = useAuth();
  const { lang } = useI18n();
  const tr = (fr, en) => (lang === "en" ? en : fr);
  const reception = useReception();
  const [appliedReception, setAppliedReception] = useState(reception);
  const [form, setForm] = useState(() => ({
    nom: user?.nom || "",
    telephone: user?.telephone || "",
    mode: reception.mode,
    ville: reception.ville,
    adresse: "",
    email: "",
    guestEmail: "",
    password: "",
    createAccount: false,
    destinationKind: reception.mode === "LIVRAISON" ? "STOP" : "PICKUP",
    zoneId: "",
    stopId: "",
    landmark: "",
    lat: "",
    lng: "",
    payerSameAsPhone: true,
    payer: user?.telephone || "",
  }));
  const [onlineOptions, setOnlineOptions] = useState({ enabled: false });
  const [onlineSession, setOnlineSession] = useState(() => {
    const saved = readOnlineSession();
    if (!saved) return null;
    if (saved.userId && (!isAuthenticated || user?.id !== saved.userId))
      return null;
    return saved;
  });
  const [onlineStatus, setOnlineStatus] = useState(
    () => onlineSession?.status || null,
  );
  const [geoBusy, setGeoBusy] = useState(false);
  const [quote, setQuote] = useState(null);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(readAttempt);
  const [uncertain, setUncertain] = useState(Boolean(pending));
  const [success, setSuccess] = useState(null);
  const lock = useRef(false);
  const feeSession = useRef(null);
  if (!feeSession.current) feeSession.current = newFeeObservation();
  const heading = useRef();

  useEffect(() => {
    let active = true;
    fetchOnlineOptions(apiClient).then((opts) => {
      if (!active) return;
      setOnlineOptions(opts);
      if (opts.enabled && Array.isArray(opts.zones) && opts.zones.length > 0) {
        const firstZone = opts.zones[0];
        setForm((prev) => ({
          ...prev,
          zoneId: prev.zoneId || firstZone.id,
          stopId: prev.stopId || firstZone.stops?.[0]?.id || "",
          destinationKind:
            prev.destinationKind === "PICKUP" ? "PICKUP" : prev.destinationKind,
        }));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleOnlineStatusUpdate = useCallback(
    (next) => {
      setOnlineStatus(next);
      setOnlineSession((prev) => {
        if (!prev) return prev;
        const updated = { ...prev, status: next };
        try {
          saveOnlineSession(updated);
        } catch {
          /* Ignore storage errors during status updates. */
        }
        if (next?.state === "PAID" && sameCart(cartItems, prev.lines)) {
          clearCart();
        }
        return updated;
      });
    },
    [cartItems, clearCart],
  );

  // Apply an explicit header change without erasing contact details or reusing consent.
  if (appliedReception !== reception) {
    setAppliedReception(reception);
    setForm((previous) => ({
      ...previous,
      mode: reception.mode,
      ville: reception.ville,
      destinationKind:
        reception.mode === "LIVRAISON"
          ? onlineOptions.zones?.length
            ? "STOP"
            : "PICKUP"
          : "PICKUP",
    }));
    setAccepted(false);
    setQuote(null);
  }
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const onlineEnabled = Boolean(onlineOptions.enabled);
  const onlineZones = Array.isArray(onlineOptions.zones)
    ? onlineOptions.zones
    : [];
  const activeZone =
    onlineZones.find((item) => item.id === form.zoneId) || onlineZones[0];
  const delivery = onlineEnabled
    ? form.destinationKind !== "PICKUP"
    : form.mode === "LIVRAISON";
  const quoteMatches =
    quote &&
    (onlineEnabled
      ? validOnlineQuote(quote, cartItems)
      : validQuote(quote, cartItems));
  const reviewing = Boolean(quoteMatches);
  const feeRef = useVisibleFees(
    feeSession.current,
    reviewing && !success && !uncertain && !onlineSession,
    onlineEnabled
      ? delivery
        ? "LIVRAISON_MOTO"
        : "RETRAIT"
      : delivery
        ? "LIVRAISON_A_CONFIRMER"
        : "RETRAIT",
    lang,
  );
  const priceChanged =
    reviewing &&
    quote.lignes.some(
      (line) =>
        cartItems.find((i) => i.id === line.produitId)?.retailPrice !==
        line.prixUnitaire,
    );
  const focusTitle = () =>
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  function requestGeolocation() {
    if (!navigator.geolocation) {
      setError(
        tr(
          "La géolocalisation n’est pas disponible sur ce navigateur. Saisissez les coordonnées ou choisissez un carrefour.",
          "Geolocation is unavailable in this browser. Enter coordinates or pick a junction.",
        ),
      );
      return;
    }
    setGeoBusy(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
        }));
        setGeoBusy(false);
      },
      () => {
        setError(
          tr(
            "Impossible de récupérer votre position. Choisissez un carrefour ou le retrait à Akwa.",
            "Unable to retrieve your position. Pick a junction or Akwa pickup.",
          ),
        );
        setGeoBusy(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }
  async function review(event) {
    event.preventDefault();
    if (lock.current) return;
    setError("");
    if (onlineEnabled) {
      const contactPhone = normalizeCameroonPhone(form.telephone);
      const payerPhone = normalizeCameroonPhone(
        form.payerSameAsPhone ? form.telephone : form.payer,
      );
      if (!contactPhone) {
        setError(
          tr(
            "Indiquez un numéro camerounais valide à 9 chiffres (ex. 690000000).",
            "Enter a valid 9-digit Cameroon phone number (e.g. 690000000).",
          ),
        );
        return;
      }
      if (!payerPhone) {
        setError(
          tr(
            "Indiquez un numéro Orange Money valide à 9 chiffres (ex. 690000000).",
            "Enter a valid 9-digit Orange Money number (e.g. 690000000).",
          ),
        );
        return;
      }
      const { destination, error: destError } = buildDestination(
        {
          ...form,
          zoneId: form.zoneId || activeZone?.id || "",
          stopId: form.stopId || activeZone?.stops?.[0]?.id || "",
        },
        onlineOptions,
      );
      if (destError || !destination) {
        setError(destError);
        return;
      }
      lock.current = true;
      setBusy(true);
      setReception({
        mode: destination.kind === "PICKUP" ? "RETRAIT_MAGASIN" : "LIVRAISON",
        ville: form.ville || "Douala",
      });
      try {
        const data = await requestOnlineQuote(
          apiClient,
          {
            lignes: cartItems.map((i) => ({
              produitId: i.id,
              quantite: i.quantity,
            })),
            destination,
          },
          isAuthenticated ? token : undefined,
        );
        if (!validOnlineQuote(data, cartItems))
          throw new Error("Invalid online quote");
        setQuote(data);
        setAccepted(false);
        focusTitle();
      } catch (e) {
        setError(
          apiMessage(
            e,
            tr(
              "Impossible de calculer votre devis de paiement. Votre panier est conservé.",
              "Unable to calculate your payment quote. Your cart has been kept.",
            ),
          ),
        );
      } finally {
        lock.current = false;
        setBusy(false);
      }
      return;
    }
    lock.current = true;
    setBusy(true);
    setReception({ mode: form.mode, ville: form.ville });
    const receptionAtReview = getReceptionSnapshot();
    try {
      const { data } = await apiClient.post(
        "/commandes/quote",
        {
          lignes: cartItems.map((i) => ({
            produitId: i.id,
            quantite: i.quantity,
          })),
        },
        { timeout: 20000 },
      );
      if (getReceptionSnapshot() !== receptionAtReview) {
        setQuote(null);
        setError(
          tr(
            "Votre réception a changé pendant la vérification. Vérifiez vos coordonnées puis recommencez.",
            "Your reception choice changed during verification. Check your details and try again.",
          ),
        );
        return;
      }
      if (!validQuote(data, cartItems) || data.requestProtocol !== 1)
        throw new Error("Invalid quote or unsupported order recovery");
      setQuote(data);
      setAccepted(false);
      focusTitle();
    } catch (e) {
      setError(
        apiMessage(
          e,
          tr(
            "Impossible de vérifier votre sélection. Votre panier est conservé.",
            "Unable to check your selection. Your cart has been kept.",
          ),
        ),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function sendAttempt(attempt) {
    if (lock.current || attempt?.invalid) return;
    if (attempt.userId && (!isAuthenticated || user?.id !== attempt.userId)) {
      setError(
        tr(
          "Reconnectez-vous au compte utilisé pour cette commande.",
          "Sign in to the account used for this order.",
        ),
      );
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const payload = { ...attempt.payload };
      if (attempt.path === "/commandes/checkout" && attempt.payload.email)
        payload.motDePasse = form.password;
      feeSession.current.orderStarted();
      const { data } = await apiClient.post(attempt.path, payload, {
        headers:
          attempt.userId && token ? { Authorization: `Bearer ${token}` } : {},
        timeout: 30000,
      });
      const order = data.commande || data;
      if (!order.id || !order.numeroSuivi) throw new Error("Uncertain order");
      feeSession.current.orderKnown();
      if (data.access_token && data.user)
        loginFromToken(data.access_token, data.user);
      const guestAccess = data.guestAccess;
      const guestKey = guestAccess && payload.guestAccessKey;
      if (guestKey) rememberGuestKey(guestKey);
      forgetAttempt();
      setPending(null);
      setUncertain(false);
      setSuccess({
        order,
        canTrack: Boolean(isAuthenticated || (data.access_token && data.user)),
        guestKey,
        guestAccess,
      });
      // A customer may have edited the cart while checking a lost response.
      if (sameCart(cartItems, payload.lignes)) clearCart();
      setForm((previous) => ({ ...previous, password: "" }));
      window.scrollTo(0, 0);
    } catch (e) {
      const data = e.response?.data;
      const mustKeep =
        // A validation error on a retry does not undo an earlier committed order.
        (uncertain &&
          !["PRICE_CHANGED", "STOCK_CHANGED", "PRICE_UNAVAILABLE"].includes(
            data?.code,
          )) ||
        !e.response ||
        e.response.status >= 500 ||
        [401, 403].includes(e.response.status) ||
        [
          "REQUEST_CONFLICT",
          "ORDER_REMOVED",
          "REQUEST_AUTH_CHANGED",
          "GUEST_ACCESS_UNAVAILABLE",
        ].includes(data?.code);
      if (mustKeep) {
        setUncertain(true);
        setError(
          apiMessage(
            e,
            tr(
              "La réponse n’est pas arrivée. Reprenez cette tentative pour retrouver votre commande sans la créer en double.",
              "The response did not arrive. Resume this attempt to recover your order without creating a duplicate.",
            ),
          ),
        );
      } else {
        feeSession.current.orderRejected();
        forgetAttempt();
        setPending(null);
        setUncertain(false);
        if (
          data?.code === "PRICE_CHANGED" &&
          validQuote(data.quote, cartItems)
        ) {
          setQuote(data.quote);
          setAccepted(false);
        }
        setError(
          apiMessage(
            e,
            tr(
              "L’enregistrement a échoué. Votre panier est conservé.",
              "Your order could not be recorded. Your cart has been kept.",
            ),
          ),
        );
      }
      focusTitle();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function submitOnline(event) {
    event.preventDefault();
    if (lock.current || !accepted || !reviewing || !onlineEnabled) return;
    const contactPhone = normalizeCameroonPhone(form.telephone);
    const payerPhone = normalizeCameroonPhone(
      form.payerSameAsPhone ? form.telephone : form.payer,
    );
    if (!contactPhone || !payerPhone) {
      setError(
        tr(
          "Vérifiez vos numéros de téléphone (9 chiffres commençant par 6).",
          "Check your phone numbers (9 digits starting with 6).",
        ),
      );
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    const requestId = newRequestId();
    const actionKey = newGuestKey();
    const guestKey = isAuthenticated ? "" : newGuestKey();
    let session;
    try {
      if (guestKey) rememberGuestKey(guestKey);
      session = saveOnlineSession({
        requestId,
        actionKey,
        guestKey,
        userId: isAuthenticated ? user?.id || null : null,
        beneficiary: onlineOptions.beneficiary || "NEWOTEG",
        environment: onlineOptions.environment || "",
        payer: payerPhone,
        lines: quote.lignes.map(({ produitId, quantite }) => ({
          produitId,
          quantite,
        })),
        itemsXaf: quote.montantArticles,
        deliveryXaf: quote.fraisLivraison,
        totalXaf: quote.totalXaf,
        shipping: quote.shipping,
        status: null,
      });
    } catch {
      lock.current = false;
      setBusy(false);
      setError(
        tr(
          "Votre navigateur ne peut pas conserver la session de paiement. Autorisez le stockage de session puis réessayez.",
          "Your browser cannot save the payment session. Enable session storage and try again.",
        ),
      );
      return;
    }
    const payload = {
      requestId,
      actionKey,
      payer: payerPhone,
      name: form.nom.trim(),
      phone: contactPhone,
      quoteToken: quote.quoteToken,
      totalXaf: quote.totalXaf,
      ...(!isAuthenticated
        ? {
            guestAccessKey: guestKey,
            ...(form.guestEmail.trim() ? { email: form.guestEmail.trim() } : {}),
          }
        : {}),
    };
    try {
      const statusData = await startOnlinePayment(
        apiClient,
        payload,
        isAuthenticated ? token : undefined,
      );
      const updated = saveOnlineSession({ ...session, status: statusData });
      setOnlineSession(updated);
      setOnlineStatus(statusData);
      if (statusData?.state === "PAID" && sameCart(cartItems, updated.lines)) {
        clearCart();
      }
      window.scrollTo(0, 0);
    } catch (e) {
      const status = e.response?.status;
      if (status === 409 || status === 400) {
        forgetOnlineSession();
        setQuote(null);
        setAccepted(false);
        setError(
          apiMessage(
            e,
            tr(
              "Le tarif ou la disponibilité a changé. Vérifiez le nouveau total avant de payer.",
              "The price or availability changed. Check the new total before paying.",
            ),
          ),
        );
        focusTitle();
      } else {
        setOnlineSession(session);
        setOnlineStatus(null);
        window.scrollTo(0, 0);
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function submit(event) {
    if (onlineEnabled) return submitOnline(event);
    event.preventDefault();
    if (lock.current || !accepted || !reviewing || uncertain) return;
    const payload = {
      canalEntree: entryChannel(),
      nomClient: form.nom.trim(),
      telephone: form.telephone.trim(),
      modeReception: form.mode,
      adresseLivraison: delivery
        ? `${form.ville.trim()} — ${form.adresse.trim()}`
        : "Retrait en boutique — Akwa, Douala",
      montantTotal: quote.montantArticles,
      lignes: quote.lignes.map(
        ({ produitId, nomProduit, quantite, prixUnitaire }) => ({
          produitId,
          nomProduit,
          quantite,
          prixUnitaire,
        }),
      ),
      ...(!isAuthenticated && form.createAccount
        ? { email: form.email.trim() }
        : {}),
    };
    let attempt;
    try {
      payload.requestId = newRequestId();
      if (!isAuthenticated && !form.createAccount) {
        payload.guestAccessKey = newGuestKey();
        if (form.guestEmail.trim()) payload.guestEmail = form.guestEmail.trim();
      }
      attempt = saveAttempt(
        payload,
        isAuthenticated ? "/commandes" : "/commandes/checkout",
        isAuthenticated ? user.id : null,
      );
      setPending(attempt);
    } catch {
      setError(
        tr(
          "Le navigateur ne peut pas préparer et conserver votre tentative. Utilisez un navigateur compatible et autorisez le stockage de session avant de commander.",
          "Your browser cannot prepare and save this attempt. Use a compatible browser and allow session storage before ordering.",
        ),
      );
      return;
    }
    await sendAttempt(attempt);
  }
  if (onlineSession)
    return (
      <OnlinePaymentStatus
        session={onlineSession}
        initialStatus={onlineStatus}
        token={token}
        isAuthenticated={isAuthenticated}
        onStatusUpdate={handleOnlineStatusUpdate}
        onReset={() => {
          setOnlineSession(null);
          setOnlineStatus(null);
          setQuote(null);
          setAccepted(false);
        }}
      />
    );
  if (success)
    return (
      <Confirmation
        number={success.order.numeroSuivi}
        orderId={success.order.id}
        canTrack={success.canTrack}
        guestKey={success.guestKey}
        guestAccess={success.guestAccess}
      />
    );
  if (uncertain && pending)
    return (
      <>
        <div className="e-wrap e-checkout-page">
          <h1 ref={heading} tabIndex={-1}>
            {tr("Reprendre votre commande", "Resume your order")}
          </h1>
          <p>
            {tr(
              "Une tentative est en attente de confirmation. Nous conservons votre sélection initiale pour éviter une commande en double.",
              "An attempt is awaiting confirmation. We keep your original selection to avoid a duplicate order.",
            )}
          </p>
          {error && (
            <p className="e-form-error" role="alert">
              {error}
            </p>
          )}
          {pending.invalid ? (
            <p>
              {tr(
                "La tentative enregistrée est illisible. Consultez votre suivi ou contactez la boutique.",
                "The saved attempt cannot be read. Check your orders or contact the shop.",
              )}
            </p>
          ) : (
            <form
              className="e-form"
              onSubmit={(e) => {
                e.preventDefault();
                sendAttempt(pending);
              }}
            >
              <p>
                <strong>{formatFCFA(pending.payload.montantTotal)}</strong> ·{" "}
                {pending.payload.lignes.length} {tr("référence(s)", "item(s)")}
              </p>
              {pending.path === "/commandes/checkout" &&
                pending.payload.email && (
                  <label className="e-field">
                    {tr(
                      "Mot de passe choisi pour cette commande",
                      "Password chosen for this order",
                    )}
                    <input
                      type="password"
                      autoComplete="current-password"
                      required
                      minLength={8}
                      value={form.password}
                      onChange={(e) =>
                        setForm({ ...form, password: e.target.value })
                      }
                    />
                    <small>
                      {tr(
                        "Votre mot de passe n’est pas enregistré dans cette tentative.",
                        "Your password is not stored in this attempt.",
                      )}
                    </small>
                  </label>
                )}
              <button className="e-btn" disabled={busy}>
                {busy
                  ? tr("Vérification…", "Checking…")
                  : tr("Reprendre cette tentative", "Resume this attempt")}
              </button>
            </form>
          )}
          <div className="e-actions">
            <Link to="/login?returnTo=%2Fcheckout">
              {tr("Me connecter", "Sign in")}
            </Link>
            <Link to="/commandes">
              {tr("Consulter mes commandes", "View my orders")}
            </Link>
            <Link to="/contact">
              {tr("Contacter la boutique", "Contact the shop")}
            </Link>
          </div>
        </div>
        <Footer />
      </>
    );
  if (!cartItems.length) return <Cart />;
  const input = (name, label, options = {}) => (
    <label className="e-field">
      {label}
      <input
        name={name}
        value={form[name]}
        onChange={change}
        required
        {...options}
      />
    </label>
  );
  return (
    <>
      <div className="e-wrap e-checkout-page">
        <Crumbs title={tr("Votre commande", "Your order")} />
        <nav
          className="e-checkout-steps"
          aria-label={tr("Étapes de commande", "Order steps")}
        >
          <Link to="/panier">
            1 <span>{tr("Panier", "Cart")}</span>
          </Link>
          <span aria-current={!reviewing ? "step" : undefined}>
            2 <span>{tr("Réception", "Delivery")}</span>
          </span>
          <span aria-current={reviewing ? "step" : undefined}>
            3 <span>{tr("Vérification", "Review")}</span>
          </span>
        </nav>
        <div className="e-page-lead">
          <h1 ref={heading} tabIndex={-1}>
            {reviewing
              ? tr("Une dernière vérification", "One final check")
              : tr(
                  "Comment recevoir votre commande ?",
                  "How would you like to receive your order?",
                )}
          </h1>
          <p>
            {reviewing
              ? tr(
                  "Relisez les références, les quantités et vos coordonnées.",
                  "Check the products, quantities and your contact details.",
                )
              : tr(
                  "Vos articles, à retirer en boutique ou à faire livrer.",
                  "Collect your items at the shop or request delivery.",
                )}
          </p>
        </div>
        {error && (
          <div className="e-form-error" role="alert">
            {error}
            <div className="e-actions">
              <Link to="/panier">{tr("Revoir mon panier", "Review cart")}</Link>
              <Link
                to={uncertain ? "/commandes" : "/login?returnTo=%2Fcheckout"}
              >
                {uncertain
                  ? tr("Consulter mes commandes", "View my orders")
                  : tr("Me connecter", "Sign in")}
              </Link>
              {uncertain && (
                <Link to="/contact">
                  {tr("Contacter la boutique", "Contact the shop")}
                </Link>
              )}
            </div>
          </div>
        )}
        <div className="e-checkout-layout">
          <section>
            {!reviewing ? (
              <form className="e-form" onSubmit={review}>
                <fieldset disabled={busy || uncertain}>
                  <legend>{tr("Mode de réception", "Delivery method")}</legend>
                  {onlineEnabled ? (
                    <div className="e-reception-options e-reception-options--three">
                      <label className="e-reception-option">
                        <input
                          type="radio"
                          name="destinationKind"
                          value="PICKUP"
                          checked={form.destinationKind === "PICKUP"}
                          onChange={change}
                        />
                        {createElement(Store, { size: 24 })}
                        <strong>{tr("Retrait à Akwa", "Collect at Akwa")}</strong>
                        <span>
                          {tr(
                            "Camp Yabassi, Douala — Gratuit.",
                            "Camp Yabassi, Douala — Free.",
                          )}
                        </span>
                      </label>
                      {onlineZones.length > 0 && (
                        <label className="e-reception-option">
                          <input
                            type="radio"
                            name="destinationKind"
                            value="STOP"
                            checked={form.destinationKind === "STOP"}
                            onChange={change}
                          />
                          {createElement(Truck, { size: 24 })}
                          <strong>
                            {tr("Livraison moto (carrefour)", "Moto delivery (junction)")}
                          </strong>
                          <span>
                            {tr(
                              "Tarif fixe selon la zone et le carrefour.",
                              "Fixed fee by zone and junction.",
                            )}
                          </span>
                        </label>
                      )}
                      {onlineOptions.deliveryToAddress && onlineZones.length > 0 && (
                        <label className="e-reception-option">
                          <input
                            type="radio"
                            name="destinationKind"
                            value="ADDRESS"
                            checked={form.destinationKind === "ADDRESS"}
                            onChange={change}
                          />
                          {createElement(MapPin, { size: 24 })}
                          <strong>
                            {tr("Livraison moto (adresse)", "Moto delivery (address)")}
                          </strong>
                          <span>
                            {tr(
                              "Calculé sur trajet moto selon votre position.",
                              "Calculated from moto route to your position.",
                            )}
                          </span>
                        </label>
                      )}
                    </div>
                  ) : (
                    <div className="e-reception-options">
                      {[
                        [
                          "RETRAIT_MAGASIN",
                          Store,
                          tr("Retrait à Akwa", "Collect at Akwa"),
                          tr(
                            "Camp Yabassi, Douala. Attendez l’avis de disponibilité.",
                            "Camp Yabassi, Douala. Wait for confirmation before collecting.",
                          ),
                        ],
                        [
                          "LIVRAISON",
                          Truck,
                          tr("Livraison", "Delivery"),
                          tr(
                            "Adresse et frais à confirmer avec la boutique.",
                            "Address and delivery fees to be confirmed with the shop.",
                          ),
                        ],
                      ].map(([value, Icon, title, description]) => (
                        <label className="e-reception-option" key={value}>
                          <input
                            type="radio"
                            name="mode"
                            value={value}
                            checked={form.mode === value}
                            onChange={change}
                          />
                          {createElement(Icon, { size: 24 })}
                          <strong>{title}</strong>
                          <span>{description}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </fieldset>
                {onlineEnabled && delivery && onlineZones.length > 0 && (
                  <fieldset disabled={busy || uncertain}>
                    <legend>
                      {form.destinationKind === "STOP"
                        ? tr("Zone et carrefour", "Zone and junction")
                        : tr("Zone et adresse exacte", "Zone and exact address")}
                    </legend>
                    <div className="e-field-grid">
                      <label className="e-field">
                        {tr("Zone desservie", "Covered zone")}
                        <select
                          name="zoneId"
                          value={activeZone?.id || ""}
                          onChange={(e) => {
                            const nextZone = onlineZones.find(
                              (z) => z.id === e.target.value,
                            );
                            setForm((prev) => ({
                              ...prev,
                              zoneId: e.target.value,
                              stopId: nextZone?.stops?.[0]?.id || "",
                            }));
                          }}
                        >
                          {onlineZones.map((zone) => (
                            <option key={zone.id} value={zone.id}>
                              {zone.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      {form.destinationKind === "STOP" && (
                        <label className="e-field">
                          {tr("Carrefour / point de remise", "Junction / pickup stop")}
                          <select
                            name="stopId"
                            value={
                              form.stopId || activeZone?.stops?.[0]?.id || ""
                            }
                            onChange={change}
                          >
                            {(activeZone?.stops || []).map((stop) => (
                              <option key={stop.id} value={stop.id}>
                                {stop.label} — {formatFCFA(stop.priceXaf)}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </div>
                    {form.destinationKind === "ADDRESS" && (
                      <>
                        {input(
                          "landmark",
                          tr(
                            "Repère précis pour le livreur",
                            "Exact landmark for the courier",
                          ),
                          { maxLength: 120 },
                        )}
                        <div className="e-field-grid">
                          {input("lat", tr("Latitude GPS", "GPS latitude"), {
                            inputMode: "decimal",
                            placeholder: "4.051056",
                          })}
                          {input("lng", tr("Longitude GPS", "GPS longitude"), {
                            inputMode: "decimal",
                            placeholder: "9.767869",
                          })}
                        </div>
                        <button
                          type="button"
                          className="e-text-button"
                          disabled={geoBusy}
                          onClick={requestGeolocation}
                        >
                          <MapPin size={15} />{" "}
                          {geoBusy
                            ? tr("Localisation…", "Locating…")
                            : tr(
                                "Utiliser ma position GPS",
                                "Use my GPS location",
                              )}
                        </button>
                      </>
                    )}
                  </fieldset>
                )}
                <fieldset disabled={busy || uncertain}>
                  <legend>{tr("Vos coordonnées", "Contact details")}</legend>
                  <div className="e-field-grid">
                    {input("nom", tr("Nom complet", "Full name"), {
                      minLength: 2,
                      autoComplete: "name",
                    })}
                    {input("telephone", tr("Téléphone", "Phone"), {
                      type: "tel",
                      minLength: 6,
                      autoComplete: "tel",
                    })}
                  </div>
                  {!isAuthenticated && !form.createAccount && (
                    <>
                      {input(
                        "guestEmail",
                        tr(
                          "Email de suivi (facultatif)",
                          "Tracking email (optional)",
                        ),
                        {
                          type: "email",
                          required: false,
                          maxLength: 254,
                          autoComplete: "email",
                        },
                      )}
                      <p className="e-field-help">
                        {tr(
                          "Pour retrouver votre suivi si vous perdez le lien privé. Vérifiez votre adresse : elle recevra le code de récupération. Aucun compte n’est créé.",
                          "Recover tracking if you lose the private link. Check your address: it will receive recovery codes. No account is created.",
                        )}
                      </p>
                    </>
                  )}
                  {!onlineEnabled && delivery && (
                    <>
                      {input("ville", tr("Ville", "City"), {
                        autoComplete: "address-level2",
                      })}
                      {input(
                        "adresse",
                        tr(
                          "Quartier, adresse et repère",
                          "Street address and landmark",
                        ),
                        { autoComplete: "street-address" },
                      )}
                      <p className="e-field-help">
                        {tr(
                          "La boutique vous confirmera la zone desservie, les frais et le délai.",
                          "The shop will confirm coverage, delivery fees and timing.",
                        )}
                      </p>
                    </>
                  )}
                </fieldset>
                {onlineEnabled && (
                  <fieldset disabled={busy || uncertain} className="e-online-payer">
                    <legend>
                      <Smartphone size={18} />{" "}
                      {tr("Paiement Orange Money", "Orange Money payment")}
                    </legend>
                    {(onlineOptions.environment === "sandbox" ||
                      onlineOptions.environment === "simulation") && (
                      <p className="e-online-sandbox-banner" role="status">
                        <ShieldCheck size={16} />
                        <span>
                          {tr(
                            "Mode test Sandbox — aucun débit réel.",
                            "Sandbox test mode — no real charge.",
                          )}
                        </span>
                      </p>
                    )}
                    <label className="e-check">
                      <input
                        type="checkbox"
                        checked={form.payerSameAsPhone}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            payerSameAsPhone: e.target.checked,
                            payer: e.target.checked ? prev.telephone : prev.payer,
                          }))
                        }
                      />
                      <span>
                        {tr(
                          "Le numéro Orange Money à débiter est identique au téléphone de contact.",
                          "The Orange Money number to charge matches my contact phone.",
                        )}
                      </span>
                    </label>
                    {!form.payerSameAsPhone &&
                      input(
                        "payer",
                        tr(
                          "Numéro Orange Money à débiter",
                          "Orange Money number to charge",
                        ),
                        {
                          type: "tel",
                          inputMode: "numeric",
                          placeholder: "690000000",
                        },
                      )}
                    <p className="e-field-help">
                      {tr(
                        `Bénéficiaire : ${onlineOptions.beneficiary || "NEWOTEG"}. Ne saisissez jamais votre code PIN Orange Money sur le site web : la validation se fait sur votre téléphone.`,
                        `Beneficiary: ${onlineOptions.beneficiary || "NEWOTEG"}. Never enter your Orange Money PIN on the website: approve on your phone.`,
                      )}
                    </p>
                  </fieldset>
                )}
                {!isAuthenticated && !onlineEnabled && (
                  <fieldset disabled={busy || uncertain}>
                    <legend>
                      {tr(
                        "Compte client (facultatif)",
                        "Customer account (optional)",
                      )}
                    </legend>
                    <p>
                      {tr("Déjà client ?", "Already a customer?")}{" "}
                      <Link to="/login?returnTo=%2Fcheckout">
                        {tr("Se connecter", "Sign in")}
                      </Link>
                    </p>
                    <label className="e-check">
                      <input
                        type="checkbox"
                        checked={form.createAccount}
                        onChange={(event) =>
                          setForm({
                            ...form,
                            createAccount: event.target.checked,
                          })
                        }
                      />
                      <span>
                        {tr(
                          "Je souhaite créer un compte pour mes prochaines commandes.",
                          "I would like to create an account for future orders.",
                        )}
                      </span>
                    </label>
                    {form.createAccount ? (
                      <>
                        {input("email", tr("Adresse e-mail", "Email address"), {
                          type: "email",
                          autoComplete: "email",
                        })}
                        {input(
                          "password",
                          tr("Créer un mot de passe", "Create a password"),
                          {
                            type: "password",
                            minLength: 8,
                            pattern: "(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{8,}",
                            autoComplete: "new-password",
                            "aria-describedby": "password-help",
                          },
                        )}
                        <p className="e-field-help" id="password-help">
                          {tr(
                            "8 caractères minimum, une majuscule, une minuscule et un chiffre. Le compte sera créé avec la commande.",
                            "At least 8 characters with uppercase, lowercase and a number. Your account will be created with the order.",
                          )}
                        </p>
                      </>
                    ) : (
                      <p className="e-field-help">
                        {tr(
                          "Vous pouvez continuer comme invité, sans e-mail ni mot de passe.",
                          "You can continue as a guest, without an email or password.",
                        )}
                      </p>
                    )}
                  </fieldset>
                )}
                <button className="e-btn" disabled={busy || uncertain}>
                  {busy
                    ? tr("Vérification…", "Checking…")
                    : tr("Vérifier ma sélection", "Review my selection")}
                  <ArrowRight size={18} />
                </button>
              </form>
            ) : (
              <form onSubmit={submit} className="e-form e-review">
                {priceChanged && (
                  <p className="e-note e-gold-note" role="status">
                    {tr(
                      "Un tarif a été actualisé depuis l’ajout au panier. Les prix ci-dessous sont ceux du catalogue au moment de la vérification.",
                      "A price has changed since you added items. The prices below reflect the catalogue at the time of review.",
                    )}
                  </p>
                )}
                <h2>{tr("Votre sélection", "Your selection")}</h2>
                {quote.lignes.map((line) => (
                  <div className="e-review-line" key={line.produitId}>
                    <div>
                      <Link to={`/product/${line.produitId}`}>
                        {line.nomProduit}
                      </Link>
                      <small>
                        {line.quantite} × {formatFCFA(line.prixUnitaire)}
                      </small>
                    </div>
                    <strong>
                      {formatFCFA(line.quantite * line.prixUnitaire)}
                    </strong>
                  </div>
                ))}
                <div className="e-review-contact">
                  <div>
                    <h2>
                      {delivery
                        ? tr("Livraison", "Delivery")
                        : tr("Retrait en boutique", "Shop pickup")}
                    </h2>
                    <p>
                      {form.nom}
                      <br />
                      {form.telephone}
                      <br />
                      {onlineEnabled
                        ? quote.shipping?.label || "Akwa • Camp Yabassi"
                        : delivery
                          ? `${form.ville} — ${form.adresse}`
                          : "Akwa, Douala"}
                    </p>
                  </div>
                  <button
                    className="e-text-button"
                    type="button"
                    disabled={busy || uncertain}
                    onClick={() => {
                      setQuote(null);
                      setAccepted(false);
                      setError("");
                      focusTitle();
                    }}
                  >
                    {tr("Modifier", "Edit")}
                  </button>
                </div>
                {onlineEnabled && (
                  <div className="e-online-receipt-meta">
                    <div>
                      <span>{tr("Sous-total articles", "Items subtotal")}</span>
                      <strong>{formatFCFA(quote.montantArticles)}</strong>
                    </div>
                    <div>
                      <span>{tr("Livraison moto", "Moto delivery")}</span>
                      <strong>
                        {quote.fraisLivraison > 0
                          ? formatFCFA(quote.fraisLivraison)
                          : tr("Gratuite (retrait)", "Free (pickup)")}
                      </strong>
                    </div>
                    <div className="e-total">
                      <span>{tr("Total à payer TTC", "Total to pay")}</span>
                      <strong>{formatFCFA(quote.totalXaf)}</strong>
                    </div>
                    <div>
                      <span>{tr("Bénéficiaire", "Beneficiary")}</span>
                      <span>{onlineOptions.beneficiary || "NEWOTEG"}</span>
                    </div>
                    <div>
                      <span>{tr("Validité du devis", "Quote validity")}</span>
                      <span>{tr("5 minutes", "5 minutes")}</span>
                    </div>
                  </div>
                )}
                <label className="e-check e-review-accept">
                  <input
                    type="checkbox"
                    checked={accepted}
                    disabled={busy || uncertain}
                    onChange={(e) => setAccepted(e.target.checked)}
                    required
                  />
                  <span>
                    {onlineEnabled
                      ? tr(
                          "J’ai vérifié mes articles, le mode de réception et le montant total TTC avant de lancer la demande Orange Money.",
                          "I have checked my items, delivery option and total amount before launching the Orange Money request.",
                        )
                      : tr(
                          "J’ai vérifié mes articles et le montant. Je comprends que les modalités de réception et les frais éventuels restent à confirmer.",
                          "I have checked my items and the amount. Delivery arrangements and any additional fees still need confirmation.",
                        )}
                  </span>
                </label>
                <p className="e-field-help">
                  {onlineEnabled ? (
                    tr(
                      "Vous confirmerez le débit directement sur votre téléphone Orange Money. Un code de remise à 6 chiffres distinct du PIN vous sera communiqué après préparation.",
                      "You will approve the payment directly on your Orange Money phone. A separate 6-digit handover code will be issued after preparation.",
                    )
                  ) : (
                    <>
                      {tr(
                        "En enregistrant cette commande, vous acceptez les",
                        "By recording this order, you accept the",
                      )}{" "}
                      <Link to="/terms">
                        {tr("conditions d’utilisation", "terms of use")}
                      </Link>
                      .{" "}
                      {tr(
                        "Aucun paiement en ligne à cette étape.",
                        "No online payment at this stage.",
                      )}
                    </>
                  )}
                </p>
                <button
                  className="e-btn"
                  disabled={!accepted || busy || uncertain}
                >
                  {busy
                    ? onlineEnabled
                      ? tr("Lancement du paiement…", "Starting payment…")
                      : tr("Enregistrement…", "Recording…")
                    : onlineEnabled
                      ? tr(
                          `Payer ${formatFCFA(quote.totalXaf)} avec Orange Money`,
                          `Pay ${formatFCFA(quote.totalXaf)} with Orange Money`,
                        )
                      : tr("Enregistrer ma commande", "Record my order")}
                  <ArrowRight size={18} />
                </button>
              </form>
            )}
          </section>
          <aside className="e-summary">
            <span className="e-eyebrow">
              {tr("Votre sélection", "Your selection")}
            </span>
            <h2>
              {cartItems.reduce((n, i) => n + i.quantity, 0)}{" "}
              {tr("article(s)", "item(s)")}
            </h2>
            <div>
              <span>{tr("Montant des articles", "Items subtotal")}</span>
              <strong>
                {formatFCFA(reviewing ? quote.montantArticles : cartTotal)}
              </strong>
            </div>
            <div ref={feeRef}>
              <span>
                {delivery
                  ? tr("Frais de livraison", "Delivery fees")
                  : tr("Réception", "Collection")}
              </span>
              <span>
                {onlineEnabled && reviewing
                  ? quote.fraisLivraison > 0
                    ? formatFCFA(quote.fraisLivraison)
                    : tr("Gratuit", "Free")
                  : delivery
                    ? tr("À confirmer", "To confirm")
                    : tr("En boutique", "At the shop")}
              </span>
            </div>
            {onlineEnabled && reviewing && (
              <div className="e-total">
                <span>{tr("Total TTC", "Total")}</span>
                <strong>{formatFCFA(quote.totalXaf)}</strong>
              </div>
            )}
            <p>
              {onlineEnabled
                ? tr(
                    "Le montant total est verrouillé avant l’envoi de la demande Orange Money. Le stock est réservé pendant 15 minutes.",
                    "The total amount is locked before sending the Orange Money request. Stock is reserved for 15 minutes.",
                  )
                : tr(
                    "La boutique vous accompagne pour finaliser votre commande. L’enregistrement ne constitue pas un paiement.",
                    "The shop will help you complete your order. Recording an order is not a payment.",
                  )}
            </p>
            <Link to="/panier">
              {tr("Modifier mon panier", "Edit my cart")}
            </Link>
          </aside>
        </div>
      </div>
      <Footer />
    </>
  );
}

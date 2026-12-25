import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Check,
  Clock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  AlertCircle,
  Copy as CopyIcon,
} from "lucide-react";
import apiClient from "../utils/apiClient";
import { formatFCFA } from "../utils/formatFCFA";
import { useI18n } from "../context/I18nContext";
import { apiMessage, orderDate } from "./orderData";
import { newRequestId } from "./orderAttempt";
import { privateTrackingLink } from "./guestAccess";
import {
  classifyOnlineState,
  fetchOnlineStatus,
  forgetOnlineSession,
  normalizeCameroonPhone,
  retryOnlinePayment,
} from "./onlineCheckout";
import Footer from "./Footer";

function formatCountdown(targetIso, nowMs) {
  if (!targetIso) return "";
  const remaining = Math.max(0, Math.floor((Date.parse(targetIso) - nowMs) / 1000));
  const min = Math.floor(remaining / 60);
  const sec = String(remaining % 60).padStart(2, "0");
  return `${min}:${sec}`;
}

export default function OnlinePaymentStatus({
  session,
  initialStatus,
  token,
  isAuthenticated,
  onStatusUpdate,
  onReset,
}) {
  const { lang } = useI18n();
  const tr = useCallback((fr, en) => (lang === "en" ? en : fr), [lang]);
  const [status, setStatus] = useState(initialStatus || session?.status || null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retryPhone, setRetryPhone] = useState(session?.payer || "");
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const inFlight = useRef(false);
  const retryAttemptId = useRef("");

  const viewState = classifyOnlineState(status);
  const environment = status?.attempt?.environment || session?.environment || "";
  const isTestEnv = environment === "sandbox" || environment === "simulation";
  const beneficiary = session?.beneficiary || "NEWOTEG";
  const itemsXaf = status?.itemsXaf ?? session?.itemsXaf ?? 0;
  const deliveryXaf = status?.deliveryXaf ?? session?.deliveryXaf ?? 0;
  const totalXaf = status?.totalXaf ?? session?.totalXaf ?? itemsXaf + deliveryXaf;
  const guestLink = session?.guestKey
    ? privateTrackingLink(session.guestKey)
    : "";

  const applyStatus = useCallback(
    (next) => {
      if (!next) return;
      setStatus(next);
      onStatusUpdate?.(next);
    },
    [onStatusUpdate],
  );

  const refresh = useCallback(
    async (silent = false) => {
      if (inFlight.current || !session?.requestId) return;
      inFlight.current = true;
      if (!silent) {
        setBusy(true);
        setError("");
      }
      try {
        const next = await fetchOnlineStatus(
          apiClient,
          {
            requestId: session.requestId,
            actionKey: isAuthenticated ? undefined : session.actionKey,
          },
          token,
        );
        applyStatus(next);
      } catch (e) {
        if (!silent) {
          setError(
            apiMessage(
              e,
              tr(
                "Impossible d’actualiser le statut pour le moment. Réessayez dans quelques instants.",
                "Unable to refresh status right now. Please try again shortly.",
              ),
            ),
          );
        }
      } finally {
        inFlight.current = false;
        if (!silent) setBusy(false);
      }
    },
    [applyStatus, isAuthenticated, session?.actionKey, session?.requestId, token, tr],
  );

  useEffect(() => {
    const shouldPollFast = viewState === "PENDING";
    const shouldPollCode =
      viewState === "PAID" &&
      !status?.handoverCode &&
      status?.fulfilment !== "LIVREE";
    if (!shouldPollFast && !shouldPollCode) return undefined;

    const intervalMs = shouldPollFast ? 3000 : 10000;
    const id = window.setInterval(() => {
      refresh(true);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [refresh, status?.fulfilment, status?.handoverCode, viewState]);

  useEffect(() => {
    if (viewState !== "PENDING" || !status?.reservedUntil) return undefined;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [status?.reservedUntil, viewState]);

  async function handleRetry(event) {
    event.preventDefault();
    const payer = normalizeCameroonPhone(retryPhone);
    if (!payer) {
      setError(
        tr(
          "Saisissez un numéro Orange Money valide à 9 chiffres (ex. 690000000).",
          "Enter a valid 9-digit Orange Money number (e.g. 690000000).",
        ),
      );
      return;
    }
    setBusy(true);
    setError("");
    if (!retryAttemptId.current) retryAttemptId.current = newRequestId();
    try {
      const next = await retryOnlinePayment(
        apiClient,
        {
          requestId: session.requestId,
          actionKey: isAuthenticated ? undefined : session.actionKey,
          attemptId: retryAttemptId.current,
          payer,
        },
        token,
      );
      retryAttemptId.current = "";
      applyStatus(next);
    } catch (e) {
      setError(
        apiMessage(
          e,
          tr(
            "La nouvelle demande n’a pas pu être envoyée. Vérifiez le statut avant de recommencer.",
            "The new request could not be sent. Check status before trying again.",
          ),
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  function handleDone() {
    forgetOnlineSession();
    onReset?.();
  }

  const countdown =
    viewState === "PENDING" ? formatCountdown(status?.reservedUntil, nowMs) : "";

  return (
    <>
      <div className="e-wrap e-confirmation-page">
        <div className="e-page-lead">
          <h1>
            {viewState === "PAID"
              ? tr("Paiement confirmé", "Payment confirmed")
              : viewState === "RETRYABLE"
                ? tr("Paiement non abouti", "Payment not completed")
                : viewState === "CANCELLED"
                  ? tr("Commande annulée", "Order cancelled")
                  : viewState === "REFUND_PENDING"
                    ? tr("Remboursement en cours", "Refund in progress")
                    : viewState === "REFUNDED"
                      ? tr("Commande remboursée", "Order refunded")
                      : tr(
                          "Confirmation Orange Money en attente",
                          "Awaiting Orange Money confirmation",
                        )}
          </h1>
          <p>
            {status?.reference
              ? `${tr("Référence", "Reference")} : ${status.reference}`
              : tr(
                  "Votre demande est enregistrée. Suivez son état ici sans quitter la page.",
                  "Your request is saved. Track its status here.",
                )}
          </p>
        </div>

        {isTestEnv && (
          <div className="e-online-sandbox-banner" role="status">
            <ShieldCheck size={18} />
            <span>
              {tr(
                "Mode test Sandbox — aucun débit réel n’est effectué.",
                "Sandbox test mode — no real charge is made.",
              )}
            </span>
          </div>
        )}

        {error && (
          <p className="e-form-error" role="alert">
            {error}
          </p>
        )}

        <div className="e-confirmation-layout">
          <section className="e-confirmation-note e-online-status-card">
            {viewState === "PAID" && (
              <>
                <div className="e-success-icon">
                  <Check size={32} />
                </div>
                <h2>
                  {tr(
                    "Votre règlement est confirmé par le serveur",
                    "Your payment is confirmed",
                  )}
                </h2>
                <div className="e-order-id">
                  <small>{tr("Numéro de commande", "Order number")}</small>
                  <strong>{status?.reference}</strong>
                  <span className="e-stock e-stock--in">
                    {status?.receipt?.id
                      ? `${tr("Reçu", "Receipt")} ${status.receipt.id.slice(0, 8).toUpperCase()}`
                      : tr("Payée", "Paid")}
                  </span>
                </div>

                {status?.handoverCode ? (
                  <div className="e-handover-code" role="status">
                    <small>
                      {tr(
                        "Code de remise du colis (à usage unique)",
                        "Single-use handover code",
                      )}
                    </small>
                    <strong>{status.handoverCode}</strong>
                    <p>
                      {tr(
                        "Ce code est différent de votre code secret Orange Money. Remettez-le uniquement lors du retrait en boutique ou au livreur.",
                        "This code is different from your Orange Money PIN. Share it only at collection or with the courier.",
                      )}
                    </p>
                  </div>
                ) : status?.fulfilment === "LIVREE" ? (
                  <div className="e-note">
                    {tr(
                      "Colis remis avec succès. Merci pour votre confiance.",
                      "Order handed over successfully. Thank you.",
                    )}
                  </div>
                ) : (
                  <div className="e-note e-gold-note">
                    {tr(
                      "Préparation en cours à la boutique. Votre code de remise à 6 chiffres apparaîtra ici dès que le colis sera prêt.",
                      "Preparation is in progress. Your 6-digit handover code will appear here once ready.",
                    )}
                  </div>
                )}

                <div className="e-online-receipt-meta">
                  <div>
                    <span>{tr("Articles", "Items")}</span>
                    <strong>{formatFCFA(itemsXaf)}</strong>
                  </div>
                  <div>
                    <span>{tr("Livraison", "Delivery")}</span>
                    <strong>
                      {deliveryXaf > 0
                        ? formatFCFA(deliveryXaf)
                        : tr("Gratuite (retrait)", "Free (pickup)")}
                    </strong>
                  </div>
                  <div className="e-total">
                    <span>{tr("Total payé", "Total paid")}</span>
                    <strong>{formatFCFA(totalXaf)}</strong>
                  </div>
                  {status?.receipt?.paidAt && (
                    <div>
                      <span>{tr("Date de paiement", "Paid on")}</span>
                      <span>{orderDate(status.receipt.paidAt, lang)}</span>
                    </div>
                  )}
                </div>

                <div className="e-actions">
                  {guestLink ? (
                    <Link
                      className="e-btn"
                      to={`/suivi-invite#acces=${session.guestKey}`}
                    >
                      {tr("Voir mon suivi privé", "View my private tracking")}
                    </Link>
                  ) : isAuthenticated && status?.commandeId ? (
                    <Link
                      className="e-btn"
                      to={`/commandes/${status.commandeId}`}
                    >
                      {tr("Voir le suivi", "Track order")}
                    </Link>
                  ) : null}
                  <button
                    type="button"
                    className="e-text-button"
                    disabled={busy}
                    onClick={() => refresh(false)}
                  >
                    <RefreshCw size={15} />{" "}
                    {tr("Actualiser", "Refresh")}
                  </button>
                  <button
                    type="button"
                    className="e-text-button"
                    onClick={handleDone}
                  >
                    {tr("Nouvelle commande", "New order")}
                  </button>
                </div>

                {guestLink && (
                  <div className="e-private-link">
                    <p>
                      {tr(
                        "Conservez ce lien privé pour suivre votre colis et retrouver votre code de remise.",
                        "Keep this private link to track your parcel and view your handover code.",
                      )}
                    </p>
                    <label className="e-field">
                      {tr("Votre lien de suivi", "Your tracking link")}
                      <input
                        readOnly
                        value={guestLink}
                        onFocus={(e) => e.target.select()}
                      />
                    </label>
                    <button
                      type="button"
                      className="e-text-button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(guestLink);
                          setCopied(true);
                        } catch {
                          setCopied(false);
                        }
                      }}
                    >
                      <CopyIcon size={14} />{" "}
                      {copied
                        ? tr("Lien copié", "Link copied")
                        : tr("Copier le lien", "Copy link")}
                    </button>
                  </div>
                )}
              </>
            )}

            {viewState === "PENDING" && (
              <>
                <div className="e-online-icon e-online-icon--pending">
                  <Smartphone size={28} />
                </div>
                <h2>
                  {tr(
                    "Validez la demande sur votre téléphone",
                    "Approve the request on your phone",
                  )}
                </h2>
                <p>
                  {tr(
                    `Une demande de paiement Orange Money de ${formatFCFA(totalXaf)} pour ${beneficiary} est en cours${status?.attempt?.payerSuffix ? ` sur le numéro •••${status.attempt.payerSuffix}` : ""}.`,
                    `An Orange Money request of ${formatFCFA(totalXaf)} for ${beneficiary} is pending${status?.attempt?.payerSuffix ? ` on •••${status.attempt.payerSuffix}` : ""}.`,
                  )}
                </p>
                <div className="e-note e-gold-note">
                  {tr(
                    "Ne saisissez jamais votre code PIN Orange Money sur le site web. La validation se fait uniquement sur l’écran Orange Money de votre téléphone.",
                    "Never enter your Orange Money PIN on the website. Confirm only on your phone.",
                  )}
                </div>
                {countdown && (
                  <p className="e-online-countdown" role="status">
                    <Clock size={16} />{" "}
                    {tr(
                      `Stock réservé pendant encore ${countdown}`,
                      `Stock reserved for ${countdown}`,
                    )}
                  </p>
                )}
                <div className="e-actions">
                  <button
                    type="button"
                    className="e-btn"
                    disabled={busy}
                    onClick={() => refresh(false)}
                  >
                    <RefreshCw size={16} />
                    {busy
                      ? tr("Vérification…", "Checking…")
                      : tr("Actualiser le statut", "Refresh status")}
                  </button>
                </div>
              </>
            )}

            {viewState === "RETRYABLE" && (
              <>
                <div className="e-online-icon e-online-icon--warn">
                  <AlertCircle size={28} />
                </div>
                <h2>
                  {tr(
                    "La tentative précédente n’a pas abouti",
                    "The previous attempt did not complete",
                  )}
                </h2>
                <p>
                  {tr(
                    "Votre stock est encore réservé. Vérifiez le numéro Orange Money puis envoyez une nouvelle demande.",
                    "Your stock is still reserved. Check the Orange Money number and retry.",
                  )}
                </p>
                <form className="e-form" onSubmit={handleRetry}>
                  <label className="e-field">
                    {tr(
                      "Numéro Orange Money à débiter",
                      "Orange Money number to charge",
                    )}
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={retryPhone}
                      onChange={(e) => setRetryPhone(e.target.value)}
                      placeholder="690000000"
                      required
                    />
                  </label>
                  <div className="e-actions">
                    <button className="e-btn" disabled={busy}>
                      {busy
                        ? tr("Envoi…", "Sending…")
                        : tr("Relancer le paiement", "Retry payment")}
                    </button>
                    <button
                      type="button"
                      className="e-text-button"
                      disabled={busy}
                      onClick={() => refresh(false)}
                    >
                      {tr("Actualiser le statut", "Refresh status")}
                    </button>
                  </div>
                </form>
              </>
            )}

            {["CANCELLED", "REFUND_PENDING", "REFUNDED"].includes(viewState) && (
              <>
                <div className="e-online-icon e-online-icon--warn">
                  <AlertCircle size={28} />
                </div>
                <h2>
                  {viewState === "CANCELLED"
                    ? tr("La réservation a expiré ou a été annulée", "Reservation expired or cancelled")
                    : viewState === "REFUND_PENDING"
                      ? tr("Votre demande de remboursement est en traitement", "Your refund is being processed")
                      : tr("Le remboursement a été confirmé", "Your refund has been confirmed")}
                </h2>
                <p>
                  {viewState === "CANCELLED"
                    ? tr(
                        "Aucun règlement confirmé n’a été enregistré pour cette commande.",
                        "No confirmed payment was recorded for this order.",
                      )
                    : tr(
                        "Conservez votre référence de commande pour tout échange avec la boutique.",
                        "Keep your order reference for any follow-up with the shop.",
                      )}
                </p>
                <div className="e-actions">
                  <Link className="e-btn" to="/panier" onClick={handleDone}>
                    {tr("Retour au panier", "Back to cart")}
                  </Link>
                  <Link to="/catalogue" onClick={handleDone}>
                    {tr("Catalogue", "Catalogue")}
                  </Link>
                  <Link to="/contact">
                    {tr("Contacter la boutique", "Contact the shop")}
                  </Link>
                </div>
              </>
            )}
          </section>

          <aside className="e-summary">
            <span className="e-eyebrow">
              {tr("Récapitulatif", "Summary")}
            </span>
            <h2>{formatFCFA(totalXaf)}</h2>
            <div>
              <span>{tr("Articles", "Items")}</span>
              <strong>{formatFCFA(itemsXaf)}</strong>
            </div>
            <div>
              <span>{tr("Livraison", "Delivery")}</span>
              <strong>
                {deliveryXaf > 0
                  ? formatFCFA(deliveryXaf)
                  : tr("Retrait gratuit", "Free pickup")}
              </strong>
            </div>
            {session?.shipping?.label && (
              <p>{session.shipping.label}</p>
            )}
            <p>
              {tr("Bénéficiaire :", "Beneficiary:")}{" "}
              <strong>{beneficiary}</strong>
            </p>
          </aside>
        </div>
      </div>
      <Footer />
    </>
  );
}

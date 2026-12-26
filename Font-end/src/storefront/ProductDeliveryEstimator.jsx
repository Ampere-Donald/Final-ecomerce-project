import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MapPin, Truck, Store, ShieldCheck, MessageCircle } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import apiClient from "../utils/apiClient";
import { fetchOnlineOptions } from "./onlineCheckout";
import {
  CAMEROON_CITIES,
  DOUALA_QUARTIERS,
  estimateDeliverySummary,
} from "./boutiqueConversion.js";
import { Copy } from "./Elements";

let cachedOptionsPromise = null;
function loadOnlineOptionsOnce() {
  if (!cachedOptionsPromise) {
    cachedOptionsPromise = fetchOnlineOptions(apiClient);
  }
  return cachedOptionsPromise;
}

export default function ProductDeliveryEstimator({
  selection,
  onChange,
  unitPrice,
  quantity,
  whatsappHref,
  onWhatsappClick,
}) {
  const { lang } = useI18n();
  const tr = (fr, en) => (lang === "en" ? en : fr);
  const [onlineOptions, setOnlineOptions] = useState({ enabled: false });

  useEffect(() => {
    let active = true;
    loadOnlineOptionsOnce().then((opts) => {
      if (active && opts) setOnlineOptions(opts);
    });
    return () => {
      active = false;
    };
  }, []);

  const zones =
    onlineOptions.enabled === true && Array.isArray(onlineOptions.zones)
      ? onlineOptions.zones
      : [];
  const hasLiveZones = zones.length > 0;
  const activeZone =
    zones.find((z) => z.id === selection.zoneId) || zones[0] || null;
  const stops = Array.isArray(activeZone?.stops) ? activeZone.stops : [];

  const summary = estimateDeliverySummary({
    mode: selection.mode,
    city: selection.city,
    quartier: selection.quartier,
    onlineOptions,
    zoneId: activeZone?.id || "",
    stopId: selection.stopId || stops[0]?.id || "",
    unitPrice,
    quantity,
    lang,
  });

  const isDouala = selection.city === "Douala";

  return (
    <section
      className="e-delivery-estimator"
      aria-label={tr("Retrait et livraison", "Pickup and delivery")}
    >
      <div className="e-delivery-tabs" role="radiogroup" aria-label={tr("Mode de réception", "Receiving option")}>
        <button
          type="button"
          role="radio"
          aria-checked={selection.mode === "PICKUP"}
          className={selection.mode === "PICKUP" ? "is-active" : ""}
          onClick={() => onChange({ ...selection, mode: "PICKUP" })}
        >
          <Store size={16} aria-hidden="true" />
          <span><Copy fr="Retrait Akwa (gratuit)" en="Akwa pickup (free)" /></span>
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={selection.mode === "DELIVERY"}
          className={selection.mode === "DELIVERY" ? "is-active" : ""}
          onClick={() => onChange({ ...selection, mode: "DELIVERY" })}
        >
          <Truck size={16} aria-hidden="true" />
          <span><Copy fr="Livraison moto / agence" en="Moto / agency delivery" /></span>
        </button>
      </div>

      {selection.mode === "DELIVERY" && (
        <div className="e-delivery-controls">
          <label className="e-delivery-field">
            <span><Copy fr="Ville" en="City" /></span>
            <select
              value={selection.city}
              onChange={(e) => onChange({ ...selection, city: e.target.value })}
            >
              {CAMEROON_CITIES.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </label>

          {isDouala && hasLiveZones ? (
            <>
              <label className="e-delivery-field">
                <span><Copy fr="Zone Douala" en="Douala zone" /></span>
                <select
                  value={activeZone?.id || ""}
                  onChange={(e) => {
                    const nextZone = zones.find((z) => z.id === e.target.value);
                    onChange({
                      ...selection,
                      zoneId: e.target.value,
                      stopId: nextZone?.stops?.[0]?.id || "",
                    });
                  }}
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.label}
                    </option>
                  ))}
                </select>
              </label>
              {stops.length > 0 && (
                <label className="e-delivery-field">
                  <span><Copy fr="Point / quartier" en="Stop / district" /></span>
                  <select
                    value={selection.stopId || stops[0]?.id || ""}
                    onChange={(e) => onChange({ ...selection, stopId: e.target.value })}
                  >
                    {stops.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </>
          ) : isDouala ? (
            <label className="e-delivery-field">
              <span><Copy fr="Quartier à Douala" en="Douala district" /></span>
              <select
                value={selection.quartier}
                onChange={(e) => onChange({ ...selection, quartier: e.target.value })}
              >
                {DOUALA_QUARTIERS.map((q) => (
                  <option key={q} value={q}>
                    {q}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      )}

      <div className={"e-delivery-result is-" + summary.status} role="status" aria-live="polite">
        <MapPin size={16} aria-hidden="true" />
        <div>
          <strong>{summary.label}</strong>
          <p>{summary.detail}</p>
          {summary.shareTip && (
            <p className="e-delivery-tip">
              <Copy
                fr="Astuce : regroupez plusieurs articles dans un seul panier pour rentabiliser la course moto."
                en="Tip: combine multiple parts in one cart to get the most value from your moto delivery."
              />
            </p>
          )}
        </div>
      </div>

      <div className="e-delivery-footer">
        <div className="e-payment-badges" aria-label={tr("Modes de paiement", "Payment methods")}>
          <span><ShieldCheck size={14} aria-hidden="true" /><Copy fr="Paiement boutique Akwa" en="Pay in Akwa shop" /></span>
          <span><Copy fr="Orange Money / Mobile" en="Orange Money / Mobile" /></span>
          <Link to="/livraison"><Copy fr="Détails livraison" en="Delivery details" /></Link>
        </div>
        {selection.mode === "DELIVERY" && summary.status === "confirm" && whatsappHref && (
          <a
            className="e-delivery-confirm-wa"
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onWhatsappClick}
          >
            <MessageCircle size={15} aria-hidden="true" />
            <Copy fr="Confirmer les frais sur WhatsApp" en="Confirm fee on WhatsApp" />
          </a>
        )}
      </div>
    </section>
  );
}

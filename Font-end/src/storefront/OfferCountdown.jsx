import { useContext, useEffect, useState } from "react";
import { useI18n } from "../context/I18nContext";
import { InitialResourceContext } from "./initialResourceContext";

export default function OfferCountdown({ end }) {
  const initial = useContext(InitialResourceContext);
  const [now, setNow] = useState(() => initial?.at ?? Date.now());
  const { lang } = useI18n();
  const deadline = Date.parse(end);
  useEffect(() => {
    const tick = () => {
      const instant = Date.now();
      setNow(instant);
      if (instant >= deadline) clearInterval(timer);
    };
    const timer = setInterval(tick, 1000);
    tick();
    return () => clearInterval(timer);
  }, [deadline]);
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  if (!seconds) return null;
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return <p className="e-offer-countdown">
    {lang === "fr" ? "Temps restant " : "Time left "}
    <span>{parts.map(n => String(n).padStart(2, "0")).join(":")}</span>
  </p>;
}

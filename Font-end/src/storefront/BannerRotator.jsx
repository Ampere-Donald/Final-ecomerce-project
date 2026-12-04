import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { useMotionPreferences } from "./motionPreferences";

import { bannerCycle, bannerTransition } from "./retailMotion";

const firstDelay = bannerCycle - bannerTransition;

export default function BannerRotator({ slides, label, className = "" }) {
  const root = useRef(null), touch = useRef(null), lastMove = useRef(0);
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [visible, setVisible] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [touching, setTouching] = useState(false);
  const [hidden, setHidden] = useState(false);
  const { lang } = useI18n();
  const motion = useMotionPreferences();
  const tr = (fr, en) => lang === "fr" ? fr : en;
  const allowed = motion.ready && !motion.paused && !motion.reduced;
  const running = allowed && playing && visible && !hovered && !focused && !touching && !hidden && slides.length > 1;

  useEffect(() => {
    const visibility = () => setHidden(document.hidden);
    visibility();
    document.addEventListener("visibilitychange", visibility);
    const observer = typeof IntersectionObserver === "function"
      ? new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: .35 })
      : null;
    if (observer) observer.observe(root.current);
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  useEffect(() => {
    if (!running) return;
    const delay = Math.max(firstDelay, lastMove.current + bannerCycle - Date.now());
    const timer = setTimeout(() => {
      lastMove.current = Date.now();
      setActive(i => (i + 1) % slides.length);
    }, delay);
    return () => clearTimeout(timer);
  }, [active, running, slides.length]);

  function choose(index) {
    lastMove.current = Date.now();
    setActive((index + slides.length) % slides.length);
  }
  return <section ref={root} className={`e-banner-rotator ${className}`} data-rotation={running ? "running" : "paused"}
    role="region" aria-roledescription={tr("carrousel", "carousel")} aria-label={label || tr("Arrivages à la une", "Featured arrivals")}
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocusCapture={() => setFocused(true)}
    onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
    onTouchStart={event => {
      if (event.touches.length !== 1) return;
      setTouching(true);
      touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    }}
    onTouchEnd={event => {
      if (touch.current && event.changedTouches.length === 1) {
        const dx = event.changedTouches[0].clientX - touch.current.x;
        const dy = event.changedTouches[0].clientY - touch.current.y;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)*1.4) choose(active + (dx < 0 ? 1 : -1));
      }
      touch.current = null;
      setTouching(false);
    }}
    onTouchCancel={() => { touch.current = null; setTouching(false); }}>
    <div className="e-banner-window">
      <div className="e-banner-slides" style={{ "--e-banner-active": active, "--e-banner-duration": `${bannerTransition}ms` }} aria-live={running ? "off" : "polite"}>
        {slides.map((slide, i) => <div key={slide.key ?? i} className="e-banner-slide"
          aria-hidden={i !== active} inert={i !== active} role="group" aria-label={`${i + 1} / ${slides.length}`}>{slide}</div>)}
      </div>
    </div>
    <div className="e-banner-controls">
      <button type="button" onClick={() => choose(active - 1)} aria-label={tr("Bannière précédente", "Previous banner")}><ChevronLeft size={18} aria-hidden="true" /></button>
      <div className="e-banner-dots">{slides.map((_, i) => <button type="button" key={i} onClick={() => choose(i)} aria-label={tr("Afficher la bannière ", "Show banner ") + (i+1)} aria-pressed={active === i}><span /></button>)}</div>
      <button type="button" onClick={() => choose(active + 1)} aria-label={tr("Bannière suivante", "Next banner")}><ChevronRight size={18} aria-hidden="true" /></button>
      {!motion.reduced && <button type="button" data-rotation-toggle disabled={!motion.ready || motion.paused} aria-label={playing ? tr("Suspendre les bannières", "Pause banners") : tr("Reprendre les bannières", "Resume banners")} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}</button>}
    </div>
  </section>;
}

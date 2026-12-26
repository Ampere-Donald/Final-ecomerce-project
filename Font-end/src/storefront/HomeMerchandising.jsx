import { createElement, lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, MapPin, Camera, ShieldCheck, Truck } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { Copy } from "./ProductPrimitives";
import { State } from "./Elements";
import { homeCollections, collectionPaths, collectionLink, selectCollection, resolveCategory, categoryLabel } from "./merchandisingData";
import { publicCollectionGet } from "./publicCollectionCache";
import { resolveImageUrl } from "../utils/mapProduct";
const ProductCarousel = lazy(() => import("./ProductCarousel"));
import { readMerchandising } from "./offerData";
import { adaptProduct } from "./productData";
import useOfferClock from "./useOfferClock";
import ProjectTeaser from "./ProjectTeaser";
import BannerRotator from "./BannerRotator";
import { arrivalsPath, readArrivals } from "./arrivalsData";
import { familyPath, seoFamilyByCategory } from "./seoFamilies.js";
import "./merchandising.css";
function ShelfCarousel(props) {
  return <Suspense fallback={<div className="e-state" role="status"><Copy fr="Chargement des produits…" en="Loading products…" /></div>}><ProductCarousel {...props} /></Suspense>;
}
function Progressive({ children }) {
  const ref = useRef();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!("IntersectionObserver" in window)) { const timer = setTimeout(() => setReady(true), 0); return () => clearTimeout(timer); }
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setReady(true); observer.disconnect(); } }, { rootMargin: "350px" });
    observer.observe(ref.current); return () => observer.disconnect();
  }, []);
  return <div ref={ref} className={ready ? "e-progressive is-ready" : "e-progressive"}>{ready ? children : <div className="e-collection-placeholder" aria-hidden="true" />}</div>;
}
function Collection({ config }) {
  const { lang } = useI18n();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ rows: [], loading: true, categories: [] });
  useEffect(() => {
    let active = true;
    publicCollectionGet("/categories").then(async categories => {
      const responses = await Promise.all(collectionPaths(config, categories).map(publicCollectionGet));
      const rows = selectCollection(responses, resolveImageUrl, config.max);
      if (active) setState({ rows, categories, loading: false });
    }).catch(error => { if (active) setState({ rows: [], categories: [], error, loading: false }); });
    return () => { active = false; };
  }, [config, attempt]);
  const title = config.title[lang === "fr" ? 0 : 1];
  if (!state.loading && !state.error && !state.rows.length) return null;
  return <section className="e-section e-merch-collection" data-collection={config.id} aria-labelledby={"collection-" + config.id}>
    <div className="e-section-head"><div><h2 id={"collection-" + config.id}>{title}</h2><p>{config.description[lang === "fr" ? 0 : 1]}</p></div><Link to={collectionLink(config, state.categories)}><Copy fr="Voir tous les produits" en="View all products" /><ArrowRight size={17} /></Link></div>
    <nav className="e-collection-families" aria-label={lang === "fr" ? "Familles du rayon" : "Shelf categories"}>{[...new Set(config.sources.map(s => s.category))].map(name => {
      const category = resolveCategory(state.categories, name);
      const mapped = category && seoFamilyByCategory(category.id);
      return category ? <Link key={name} to={mapped ? familyPath(mapped) : "/catalogue?category=" + encodeURIComponent(category.id)}>{categoryLabel(name, lang)}</Link> : null;
    })}</nav>
    <State {...state} retry={() => { setState(previous => ({ ...previous, error: null, loading: true })); setAttempt(n => n+1); }}><ShelfCarousel products={state.rows} label={title} /></State>
  </section>;
}
export function CommercialCollection({ mode }) {
  const { lang } = useI18n();
  const [data, setData] = useState(null);
  const now = useOfferClock(data);
  useEffect(() => {
    let active = true;
    const path = mode === "offres" ? "/produits/flash" : arrivalsPath({ limit: 32 });
    publicCollectionGet(path).then(data => {
      const list = mode === "offres" ? readMerchandising(data, mode) : readArrivals(data).data;
      if (active) setData(list);
    }).catch(() => { if (active) setData([]); });
    return () => { active = false; };
  }, [mode]);
  const rows = (data || []).filter(p => mode !== "offres" || Date.parse(p.offre.fin) > now).map(p => ({ ...adaptProduct(p, resolveImageUrl), arrivalDate: p.arrivageAt }));
  if (!rows.length) return null;
  const title = mode === "offres" ? ["Ventes flash", "Flash sales"] : ["Nouveaux arrivages", "New arrivals"];
  return <section className="e-section e-merch-collection e-commercial-teaser" data-collection={mode}>
    <div className="e-section-head"><div><h2>{title[lang === "fr" ? 0 : 1]}</h2><p><Copy fr={mode === "offres" ? "Des offres actives, à vérifier sur chaque fiche." : "Nos nouveautés et réapprovisionnements disponibles à la commande."} en={mode === "offres" ? "Active offers. Check each product page for terms." : "New and restocked items available to order."} /></p></div><Link to={"/" + mode}><Copy fr="Voir tous les produits" en="View all products" /><ArrowRight size={17} /></Link></div>
    <ShelfCarousel products={rows} label={title[lang === "fr" ? 0 : 1]} flash={mode === "offres"} rows={mode === "offres" && rows.length >= 9 ? 2 : 1} />
  </section>;
}
function MerchBanner({ workshop = false }) {
  const [categories, setCategories] = useState([]);
  useEffect(() => { let active = true; publicCollectionGet("/categories").then(data => { if (active) setCategories(data); }).catch(() => {}); return () => { active = false; }; }, []);
  const main = workshop ? "category-v2-tools" : "category-v2-components";
  const secondary = workshop ? "category-v2-power" : "equivalence-parts-v2";
  const category = resolveCategory(Array.isArray(categories) ? categories : [], workshop ? "Outillage" : "Composants Électroniques");
  const mapped = category && seoFamilyByCategory(category.id);
  const href = mapped ? familyPath(mapped) : category ? "/catalogue?category=" + encodeURIComponent(category.id) : "/catalogue";
  return <aside className={"e-merch-banner" + (workshop ? " is-workshop" : "")}>
    <div><h2><Copy fr={workshop ? "Équipez votre atelier" : "Tout pour vos montages et réparations électroniques"} en={workshop ? "Equip your workshop" : "Everything for your electronic circuits and repairs"} /></h2><p><Copy fr={workshop ? "Les bons outils pour mesurer, souder et assembler." : "Composants, cartes, alimentations et accessoires pour donner vie à vos projets."} en={workshop ? "The right tools to measure, solder and assemble." : "Components, boards, power supplies and accessories for your projects."} /></p><Link className="e-btn" to={href}><Copy fr={workshop ? "Découvrir l’outillage" : "Découvrir les composants"} en={workshop ? "Discover tools" : "Explore components"} /><ArrowRight size={18} /></Link></div>
    <div className="e-merch-banner-visual" aria-hidden="true">
      <img src={"/design-e/" + main + ".webp"} srcSet={`/design-e/${main}-144.webp 144w, /design-e/${main}.webp 288w`} sizes="(max-width: 760px) 45vw, 288px" width="288" height="288" alt="" loading="lazy" decoding="async" />
      <img src={"/design-e/" + secondary + ".webp"} srcSet={workshop ? `/design-e/${secondary}-144.webp 144w, /design-e/${secondary}.webp 288w` : `/design-e/${secondary}-240.webp 240w, /design-e/${secondary}.webp 480w`} sizes="(max-width: 760px) 32vw, 210px" width={workshop ? 288 : 480} height={workshop ? 288 : 160} alt="" loading="lazy" decoding="async" />
    </div>
  </aside>;
}
export function StoreReassurance() {
  return <section className="e-store-reassurance"><h2><Copy fr="Pourquoi acheter chez NEWOTEG ?" en="Why shop with NEWOTEG?" /></h2><div>{[
    [MapPin, "Retrait gratuit à Akwa", "Free pickup in Akwa", "Camp Yabassi, Douala. Faites confirmer la disponibilité avant votre passage.", "Camp Yabassi, Douala. Confirm availability before travelling.", "/livraison"],
    [Truck, "Livraison moto Douala", "Moto delivery in Douala", "Livraison rapide en ville et expédition par agence vers les autres villes.", "Fast city delivery and intercity agency shipping across Cameroon.", "/livraison"],
    [ShieldCheck, "Orange Money & paiement boutique", "Orange Money & shop payment", "Réglez en boutique à Akwa ou par Orange Money selon activation.", "Pay at the Akwa shop or with Orange Money when active.", "/livraison"],
    [Camera, "Conseil technicien & photo", "Technician advice & photo search", "Une pièce sans référence ? Recherchez par photo ou écrivez-nous.", "Missing a part number? Search by photo or message our team.", "/contact"],
  ].map(([Icon, fr, en, detailFr, detailEn, href]) => <Link key={fr} to={href}>{createElement(Icon, { size: 24, "aria-hidden": true })}<strong><Copy fr={fr} en={en} /></strong><span><Copy fr={detailFr} en={detailEn} /></span></Link>)}</div></section>;
}
export default function HomeMerchandising() {
  const { lang } = useI18n();
  return <>
    {homeCollections.map(config => <div key={config.id} data-merch-slot={config.id}>
      {config.id === "tools" && <Progressive>
        <BannerRotator className="e-editorial-rotator" label={lang === "fr" ? "Univers NEWOTEG" : "Explore NEWOTEG"}
          slides={[<MerchBanner key="atelier" workshop />, <MerchBanner key="composants" />]} />
      </Progressive>}
      <Progressive><Collection config={config} /></Progressive>
    </div>)}
    <Progressive><ProjectTeaser /></Progressive>
    <StoreReassurance />
  </>;
}

import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import PageMeta from "./PageMeta";
import { useI18n } from "../context/I18nContext";
import useResource from "./useResource";
import { adaptProduct } from "./productData";
import { resolveImageUrl } from "../utils/mapProduct";
import { Copy, Crumbs, State } from "./Elements";
import useOfferClock from "./useOfferClock";
import { readMerchandising } from "./offerData";
import { arrivalsPath, readArrivals } from "./arrivalsData";
import ProductCarousel from "./ProductCarousel";
import ProductCard from "./ProductCard";
import Footer from "./Footer";
import "./commercial.css";

const arrivalTypes = [
  ["", "Tous", "All"],
  ["nouveautes", "Nouveautés", "New products"],
  ["reapprovisionnements", "Réapprovisionnements", "Restocked"],
];
const referenceRows = (rows) => rows.map((raw) => ({
  ...adaptProduct(raw, resolveImageUrl), arrivalDate: raw.arrivageAt, arrivalType: raw.typeArrivage,
}));

function CommercialRows({ rows }) {
  const { lang } = useI18n();
  return <div className="e-grid e-commercial-grid">
    {rows.map((product) => <div key={product.id}>
      {product.arrivalDate && <p className="e-arrival-date">
        <Copy fr={product.arrivalType === "nouveautes" ? "Nouveauté" : "Réapprovisionnement"} en={product.arrivalType === "nouveautes" ? "New product" : "Restocked"} />
        {" · "}
        <time dateTime={product.arrivalDate}>
          {new Intl.DateTimeFormat(lang === "fr" ? "fr-CM" : "en-CM", {
            dateStyle: "medium", timeZone: "Africa/Douala",
          }).format(new Date(product.arrivalDate))}
        </time>
      </p>}
      <ProductCard product={product} compare={false} flash={!product.arrivalDate} />
    </div>)}
  </div>;
}

function Empty({ offers = false }) {
  return <div className="e-commercial-no-results">
    <h2><Copy fr={offers ? "Aucune offre active pour le moment" : "Aucun article dans cette sélection"} en={offers ? "No active offers at the moment" : "No products in this selection"} /></h2>
    <Link className="e-btn" to="/arrivages"><Copy fr={offers ? "Découvrir les derniers arrivages" : "Voir tous les arrivages"} en={offers ? "Discover recent arrivals" : "View all arrivals"} /><ArrowRight size={16} aria-hidden="true" /></Link>
    <Link to="/catalogue"><Copy fr="Consulter le catalogue" en="Browse the catalogue" /></Link>
  </div>;
}

function Arrivals() {
  const [params, setParams] = useSearchParams();
  const { lang } = useI18n();
  const page = Math.min(10000, Math.max(1, Math.trunc(Number(params.get("page"))) || 1));
  const category = params.get("category") || "";
  const family = params.get("famille") || "";
  const type = arrivalTypes.some(([key]) => key === params.get("type")) ? params.get("type") : "";
  const resource = useResource(arrivalsPath({ page, category, type, family }));
  let listing, error = resource.error;
  if (resource.data) {
    try { listing = readArrivals(resource.data); }
    catch (invalid) { error = invalid; }
  }
  const selected = listing?.categories.find(f => category ? f.id === category : f.name === family)?.id || category;
  const counts = listing?.counts;
  const number = new Intl.NumberFormat(lang === "fr" ? "fr-CM" : "en-CM");
  const pathFor = (changes) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) value ? next.set(key, String(value)) : next.delete(key);
    return next;
  };
  const pagePath = (p) => "/arrivages?" + pathFor({ page: p });
  return <>
    <nav className="e-arrivals-tabs" aria-label={lang === "fr" ? "Type d’arrivage" : "Arrival type"}>
      {arrivalTypes.map(([key, fr, en]) => {
        const count = key ? counts?.[key] : counts && counts.nouveautes + counts.reapprovisionnements;
        return <Link key={key} to={"/arrivages?" + pathFor({ type: key, page: 0 })}
          aria-current={type === key ? "page" : undefined}>
          <Copy fr={fr} en={en} /> {count != null && <span>{number.format(count)}</span>}
        </Link>;
      })}
    </nav>
    {listing && <label className="e-arrivals-family">
      <Copy fr="Famille" en="Category" />
      <select value={selected} onChange={(event) => setParams(pathFor({ category: event.target.value, famille: "", page: 0 }))}>
        <option value="">{lang === "fr" ? "Toutes les familles" : "All categories"}</option>
        {listing.categories.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
      </select>
    </label>}
    <State {...resource} error={error}>
      {listing && <>
        <p className="e-arrivals-count" role="status">{number.format(listing.meta.total)} <Copy fr="articles disponibles" en="available products" /></p>
        {listing.data.length ? <CommercialRows rows={referenceRows(listing.data)} /> : <Empty />}
        {(listing.meta.lastPage > 1 || page > 1) && <nav className="e-arrivals-pages" aria-label={lang === "fr" ? "Pages des arrivages" : "Arrival pages"}>
          {page > 1 && <Link to={pagePath(Math.min(page - 1, listing.meta.lastPage))}><ArrowLeft size={16} aria-hidden="true" /><Copy fr="Précédente" en="Previous" /></Link>}
          <span>{Math.min(page, listing.meta.lastPage)} / {listing.meta.lastPage}</span>
          {page < listing.meta.lastPage && <Link to={pagePath(page + 1)}><Copy fr="Suivante" en="Next" /><ArrowRight size={16} aria-hidden="true" /></Link>}
        </nav>}
      </>}
    </State>
  </>;
}

function Offers() {
  const resource = useResource("/produits/flash", true);
  const now = useOfferClock(resource.data);
  let rows = [], error = resource.error;
  if (resource.data) {
    try { rows = referenceRows(readMerchandising(resource.data, "offres").filter(raw => Date.parse(raw.offre.fin) > now)); }
    catch (invalid) { error = invalid; }
  }
  return <State {...resource} error={error}>
    {rows.length ? <>
      <h2 className="e-flash-title"><Copy fr="Ventes flash" en="Flash sales" /></h2>
      {rows.length >= 9
        ? <ProductCarousel products={rows} label="Ventes flash / Flash sales" commercial flash rows={2} />
        : <CommercialRows rows={rows} />}
      <p className="e-commercial-terms">
        <Copy fr="Prix détail par unité. Le prix barré est le tarif catalogue constaté sur une commande web livrée au cours des 30 derniers jours. Le prix est vérifié à la commande." en="Retail price per unit. A struck-through catalogue price was recorded on a web order delivered within the last 30 days. The price is checked when you order." />
      </p>
    </> : <Empty offers />}
  </State>;
}

export default function Commercial() {
  const offers = useLocation().pathname === "/offres";
  return <>
    <PageMeta />
    <div className="e-wrap e-commercial-page">
      <Crumbs title={<Copy fr={offers ? "Offres" : "Arrivages"} en={offers ? "Offers" : "Arrivals"} />} />
      <div className="e-page-lead">
        <h1><Copy fr={offers ? "Les offres du moment" : "Les derniers arrivages"} en={offers ? "Current offers" : "Recent arrivals"} /></h1>
        <p><Copy fr={offers ? "Retrouvez les offres actives et leur date de fin." : "Nouvelles références et réapprovisionnements disponibles à la commande."}
          en={offers ? "See active offers and when they end." : "New and restocked products available to order."} /></p>
      </div>
      {offers ? <Offers /> : <Arrivals />}
    </div>
    <Footer />
  </>;
}

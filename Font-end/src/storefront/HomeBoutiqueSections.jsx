import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Wrench, Layers, FileSpreadsheet, Gauge } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { Copy } from "./ProductPrimitives";
import { State } from "./Elements";
import ProductCarousel from "./ProductCarousel";
import { publicCollectionGet } from "./publicCollectionCache";
import { adaptProduct } from "./productData";
import { resolveImageUrl } from "../utils/mapProduct";
import { BOUTIQUE_BRANDS } from "./boutiqueConversion.js";
import "./boutique-home.css";

export function BrandsStrip() {
  const { lang } = useI18n();
  return (
    <section
      className="e-section e-brands-section"
      aria-labelledby="home-brands-title"
    >
      <div className="e-section-head">
        <div>
          <h2 id="home-brands-title">
            <Copy fr="Marques disponibles en stock" en="Brands in stock" />
          </h2>
          <p>
            <Copy
              fr="Accédez directement aux références de nos marques vérifiées au catalogue."
              en="Browse references from verified brands currently in our catalogue."
            />
          </p>
        </div>
        <Link to="/catalogue">
          <Copy fr="Tout le catalogue" en="Full catalogue" />
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <div className="e-brands-grid" role="list" aria-label={lang === "fr" ? "Marques" : "Brands"}>
        {BOUTIQUE_BRANDS.map((brand) => (
          <Link
            key={brand.name}
            role="listitem"
            className="e-brand-tile"
            to={"/catalogue?search=" + encodeURIComponent(brand.query)}
          >
            <strong>{brand.name}</strong>
            <span><Copy fr={brand.labelFr} en={brand.labelEn} /></span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function BestSellersShelf() {
  const { lang } = useI18n();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ rows: [], loading: true, error: null });

  useEffect(() => {
    let active = true;
    publicCollectionGet("/produits/populaires")
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.data || [];
        const rows = list
          .filter((p) => p && p.estActif === true && typeof p.id === "string")
          .map((p) => adaptProduct(p, resolveImageUrl))
          .slice(0, 12);
        if (active) setState({ rows, loading: false, error: null });
      })
      .catch((error) => {
        if (active) setState({ rows: [], loading: false, error });
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  if (!state.loading && !state.error && !state.rows.length) return null;

  return (
    <section
      className="e-section e-merch-collection e-bestsellers-section"
      aria-labelledby="home-bestsellers-title"
    >
      <div className="e-section-head">
        <div>
          <h2 id="home-bestsellers-title">
            <Copy fr="Meilleures ventes" en="Best sellers" />
          </h2>
          <p>
            <Copy
              fr="Les références les plus consultées et commandées par les techniciens et clients à Douala."
              en="The most requested parts ordered by technicians and customers in Douala."
            />
          </p>
        </div>
        <Link to="/catalogue">
          <Copy fr="Voir le catalogue" en="View catalogue" />
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <State
        {...state}
        retry={() => {
          setState({ rows: [], loading: true, error: null });
          setAttempt((n) => n + 1);
        }}
      >
        <ProductCarousel
          products={state.rows}
          label={lang === "fr" ? "Meilleures ventes" : "Best sellers"}
        />
      </State>
    </section>
  );
}

const PACK_CARDS = [
  {
    id: "measure",
    icon: Gauge,
    titleFr: "Mesure & dépannage",
    titleEn: "Measurement & repair",
    descFr: "Multimètres, testeurs et accessoires essentiels pour diagnostiquer vite.",
    descEn: "Multimeters, testers and essentials to diagnose faults quickly.",
    to: "/catalogue/multimetres",
    ctaFr: "Voir les multimètres",
    ctaEn: "View multimeters",
  },
  {
    id: "tools",
    icon: Wrench,
    titleFr: "Atelier & outillage",
    titleEn: "Workshop & tools",
    descFr: "Tournevis, pinces et outils de précision pour équiper votre établi.",
    descEn: "Screwdrivers, pliers and precision tools for your workbench.",
    to: "/catalogue/tournevis-pinces",
    ctaFr: "Voir l’outillage",
    ctaEn: "View tools",
  },
  {
    id: "projects",
    icon: Layers,
    titleFr: "Listes & kits projets",
    titleEn: "Project kits & lists",
    descFr: "Rassemblez vos composants et outils en une seule liste prête à commander.",
    descEn: "Gather components and tools into a single ready-to-order list.",
    to: "/projets",
    ctaFr: "Découvrir les projets",
    ctaEn: "Explore projects",
  },
  {
    id: "quote",
    icon: FileSpreadsheet,
    titleFr: "Lots, écoles & devis",
    titleEn: "Bulk, schools & quotes",
    descFr: "Besoin de quantités ou d’un tarif gros ? Demandez un devis personnalisé.",
    descEn: "Need quantities or wholesale pricing? Request a custom quote.",
    to: "/devis",
    ctaFr: "Demander un devis",
    ctaEn: "Request a quote",
  },
];

export function WorkshopPacksSection() {
  return (
    <section
      className="e-section e-packs-section"
      aria-labelledby="home-packs-title"
    >
      <div className="e-section-head">
        <div>
          <h2 id="home-packs-title">
            <Copy fr="Packs, kits & listes atelier" en="Packs, kits & workshop lists" />
          </h2>
          <p>
            <Copy
              fr="Gagnez du temps en regroupant vos indispensables avant votre retrait à Akwa ou votre livraison moto."
              en="Save time by bundling essentials before Akwa pickup or moto delivery."
            />
          </p>
        </div>
      </div>
      <div className="e-packs-grid">
        {PACK_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.id} className="e-pack-card" to={card.to}>
              <span className="e-pack-icon" aria-hidden="true">
                <Icon size={22} />
              </span>
              <h3><Copy fr={card.titleFr} en={card.titleEn} /></h3>
              <p><Copy fr={card.descFr} en={card.descEn} /></p>
              <span className="e-pack-cta">
                <Copy fr={card.ctaFr} en={card.ctaEn} />
                <ArrowRight size={15} aria-hidden="true" />
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

import { lazy, Suspense, useState } from "react";
import EquivalenceEntry from "./EquivalenceEntry";
import HomeMerchandising, { CommercialCollection } from "./HomeMerchandising";
import ArrivalCampaign, { CampaignLinks } from "./ArrivalCampaign";
import "./home-hero.css";
import "./boutique-home.css";
import HomeSelection from "./HomeSelection";
import HomeHeroHighlights from "./HomeHeroHighlights";
import {
  BestSellersShelf,
  BrandsStrip,
  WorkshopPacksSection,
} from "./HomeBoutiqueSections";
import { useI18n } from "../context/I18nContext";
import { Link } from "react-router-dom";
import PageMeta from "./PageMeta";
import {
  ArrowRight,
  Camera,
  MapPin,
  MessageCircle,
  Truck,
} from "lucide-react";
import { Copy } from "./Elements";
import Footer from "./Footer";

const PhotoSearchModal = lazy(() => import("./PhotoSearchModal"));

const VISUAL_FAMILIES = [
  ["Condensateurs", "Capacitors", "/design-e/category-v2-components.webp", "/catalogue/condensateurs", "Chimiques, céramiques, MKP", "Electrolytic, ceramic, film"],
  ["Transistors", "Transistors", "/design-e/equivalence-parts-v2.webp", "/catalogue/transistors", "MOSFET, bipolaires, puissance", "MOSFET, bipolar, power"],
  ["Circuits intégrés", "Integrated circuits", "/design-e/category-composants-144.webp", "/catalogue/circuits-integres-audio", "Audio, TV et commande", "Audio, TV and control"],
  ["Alimentations", "Power supplies", "/design-e/category-v2-power.webp", "/catalogue/alimentations-stabilisees", "Modules et régulation", "Modules and regulation"],
  ["Multimètres", "Multimeters", "/design-e/category-multimetre-144.webp", "/catalogue/multimetres", "Mesure et diagnostic", "Measurement and testing"],
  ["Adaptateurs", "Adapters", "/design-e/category-v2-cables.webp", "/catalogue/adaptateurs", "Connectique et conversion", "Connectivity and conversion"],
  ["Tournevis & pinces", "Screwdrivers & pliers", "/design-e/category-v2-tools.webp", "/catalogue/tournevis-pinces", "Atelier et précision", "Workshop and precision"],
  ["Cartes TV", "TV boards", "/design-e/category-v2-video.webp", "/catalogue/cartes-tv", "Modules et réparation TV", "TV repair modules"],
  ["Diodes & ponts", "Diodes & bridges", "/design-e/category-v2-components-144.webp", "/catalogue/diodes-ponts-redresseurs", "Redressement et protection", "Rectification and protection"],
  ["Tout le catalogue", "All products", "/design-e/category-v2-catalogue.webp", "/catalogue", "Toutes nos catégories", "Browse every category"],
];

export default function Home() {
  const { lang } = useI18n();
  const [photoOpen, setPhotoOpen] = useState(false);
  return (
    <>
      <PageMeta />
      <div className="e-wrap e-home">
        <CampaignLinks />
        <section className="e-commerce-hero" aria-labelledby="home-hero-title">
          <picture className="e-hero-picture">
            {/* Keep the same scene/crop; dense mobile screens retain the existing 1440px image. */}
            <source media="(max-width: 810px)" srcSet="/design-e/hero-scene-v2-960.webp 1x, /design-e/hero-scene-v2-1440.webp 2x" />
            <img className="e-hero-scene" src="/design-e/hero-scene-v2-1440.webp" srcSet="/design-e/hero-scene-v2-1440.webp 1440w, /design-e/hero-scene-v2-2160.webp 2160w" sizes="100vw" width="2160" height="720" fetchPriority="high" alt="Atelier électronique : alimentation, multimètre, câbles et composants" />
          </picture>
          <div className="e-hero-copy">
            <p className="e-hero-location"><MapPin size={16} aria-hidden="true" /><Copy fr="Votre boutique électronique à Douala · Akwa" en="Your electronics shop in Douala · Akwa" /></p>
            <h1 id="home-hero-title"><Copy fr={<>Tout l’essentiel pour vos <span>réparations et projets électroniques.</span></>} en={<>Everything for your <span>electronics repairs and projects.</span></>} /></h1>
            <p className="e-hero-description"><Copy fr="Composants, câbles, alimentation et outillage disponibles à Akwa, Douala. Recherche par photo, retrait gratuit ou livraison moto." en="Components, cables, power supplies and tools in Akwa, Douala. Photo search, free pickup or moto delivery." /></p>
            <div className="e-hero-actions">
              <Link className="e-btn" to="/catalogue"><Copy fr="Explorer le catalogue" en="Explore the catalogue" /><ArrowRight size={17} /></Link>
              <button
                type="button"
                className="e-btn e-hero-photo-btn"
                onClick={() => setPhotoOpen(true)}
              >
                <Camera size={17} aria-hidden="true" />
                <Copy fr="Rechercher par photo" en="Search by photo" />
              </button>
              <Link className="e-btn e-secondary" to="/equivalences"><Copy fr="Trouver un équivalent" en="Find an equivalent" /><ArrowRight size={17} /></Link>
            </div>
            <Link className="e-hero-advice" to="/contact"><MessageCircle size={17} /><Copy fr="Un doute sur une pièce ? Demandez conseil" en="Unsure about a part? Ask for advice" /></Link>
          </div>
          <div className="e-hero-products">
            <HomeHeroHighlights />
          </div>
        </section>

        <nav className="e-visual-families-grid" aria-label={lang === "fr" ? "Catégories principales" : "Main categories"}>
          {VISUAL_FAMILIES.map(([fr, en, image, href, detailFr, detailEn]) => (
            <Link className="e-visual-family" key={href} to={href}>
              <img src={image} alt="" width="52" height="52" loading="eager" decoding="async" />
              <span><strong><Copy fr={fr} en={en} /></strong><small><Copy fr={detailFr} en={detailEn} /></small></span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          ))}
        </nav>

        <BrandsStrip />
        <ArrivalCampaign />
        <BestSellersShelf />
        <CommercialCollection mode="arrivages" />
        <CommercialCollection mode="offres" />
        <WorkshopPacksSection />
        <EquivalenceEntry illustrated />
        <HomeSelection />
        <HomeMerchandising />
        <section className="e-advice-ribbon">
          <MessageCircle size={30} />
          <div>
            <h2>
              <Copy
                fr="Le bon conseil, avant le bon branchement."
                en="The right advice before you connect."
              />
            </h2>
            <p>
              <Copy
                fr="Une référence, une photo ou un doute : nous vous aidons à choisir."
                en="A reference, a photo or a question: we help you choose."
              />
            </p>
          </div>
          <Link className="e-btn e-secondary" to="/contact">
            <Copy fr="Demander conseil" en="Ask for advice" />
          </Link>
        </section>
        <section className="e-local">
          <img
            src="/images/7.jpeg"
            alt="Boutique NEWOTEG à Douala"
            width="150"
            height="136"
            loading="lazy"
          />
          <div>
            <h2>
              <Copy fr="À vos côtés, à Akwa." en="Here for you in Akwa." />
            </h2>
            <p>
              <Copy
                fr="Retrouvez la boutique à Camp Yabassi, Douala. Faites confirmer la disponibilité avant votre déplacement."
                en="Visit our shop in Camp Yabassi, Douala. Confirm availability before travelling."
              />
            </p>
          </div>
          <div className="e-delivery">
            <Truck />
            <strong>
              <Copy fr="Livraison et retrait" en="Delivery and pickup" />
            </strong>
            <Link to="/livraison">
              <Copy fr="Préparer ma réception" en="Plan delivery or pickup" />
            </Link>
          </div>
        </section>
      </div>
      {photoOpen && (
        <Suspense fallback={null}>
          <PhotoSearchModal
            open={photoOpen}
            onClose={() => setPhotoOpen(false)}
          />
        </Suspense>
      )}
      <Footer />
    </>
  );
}

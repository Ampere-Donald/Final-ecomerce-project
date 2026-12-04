import { ArrowRight, BadgePercent, PackageOpen } from "lucide-react";
import { Link } from "react-router-dom";
import { Copy } from "./ProductPrimitives";
import BannerRotator from "./BannerRotator";

const slides = [
  {
    key: "arrivages", title: ["Nouveaux arrivages", "New arrivals"],
    detail: ["Outillage, connectique et accessoires à Douala.", "Tools, connectors and accessories in Douala."],
    category: "", images: ["q185", "rj45", "hdmi"],
  },
  {
    key: "connectique", title: ["Connectique et accessoires", "Cables and accessories"],
    detail: ["Câbles et connecteurs pour vos installations.", "Cables and connectors for your setup."],
    category: "Câbles & Connectique", images: ["hdmi", "adaptateur"],
  },
  {
    key: "outillage", title: ["Outillage d’atelier", "Workshop tools"],
    detail: ["Les pinces, jeux d’embouts et outils récemment reçus.", "Recently received pliers, bit sets and tools."],
    category: "Outillage", images: ["rj45", "pince"],
  },
];

export function CampaignLinks() {
  return <nav className="e-campaign-links" aria-label="Arrivages et offres / Arrivals and offers">
    <Link to="/arrivages"><PackageOpen size={17} aria-hidden="true" /><Copy fr="Arrivages" en="Arrivals" /></Link>
    <Link to="/offres"><BadgePercent size={17} aria-hidden="true" /><Copy fr="Offres" en="Offers" /></Link>
  </nav>;
}

export default function ArrivalCampaign() {
  return <section className="e-arrival-campaign">
    <BannerRotator slides={slides.map(({ key, title, detail, category, images }, index) => (
      <article key={key} className={"e-campaign-banner e-campaign-" + key}>
        <div className="e-campaign-copy">
          <h2><Copy fr={title[0]} en={title[1]} /></h2>
          <p><Copy fr={detail[0]} en={detail[1]} /></p>
          <Link className="e-btn" to={"/arrivages" + (category ? "?famille=" + encodeURIComponent(category) : "")}>
            <Copy fr={category ? "Voir la sélection" : "Voir tous les arrivages"} en={category ? "View selection" : "View all arrivals"} />
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
        <div className="e-campaign-art" aria-hidden="true">
          {images.map((image) => <img key={image} alt="" width="400" height="400"
            src={`/design-e/arrivages/${image}-400.webp`}
            srcSet={`/design-e/arrivages/${image}-224.webp 224w, /design-e/arrivages/${image}-400.webp 400w`}
            sizes="(max-width: 760px) 28vw, 190px" loading={index ? "lazy" : "eager"} decoding="async" />)}
        </div>
      </article>
    ))} />
  </section>;
}

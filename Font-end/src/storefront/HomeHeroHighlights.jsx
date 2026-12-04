import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useI18n } from "../context/I18nContext";
import BannerRotator from "./BannerRotator";
import { Copy } from "./ProductPrimitives";

const highlights = [
  ["/catalogue?search=alimentation", "category-v2-power", ["Alimentation", "Power supplies"], ["Modules et chargeurs", "Modules and chargers"]],
  ["/catalogue?search=câble", "hero-wire-v2-192", ["Câbles & connectique", "Cables & connectors"], ["Câbles, adaptateurs et connecteurs", "Cables, adapters and connectors"]],
  ["/catalogue?search=outillage", "category-v2-tools", ["Outillage d’atelier", "Workshop tools"], ["Mesure, montage et réparation", "Measure, assemble and repair"]],
];

export default function HomeHeroHighlights() {
  const { lang } = useI18n();
  return <BannerRotator className="e-hero-rotator" label={lang === "fr" ? "Rayons à découvrir" : "Explore our categories"}
    slides={highlights.map(([href, image, title, summary]) => <Link className="e-hero-highlight" key={href} to={href}>
      <img src={"/design-e/" + image + ".webp"} alt="" width="112" height="112" loading="lazy" decoding="async" />
      <span>
        <strong><Copy fr={title[0]} en={title[1]} /></strong>
        <small><Copy fr={summary[0]} en={summary[1]} /></small>
      </span>
      <ArrowRight size={18} aria-hidden="true" />
    </Link>)} />;
}

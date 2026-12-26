import { Link } from "react-router-dom";
import { MapPin, MessageCircle, Phone, ShieldCheck, Store, Truck } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { Copy } from "./Elements";
import MotionToggle from "./MotionToggle";
import { shopContact } from "./shopContact.js";
import { familyPath, topLevelSeoFamilies } from "./seoFamilies.js";
import { brandPath, seoBrands } from "./seoBrands.js";
import "./footer-boutique.css";

const FOOTER_BRANDS = seoBrands.slice(0, 12);

export default function Footer() {
  const { lang, toggleLang } = useI18n();
  return (
    <footer className="e-footer">
      <div className="e-wrap">
        <div>
          <h2>X-Electronic</h2>
          <p>
            <Copy
              fr="La boutique électronique de NEWOTEG à Douala."
              en="The NEWOTEG electronics shop in Douala."
            />
          </p>
          <p>
            <Copy
              fr="Composants, câbles, outillage, pièces TV et accessoires."
              en="Components, cables, tools, TV parts and accessories."
            />
          </p>
          <div className="e-footer-contact-links">
            <a href={"tel:" + shopContact.phone}>
              <Phone size={15} aria-hidden="true" />
              <span>+237 699 966 160</span>
            </a>
            <a href={shopContact.whatsapp} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={15} aria-hidden="true" />
              <Copy fr="Écrire sur WhatsApp" en="Message on WhatsApp" />
            </a>
            <a href={shopContact.maps} target="_blank" rel="noopener noreferrer">
              <MapPin size={15} aria-hidden="true" />
              <Copy fr="Akwa, Camp Yabassi — Google Maps" en="Akwa, Camp Yabassi — Google Maps" />
            </a>
          </div>
        </div>
        <div className="e-footer-families">
          <strong className="e-footer-col-title">
            <Copy fr="Nos familles" en="Product families" />
          </strong>
          <ul>
            {topLevelSeoFamilies.map((family) => (
              <li key={family.slug}>
                <Link to={familyPath(family)}>
                  <Copy fr={family.fr} en={family.en} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <strong className="e-footer-col-title">
            <Copy fr="Boutique & services" en="Shop & services" />
          </strong>
          <nav aria-label={lang === "fr" ? "Liens boutique" : "Shop links"}>
            <Link to="/catalogue">
              <Copy fr="Catalogue" en="Catalogue" />
            </Link>
            <Link to="/arrivages">
              <Copy fr="Arrivages" en="Arrivals" />
            </Link>
            <Link to="/offres">
              <Copy fr="Offres" en="Offers" />
            </Link>
            <Link to="/equivalences">
              <Copy fr="Équivalences" en="Equivalents" />
            </Link>
            <Link to="/guides">
              <Copy fr="Guides pratiques" en="Practical guides" />
            </Link>
            <Link to="/devis">
              <Copy fr="Demander un devis" en="Request a quote" />
            </Link>
            <Link to="/projets">
              <Copy fr="Projets et matériel" en="Projects and material" />
            </Link>
            <Link to="/livraison">
              <Copy fr="Livraison" en="Delivery" />
            </Link>
            <Link to="/contact">
              <Copy fr="Contact & conseil" en="Contact & advice" />
            </Link>
            <Link to="/faq">FAQ</Link>
            <Link to="/suivi-invite">
              <Copy fr="Suivi sans compte" en="Guest order tracking" />
            </Link>
            <Link to="/about">
              <Copy fr="À propos" en="About" />
            </Link>
            <Link to="/terms">
              <Copy fr="Conditions" en="Terms" />
            </Link>
            <Link to="/privacy">
              <Copy fr="Confidentialité" en="Privacy" />
            </Link>
          </nav>
        </div>
        <div className="e-footer-brands" aria-label={lang === "fr" ? "Marques disponibles" : "Available brands"}>
          <strong className="e-footer-col-title">
            <Copy fr="Marques" en="Brands" />
          </strong>
          <nav>
            {FOOTER_BRANDS.map((brand) => (
              <Link key={brand.slug} to={brandPath(brand)}>
                {brand.name}
              </Link>
            ))}
          </nav>
        </div>
        <div className="e-footer-bottom">
          <div className="e-footer-trust" aria-label={lang === "fr" ? "Paiement et réception" : "Payment and receiving"}>
            <span><ShieldCheck size={14} aria-hidden="true" /><Copy fr="Orange Money" en="Orange Money" /></span>
            <span><Store size={14} aria-hidden="true" /><Copy fr="Paiement & retrait gratuit Akwa" en="Shop payment & free Akwa pickup" /></span>
            <span><Truck size={14} aria-hidden="true" /><Copy fr="Livraison moto Douala" en="Douala moto delivery" /></span>
          </div>
          <div className="e-footer-meta">
            <button type="button" onClick={toggleLang}>
              {lang === "fr" ? "English" : "Français"}
            </button>
            <MotionToggle />
            <small>© {new Date().getFullYear()} NEWOTEG · X-Electronic</small>
          </div>
        </div>
      </div>
    </footer>
  );
}

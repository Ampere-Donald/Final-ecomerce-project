import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, Camera, CheckCircle2, Clock, MessageCircle } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { Copy, Crumbs } from "./Elements";
import ProductCarousel from "./ProductCarousel";
import { publicCollectionGet } from "./publicCollectionCache";
import { adaptProduct } from "./productData";
import { resolveImageUrl } from "../utils/mapProduct";
import { shopContact } from "./shopContact.js";
import { guidePath, seoGuides } from "./seoGuides.js";
import "./guides.css";

const PhotoSearchModal = lazy(() => import("./PhotoSearchModal"));

function GuideCard({ guide, lang }) {
  const title = lang === "en" ? guide.titleEn : guide.titleFr;
  const excerpt = lang === "en" ? guide.excerptEn : guide.excerptFr;
  const theme = lang === "en" ? guide.themeEn : guide.themeFr;
  return (
    <Link className="e-guide-card" to={guidePath(guide)}>
      <div className="e-guide-card-media">
        <img src={guide.image} alt="" width="160" height="135" loading="lazy" decoding="async" />
      </div>
      <div className="e-guide-card-body">
        <div className="e-guide-meta">
          <span className="e-guide-badge">{theme}</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
            <Clock size={13} aria-hidden="true" />
            {guide.readMinutes} min
          </span>
        </div>
        <h2>{title}</h2>
        <p>{excerpt}</p>
        <span className="e-guide-card-cta">
          <Copy fr="Lire le guide" en="Read guide" />
          <ArrowRight size={15} aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}

export function GuidesHub() {
  const { lang } = useI18n();
  const [theme, setTheme] = useState("all");
  const [photoOpen, setPhotoOpen] = useState(false);

  const themes = [
    { key: "all", fr: "Tous les guides", en: "All guides" },
    ...seoGuides.map((g) => ({ key: g.themeKey, fr: g.themeFr, en: g.themeEn })),
  ];
  const uniqueThemes = themes.filter(
    (item, index, arr) => arr.findIndex((x) => x.key === item.key) === index,
  );
  const filtered = theme === "all" ? seoGuides : seoGuides.filter((g) => g.themeKey === theme);

  return (
    <div className="e-wrap e-guides-hub">
      <Crumbs title={lang === "en" ? "Practical guides" : "Guides pratiques"} />
      <section className="e-guides-hero">
        <div>
          <h1>
            <Copy
              fr="Guides & tutos électroniques au Cameroun"
              en="Practical electronics guides in Cameroon"
            />
          </h1>
          <p>
            <Copy
              fr="Des conseils concrets pour bien choisir votre multimètre, câble, composant audio, alimentation ou fer à souder — reliés directement aux articles en stock à Akwa, Douala."
              en="Hands-on buying advice for multimeters, cables, audio parts, power supplies and soldering tools — linked directly to stock in Akwa, Douala."
            />
          </p>
        </div>
        <div className="e-guides-hero-actions">
          <button
            type="button"
            className="e-btn"
            onClick={() => setPhotoOpen(true)}
          >
            <Camera size={17} aria-hidden="true" />
            <Copy fr="Rechercher par photo" en="Search by photo" />
          </button>
          <Link className="e-btn e-secondary" to="/equivalences">
            <Copy fr="Trouver un équivalent" en="Find an equivalent" />
          </Link>
        </div>
      </section>

      <nav
        className="e-guides-filters"
        aria-label={lang === "en" ? "Filter guides by topic" : "Filtrer les guides par thème"}
      >
        {uniqueThemes.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={theme === item.key}
            onClick={() => setTheme(item.key)}
          >
            <Copy fr={item.fr} en={item.en} />
          </button>
        ))}
      </nav>

      <div className="e-guides-grid">
        {filtered.map((guide) => (
          <GuideCard key={guide.slug} guide={guide} lang={lang} />
        ))}
      </div>

      {photoOpen && (
        <Suspense fallback={null}>
          <PhotoSearchModal open={photoOpen} onClose={() => setPhotoOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}

export function GuideArticle({ guide }) {
  const { lang } = useI18n();
  const [products, setProducts] = useState([]);
  const title = lang === "en" ? guide.titleEn : guide.titleFr;
  const excerpt = lang === "en" ? guide.excerptEn : guide.excerptFr;
  const theme = lang === "en" ? guide.themeEn : guide.themeFr;
  const checklist = lang === "en" ? guide.checklistEn : guide.checklistFr;
  const others = seoGuides.filter((g) => g.slug !== guide.slug).slice(0, 3);
  const waHref =
    shopContact.whatsapp +
    "?text=" +
    encodeURIComponent(
      (lang === "en"
        ? `Hello X-Electronic, I just read the guide "${title}" and I would like advice.`
        : `Bonjour X-Electronic, j'ai lu le guide « ${title} » et j'aimerais un conseil.`),
    );

  useEffect(() => {
    let active = true;
    publicCollectionGet(guide.shelfPath)
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.data || [];
        const rows = list
          .filter((p) => p && p.estActif !== false && typeof p.id === "string")
          .map((p) => adaptProduct(p, resolveImageUrl))
          .slice(0, 8);
        if (active) setProducts(rows);
      })
      .catch(() => {
        if (active) setProducts([]);
      });
    return () => {
      active = false;
    };
  }, [guide.shelfPath]);

  return (
    <article className="e-wrap e-guide-article">
      <Crumbs
        trail={[{ to: "/guides", label: lang === "en" ? "Guides" : "Guides" }]}
        title={title}
      />
      <header className="e-guide-article-hero">
        <div>
          <div className="e-guide-meta" style={{ justifyContent: "flex-start" }}>
            <span className="e-guide-badge">{theme}</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
              <Clock size={13} aria-hidden="true" />
              {guide.readMinutes} min
            </span>
          </div>
          <h1>{title}</h1>
          <p>{excerpt}</p>
        </div>
        <div className="e-guide-article-visual">
          <img src={guide.image} alt={title} width="180" height="160" loading="eager" decoding="async" />
        </div>
      </header>

      <div className="e-guide-content">
        <div>
          <section className="e-guide-checklist" aria-labelledby="guide-checklist-title">
            <h2 id="guide-checklist-title">
              <CheckCircle2 size={19} aria-hidden="true" />
              <Copy fr="Checklist avant d’acheter" en="Checklist before buying" />
            </h2>
            <ul>
              {checklist.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          {guide.sections.map((section) => (
            <section className="e-guide-section" key={section.headingFr}>
              <h2>{lang === "en" ? section.headingEn : section.headingFr}</h2>
              <p>{lang === "en" ? section.bodyEn : section.bodyFr}</p>
            </section>
          ))}

          {guide.faq?.length > 0 && (
            <section className="e-guide-faq" aria-labelledby="guide-faq-title">
              <h2 id="guide-faq-title">
                <Copy fr="Questions fréquentes" en="Frequently asked questions" />
              </h2>
              {guide.faq.map((entry) => (
                <details key={entry.qFr}>
                  <summary>{lang === "en" ? entry.qEn : entry.qFr}</summary>
                  <p>{lang === "en" ? entry.aEn : entry.aFr}</p>
                </details>
              ))}
            </section>
          )}
        </div>

        <aside className="e-guide-aside">
          <div className="e-guide-aside-card">
            <h2>
              <BookOpen size={15} aria-hidden="true" style={{ verticalAlign: "middle", marginRight: "6px" }} />
              <Copy fr="Rayons associés en stock" en="Related in-stock sections" />
            </h2>
            <nav className="e-guide-aside-links">
              {guide.relatedLinks.map((link) => (
                <Link key={link.to} to={link.to}>
                  <span>{lang === "en" ? link.labelEn : link.labelFr}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              ))}
            </nav>
          </div>
          <div className="e-guide-aside-card">
            <h2>
              <Copy fr="Un doute sur votre pièce ?" en="Unsure about your part?" />
            </h2>
            <p style={{ fontSize: "13px", color: "#526a7e", lineHeight: 1.5, margin: "0 0 12px" }}>
              <Copy
                fr="Envoyez une photo lisible de la pièce ou du connecteur à notre équipe d’Akwa."
                en="Send a clear photo of your part or connector to our Akwa team."
              />
            </p>
            <a
              className="e-guide-wa-cta"
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={17} aria-hidden="true" />
              <Copy fr="Demander sur WhatsApp" en="Ask on WhatsApp" />
            </a>
          </div>
        </aside>
      </div>

      {products.length > 0 && (
        <section className="e-guide-related-shelf">
          <h2>
            <Copy fr="Produits disponibles en stock pour ce guide" en="In-stock products for this guide" />
          </h2>
          <p style={{ fontSize: "14px", color: "#526a7e", margin: "4px 0 12px" }}>
            <Copy
              fr="Ajout rapide au panier, retrait gratuit à Akwa ou livraison moto à Douala."
              en="Quick add to cart, free pickup in Akwa or moto delivery in Douala."
            />
          </p>
          <ProductCarousel products={products} label={title} />
        </section>
      )}

      <section className="e-guide-related-guides">
        <h2>
          <Copy fr="Autres guides pratiques" en="More practical guides" />
        </h2>
        <div className="e-guides-grid">
          {others.map((item) => (
            <GuideCard key={item.slug} guide={item} lang={lang} />
          ))}
        </div>
      </section>
    </article>
  );
}

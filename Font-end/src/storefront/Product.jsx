import ProductKnowledge, { EssentialSpecifications } from './ProductKnowledge';
import { readProductContent, essentialSpecifications } from './productContent';
import EquivalenceEntry from "./EquivalenceEntry";
import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import PageMeta from "./PageMeta";
import { ShoppingCart, ZoomIn, FileText, MessageCircle } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { useCart } from "../context/CartContext";
import { resolveImageUrl } from "../utils/mapProduct";
import { formatFCFA } from "../utils/formatFCFA";
import { adaptProduct, canBuy, stockState } from "./productData";
import useResource from "./useResource";
import {
  Copy,
  Crumbs,
  Photo,
  Price,
  State,
  Stock,
} from "./Elements";
import Footer from "./Footer";
import ProductAdvice from "./ProductAdvice";
import ProductDeliveryEstimator from "./ProductDeliveryEstimator";
import ComparisonAction, { ComparisonLink } from "./ComparisonAction";
import OfferDetails from "./OfferDetails";
import ProductCarousel from "./ProductCarousel";
import useOfferClock from "./useOfferClock";
import ProductReviews from "./ProductReviews";
import TechnicalSource from "./TechnicalSource";
import ProductEditorial from './ProductEditorial.jsx';
import { isWebsiteHomepage } from './productEditorial.js';
import { recordObservation } from "./journey.js";
import { useJourneyObservation } from "./useJourney.js";
import { productSchemaJSON } from './productSchema.js';
import { productPreviewDescription, productPreviewImage } from './productPreview.js';
import { seoFamilies, familyPath, seoFamilyByCategory } from './seoFamilies.js';
import { publicCollectionGet } from "./publicCollectionCache";
import {
  crossSellQueryPaths,
  estimateDeliverySummary,
  whatsappOrderHref,
} from "./boutiqueConversion.js";
import "./product-conversion.css";
const ProductViewer = lazy(() => import("./ProductViewer"));

function CrossSellShelf({ product }) {
  const { lang } = useI18n();
  const [rows, setRows] = useState([]);
  useEffect(() => {
    let active = true;
    publicCollectionGet("/categories")
      .then(async (categories) => {
        const paths = crossSellQueryPaths(product, Array.isArray(categories) ? categories : []);
        if (!paths.length) return;
        const responses = await Promise.all(paths.map(publicCollectionGet));
        const seen = new Set([product.id]);
        const merged = [];
        for (const res of responses) {
          const list = Array.isArray(res) ? res : res?.data || [];
          for (const raw of list) {
            if (!raw?.id || seen.has(raw.id) || raw.estActif === false) continue;
            seen.add(raw.id);
            merged.push(adaptProduct(raw, resolveImageUrl));
          }
        }
        if (active) setRows(merged.slice(0, 8));
      })
      .catch(() => {
        if (active) setRows([]);
      });
    return () => {
      active = false;
    };
  }, [product]);
  if (!rows.length) return null;
  return (
    <section className="e-section e-cross-sell-section">
      <h2>
        <Copy fr="Complétez votre panier" en="Complete your cart" />
      </h2>
      <p>
        <Copy
          fr="Accessoires et essentiels complémentaires en stock pour amortir votre retrait ou votre livraison moto."
          en="Complementary in-stock essentials to make the most of your pickup or moto delivery."
        />
      </p>
      <ProductCarousel
        products={rows}
        label={lang === "fr" ? "Complétez votre panier" : "Complete your cart"}
        compare={false}
      />
    </section>
  );
}

function Detail({ product }) {
  const [quantity, setQuantity] = useState(1),
    [active, setActive] = useState(0),
    [zoom, setZoom] = useState(false),
    [deliverySelection, setDeliverySelection] = useState({
      mode: "DELIVERY",
      city: "Douala",
      quartier: "Akwa",
      zoneId: "",
      stopId: "",
    });
  const { addToCart } = useCart();
  const { lang } = useI18n();
  useJourneyObservation("FICHE_OUVERTE", Boolean(product.id), product.id, lang);
  const related = useResource(
    "/produits?limit=9" +
      (product.categoryId
        ? "&categoryId=" + encodeURIComponent(product.categoryId)
        : ""),
  );
  const relatedRows = (
    Array.isArray(related.data) ? related.data : related.data?.data || []
  )
    .filter((p) => p.id !== product.id)
    .slice(0, 8);
  const buy = canBuy(product);
  const stock = stockState(product);
  const name =
    lang === "en" && product.englishName ? product.englishName : product.model;
  const content = readProductContent(product.documentation, lang);
  const essentials = essentialSpecifications(product,lang);
  const chosen = { ...product, image: product.images[active] || product.image };
  const parentFamily = seoFamilyByCategory(product.categoryId);
  const subFamily = product.subcategoryId
    ? seoFamilies.find(f => f.category === product.categoryId && f.subcategory === product.subcategoryId)
    : null;
  const crumbTrail = [
    { to: "/catalogue", label: "Catalogue" },
    ...(parentFamily ? [{ to: familyPath(parentFamily), label: lang === "en" ? parentFamily.en : parentFamily.fr }] : []),
    ...(subFamily ? [{ to: familyPath(subFamily), label: lang === "en" ? subFamily.en : subFamily.fr }] : []),
  ];
  const deliverySummary = estimateDeliverySummary({
    ...deliverySelection,
    unitPrice: product.retailPrice || 0,
    quantity,
    lang,
  });
  const origin = typeof window !== "undefined" ? window.location.origin : "https://newoteg.com";
  const waHref = whatsappOrderHref(product, quantity, lang, origin, deliverySummary.whatsappNote);
  const purchase = (
    <>
      {buy ? (
        <button className="e-btn" onClick={() => addToCart(product, quantity)}>
          <ShoppingCart size={19} />
          <Copy fr="Ajouter au panier" en="Add to cart" />
        </button>
      ) : (
        <Link className="e-btn e-secondary" to="/contact">
          <Copy
            fr={
              stock === "out"
                ? "Produit indisponible — nous contacter"
                : !(product.retailPrice > 0)
                  ? "Demander le prix"
                : "Faire confirmer la disponibilité"
            }
            en={
              stock === "out"
                ? "Unavailable — contact us"
                : !(product.retailPrice > 0)
                  ? "Ask for the price"
                : "Confirm availability"
            }
          />
        </Link>
      )}
    </>
  );
  return (
    <>
      <PageMeta
        title={`${name} — ${lang === "en" ? "Douala, Cameroon" : "Prix Douala, Cameroun"} | X-Electronic`}
        description={productPreviewDescription(product.documentation, product.description, name, lang)}
        image={product.images.map(productPreviewImage).find(Boolean)}
        type="product"
      />
      <script type="application/ld+json" data-product-schema="true" dangerouslySetInnerHTML={{ __html: productSchemaJSON(product, lang) }} />
      <div className="e-wrap e-product-page">
        <Crumbs trail={crumbTrail} title={name} />
        <div className="e-product-layout">
          <section
            className="e-gallery"
            aria-label={lang === "fr" ? "Photos du produit" : "Product photos"}
          >
            <button
              className="e-main-photo"
              disabled={!chosen.image}
              onClick={() => setZoom(true)}
              aria-label={
                lang === "fr" ? "Agrandir le visuel" : "Enlarge image"
              }
            >
              <Photo product={chosen} eager thumbnail detail sizes="(max-width: 760px) 95vw, 600px" />
              {chosen.image && (
                <span>
                  <ZoomIn size={17} />
                  <Copy fr="Agrandir" en="Enlarge" />
                </span>
              )}
            </button>
            {product.images.length > 1 && (
              <div className="e-thumbs">
                {product.images.map((image, i) => (
                  <button
                    key={image}
                    aria-label={`${lang === "fr" ? "Vue" : "View"} ${i + 1}`}
                    aria-pressed={active === i}
                    onClick={() => setActive(i)}
                  >
                    <Photo product={{ ...product, image }} thumbnail sizes="64px" />
                  </button>
                ))}
              </div>
            )}
          </section>
          <section className="e-product-info">
            <Stock product={product} />
            <h1>{name}</h1>
            <p className="e-reference">
              {product.reference
                ? `${lang === "fr" ? "Référence" : "Reference"} : ${product.reference}`
                : product.brand || product.categoryName}
            </p>
            {product.categoryId && <nav className="e-catalogue-subfamilies" aria-label={lang === "fr" ? "Classement du produit" : "Product categories"}>
              <Link to={parentFamily ? familyPath(parentFamily) : `/catalogue?category=${encodeURIComponent(product.categoryId)}`}>{product.categoryName}</Link>
              {product.subcategoryId && <Link to={subFamily ? familyPath(subFamily) : `/catalogue?category=${encodeURIComponent(product.categoryId)}&sub=${encodeURIComponent(product.subcategoryId)}`}>{product.subcategoryName}</Link>}
            </nav>}
            <div className="e-product-price">
              <Price value={product.retailPrice} />
              <span>
                <Copy fr="Prix unitaire" en="Unit price" />
              </span>
            </div>
            <OfferDetails product={product} />
            {product.wholesalePrice > 0 && (
              <p className="e-note e-volume-note">
                <Copy fr="Tarif gros" en="Wholesale price" /> :{" "}
                {formatFCFA(product.wholesalePrice)}
                {product.wholesaleMinimum
                  ? ` · ${lang === "fr" ? "Dès" : "From"} ${product.wholesaleMinimum} ${lang === "fr" ? "unités" : "units"}`
                  : null}
                .{" "}
                <Copy
                  fr="Faites confirmer les conditions auprès de la boutique avant l’achat. Le panier utilise le prix unitaire affiché."
                  en="Confirm volume terms with the shop before purchasing. The cart uses the displayed unit price."
                />
              </p>
            )}
            <div className="e-purchase-stack">
              <div className="e-purchase">
                <div className="e-quantity">
                  <button
                    disabled={!buy || quantity <= 1}
                    aria-label={
                      lang === "fr" ? "Diminuer la quantité" : "Decrease quantity"
                    }
                    onClick={() => setQuantity((n) => Math.max(1, n - 1))}
                  >
                    −
                  </button>
                  <output>{quantity}</output>
                  <button
                    disabled={!buy || quantity >= product.stock}
                    aria-label={
                      lang === "fr"
                        ? "Augmenter la quantité"
                        : "Increase quantity"
                    }
                    onClick={() =>
                      setQuantity((n) => Math.min(product.stock, n + 1))
                    }
                  >
                    +
                  </button>
                </div>
                {purchase}
              </div>
              <a
                className="e-btn-whatsapp"
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => recordObservation("WHATSAPP_OUVERT", lang)}
              >
                <MessageCircle size={19} aria-hidden="true" />
                <Copy fr="Commander sur WhatsApp" en="Order on WhatsApp" />
              </a>
            </div>
            <ProductDeliveryEstimator
              selection={deliverySelection}
              onChange={setDeliverySelection}
              unitPrice={product.retailPrice || 0}
              quantity={quantity}
              whatsappHref={waHref}
              onWhatsappClick={() => recordObservation("WHATSAPP_OUVERT", lang)}
            />
            <div className="e-product-secondary-actions">
              <ProductAdvice product={product} quantity={quantity} />
            </div>
            <div className="e-product-comparison">
              <ComparisonAction product={product} />
              <ComparisonLink />
            </div>
            {product.urlDatasheet && (
              <a
                className="e-datasheet"
                href={product.urlDatasheet}
                target="_blank"
                rel="noreferrer"
              >
                <FileText size={20} />
                {isWebsiteHomepage(product.urlDatasheet)
                  ? <Copy fr="Consulter le site indiqué" en="Open listed website" />
                  : <Copy fr="Voir la fiche technique" en="View datasheet" />}
              </a>
            )}
            {(content?.summary || product.description) && (
              <p className="e-description">{content?.summary || product.description}</p>
            )}
            {content ? <EssentialSpecifications rows={essentials}/> : <section className="e-specs">
              <h2>
                <Copy fr="Les repères essentiels" en="Key specifications" />
              </h2>
              <dl>
                {[
                  [
                    lang === "fr" ? "Famille" : "Category",
                    product.categoryName,
                  ],
                  [lang === "fr" ? "Marque" : "Brand", product.brand],
                ]
                  .filter(([, v]) => v)
                  .map(([key, value]) => (
                    <div key={key}>
                      <dt>{key}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                {(product.technicalAttributes || []).map((a, i) => (
                  <div key={`${a.label}-${i}`}>
                    <dt>{a.label}</dt>
                    <dd>{a.values.map((v, j) => <div className="e-technical-value" key={j}>{v.value}<TechnicalSource source={v.source} /></div>)}</dd>
                  </div>
                ))}
              </dl>
            </section>
            }
          </section>
        </div>
        {content ? <ProductKnowledge product={product} content={content}/> : <ProductEditorial product={product} />}
        <EquivalenceEntry query={name} productId={product.id} />
        <CrossSellShelf product={product} />
        <ProductReviews key={product.id} productId={product.id} />
        {relatedRows.length > 0 && (
          <section className="e-section">
            <h2>
              <Copy fr="Dans la même famille" en="In the same category" />
            </h2>
            <p>
              <Copy
                fr="Comparez les caractéristiques : ces articles ne sont pas des équivalents garantis."
                en="Compare specifications: these products are not guaranteed equivalents."
              />
            </p>
            <ProductCarousel
              products={relatedRows.map(raw => adaptProduct(raw, resolveImageUrl))}
              label={lang === "fr" ? "Dans la même famille" : "In the same category"}
              compare
            />
          </section>
        )}
      </div>
      <aside className="e-buy-fixed">
        <Price value={product.retailPrice} />
        {purchase}
        <a
          className="e-buy-fixed-wa"
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={lang === "fr" ? "Commander sur WhatsApp" : "Order on WhatsApp"}
          onClick={() => recordObservation("WHATSAPP_OUVERT", lang)}
        >
          <MessageCircle size={20} aria-hidden="true" />
        </a>
      </aside>
      {zoom && <Suspense fallback={<div className="e-viewer-loading" role="status"><Copy fr="Ouverture de l’image…" en="Opening image…" /></div>}>
        <ProductViewer product={product} initial={active} onSelect={setActive} onClose={() => setZoom(false)} />
      </Suspense>}
      <Footer />
    </>
  );
}
export default function Product() {
  const { id } = useParams();
  const { lang } = useI18n();
  const resource = useResource("/produits/" + encodeURIComponent(id), true);
  const now = useOfferClock(resource.data ? [resource.data] : []);
  const missing = resource.error?.response?.status === 404;
  const raw = resource.data;
  const expired = raw?.offre && Date.parse(raw.offre.fin) <= now;
  const current = expired ? { ...raw, prixPublic: raw.offre.prixCatalogue, offre: null } : raw;
  return missing ? (
    <>
      <PageMeta title={`${lang === "en" ? "Product not found" : "Produit introuvable"} — X-Electronic`} noindex />
      <div className="e-wrap e-state">
        <h1>
          <Copy fr="Ce produit est introuvable" en="Product not found" />
        </h1>
        <Link className="e-btn" to="/catalogue">
          <Copy fr="Retour au catalogue" en="Back to catalogue" />
        </Link>
      </div>
      <Footer />
    </>
  ) : (
    <State {...resource}>
      {resource.data && (
        <Detail
          key={id}
          product={adaptProduct(current, resolveImageUrl)}
        />
      )}
    </State>
  );
}

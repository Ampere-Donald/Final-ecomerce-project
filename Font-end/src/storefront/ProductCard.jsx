import "./home-selection.css";
import "./product-card.css";
import { memo, useContext, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Heart, ShoppingCart, ArrowRight, Search, Check } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { useFavorites } from "../context/FavoritesContext";
import { useCart } from "../context/CartContext";
import { Copy, Photo, Price } from "./ProductPrimitives";
import { canBuy, stockState } from "./productData";
import { selectionAction, selectionPrice } from "./homeSelectionData";
import { offerSavings } from "./boutiqueConversion.js";
import ComparisonAction from "./ComparisonAction";
import { formatFCFA } from "../utils/formatFCFA";
import { InitialResourceContext } from "./initialResourceContext";
import OfferCountdown from "./OfferCountdown";
function ProductCard({ product, eager = false, compare = true, imageSizes, flash = false }) {
  const { lang } = useI18n();
  const { toggleFavorite, isFavorite } = useFavorites();
  const { addToCart, cartItems } = useCart();
  const [added, setAdded] = useState(false);
  const timerRef = useRef(null);
  useEffect(() => () => clearTimeout(timerRef.current), []);
  const name = lang === "en" && product.englishName ? product.englishName : product.model;
  const state = stockState(product);
  const labels = { ok: ["En stock", "In stock"], low: ["Stock faible", "Low stock"], out: ["Rupture de stock", "Out of stock"], unknown: ["Disponibilité à confirmer", "Availability to confirm"] };
  const action = selectionAction(product);
  const initial = useContext(InitialResourceContext);
  const [now, setNow] = useState(() => initial?.at ?? Date.now());
  const price = selectionPrice(product, now);
  useEffect(() => {
    const end = Date.parse(product.offer?.end);
    if (!Number.isFinite(end) || end <= now) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(Math.max(end - Date.now() + 1, 1), 2147483647));
    return () => clearTimeout(timer);
  }, [product.offer?.end, now]);
  const offer = product.offer && price === product.offer.price && Date.parse(product.offer.end) > now && product.offer.cataloguePrice > price ? product.offer : null;
  const savings = offerSavings(price, offer);
  const buyable = !action.equivalent && canBuy(product) && price !== null;
  const inCartQty = cartItems.find((item) => item.code === product.code)?.quantity || 0;
  function handleQuickAdd() {
    addToCart({ ...product, retailPrice: price }, 1);
    setAdded(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setAdded(false), 1600);
  }
  return <article className="e-card e-product-card e-home-product">
    <div className="e-home-product-photo">
      <Link to={"/product/" + product.id} aria-label={name}><Photo product={product} eager={eager} thumbnail sizes={imageSizes} /></Link>
      {savings && <span className="e-card-discount-badge" aria-label={lang === "fr" ? `Réduction de ${savings.percent} pour cent` : `${savings.percent} percent discount`}>−{savings.percent} %</span>}
      <button className="e-home-product-heart" aria-label={(lang === "fr" ? "Favoris : " : "Favourite: ") + name} aria-pressed={isFavorite(product.code)} onClick={() => toggleFavorite(product)}><Heart size={18} fill={isFavorite(product.code) ? "currentColor" : "none"} /></button>
    </div>
    <div className="e-home-product-body">
      <span className={"e-home-stock e-home-stock-" + state}><i aria-hidden="true" /><Copy fr={labels[state][0]} en={labels[state][1]} /></span>
      <h3 title={name}><Link to={"/product/" + product.id}>{name}</Link></h3>
      <p className="e-home-product-reference">{product.reference ? <><Copy fr="Réf. " en="Ref. " />{product.reference}</> : product.brand || product.categoryName || <Copy fr="Référence à confirmer" en="Reference to confirm" />}</p>
      <div className="e-home-product-prices">
        <div className="e-home-product-promo">{savings && <><small><Copy fr="Avant " en="Before " /></small><del aria-label={(lang === "fr" ? "Dernier prix constaté : " : "Last recorded price: ") + formatFCFA(offer.cataloguePrice)}>{formatFCFA(offer.cataloguePrice)}</del><span>−{savings.percent} %</span></>}</div>
        <Price value={price} />
        {savings && <p className="e-card-savings"><Copy fr={`Économisez ${formatFCFA(savings.amount)}`} en={`Save ${formatFCFA(savings.amount)}`} /></p>}
        {flash && offer?.referenceAt && <OfferCountdown end={offer.end} />}
      </div>
      {buyable ? (
        <div className="e-card-actions">
          <button
            type="button"
            className={"e-quick-add" + (added ? " is-added" : "")}
            onClick={handleQuickAdd}
            aria-label={(lang === "fr" ? "Ajouter au panier : " : "Add to cart: ") + name}
          >
            {added ? <Check size={15} aria-hidden="true" /> : <ShoppingCart size={15} aria-hidden="true" />}
            <span>
              {added
                ? <Copy fr="Ajouté" en="Added" />
                : inCartQty > 0
                  ? <Copy fr={`Ajouter (${inCartQty})`} en={`Add (${inCartQty})`} />
                  : <Copy fr="Ajouter" en="Add" />}
            </span>
          </button>
          <Link className="e-card-view-link" to={action.to} aria-label={(lang === "fr" ? "Voir la fiche : " : "View product: ") + name}>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <Link className={"e-home-product-cta" + (action.equivalent ? " e-home-product-equivalent" : "")} to={action.to}>{action.equivalent ? <Search size={16} /> : <ShoppingCart size={16} />}<Copy fr={action.equivalent ? "Voir les équivalents" : "Voir le produit"} en={action.equivalent ? "View alternatives" : "View product"} /><ArrowRight size={16} /></Link>
      )}
      {compare && <ComparisonAction product={product} />}
    </div>
  </article>;
}

// Filter-panel and category-tree updates do not change these cards. Context
// updates (language, favourites) and fresh product objects still render normally.
export default memo(ProductCard);

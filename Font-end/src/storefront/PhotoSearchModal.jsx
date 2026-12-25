import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Camera, Upload, RotateCcw, ArrowRight, AlertCircle, Sparkles } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import apiClient from "../utils/apiClient";
import { resolveImageUrl } from "../utils/mapProduct";
import { adaptProduct } from "./productData";
import { Modal, Copy, Photo, Price, Stock } from "./Elements";
import {
  buildPhotoRefinementChips,
  confidenceLabel,
  createThumbnailDataUrl,
  preparePhotoForSearch,
  savePhotoSearchSession,
  searchProductsByPhoto,
  validatePhotoFile,
} from "./photoSearch.js";
import "./photo-search.css";

export default function PhotoSearchModal({ open, onClose, onResults }) {
  const { lang } = useI18n();
  const navigate = useNavigate();
  const tr = (fr, en) => (lang === "en" ? en : fr);

  const [step, setStep] = useState("idle"); // idle | analyzing | done | error
  const [previewUrl, setPreviewUrl] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [products, setProducts] = useState([]);
  const [thumbnail, setThumbnail] = useState("");
  const [dragActive, setDragActive] = useState(false);

  const cameraInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const abortRef = useRef(null);
  const objectUrlRef = useRef("");

  const cleanupPreview = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = "";
    }
  };

  const abortInFlight = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  };

  const reset = () => {
    abortInFlight();
    cleanupPreview();
    setPreviewUrl("");
    setThumbnail("");
    setAnalysis(null);
    setProducts([]);
    setErrorMsg("");
    setDragActive(false);
    setStep("idle");
  };

  useEffect(() => {
    if (!open) {
      abortInFlight();
    }
    return () => {
      abortInFlight();
      cleanupPreview();
    };
  }, [open]);

  const processFile = async (rawFile) => {
    const validation = validatePhotoFile(rawFile);
    if (!validation.ok) {
      setErrorMsg(tr(validation.errorFr, validation.errorEn));
      setStep("error");
      return;
    }

    abortInFlight();
    cleanupPreview();
    const localUrl = URL.createObjectURL(rawFile);
    objectUrlRef.current = localUrl;
    setPreviewUrl(localUrl);
    setErrorMsg("");
    setAnalysis(null);
    setProducts([]);
    setStep("analyzing");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const [prepared, thumb] = await Promise.all([
        preparePhotoForSearch(rawFile),
        createThumbnailDataUrl(rawFile),
      ]);
      if (controller.signal.aborted) return;
      setThumbnail(thumb);

      const response = await searchProductsByPhoto(prepared, {
        client: apiClient,
        adapt: (raw) => adaptProduct(raw, resolveImageUrl),
        signal: controller.signal,
        limit: 12,
      });
      if (controller.signal.aborted) return;

      setAnalysis(response.analysis);
      setProducts(response.products);
      setStep("done");

      savePhotoSearchSession({
        analysis: response.analysis,
        products: response.products,
        thumbnail: thumb,
      });
      if (typeof onResults === "function") {
        onResults({
          analysis: response.analysis,
          products: response.products,
          thumbnail: thumb,
        });
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      const serverMsg = err?.response?.data?.message;
      const fallback = tr(
        "Impossible d’analyser la photo pour le moment. Vérifiez votre connexion ou essayez une recherche par mot-clé.",
        "Unable to analyze this photo right now. Check your connection or try a keyword search.",
      );
      setErrorMsg(Array.isArray(serverMsg) ? serverMsg[0] : serverMsg || fallback);
      setStep("error");
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  useEffect(() => {
    if (!open || step !== "idle") return;
    const onPaste = (event) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const pasted = item.getAsFile();
          if (pasted) {
            event.preventDefault();
            processFile(pasted);
            break;
          }
        }
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step]);

  const chips = buildPhotoRefinementChips(analysis, 5);
  const identifiedLabel = analysis
    ? lang === "en"
      ? analysis.labelEn || analysis.label
      : analysis.label
    : "";

  const goToCatalogueAll = () => {
    savePhotoSearchSession({ analysis, products, thumbnail });
    onClose();
    navigate("/catalogue?photoSearch=1");
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        abortInFlight();
        onClose();
      }}
      title={tr("Rechercher un article par photo", "Search a product by photo")}
    >
      <div className="e-photo-modal">
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="e-sr"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) processFile(file);
          }}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="e-sr"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) processFile(file);
          }}
        />

        {step === "idle" && (
          <div
            className={`e-photo-dropzone${dragActive ? " is-active" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const file = e.dataTransfer?.files?.[0];
              if (file) processFile(file);
            }}
          >
            <div className="e-photo-dropzone-icon" aria-hidden="true">
              <Camera size={28} />
            </div>
            <p className="e-photo-dropzone-title">
              <Copy
                fr="Prenez ou importez la photo de votre composant"
                en="Take or upload a photo of your component"
              />
            </p>
            <p className="e-photo-dropzone-tip">
              <Copy
                fr="Astuce : éclairez bien le produit et son marquage (ex. TDA7294, UT33C+, 1N4007). Vous pouvez aussi coller une image (Ctrl+V)."
                en="Tip: keep the item and markings well lit (e.g. TDA7294, UT33C+, 1N4007). You can also paste an image (Ctrl+V)."
              />
            </p>
            <div className="e-photo-actions">
              <button
                type="button"
                className="e-btn"
                onClick={() => cameraInputRef.current?.click()}
              >
                <Camera size={18} aria-hidden="true" />
                <Copy fr="Prendre une photo" en="Take a photo" />
              </button>
              <button
                type="button"
                className="e-btn e-secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={18} aria-hidden="true" />
                <Copy fr="Choisir une image" en="Choose an image" />
              </button>
            </div>
          </div>
        )}

        {step === "analyzing" && (
          <div className="e-photo-analyzing" role="status" aria-live="polite">
            {previewUrl && (
              <img
                src={previewUrl}
                alt={tr("Photo en cours d’analyse", "Photo being analyzed")}
                className="e-photo-preview-lg"
              />
            )}
            <div className="e-photo-progress">
              <span className="e-photo-spinner" aria-hidden="true" />
              <div>
                <strong>
                  <Copy
                    fr="Analyse visuelle et recherche dans le stock NEWOTEG…"
                    en="Analyzing image and searching NEWOTEG stock…"
                  />
                </strong>
                <p>
                  <Copy
                    fr="Lecture des marquages et comparaison avec nos références."
                    en="Reading markings and matching catalogue references."
                  />
                </p>
              </div>
            </div>
            <button type="button" className="e-btn e-secondary" onClick={reset}>
              <Copy fr="Annuler" en="Cancel" />
            </button>
          </div>
        )}

        {step === "error" && (
          <div className="e-photo-error" role="alert">
            {previewUrl && (
              <img
                src={previewUrl}
                alt={tr("Photo sélectionnée", "Selected photo")}
                className="e-photo-preview-sm"
              />
            )}
            <div className="e-photo-error-body">
              <AlertCircle size={20} aria-hidden="true" />
              <p>{errorMsg}</p>
            </div>
            <div className="e-photo-actions">
              <button type="button" className="e-btn" onClick={reset}>
                <RotateCcw size={17} aria-hidden="true" />
                <Copy fr="Essayer une autre photo" en="Try another photo" />
              </button>
              <Link className="e-btn e-secondary" to="/contact" onClick={onClose}>
                <Copy fr="Demander conseil" en="Ask for advice" />
              </Link>
            </div>
          </div>
        )}

        {step === "done" && analysis && (
          <div className="e-photo-results">
            <div className="e-photo-summary">
              {(thumbnail || previewUrl) && (
                <img
                  src={thumbnail || previewUrl}
                  alt={identifiedLabel}
                  className="e-photo-thumb"
                />
              )}
              <div className="e-photo-summary-text">
                <div className="e-photo-summary-head">
                  <span className={`e-photo-confidence is-${analysis.confidence}`}>
                    <Sparkles size={13} aria-hidden="true" />
                    {confidenceLabel(analysis.confidence, lang)}
                  </span>
                  {analysis.categoryHint && (
                    <span className="e-photo-cat">{analysis.categoryHint}</span>
                  )}
                </div>
                <h3>{identifiedLabel}</h3>
                {chips.length > 0 && (
                  <div className="e-photo-chips">
                    {chips.map((chip) => (
                      <Link
                        key={chip}
                        to={`/catalogue?search=${encodeURIComponent(chip)}`}
                        onClick={onClose}
                        className="e-photo-chip"
                      >
                        {chip}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {products.length > 0 ? (
              <>
                <p className="e-photo-count" role="status" aria-live="polite">
                  {tr(
                    `${products.length} article(s) correspondant(s) dans notre catalogue`,
                    `${products.length} matching item(s) in our catalogue`,
                  )}
                </p>
                <div className="e-photo-grid">
                  {products.map((product) => (
                    <Link
                      key={product.id}
                      to={`/product/${product.id}`}
                      onClick={onClose}
                      className="e-photo-card"
                    >
                      <div className="e-photo-card-img">
                        <Photo product={product} thumbnail />
                      </div>
                      <div className="e-photo-card-info">
                        <strong>
                          {lang === "en"
                            ? product.englishName || product.model
                            : product.model}
                        </strong>
                        {product.reference && (
                          <small>
                            {tr("Réf. ", "Ref. ")}
                            {product.reference}
                          </small>
                        )}
                        <Stock product={product} />
                        <Price value={product.retailPrice} />
                      </div>
                    </Link>
                  ))}
                </div>
                <div className="e-photo-footer-actions">
                  <button type="button" className="e-btn" onClick={goToCatalogueAll}>
                    <Copy
                      fr="Voir tous ces résultats dans le catalogue"
                      en="View all results in catalogue"
                    />
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                  <button type="button" className="e-btn e-secondary" onClick={reset}>
                    <RotateCcw size={16} aria-hidden="true" />
                    <Copy fr="Nouvelle photo" en="New photo" />
                  </button>
                </div>
              </>
            ) : (
              <div className="e-photo-empty">
                <p>
                  <Copy
                    fr="Aucun article identique n’a été trouvé directement. Essayez un mot-clé détecté ci-dessus ou envoyez votre besoin à la boutique."
                    en="No exact item was found automatically. Try one of the detected keywords above or contact the shop."
                  />
                </p>
                <div className="e-photo-actions">
                  <button type="button" className="e-btn" onClick={reset}>
                    <RotateCcw size={16} aria-hidden="true" />
                    <Copy fr="Tester une autre photo" en="Try another photo" />
                  </button>
                  <Link className="e-btn e-secondary" to="/contact" onClick={onClose}>
                    <Copy fr="Demander conseil en boutique" en="Ask the shop" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

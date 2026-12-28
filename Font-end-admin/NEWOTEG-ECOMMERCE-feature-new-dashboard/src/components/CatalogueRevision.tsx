import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Check,
  Loader2,
  ChevronRight,
  Filter,
  Package,
  RefreshCw,
  Search,
} from "lucide-react";
import { useAdminAuth } from "../context/AdminAuthContext";
import { getApiErrorMessage } from "../services/api";
import { createClientId } from "../utils/clientId";
import {
  Category,
  Detail,
  expected,
  Listing,
  money,
  Mutation,
  Product,
  revisionApi,
  Progress,
  reviewSubjects,
  isVerified,
  subjectLabels,
} from "../features/catalogue-revision/api";
import { RevisionEditor } from "../features/catalogue-revision/RevisionEditor";
import { Subcategories } from "../features/catalogue-revision/Subcategories";
import "../features/catalogue-revision/revision.css";

import { CategoryChooser } from "../features/catalogue-revision/CategoryChooser";
import {
  readSession,
  saveSession,
} from "../features/catalogue-revision/session";

const views = [
  ["TOUS", "Tous"],
  ["A_VERIFIER", "À vérifier"],
  ["PRIX_A_VERIFIER", "Prix à vérifier"],
  ["RELEVE_BOUTIQUE", "Relevé boutique"],
  ["ARBITRAGE_PRIX", "Prix à arbitrer"],
  ["PRIX_COMPTOIR_A_VERIFIER", "Comptoir (site seul)"],
  ["PROPOSITIONS", "Propositions"],
  ["A_DISCUTER", "À discuter"],
  ["VERIFIES", "Entièrement vérifiés"],
];
const priceViews = new Set(["PRIX_A_VERIFIER", "PRIX_COMPTOIR_A_VERIFIER", "RELEVE_BOUTIQUE", "ARBITRAGE_PRIX"]);
const fields = ["prixDetail", "prixDemiGros", "prixGros"] as const;
const empty: Listing = { data: [], total: 0, page: 1, lastPage: 1, counts: {} };
interface BatchPreview {
  items: (Mutation & { produitId: string })[];
  products: Product[];
}
function VerifyButton({ product, pending, onClick }: {
  product: Product;
  pending: string | null;
  onClick: () => void;
}) {
  const saving = pending === product.id;
  return <button type="button" className="revision-button secondary"
    aria-label={`Marquer ${product.nomProduit} comme vérifié`} disabled={pending !== null} onClick={onClick}>
    {saving ? <Loader2 size={16} className="motion-safe:animate-spin" aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
    {saving ? 'Enregistrement…' : 'Marquer comme vérifié'}
  </button>;
}
function DesktopRow({
  p,
  selected,
  onSelect,
  onChange,
  onOpen,
  verifyAction,
  edits,
}: {
  p: Product;
  selected: boolean;
  onSelect: () => void;
  onChange: (key: string, value: string) => void;
  onOpen: () => void;
  verifyAction?: React.ReactNode;
  edits?: Record<string, string>;
}) {
  return (
    <tr>
      <td>
        <label className="flex min-h-11 items-center">
          <input
            aria-label={`Sélectionner ${p.nomProduit}`}
            type="checkbox"
            checked={selected}
            onChange={onSelect}
          />
        </label>
      </td>
      <td className="max-w-xs">
        {p.imageUrl && <img className="float-left mr-2 mt-1 h-12 w-12 rounded object-contain" src={p.imageUrl} alt="" loading="lazy" />}
        <button
          className="min-h-11 text-left font-bold hover:underline break-words"
          onClick={onOpen}
        >
          {p.nomProduit}
        </button>
        <p className="text-xs text-slate-500">
          {p.code} · {p.sousCategorie?.nom || p.categorie?.nom}
        </p>
        {p.prixWeb && !p.estActif && !p.desactiveLe ? (
          <p className="mt-1 text-xs font-medium text-indigo-900">Site uniquement · {money(p.prixWeb)}</p>
        ) : null}
      </td>
      {fields.map((key) => (
        <td key={key}>
          <input
            aria-label={`${key} ${p.nomProduit}`}
            type="text"
            inputMode="decimal"
            value={edits?.[key] ?? (p[key] == null ? "" : String(p[key]))}
            onChange={(e) => onChange(key, e.target.value)}
          />
        </td>
      ))}
      <td className="max-w-xs">
        {p.propositionsCatalogue?.length ? (
          p.propositionsCatalogue.map((proposal) => (
            <p key={proposal.id} className="text-xs mb-2">
              {proposal.auteurNom} :{" "}
              {proposal.type === "CONFIRMATION"
                ? "Confirmé"
                : proposal.type === "DISCUSSION"
                  ? "À discuter"
                  : Object.entries(proposal.changements)
                      .map(
                        ([key, value]) =>
                          `${key} : ${key.startsWith("prix") ? money(value) : value}`,
                      )
                      .join(", ")}
            </p>
          ))
        ) : (
          <span className="text-slate-500 text-xs">
            {reviewSubjects.every((subject) => isVerified(p, subject))
              ? "Fiche entièrement vérifiée"
              : "Contrôles à terminer"}
          </span>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {verifyAction}
          <button onClick={onOpen} className="revision-button secondary">Examiner</button>
        </div>
      </td>
    </tr>
  );
}

export function CatalogueRevision() {
  const { admin } = useAdminAuth();
  const canAdminister = ["ADMIN", "SUPER_ADMIN"].includes(admin?.role || "");
  const canCorrectPrices = admin?.role === "VENDEUR";
  const canCorrectOwn = admin?.role === "CAISSIER" && admin.peutCorrigerCatalogueDirectement === true;
  const canValidate = canAdminister ||
    (["VENDEUR", "CAISSIER"].includes(admin?.role || "") && admin?.peutValiderCatalogue === true);
  const canCheck = canAdminister || ["VENDEUR", "CAISSIER", "MANAGER"].includes(admin?.role || "");
  const userId = admin?.id || "";
  const [params, setParams] = useSearchParams();
  const article = params.get("article") || "";
  const urlSearch = params.get("search") || "";
  const listParams = new URLSearchParams(params);
  listParams.delete("article");
  const filterKey = listParams.toString();
  const scrollKey = `catalogue-scroll:${userId}:${filterKey}`;
  const filterRef = useRef(filterKey);
  filterRef.current = filterKey;
  const [chooser, setChooser] = useState(false);
  const [progress, setProgress] = useState<Record<string, Progress>>({});
  const [resume, setResume] = useState(() => readSession(userId));
  const [listing, setListing] = useState<Listing>(empty);
  const [categories, setCategories] = useState<Category[]>([]);
  const [team, setTeam] = useState<{ id: string; nom: string }[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState(urlSearch);
  useEffect(() => setSearch(urlSearch), [urlSearch]);
  const verificationInFlight = useRef(false);
  const [verifying, setVerifying] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [edits, setEdits] = useState<Record<string, Record<string, string>>>(
    {},
  );
  const baselines = useRef<Record<string, Product>>({});
  const [preview, setPreview] = useState<BatchPreview | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchResults, setBatchResults] = useState<
    { produitId: string; ok: boolean; message?: string }[] | null
  >(null);
  const prefetched = useRef<Detail | null>(null);
  const restoreScroll = useRef<number | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const state = params.get("etat") || "TOUS";
  const categoryId = params.get("categorieId") || "";
  const subcats =
    categories.find((c) => c.id === categoryId)?.sousCategories || [];
  const category = categories.find((c) => c.id === categoryId);
  const subcategoryId = params.get("sousCategorieId") || "";
  const categoryLabel = category
    ? `${category.nom}${subcategoryId === "sans" ? " / Sans sous-catégorie" : subcategoryId ? " / " + (subcats.find((c) => c.id === subcategoryId)?.nom || "") : ""}`
    : "Tout le catalogue";
  const sessionLabel = detail?.produit.nomProduit || categoryLabel;
  useEffect(() => {
    if (params.toString()) saveSession(userId, params.toString(), sessionLabel);
  }, [userId, params, sessionLabel]);
  const updateFilters = useCallback(
    (changes: Record<string, string>) => {
      setParams(
        (old) => {
          const next = new URLSearchParams(old);
          next.delete("article");
          next.set("page", "1");
          Object.entries(changes).forEach(([key, value]) =>
            value ? next.set(key, value) : next.delete(key),
          );
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  const load = useCallback(async () => {
    const key = filterRef.current;
    const [response, overview] = await Promise.all([
      revisionApi.list(Object.fromEntries(new URLSearchParams(key))),
      revisionApi.overview(),
    ]);
    if (key === filterRef.current) setProgress(overview);
    if (key === filterRef.current) {
      setListing(response);
      setError("");
      setLoading(false);
    }
    return response;
  }, []);
  const reloadCategories = useCallback(async () => {
    setCategories(await revisionApi.categories());
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all([revisionApi.categories(), revisionApi.equipe()])
      .then(([cats, members]) => {
        if (alive) {
          setCategories(cats);
          setTeam(members);
        }
      })
      .catch((err) => {
        if (alive)
          setError(
            getApiErrorMessage(err, "Chargement des catégories impossible."),
          );
      });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    let busy = false;
    let delay = 10000;
    setLoading(true);
    setSelected(new Set());
    const refresh = async () => {
      clearTimeout(timer);
      if (!alive || busy) return;
      if (!document.hidden && navigator.onLine) {
        busy = true;
        try {
          await load();
          delay = 10000;
        } catch (err) {
          if (alive) {
            setError(
              getApiErrorMessage(
                err,
                "Synchronisation impossible. Réessayez au retour de la connexion.",
              ),
            );
            setLoading(false);
          }
          delay = Math.min(60000, delay * 2);
        } finally {
          busy = false;
        }
      } else if (!navigator.onLine) {
        setError("Hors ligne. Les brouillons restent sur cet appareil.");
        setLoading(false);
      }
      if (alive) timer = setTimeout(refresh, delay);
    };
    void refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      alive = false;
      clearTimeout(timer);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [filterKey, load]);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (search !== (params.get("search") || "")) updateFilters({ search });
    }, 350);
    return () => clearTimeout(timer);
  }, [search, params, updateFilters]);
  useEffect(() => {
    if (!article) {
      setDetail(null);
      return;
    }
    let alive = true;
    setDetail(
      prefetched.current?.produit.id === article ? prefetched.current : null,
    );
    revisionApi
      .detail(article)
      .then((value) => {
        if (alive) setDetail(value);
      })
      .catch((err) => {
        if (alive) setError(getApiErrorMessage(err, "Article introuvable."));
      });
    const next =
      listing.data[listing.data.findIndex((p) => p.id === article) + 1];
    if (next)
      revisionApi
        .detail(next.id)
        .then((value) => {
          if (alive) prefetched.current = value;
        })
        .catch(() => {});
    return () => {
      alive = false;
    };
    // The selected article owns its form; polling the list must not remount it.
  }, [article]);
  useEffect(() => {
    if (!article && !loading) {
      if (restoreScroll.current === null) {
        try {
          restoreScroll.current = Number(
            sessionStorage.getItem(scrollKey) || 0,
          );
        } catch {
          restoreScroll.current = 0;
        }
      }
      const parent =
        document.querySelector("main > div.overflow-y-auto") ||
        document.querySelector("main .overflow-y-auto");
      if (parent) parent.scrollTop = restoreScroll.current;
      restoreScroll.current = null;
    }
  }, [article, loading, scrollKey]);
  useEffect(() => {
    if (preview) {
      previewRef.current?.focus();
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !batchBusy) setPreview(null);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [preview, batchBusy]);

  function open(id: string) {
    const parent = document.querySelector("main .overflow-y-auto");
    try {
      sessionStorage.setItem(scrollKey, String(parent?.scrollTop || 0));
    } catch {
      /* no storage */
    }
    setParams((old) => {
      const next = new URLSearchParams(old);
      next.set("article", id);
      return next;
    });
  }
  function back() {
    try {
      restoreScroll.current = Number(sessionStorage.getItem(scrollKey) || 0);
    } catch {
      restoreScroll.current = 0;
    }
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        next.delete("article");
        return next;
      },
      { replace: true },
    );
  }
  async function next(done: boolean, outcome?: "seller-price") {
    const old = listing.data;
    const index = old.findIndex((p) => p.id === article);
    let response = listing;
    if (done) {
      try {
        response = await load();
        setNotice(
          outcome === "seller-price"
            ? "Prix enregistrés directement."
            : canValidate || canCorrectOwn
              ? "Décision enregistrée."
            : "Proposition enregistrée. Les valeurs actuelles restent en place jusqu’à validation.",
        );
      } catch {
        setNotice(
          "Enregistrement confirmé. La liste sera actualisée au retour du réseau.",
        );
      }
    }
    const after = old
      .slice(index + 1)
      .find((p) => response.data.some((current) => current.id === p.id));
    const candidate =
      after ||
      (done
        ? response.data.find(
            (p) =>
              p.id !== article &&
              !old
                .slice(0, Math.max(index, 0))
                .some((earlier) => earlier.id === p.id),
          )
        : undefined);
    if (candidate)
      setParams(
        (oldParams) => {
          const value = new URLSearchParams(oldParams);
          value.set("article", candidate.id);
          return value;
        },
        { replace: true },
      );
    else if (listing.page < response.lastPage) {
      const key = filterRef.current;
      const page = String(listing.page + 1);
      try {
        const nextPage = await revisionApi.list({
          ...Object.fromEntries(new URLSearchParams(key)),
          page,
        });
        if (key !== filterRef.current) return;
        const first = nextPage.data[0];
        setParams(
          (oldParams) => {
            const value = new URLSearchParams(oldParams);
            value.set("page", page);
            if (first) value.set("article", first.id);
            else value.delete("article");
            return value;
          },
          { replace: true },
        );
      } catch {
        setError(
          "La page suivante est indisponible. Votre saisie est conservée ; réessayez au retour du réseau.",
        );
      }
    } else {
      back();
      if (!done)
        setNotice(
          "Fin de cette page. Retrouvez les articles restants dans la liste.",
        );
    }
  }
  async function verify(p: Product) {
    if (verificationInFlight.current) return;
    const originalFilter = filterRef.current;
    verificationInFlight.current = true;
    setVerifying(p.id);
    setNotice("");
    setError("");
    try {
      await revisionApi.action(p.id, {
        operationId: createClientId(),
        action: "VALIDER",
        sujet: "COMPLET",
        verificationDirecte: true,
        ...expected(p),
      });
      setNotice(`${p.nomProduit} a été marqué comme vérifié.`);
      if (originalFilter === filterRef.current && state === "A_VERIFIER") {
        setListing((current) => ({ ...current, data: current.data.filter((product) => product.id !== p.id) }));
      }
      try {
        const response = await load();
        if (originalFilter === filterRef.current && response.page > response.lastPage) {
          setParams((old) => {
            const updated = new URLSearchParams(old);
            updated.set("page", String(Math.max(1, response.lastPage)));
            return updated;
          }, { replace: true });
        }
      } catch {
        setNotice("Vérification enregistrée. Actualisez la liste au retour du réseau.");
      }
    } catch (err) {
      await load().catch(() => {});
      setError(getApiErrorMessage(err, "Impossible de vérifier cet article. Réessayez ou ouvrez la fiche."));
    } finally {
      verificationInFlight.current = false;
      setVerifying(null);
    }
  }
  function directAction(p: Product) {
    const needsCounterReview = p.prixWeb && !p.estActif && !p.desactiveLe && !isVerified(p, "PRIX");
    if (needsCounterReview || !canCheck || priceViews.has(state) || !p.imageUrl ||
        p.propositionsCatalogue?.length || selected.has(p.id) || edits[p.id] ||
        reviewSubjects.every((subject) => isVerified(p, subject))) return null;
    return <VerifyButton product={p} pending={verifying} onClick={() => void verify(p)} />;
  }
  function edit(p: Product, key: string, value: string) {
    if (!baselines.current[p.id]) baselines.current[p.id] = p;
    setEdits((old) => ({ ...old, [p.id]: { ...old[p.id], [key]: value } }));
  }
  function prepareBatch() {
    const products = listing.data.filter((p) => selected.has(p.id));
    const items = products.map((p) => {
      const base = baselines.current[p.id] || p;
      const changements = Object.fromEntries(
        Object.entries(edits[p.id] || {}).map(([key, value]) => [
          key,
          value.trim()
            ? Number(value.replace(/\s/g, "").replace(",", "."))
            : null,
        ]),
      );
      return {
        produitId: p.id,
        operationId: createClientId(),
        action: "VALIDER",
        sujet: "PRIX" as const,
        ...expected(base),
        changements,
      };
    });
    setBatchResults(null);
    setPreview({ items, products });
  }
  async function confirmBatch() {
    if (!preview || batchBusy) return;
    setBatchBusy(true);
    try {
      const response = await revisionApi.batch(preview.items);
      setBatchResults(response.results);
      const successes = new Set(
        response.results.filter((r) => r.ok).map((r) => r.produitId),
      );
      setSelected(
        (old) => new Set([...old].filter((id) => !successes.has(id))),
      );
      setEdits((old) =>
        Object.fromEntries(
          Object.entries(old).filter(([id]) => !successes.has(id)),
        ),
      );
      successes.forEach((id) => delete baselines.current[id]);
      await load();
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          "Traitement interrompu. Réessayez : les articles déjà enregistrés ne seront pas traités deux fois.",
        ),
      );
    } finally {
      setBatchBusy(false);
    }
  }

  if (article && detail?.produit.id === article)
    return (
      <RevisionEditor
        key={`${userId}:${article}`}
        detail={detail}
        initialSubject={priceViews.has(state) ? "PRIX" : "COMPLET"}
        categories={categories}
        userId={userId}
        canValidate={canValidate || canCorrectOwn}
        canReviewProposals={canValidate}
        canCorrectPrices={canCorrectPrices}
        canArchive={canAdminister}
        onBack={back}
        onDone={(outcome) => next(true, outcome)}
        onSkip={() => void next(false)}
      />
    );
  if (article)
    return (
      <div className="catalogue-revision space-y-4">
        <button className="revision-button secondary" onClick={back}>
          Retour à la liste
        </button>
        <p role="status">{error || "Chargement de l’article…"}</p>
      </div>
    );

  return (
    <section className="catalogue-revision space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Catalogue · travail en équipe
          </p>
          <h1 className="mt-1 text-2xl font-bold">Révision du catalogue</h1>
          <p className="mt-2 text-sm text-slate-500">
            {canValidate || canCorrectOwn
              ? "Vérifiez, corrigez et validez les articles de la boutique."
              : canCorrectPrices
                ? "Vérifiez les fiches, enregistrez les prix usuels et proposez les autres corrections à un administrateur."
                : "Vérifiez les fiches et proposez vos corrections à un administrateur."}
          </p>
        </div>
        <button
          aria-label="Actualiser le catalogue"
          className="revision-button secondary"
          onClick={() =>
            void load().catch((err) =>
              setError(getApiErrorMessage(err, "Actualisation impossible.")),
            )
          }
        >
          <RefreshCw size={18} />
        </button>
      </header>
      <div className="revision-panel space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Catalogue publié
            </p>
            <p className="text-2xl font-bold">
              {(
                listing.catalogueTotal ?? progress.total?.total
              )?.toLocaleString("fr-FR") ?? "—"}{" "}
              articles
            </p>
          </div>
          <label className="revision-field">
            <span>Afficher</span>
            <select
              value={params.get("archives") || "false"}
              onChange={(e) => updateFilters({ archives: e.target.value })}
            >
              <option value="false">Articles publiés</option>
              <option value="true">Articles archivés</option>
            </select>
          </label>
        </div>
        <details className="text-sm text-slate-600"><summary className="cursor-pointer min-h-11 flex items-center">Quand une fiche est-elle entièrement vérifiée ?</summary><p>Identification, prix, classement et photo contrôlés, sans proposition en attente.</p></details>
      </div>
      {resume && !params.toString() && (
        <div className="revision-panel flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-semibold">Reprendre ma vérification</p>
            <p className="text-sm text-slate-600 break-words">{resume.label}</p>
          </div>
          <button
            className="revision-button primary"
            onClick={() => {
              setParams(resume.query);
              setResume(null);
            }}
          >
            Reprendre
          </button>
        </div>
      )}
      <div className="revision-panel space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Mon espace de vérification
            </p>
            <p className="font-bold break-words mt-1">{categoryLabel}</p>
          </div>
          <button
            className="revision-button primary"
            onClick={() => setChooser(true)}
          >
            <Filter size={17} />{" "}
            {categoryId ? "Changer de catégorie" : "Choisir une catégorie"}
          </button>
        </div>
        {params.get('archives') !== 'true' && progress[
          categoryId
            ? subcategoryId
              ? `sous:${subcategoryId}:${categoryId}`
              : `categorie:${categoryId}`
            : "total"
        ] &&
          (() => {
            const current =
              progress[
                categoryId
                  ? subcategoryId
                    ? `sous:${subcategoryId}:${categoryId}`
                    : `categorie:${categoryId}`
                  : "total"
              ];
            return (
              <div>
                <p className="text-sm text-slate-600">
                  {current.complete} terminés · {current.remaining} à contrôler
                  · {current.pending} en attente · {current.discussion} à
                  discuter
                </p>
                <progress
                  className="revision-progress"
                  value={current.complete}
                  max={current.total || 1}
                  aria-label="Progression de la catégorie"
                />
              </div>
            );
          })()}
      </div>
      {chooser && (
        <CategoryChooser
          categories={categories}
          progress={progress}
          onClose={() => setChooser(false)}
          onChoose={(categorieId, sousCategorieId) => {
            updateFilters({ categorieId, sousCategorieId });
            setChooser(false);
          }}
        />
      )}
      {notice && (
        <p role="status" className="text-sm text-emerald-700">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="revision-error">
          {error}
        </p>
      )}
      <label className="revision-field revision-view-selector">
        <span>Vue de travail</span>
        <select value={state} onChange={e => updateFilters({ etat: e.target.value })}>
          {views.map(([key, label]) => (
            <option value={key} key={key}>{label} ({listing.counts[key] ?? '—'})</option>
          ))}
        </select>
      </label>
      <div className="revision-tabs">
        {views.map(([key, label]) => (
          <button
            key={key}
            aria-pressed={state === key}
            onClick={() => updateFilters({ etat: key })}
          >
            {label}
            <strong>{listing.counts[key] ?? "—"}</strong>
          </button>
        ))}
      </div>
      {state === "RELEVE_BOUTIQUE" && (
        <p className="text-sm text-slate-600">
          Relevez le gros, le demi-gros et le détail sur place. Les écarts des cahiers sont dans « Prix à arbitrer ».
        </p>
      )}
      {state === "ARBITRAGE_PRIX" && (
        <p className="text-sm text-slate-600">
          Comparez les tarifs du cahier au lot et au coût enregistré avant de valider.
        </p>
      )}
      {state === "PRIX_A_VERIFIER" && (
        <p className="text-sm text-slate-600">
          Vérifiez les prix de gros, de demi-gros et de détail. Les propositions en attente se trouvent dans « Propositions » et « À discuter ».
        </p>
      )}
      {state === "PRIX_COMPTOIR_A_VERIFIER" && (
        <p className="text-sm text-slate-600">
          Ces articles sont vendus sur le site. Le comptoir reste fermé après la vérification du prix, jusqu’à son activation.
        </p>
      )}
      <div className="revision-panel space-y-3">
        <label className="revision-field">
          <span className="flex gap-2 items-center">
            <Search size={16} /> Rechercher un article
          </span>
          <input
            type="search"
            placeholder="Nom ou code produit"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <details>
          <summary className="min-h-11 cursor-pointer flex gap-2 items-center text-sm font-semibold">
            <Filter size={16} /> Autres filtres
          </summary>
          <div className="grid sm:grid-cols-2 gap-3 mt-3">
            <label className="revision-field">
              <span>Propositions de</span>
              <select
                value={params.get("auteurId") || ""}
                onChange={(e) => updateFilters({ auteurId: e.target.value })}
              >
                <option value="">Toute l’équipe</option>
                {team.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.nom}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={params.get("classement") === "a-verifier"}
                onChange={(e) =>
                  updateFilters({
                    classement: e.target.checked ? "a-verifier" : "",
                  })
                }
              />{" "}
              Classement à vérifier
            </label>
          </div>
        </details>
      </div>
      {(categoryId ||
        search ||
        params.get("auteurId") ||
        params.get("classement")) && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold">Filtres actifs :</span>
          {categoryId && (
            <span className="revision-filter-chip">{categoryLabel}</span>
          )}
          {search && (
            <span className="revision-filter-chip">Recherche : {search}</span>
          )}
          {params.get("auteurId") && (
            <span className="revision-filter-chip">
              Propositions :{" "}
              {team.find((m) => m.id === params.get("auteurId"))?.nom ||
                "Employé"}
            </span>
          )}
          {params.get("classement") && (
            <span className="revision-filter-chip">Classement à vérifier</span>
          )}
          <button
            className="revision-button secondary"
            onClick={() =>
              updateFilters({
                categorieId: "",
                sousCategorieId: "",
                search: "",
                auteurId: "",
                classement: "",
              })
            }
          >
            Effacer les filtres
          </button>
        </div>
      )}
      <div className="flex justify-between flex-wrap gap-2 items-center">
        <p className="text-sm text-slate-500">
          {listing.total
            ? `Articles ${(listing.page - 1) * 24 + 1} à ${(listing.page - 1) * 24 + listing.data.length} sur ${listing.total}`
            : "0 article"}{" "}
          ·{" "}
          {params.get("archives") === "true"
            ? "archives"
            : views.find(([key]) => key === state)?.[1]}{" "}
          · actualisation toutes les 10 s
        </p>
        <button
          className="revision-button primary"
          disabled={!listing.data.length || params.get("archives") === "true"}
          onClick={() => open(listing.data[0].id)}
        >
          <Check size={18} /> Commencer la vérification
        </button>
      </div>
      {loading && (
        <p role="status" className="text-sm text-slate-500">
          Chargement…
        </p>
      )}
      {!loading && !listing.data.length && (
        <div className="revision-panel text-center py-10">
          <Check className="mx-auto text-emerald-600 mb-3" />
          <p className="font-bold">Aucun article dans cette vue.</p>
          <p className="text-sm text-slate-500 mt-2">
            Choisissez un autre onglet ou ajustez les filtres.
          </p>
        </div>
      )}
      <div className={canValidate ? "revision-mobile space-y-3" : "space-y-3"}>
        {listing.data.map((p) => (
          <div key={p.id}>
          <button
            className="revision-card"
            onClick={() => open(p.id)}
          >
            {p.imageUrl ? (
              <img src={p.imageUrl} alt="" loading="lazy" />
            ) : (
              <Package className="text-slate-400 shrink-0" size={40} />
            )}
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-slate-500">
                {p.code} · {p.sousCategorie?.nom || p.categorie?.nom}
              </span>
              <span className="block font-bold text-sm break-words mt-1">
                {p.nomProduit}
              </span>
              <span className="block font-semibold text-indigo-900 mt-1">
                {money(p.prixDetail)}
              </span>
              {(p.prixDemiGros != null || p.prixGros != null) && (
                <span className="block text-xs text-slate-600 mt-1">
                  {p.prixDemiGros != null && `Demi-gros ${money(p.prixDemiGros)}`}
                  {p.prixDemiGros != null && p.prixGros != null && ' · '}
                  {p.prixGros != null && `Gros ${money(p.prixGros)}`}
                </span>
              )}
              {p.prixWeb && !p.estActif && !p.desactiveLe ? (
                <span className="block text-xs font-medium text-indigo-900 mt-1">Site uniquement · {money(p.prixWeb)}</span>
              ) : null}
              <span className="revision-status-grid mt-2">
                {reviewSubjects.map((subject) => (
                  <span
                    key={subject}
                    className={isVerified(p, subject) ? "verified" : ""}
                  >
                    {isVerified(p, subject) ? "✓" : "○"}{" "}
                    {subjectLabels[subject]}
                  </span>
                ))}
              </span>
              {!!p.propositionsCatalogue?.length && (
                <span className="block text-xs mt-2">
                  {p.propositionsCatalogue.length} proposition(s) en attente
                </span>
              )}
            </span>
            <ChevronRight size={18} className="shrink-0" aria-hidden="true" />
          </button>
          <div className="flex empty:hidden justify-end mt-2">{directAction(p)}</div>
          </div>
        ))}
      </div>
      {canValidate && listing.data.length > 0 && (
        <div className="revision-desktop revision-panel">
          <p className="text-sm text-slate-600 mb-3">
            {priceViews.has(state)
              ? "Ouvrez la fiche pour valider les prix ou sélectionnez plusieurs articles pour les traiter ensemble."
              : "Marquez les fiches correctes directement comme vérifiées. Utilisez la sélection pour les corrections de prix."}
          </p>
          <table className="revision-table">
            <thead>
              <tr>
                <th>Choix</th>
                <th>Article</th>
                <th>Détail</th>
                <th>Demi-gros</th>
                <th>Gros</th>
                <th>Équipe / action</th>
              </tr>
            </thead>
            <tbody>
              {listing.data.map((p) => (
                <DesktopRow
                  key={p.id}
                  p={p}
                  edits={edits[p.id]}
                  verifyAction={directAction(p)}
                  selected={selected.has(p.id)}
                  onSelect={() => {
                    if (!baselines.current[p.id]) baselines.current[p.id] = p;
                    setSelected((old) => {
                      const value = new Set(old);
                      value.has(p.id) ? value.delete(p.id) : value.add(p.id);
                      return value;
                    });
                  }}
                  onChange={(key, value) => edit(p, key, value)}
                  onOpen={() => open(p.id)}
                />
              ))}
            </tbody>
          </table>
          <button
            className="revision-button primary mt-4"
            disabled={!selected.size}
            onClick={prepareBatch}
          >
            Examiner et valider la sélection ({selected.size})
          </button>
        </div>
      )}
      <nav className="revision-pagination" aria-label="Pages du catalogue">
        <button
          className="revision-button secondary"
          disabled={listing.page <= 1}
          onClick={() => updateFilters({ page: String(listing.page - 1) })}
        >
          Précédent
        </button>
        <span>
          {listing.page} / {listing.lastPage}
        </span>
        <button
          className="revision-button secondary"
          disabled={listing.page >= listing.lastPage}
          onClick={() => updateFilters({ page: String(listing.page + 1) })}
        >
          Suivant
        </button>
      </nav>
      {canAdminister && (
        <Subcategories categories={categories} reload={reloadCategories} />
      )}
      {preview && (
        <div className="revision-overlay">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="batch-title"
            ref={previewRef}
            tabIndex={-1}
            className="revision-dialog"
            onKeyDown={(event) => {
              if (event.key === "Tab") {
                const nodes = Array.from(
                  event.currentTarget.querySelectorAll<HTMLButtonElement>(
                    "button:not(:disabled)",
                  ),
                );
                const first = nodes[0];
                const last = nodes[nodes.length - 1];
                if (
                  event.shiftKey &&
                  (document.activeElement === first ||
                    document.activeElement === event.currentTarget)
                ) {
                  event.preventDefault();
                  last?.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                  event.preventDefault();
                  first?.focus();
                }
              }
            }}
          >
            <h2 id="batch-title" className="font-bold text-lg">
              Valider {preview.items.length} article(s)
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Vérifiez les tarifs ci-dessous. Les tarifs non modifiés seront
              confirmés.
            </p>
            <ul className="my-4 space-y-4">
              {preview.products.map((p, index) => (
                <li key={p.id} className="text-sm border-t pt-3">
                  <strong>{p.nomProduit}</strong>
                  {fields.map((key) => (
                    <p key={key}>
                      {key === "prixDetail"
                        ? "Détail"
                        : key === "prixGros"
                          ? "Gros"
                          : "Demi-gros"}{" "}
                      : {money(p[key])}
                      {Object.prototype.hasOwnProperty.call(
                        preview.items[index].changements || {},
                        key,
                      )
                        ? ` → ${money(preview.items[index].changements?.[key])}`
                        : " · confirmé"}
                    </p>
                  ))}
                  {batchResults?.find((r) => r.produitId === p.id) && (
                    <p className="mt-2 font-semibold">
                      {batchResults.find((r) => r.produitId === p.id)?.ok
                        ? "Enregistré"
                        : batchResults.find((r) => r.produitId === p.id)
                            ?.message}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button
                className="revision-button secondary"
                disabled={batchBusy}
                onClick={() => setPreview(null)}
              >
                Fermer
              </button>
              {!batchResults && (
                <button
                  className="revision-button primary"
                  disabled={batchBusy || !navigator.onLine}
                  onClick={() => void confirmBatch()}
                >
                  {batchBusy ? "Enregistrement…" : "Confirmer la sélection"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

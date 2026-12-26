import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Loader2,
  Package,
  RefreshCw,
  Search,
  Tags,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import {
  cataloguePricingApi,
  formatFcfa,
  formatPurchaseCost,
  parseFcfaInput,
  priceWithMarkup,
  purchaseCost,
  type PricingProduct,
  type PricingResult,
} from '../services/cataloguePricing';
import { getApiErrorMessage } from '../services/api';
import { useAdminAuth } from '../context/AdminAuthContext';
import { useCataloguePricing } from '../context/CataloguePricingContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useToast } from './ui/Toast';
import { can } from '../utils/permissions';

type PriceDraft = { detail: string; demi: string; gros: string };
const EMPTY_DRAFT: PriceDraft = { detail: '', demi: '', gros: '' };
const DEFAULT_MARKUP_RATES: PriceDraft = { detail: '70', demi: '50', gros: '30' };
const PRICE_TIERS = [
  { key: 'detail', label: 'Détail', field: 'prixDetail' },
  { key: 'demi', label: 'Demi-gros', field: 'prixDemiGros' },
  { key: 'gros', label: 'Gros', field: 'prixGros' },
] as const;

function MarkupFields({ rates, onChange, disabled }: {
  rates: PriceDraft;
  onChange: (rates: PriceDraft) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3" disabled={disabled}>
      <legend className="mb-1 text-xs font-semibold text-slate-700">Majoration sur le coût</legend>
      {PRICE_TIERS.map(({ key, label }) => (
        <label key={key} className="block min-w-0 text-xs font-semibold text-slate-700">
          {label} (%)
          <input
            className="field mt-1"
            name={`majoration-${key}`}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            maxLength={14}
            placeholder="—"
            value={rates[key]}
            onChange={(event) => onChange({ ...rates, [key]: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault();
            }}
          />
        </label>
      ))}
    </fieldset>
  );
}

const PurchaseCost = ({
  cost,
  product,
  draft,
  lotRates,
  onUsePrices,
  disabled,
}: {
  cost: number | null;
  product: PricingProduct;
  draft: PriceDraft;
  lotRates?: PriceDraft;
  onUsePrices: (values: PriceDraft) => void;
  disabled: boolean;
}) => {
  const [rates, setRates] = useState<PriceDraft>(DEFAULT_MARKUP_RATES);
  const selectedRates = lotRates ?? rates;
  const targets = PRICE_TIERS.filter(({ key, field }) => selectedRates[key].trim() && !(Number(product[field]) > 0));
  const proposed = { ...draft };
  let invalidRate = false;
  for (const { key } of targets) {
    const price = cost === null ? null : priceWithMarkup(cost, selectedRates[key]);
    if (price === null) invalidRate = true;
    else proposed[key] = String(price);
  }
  const [detail, demi, gros] = PRICE_TIERS.map(({ field, key }) => Number(product[field]) > 0
    ? Number(product[field])
    : parseFcfaInput(proposed[key]));
  const wholesaleCap = demi ?? detail;
  const outOfOrder = (detail !== null && demi !== null && demi > detail)
    || (gros !== null && wholesaleCap !== null && gros > wholesaleCap);
  const preview = (
    <div className="mt-2 space-y-2" aria-live={lotRates ? undefined : 'polite'}>
      {invalidRate ? (
        <p>Indiquez une majoration positive ou nulle donnant un prix valide.</p>
      ) : targets.length > 0 ? (
        <div className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
          {targets.map(({ key, label }) => <span key={key}>{label} · <strong>{formatFcfa(Number(proposed[key]))}</strong></span>)}
        </div>
      ) : null}
      {outOfOrder && targets.length > 0 && (
        <p className="text-red-700">Le prix de gros doit être inférieur ou égal au demi-gros, et le demi-gros au détail.</p>
      )}
      <button
        type="button"
        className="admin-button-secondary"
        disabled={disabled || !targets.length || invalidRate || outOfOrder}
        onClick={() => onUsePrices(proposed)}
      >
        Utiliser ces prix
      </button>
    </div>
  );

  return (
    <div className="mb-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-sm text-slate-700">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span>{lotRates ? 'Prix d’achat du lot / unité' : 'Dernier prix d’achat / unité'}</span>
        <strong className="tabular-nums">{formatPurchaseCost(cost)}</strong>
      </div>
      {cost !== null && cost > 0 && (lotRates ? (
        targets.length > 0 && preview
      ) : (
        <details className="group mt-1">
          <summary className="flex min-h-11 cursor-pointer items-center gap-1.5 font-semibold text-primary">
            <ChevronDown size={15} className="group-open:rotate-180" aria-hidden="true" />
            Calculer par majoration
          </summary>
          <MarkupFields rates={rates} onChange={setRates} disabled={disabled} />
          {preview}
        </details>
      ))}
    </div>
  );
};

const PriceRow = ({
  product,
  onSave,
  online,
  draft,
  onDraft,
  role,
  lotRates,
  showLotComparison = false,
}: {
  product: PricingProduct;
  role?: string;
  lotRates?: PriceDraft;
  showLotComparison?: boolean;
  draft: PriceDraft;
  onDraft: (draft: PriceDraft) => void;
  onSave: (
    product: PricingProduct,
    values: { prixDetail: number; prixDemiGros?: number; prixGros?: number },
  ) => Promise<void>;
  online: boolean;
}) => {
  const { detail, demi, gros } = draft;
  const setDetail = (value: string) => onDraft({ ...draft, detail: value });
  const setDemi = (value: string) => onDraft({ ...draft, demi: value });
  const setGros = (value: string) => onDraft({ ...draft, gros: value });
  const [expanded, setExpanded] = useState(false);
  const [failedImage, setFailedImage] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const canSeePurchaseCost = can.voirPrixAchat(role);
  const cost = purchaseCost(lotRates ? product.coutAchatLotFcfa : product.dernierCoutAchatFcfa);
  const price = product.prixDetail ?? 0;
  const webOnly = !product.estActif && !product.desactiveLe && (product.prixWeb ?? 0) > 0;
  const proposed = showLotComparison && lotRates && cost !== null
    ? PRICE_TIERS.flatMap(({ key, label }) => {
      const amount = priceWithMarkup(cost, lotRates[key]);
      return amount === null ? [] : [{ key, label, amount }];
    })
    : [];
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (price > 0 || saving || !online) return;
    const prixDetail = parseFcfaInput(detail),
      prixDemiGros = (product.prixDemiGros ?? 0) <= 0 && demi.trim() ? parseFcfaInput(demi) : undefined,
      prixGros = (product.prixGros ?? 0) <= 0 && gros.trim() ? parseFcfaInput(gros) : undefined;
    if (!prixDetail || prixDemiGros === null || prixGros === null) {
      setError('Saisissez un montant positif en FCFA, sans décimales.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSave(product, {
        prixDetail,
        ...(prixDemiGros ? { prixDemiGros } : {}),
        ...(prixGros ? { prixGros } : {}),
      });
    } catch (err) {
      setError(
        getApiErrorMessage(err, 'Le prix n’a pas été enregistré. Réessayez.'),
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <article className="pricing-product" aria-label={product.nomProduit}>
      <div className="pricing-product-identity">
        <div className="pricing-product-image">
          {product.imageUrl && product.imageUrl !== failedImage ? (
            <img
              src={product.imageUrl}
              alt=""
              loading="lazy"
              onError={() => setFailedImage(product.imageUrl ?? undefined)}
            />
          ) : (
            <Package size={26} className="text-slate-300" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-xs text-slate-500">{product.categorie.nom}</p>
          <h2 className="font-semibold leading-snug text-slate-900">
            {product.nomProduit}
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span className="break-all font-mono">
              {product.code || 'Sans référence'}
              {product.marque ? ` · ${product.marque}` : ''}
            </span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
              {webOnly ? 'En ligne · hors comptoir' : product.estActif ? 'Article publié' : 'Hors vente'}
            </span>
            <span
              className={
                product.quantiteStock > 0
                  ? 'text-emerald-700'
                  : 'text-slate-500'
              }
            >
              {product.quantiteStock > 0
                ? `${product.quantiteStock} en stock`
                : 'Sans stock'}
            </span>
            {product.quantiteLot != null && <span>{product.quantiteLot} reçus dans ce lot</span>}
          </div>
          {lotRates && (
            <Link
              className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
              to={`/revision-catalogue?article=${encodeURIComponent(product.id)}${webOnly ? '&etat=PRIX_COMPTOIR_A_VERIFIER' : ''}`}
            >
              {webOnly ? 'Vérifier le prix au comptoir' : 'Ouvrir la fiche'}
            </Link>
          )}
        </div>
      </div>
      {price > 0 ? (
        <div className="pricing-product-form space-y-3">
          {canSeePurchaseCost && (
            <dl className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-sm text-slate-700">
              <dt>Prix d’achat du lot / unité</dt>
              <dd className="font-semibold tabular-nums">{formatPurchaseCost(cost)}</dd>
            </dl>
          )}
          <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            {PRICE_TIERS.map(({ key, label, field }) => (
              <div key={key}>
                <dt className="text-xs text-slate-600">{label} en fiche</dt>
                <dd className="font-semibold tabular-nums">
                  {(product[field] ?? 0) > 0 ? formatFcfa(Number(product[field])) : '—'}
                </dd>
              </div>
            ))}
            {webOnly && <div>
              <dt className="text-xs text-slate-600">Prix en ligne</dt>
              <dd className="font-semibold tabular-nums">{formatFcfa(Number(product.prixWeb))}</dd>
            </div>}
          </dl>
          {canSeePurchaseCost && proposed.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-700">Simulation aux taux du lot</p>
              <dl className="mt-1 space-y-1 text-sm">
                {proposed.map(({ key, label, amount }) => (
                  <div key={key} className="flex flex-wrap justify-between gap-x-2">
                    <dt>{label}</dt><dd className="tabular-nums">{formatFcfa(amount)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      ) : (
      <form onSubmit={submit} className="pricing-product-form">
        {canSeePurchaseCost && (
          <PurchaseCost
            cost={cost}
            product={product}
            draft={draft}
            lotRates={lotRates}
            disabled={saving}
            onUsePrices={(values) => {
              onDraft(values);
              if (values.demi || values.gros) setExpanded(true);
              setError('');
              document.getElementById(`price-${product.id}`)?.focus();
            }}
          />
        )}
        <div className="pricing-sale-entry flex items-end gap-2">
          <label className="min-w-0 flex-1" htmlFor={`price-${product.id}`}>
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              Prix de vente détail <span className="font-normal">/ unité</span>
            </span>
            <span className="relative block">
              <input
                id={`price-${product.id}`}
                className="field pr-14 font-mono font-medium"
                value={detail}
                onChange={(event) => {
                  setDetail(event.target.value);
                  setError('');
                }}
                placeholder="Ex. 1 500"
                inputMode="numeric"
                maxLength={14}
                required
                disabled={saving}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `error-${product.id}` : undefined}
                autoComplete="off"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
                FCFA
              </span>
            </span>
          </label>
          <button
            type="submit"
            className="admin-button-primary shrink-0"
            disabled={saving || !online}
            aria-label={`Enregistrer le prix de ${product.nomProduit}`}
          >
            {saving ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Check size={17} />
            )}
            <span>Valider</span>
          </button>
        </div>
        <button
          type="button"
          className="mt-2 flex min-h-11 items-center gap-1 text-xs font-medium text-slate-500 hover:text-primary"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          aria-controls={`tiers-${product.id}`}
        >
          <ChevronDown size={14} className={expanded ? 'rotate-180' : ''} />
          Tarifs demi-gros et gros{' '}
          <span className="font-normal">(facultatif)</span>
        </button>
        {expanded && (
          <div
            id={`tiers-${product.id}`}
            className="mt-2 grid grid-cols-2 gap-3"
          >
            {[
              {
                name: 'Demi-gros',
                key: 'demi',
                existing: product.prixDemiGros,
                value: demi,
                set: setDemi,
              },
              {
                name: 'Gros',
                key: 'gros',
                existing: product.prixGros,
                value: gros,
                set: setGros,
              },
            ].map((tier) => (
              <label
                key={tier.key}
                className="text-xs font-medium text-slate-600"
              >
                {tier.name} · FCFA
                <input
                  className="field mt-1"
                  inputMode="numeric"
                  value={
                    tier.existing && tier.existing > 0
                      ? tier.existing
                      : tier.value
                  }
                  onChange={(event) => tier.set(event.target.value)}
                  disabled={saving || (tier.existing ?? 0) > 0}
                  placeholder="Non renseigné"
                  maxLength={14}
                />
                {(tier.existing ?? 0) > 0 && (
                  <span className="mt-1 block text-[11px] font-normal">
                    Tarif existant conservé
                  </span>
                )}
              </label>
            ))}
          </div>
        )}
        {error && (
          <p
            id={`error-${product.id}`}
            role="alert"
            className="mt-2 text-sm text-red-700"
          >
            {error}
          </p>
        )}
      </form>
      )}
    </article>
  );
};

export const MissingPrices = () => {
  const [params] = useSearchParams();
  const achatId = params.get('achatId') || undefined;
  return <MissingPricesWorkspace key={achatId} achatId={achatId} />;
};

function MissingPricesWorkspace({ achatId }: { achatId?: string }) {
  const { admin } = useAdminAuth();
  const [lotRates, setLotRates] = useState<PriceDraft>(DEFAULT_MARKUP_RATES);
  const [showLotComparison, setShowLotComparison] = useState(false);
  const [result, setResult] = useState<PricingResult | null>(null);
  const [query, setQuery] = useState(''),
    [search, setSearch] = useState(''),
    [category, setCategory] = useState(''),
    [inStock, setInStock] = useState(false),
    [recentPurchases, setRecentPurchases] = useState(false),
    [missingOnly, setMissingOnly] = useState(false),
    [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [conflict, setConflict] = useState('');
  const online = useOnlineStatus(),
    { refresh } = useCataloguePricing(),
    toast = useToast();
  const request = useRef<AbortController | null>(null);
  const categoryNames = useRef(new Map<string, string>());
  const [drafts, setDrafts] = useState<Record<string, PriceDraft>>({});
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);
  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError('');
    try {
      const data = await cataloguePricingApi.list(
        {
          page,
          limit: 18,
          search: search || undefined,
          categoryId: category || undefined,
          inStock: inStock ? 'true' : undefined,
          recentPurchases: recentPurchases ? 'true' : undefined,
          achatId,
          missingOnly: achatId && missingOnly ? 'true' : undefined,
        },
        controller.signal,
      );
      if (!controller.signal.aborted) {
        data.categories.forEach(item => categoryNames.current.set(item.id, item.nom));
        setResult(data);
        if (page > 1 && !data.data.length) setPage((value) => value - 1);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        setError(
          (status === 404 && !achatId) || (status !== undefined && status >= 500)
            ? 'La rubrique des prix est temporairement indisponible. Réessayez dans quelques instants.'
            : getApiErrorMessage(
                err,
                'La liste n’a pas pu être chargée. Vérifiez votre connexion.',
              ),
        );
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [page, search, category, inStock, recentPurchases, achatId, missingOnly]);
  const latestLoad = useRef(load);
  latestLoad.current = load;
  useEffect(() => {
    void load();
    return () => request.current?.abort();
  }, [load]);
  useEffect(() => {
    const onFocus = () => {
      if (!document.hidden) void load();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);
  const save = async (
    product: PricingProduct,
    prices: { prixDetail: number; prixDemiGros?: number; prixGros?: number },
  ) => {
    try {
      await cataloguePricingApi.complete(product.id, {
        version: product.version,
        ...prices,
      });
      toast.success(
        `${product.nomProduit} : ${formatFcfa(prices.prixDetail)} enregistré.`,
      );
      setResult((previous) =>
        previous
          ? {
              ...previous,
              data: previous.data.filter((row) => row.id !== product.id),
            }
          : previous,
      );
      setDrafts((previous) => {
        const next = { ...previous };
        delete next[product.id];
        return next;
      });
      refresh();
      await latestLoad.current();
      window.requestAnimationFrame?.(() => {
        const next = document.querySelector<HTMLElement>('.pricing-product input[id^="price-"]') || document.getElementById('missing-prices-title');
        next?.focus({ preventScroll: false });
      });
    } catch (err: any) {
      if (err.response?.status === 409 || err.response?.status === 404) {
        setConflict(
          getApiErrorMessage(
            err,
            'Cet article a été modifié par un autre membre.',
          ),
        );
        refresh();
        await latestLoad.current();
      }
      throw err;
    }
  };
  const summary = result?.summary,
    percentage = summary?.totalCount
      ? Math.round((summary.pricedCount / summary.totalCount) * 100)
      : 0;
  const filtered = Boolean(search || category || inStock || recentPurchases || missingOnly);
  const displayCategories = [...(result?.categories || [])];
  // Keep the active filter visible when its last missing price has just been saved.
  if (category && !displayCategories.some(item => item.id === category)) {
    displayCategories.push({ id: category, nom: categoryNames.current.get(category) || 'Catégorie sélectionnée', count: 0 });
  }
  return (
    <div className="pricing-workspace space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="admin-eyebrow">
            <Tags size={14} /> Chantier catalogue
          </p>
          <h1 id="missing-prices-title" tabIndex={-1} className="admin-page-title">{achatId ? 'Tarification du lot' : 'Prix à renseigner'}</h1>
          {achatId ? (
            <Link to="/prix-a-renseigner" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-primary">
              Tous les articles sans prix
            </Link>
          ) : (
            <p className="mt-2 hidden max-w-2xl text-sm leading-relaxed text-slate-600 sm:block">
              Retrouvez un article et renseignez son prix de vente.
            </p>
          )}
        </div>
        <button
          className="admin-button-secondary"
          aria-label={achatId ? 'Actualiser le lot' : 'Actualiser les prix manquants'}
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          <span className="hidden sm:inline">Actualiser</span>
        </button>
      </header>
      {result?.lot && can.voirPrixAchat(admin?.role) && (
        <section className="space-y-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4" aria-label="Majorations du lot">
          <div>
            <h2 className="font-semibold text-slate-900">{result.lot.fournisseur} · {new Date(result.lot.dateAchat).toLocaleDateString('fr-FR')}</h2>
            <p className="mt-1 text-sm text-slate-600">Les pourcentages s’appliquent au coût unitaire de ce lot. Les prix déjà renseignés sont affichés en lecture seule. Pour un article sans tarif, vous pouvez reprendre la proposition ou saisir votre prix.</p>
          </div>
          <MarkupFields rates={lotRates} onChange={(rates) => { setLotRates(rates); setShowLotComparison(true); }} />
        </section>
      )}
      <section
        className="pricing-overview"
        aria-label={achatId ? 'Avancement du lot' : 'Avancement du catalogue'}
      >
        <div>
          <p className="text-xs font-medium text-slate-500">
            Articles à compléter
          </p>
          <p className="mt-2 font-display text-4xl font-semibold tracking-tight text-slate-950">
            {summary ? summary.missingCount.toLocaleString('fr-FR') : '—'}
            <span className="ml-3 text-sm font-normal tracking-normal text-slate-500">
              prix manquants
            </span>
          </p>
        </div>
        <div className="min-w-0">
          <div className="mb-3 flex items-center justify-between gap-4 text-sm">
            <span className="font-medium text-slate-700">{achatId ? 'Lot tarifé' : 'Catalogue tarifé'}</span>
            <span className="font-semibold text-primary">
              {summary ? `${percentage} %` : '—'}
            </span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-label="Articles avec un prix"
            aria-valuenow={summary ? percentage : undefined}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-primary transition-[width]"
              style={{ width: `${percentage}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {summary
              ? `${summary.pricedCount.toLocaleString('fr-FR')} sur ${summary.totalCount.toLocaleString('fr-FR')} articles ont un prix détail`
              : loading ? 'Chargement de la progression…' : 'Progression indisponible'}
          </p>
        </div>
        <div className="hidden items-start gap-3 text-sm text-slate-600 sm:flex">
          <Users size={20} className="mt-0.5 shrink-0 text-primary" />
          <p>
            {achatId ? 'Réservé aux administrateurs.' : 'Accessible à toute l’équipe.'}
            <br />
            <span className="text-xs text-slate-500">
              Chaque saisie est enregistrée avec son auteur.
            </span>
          </p>
        </div>
      </section>
      <div className="flex items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-xs leading-relaxed text-indigo-950 sm:p-4 sm:text-sm">
        <CircleHelp size={18} className="mt-0.5 shrink-0 text-primary" />
        <p>
          {achatId ? (
            <>Comparez le coût du lot aux prix de vente sur chaque fiche. La saisie est disponible pour les articles sans prix détail.</>
          ) : (
            <>Renseignez le <strong>prix de vente détail d’une unité</strong>, en FCFA. L’article quittera cette liste. Pour un article déjà publié, le prix sera visible sur le site. Les brouillons restent hors vente.</>
          )}
        </p>
      </div>
      {!online && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-900"
        >
          <WifiOff size={18} />
          Connexion nécessaire pour enregistrer les prix. Vos champs restent
          affichés.
        </p>
      )}
      {conflict && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900"
        >
          <p>{conflict}</p>
          <button
            aria-label="Fermer le message"
            onClick={() => setConflict('')}
          >
            <X size={18} />
          </button>
        </div>
      )}
      <div className="pricing-columns">
        <aside
          className="pricing-categories hidden xl:block"
          aria-label={achatId ? 'Catégories du lot' : 'Catégories à compléter'}
        >
          <p className="admin-eyebrow mb-3">Par catégorie</p>
          <div className="pricing-category-list">
            <button
              onClick={() => {
                setCategory('');
                setPage(1);
              }}
              aria-pressed={!category}
              className={`pricing-category ${!category ? 'is-selected' : ''}`}
            >
              <span>Toutes les catégories</span>
              <span>{(achatId && !missingOnly ? summary?.totalCount : summary?.missingCount) ?? '—'}</span>
            </button>
            {displayCategories.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setCategory(item.id);
                  setPage(1);
                }}
                aria-pressed={category === item.id}
                className={`pricing-category ${category === item.id ? 'is-selected' : ''}`}
              >
                <span>{item.nom}</span>
                <span>{item.count}</span>
              </button>
            ))}
          </div>
        </aside>
        <section className="min-w-0" aria-label={achatId ? 'Articles du lot' : 'Articles sans prix'}>
          <div className="pricing-toolbar">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">{achatId ? 'Rechercher dans le lot' : 'Rechercher un article sans prix'}</span>
              <Search
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                className="field pl-10"
                placeholder="Nom, référence ou marque…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                type="search"
              />
            </label>
            <label className="min-w-0 flex-1 basis-full sm:basis-40 xl:hidden">
              <span className="sr-only">Filtrer par catégorie</span>
              <select
                className="field"
                aria-label="Filtrer par catégorie"
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">Toutes les catégories</option>
                {displayCategories.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nom} ({item.count})
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-x-4">
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={inStock}
                  onChange={(event) => {
                    setInStock(event.target.checked);
                    setPage(1);
                  }}
                  className="h-4 w-4 accent-primary"
                />
                En stock
              </label>
              {achatId && <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={missingOnly}
                  onChange={(event) => {
                    setMissingOnly(event.target.checked);
                    setPage(1);
                  }}
                  className="h-4 w-4 accent-primary"
                />
                Prix manquants uniquement
              </label>}
              {!achatId && <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={recentPurchases}
                  onChange={(event) => {
                    setRecentPurchases(event.target.checked);
                    setPage(1);
                  }}
                  className="h-4 w-4 accent-primary"
                />
                Arrivages des 30 derniers jours
              </label>}
            </div>
          </div>
          <div className="mb-3 mt-4 flex items-center justify-between gap-3 text-xs text-slate-500">
            <p>
              {result
                ? `${result.total.toLocaleString('fr-FR')} article${result.total === 1 ? '' : 's'}${filtered ? ' correspondant aux filtres' : achatId ? ' dans le lot' : ' à compléter'}`
                : loading ? 'Chargement des articles…' : 'Liste indisponible'}
            </p>
            {loading && result && (
              <span className="flex items-center gap-1">
                <Loader2 className="animate-spin" size={13} />
                Mise à jour
              </span>
            )}
          </div>
          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
            >
              <p>{error}</p>
              <button
                className="mt-2 font-semibold underline"
                onClick={() => void load()}
              >
                Réessayer
              </button>
            </div>
          )}
          {loading && !result ? (
            <div
              role="status"
              className="surface flex min-h-56 items-center justify-center gap-2 text-sm text-slate-500"
            >
              <Loader2 className="animate-spin" size={20} />
              {achatId ? 'Chargement des articles du lot…' : 'Chargement des articles sans prix…'}
            </div>
          ) : result?.data.length ? (
            <div className="pricing-products">
              {result.data.map((product) => (
                <PriceRow
                  key={product.id}
                  product={product}
                  role={admin?.role}
                  lotRates={result.lot ? lotRates : undefined}
                   showLotComparison={showLotComparison}
                  onSave={save}
                  online={online}
                  draft={drafts[product.id] || EMPTY_DRAFT}
                  onDraft={(draft) =>
                    setDrafts((previous) => ({
                      ...previous,
                      [product.id]: draft,
                    }))
                  }
                />
              ))}
            </div>
          ) : (
            !error && (
              <div className="surface px-5 py-14 text-center">
                <CheckCheck
                  size={36}
                  className="mx-auto mb-4 text-emerald-600"
                />
                <h2 className="font-display text-xl font-semibold text-slate-900">
                  {filtered
                    ? 'Aucun article pour ces filtres'
                    : achatId ? 'Aucun article dans le lot' : 'Tous les prix sont renseignés'}
                </h2>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-slate-500">
                  {filtered
                    ? 'Essayez une autre recherche ou revenez à l’ensemble du catalogue.'
                    : achatId ? 'Les articles apparaissent après validation de la réception.' : 'Les prochains articles sans prix apparaîtront ici.'}
                </p>
                {filtered && (
                  <button
                    className="admin-button-secondary mx-auto mt-5"
                    onClick={() => {
                      setQuery('');
                      setSearch('');
                      setCategory('');
                      setInStock(false);
                      setRecentPurchases(false);
                      setMissingOnly(false);
                      setPage(1);
                    }}
                  >
                    Réinitialiser les filtres
                  </button>
                )}
              </div>
            )
          )}
          {(result?.totalPages ?? 0) > 1 && (
            <nav
              className="mt-5 flex flex-wrap items-center justify-between gap-2"
              aria-label="Pagination des articles"
            >
              <button
                className="admin-button-secondary"
                disabled={page <= 1 || loading}
                onClick={() => setPage((value) => value - 1)}
              >
                <ChevronLeft size={16} />
                Précédent
              </button>
              <span className="text-xs text-slate-500">
                Page {page} sur {result?.totalPages}
              </span>
              <button
                className="admin-button-secondary"
                disabled={page >= (result?.totalPages || 1) || loading}
                onClick={() => setPage((value) => value + 1)}
              >
                Suivant
                <ChevronRight size={16} />
              </button>
            </nav>
          )}
        </section>
      </div>
      {Boolean(result?.recentActivity.length) && (
        <section
          className="surface p-5 sm:p-6"
          aria-labelledby="pricing-history-title"
        >
          <div className="mb-4 flex items-center gap-2">
            <CheckCheck size={18} className="text-emerald-600" />
            <h2
              id="pricing-history-title"
              className="font-semibold text-slate-900"
            >
              Derniers prix renseignés par l’équipe
            </h2>
          </div>
          <div className="grid gap-x-8 gap-y-4 md:grid-cols-2 xl:grid-cols-3">
            {result!.recentActivity.map((item) => (
              <div
                key={item.id}
                className="min-w-0 border-t border-slate-100 pt-3"
              >
                <p
                  className="truncate text-sm font-medium text-slate-800"
                  title={item.productName}
                >
                  {item.productName}
                </p>
                <div className="mt-1 flex flex-wrap justify-between gap-1 text-xs text-slate-500">
                  <span>
                    {item.author} ·{' '}
                    {new Date(item.createdAt).toLocaleDateString('fr-FR', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'Africa/Douala',
                    })}
                  </span>
                  <span className="font-semibold text-emerald-700">
                    {formatFcfa(item.prixDetail)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

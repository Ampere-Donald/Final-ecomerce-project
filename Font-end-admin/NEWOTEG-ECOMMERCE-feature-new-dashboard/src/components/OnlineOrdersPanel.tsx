import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  KeyRound,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Truck,
  X,
  MapPin,
} from 'lucide-react';
import {
  MotoTariffSettings,
  OnlineCheckoutRow,
  OnlineCheckoutState,
  OnlineOrderOperation,
  StatutCommande,
} from '../types';
import { onlineAdminApi } from '../services/api';
import { useAdminAuth } from '../context/AdminAuthContext';
import { useToast } from './ui/Toast';

const DEFAULT_MOTO_SETTINGS: MotoTariffSettings = {
  origin: { lat: 4.0511, lng: 9.7679 },
  maxMeters: 14000,
  maxWeight: 10,
  maxVolume: 100,
  fare: {
    baseXaf: 500,
    includedMeters: 2000,
    includedSeconds: 600,
    perKmXaf: 75,
    perMinuteXaf: 10,
    roundXaf: 50,
  },
  zones: [],
};

const PAYMENT_LABELS: Record<
  OnlineCheckoutState,
  { label: string; className: string }
> = {
  AWAITING: { label: 'En attente', className: 'bg-amber-100 text-amber-800' },
  PAID: { label: 'Payée', className: 'bg-emerald-100 text-emerald-800' },
  REFUND_PENDING: {
    label: 'Remb. demandé',
    className: 'bg-orange-100 text-orange-800',
  },
  REFUNDED: { label: 'Remboursée', className: 'bg-slate-200 text-slate-700' },
  CANCELLED: { label: 'Annulée', className: 'bg-red-100 text-red-800' },
};

const FULFILMENT_LABELS: Record<
  StatutCommande,
  { label: string; className: string }
> = {
  EN_ATTENTE: { label: 'En attente', className: 'bg-amber-50 text-amber-800' },
  CONFIRMEE: { label: 'Confirmée', className: 'bg-blue-50 text-blue-800' },
  EN_LIVRAISON: {
    label: 'En livraison',
    className: 'bg-indigo-50 text-indigo-800',
  },
  LIVREE: { label: 'Livrée', className: 'bg-emerald-50 text-emerald-800' },
  ANNULEE: { label: 'Annulée', className: 'bg-red-50 text-red-800' },
};

type ActiveModal =
  | { kind: 'dispatch'; row: OnlineCheckoutRow }
  | { kind: 'handover'; row: OnlineCheckoutRow }
  | { kind: 'renewCode'; row: OnlineCheckoutRow }
  | { kind: 'reconcile'; row: OnlineCheckoutRow }
  | { kind: 'requestRefund'; row: OnlineCheckoutRow }
  | { kind: 'confirmRefund'; row: OnlineCheckoutRow }
  | null;

const formatFcfa = (value?: number | null) =>
  Number.isFinite(value)
    ? `${Number(value).toLocaleString('fr-FR')} FCFA`
    : '—';

export const OnlineOrdersPanel: React.FC = () => {
  const { admin } = useAdminAuth();
  const toast = useToast();
  const role = admin?.role || '';
  const isManager = ['ADMIN', 'SUPER_ADMIN'].includes(role);
  const canPrepDispatch = isManager || role === 'VENDEUR';
  const canHandover = isManager || role === 'CAISSIER';

  const [tab, setTab] = useState<'orders' | 'tariff'>('orders');
  const [rows, setRows] = useState<OnlineCheckoutRow[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Modal state
  const [modal, setModal] = useState<ActiveModal>(null);
  const [courier, setCourier] = useState('');
  const [handoverCode, setHandoverCode] = useState('');
  const [reason, setReason] = useState('');
  const [feeInput, setFeeInput] = useState('0');
  const [refundRef, setRefundRef] = useState('');
  const [stockReturned, setStockReturned] = useState(false);
  const [modalError, setModalError] = useState('');
  const firstInputRef = useRef<HTMLInputElement>(null);

  // Tariff state (managers only)
  const [tariffLoading, setTariffLoading] = useState(false);
  const [tariffSaving, setTariffSaving] = useState(false);
  const [tariffRevision, setTariffRevision] = useState(0);
  const [tariffSettings, setTariffSettings] = useState<MotoTariffSettings>(
    DEFAULT_MOTO_SETTINGS,
  );
  const [zonesJson, setZonesJson] = useState('[]');
  const [tariffError, setTariffError] = useState('');

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await onlineAdminApi.listOrders({
        page,
        search: searchQuery.trim(),
      });
      setRows(Array.isArray(data?.rows) ? data.rows : []);
      setHasMore(Boolean(data?.hasMore));
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          'Impossible de charger les paiements en ligne.',
      );
    } finally {
      setLoading(false);
    }
  }, [page, searchQuery]);

  const loadTariff = useCallback(async () => {
    if (!isManager) return;
    setTariffLoading(true);
    setTariffError('');
    try {
      const current = await onlineAdminApi.getTariff();
      if (current && current.settings) {
        setTariffRevision(current.revision);
        setTariffSettings(current.settings);
        setZonesJson(JSON.stringify(current.settings.zones || [], null, 2));
      } else {
        setTariffRevision(0);
        setTariffSettings(DEFAULT_MOTO_SETTINGS);
        setZonesJson(JSON.stringify([], null, 2));
      }
    } catch (err: any) {
      setTariffError(
        err?.response?.data?.message ||
          'Impossible de charger la grille tarifaire moto.',
      );
    } finally {
      setTariffLoading(false);
    }
  }, [isManager]);

  useEffect(() => {
    if (tab === 'orders') loadOrders();
  }, [tab, loadOrders]);

  useEffect(() => {
    if (tab === 'tariff' && isManager) loadTariff();
  }, [tab, isManager, loadTariff]);

  useEffect(() => {
    if (!modal) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setModal(null);
      }
    };
    document.addEventListener('keydown', handleKey);
    requestAnimationFrame(() => firstInputRef.current?.focus());
    return () => document.removeEventListener('keydown', handleKey);
  }, [modal]);

  const summary = useMemo(() => {
    return {
      toPrepare: rows.filter(
        (r) =>
          r.state === 'PAID' &&
          !r.preparedAt &&
          r.commande.statut === 'CONFIRMEE',
      ).length,
      readyOrTransit: rows.filter(
        (r) =>
          r.state === 'PAID' &&
          Boolean(r.preparedAt) &&
          ['CONFIRMEE', 'EN_LIVRAISON'].includes(r.commande.statut),
      ).length,
      delivered: rows.filter((r) => r.commande.statut === 'LIVREE').length,
      toReconcile: rows.filter((r) => r.receipt && !r.receipt.reconciledAt)
        .length,
    };
  }, [rows]);

  const runOperation = async (
    row: OnlineCheckoutRow,
    operation: OnlineOrderOperation,
    successMessage: string,
  ) => {
    setBusyId(row.commandeId);
    setModalError('');
    try {
      await onlineAdminApi.operateOrder(row.commandeId, operation);
      toast.success(successMessage);
      setModal(null);
      await loadOrders();
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        "L'action n'a pas pu être effectuée pour cette commande.";
      if (modal) setModalError(msg);
      else toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const openModal = (next: ActiveModal) => {
    setModalError('');
    setCourier('');
    setHandoverCode('');
    setReason('');
    setFeeInput('0');
    setRefundRef('');
    setStockReturned(false);
    setModal(next);
  };

  const submitModal = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!modal) return;
    const { row, kind } = modal;
    if (kind === 'dispatch') {
      if (courier.trim().length < 2) {
        setModalError('Indiquez le nom ou identifiant du livreur.');
        return;
      }
      await runOperation(
        row,
        { action: 'dispatch', courier: courier.trim() },
        'Commande expédiée au livreur.',
      );
    } else if (kind === 'handover') {
      if (!/^\d{6}$/.test(handoverCode)) {
        setModalError('Saisissez exactement les 6 chiffres du code de remise.');
        return;
      }
      await runOperation(
        row,
        { action: 'handover', code: handoverCode },
        'Remise confirmée.',
      );
    } else if (kind === 'renewCode') {
      if (reason.trim().length < 2) {
        setModalError('Précisez le motif du renouvellement.');
        return;
      }
      await runOperation(
        row,
        { action: 'renewCode', reason: reason.trim() },
        'Nouveau code de remise généré.',
      );
    } else if (kind === 'reconcile') {
      const feeXaf = Number(feeInput);
      if (
        !Number.isSafeInteger(feeXaf) ||
        feeXaf < 0 ||
        feeXaf > row.totalXaf
      ) {
        setModalError(
          `Les frais doivent être un entier entre 0 et ${row.totalXaf} FCFA.`,
        );
        return;
      }
      await runOperation(
        row,
        { action: 'reconcile', feeXaf },
        'Paiement rapproché.',
      );
    } else if (kind === 'requestRefund') {
      if (reason.trim().length < 2) {
        setModalError('Précisez le motif du remboursement.');
        return;
      }
      await runOperation(
        row,
        { action: 'requestRefund', reason: reason.trim() },
        'Demande de remboursement enregistrée.',
      );
    } else if (kind === 'confirmRefund') {
      if (
        !stockReturned ||
        refundRef.trim().length < 2 ||
        reason.trim().length < 2
      ) {
        setModalError(
          'Renseignez la référence, le motif et attestez le retour complet en stock.',
        );
        return;
      }
      await runOperation(
        row,
        {
          action: 'confirmRefund',
          reference: refundRef.trim(),
          reason: reason.trim(),
        },
        'Remboursement confirmé et stock réintégré.',
      );
    }
  };

  const handlePublishTariff = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isManager) return;
    setTariffError('');
    let parsedZones;
    try {
      parsedZones = JSON.parse(zonesJson);
      if (!Array.isArray(parsedZones)) throw new Error('array');
    } catch {
      setTariffError('Le JSON des zones et carrefours est invalide.');
      return;
    }
    setTariffSaving(true);
    try {
      const next = await onlineAdminApi.publishTariff({
        revision: tariffRevision,
        settings: {
          ...tariffSettings,
          zones: parsedZones,
        },
      });
      setTariffRevision(next.revision);
      setTariffSettings(next.settings);
      setZonesJson(JSON.stringify(next.settings.zones || [], null, 2));
      toast.success(`Grille tarifaire moto publiée (révision ${next.revision}).`);
    } catch (err: any) {
      setTariffError(
        err?.response?.status === 409
          ? 'Une nouvelle révision existe déjà. Rechargez la grille avant de publier.'
          : err?.response?.data?.message ||
              'Publication impossible : vérifiez les paramètres saisis.',
      );
    } finally {
      setTariffSaving(false);
    }
  };

  const renderActions = (row: OnlineCheckoutRow) => {
    const busy = busyId === row.commandeId;
    const paid = row.state === 'PAID' && !row.receipt?.refundedAt;
    const canPrepare =
      canPrepDispatch &&
      paid &&
      !row.preparedAt &&
      row.commande.statut === 'CONFIRMEE';
    const canDispatch =
      canPrepDispatch &&
      paid &&
      Boolean(row.preparedAt) &&
      row.commande.modeReception === 'LIVRAISON' &&
      row.commande.statut === 'CONFIRMEE';
    const canDoHandover =
      canHandover &&
      paid &&
      Boolean(row.preparedAt) &&
      row.commande.statut ===
        (row.commande.modeReception === 'LIVRAISON'
          ? 'EN_LIVRAISON'
          : 'CONFIRMEE');
    const canRenew =
      isManager &&
      paid &&
      Boolean(row.preparedAt) &&
      ['CONFIRMEE', 'EN_LIVRAISON'].includes(row.commande.statut);
    const canReconcile =
      isManager && Boolean(row.receipt) && !row.receipt?.reconciledAt;
    const canRequestRefund =
      isManager &&
      paid &&
      ['CONFIRMEE', 'EN_LIVRAISON'].includes(row.commande.statut);
    const canConfirmRefund = isManager && row.state === 'REFUND_PENDING';

    return (
      <div className="flex flex-wrap gap-1.5">
        {canPrepare && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runOperation(row, { action: 'prepare' }, 'Commande préparée.')
            }
            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <PackageCheck size={14} /> Préparer
          </button>
        )}
        {canDispatch && (
          <button
            type="button"
            disabled={busy}
            onClick={() => openModal({ kind: 'dispatch', row })}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Truck size={14} /> Expédier
          </button>
        )}
        {canDoHandover && (
          <button
            type="button"
            disabled={busy || row.handoverFailures >= 5}
            onClick={() => openModal({ kind: 'handover', row })}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <KeyRound size={14} /> Valider remise
          </button>
        )}
        {canRenew && (
          <button
            type="button"
            disabled={busy}
            onClick={() => openModal({ kind: 'renewCode', row })}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={14} /> Renouveler code
          </button>
        )}
        {canReconcile && (
          <button
            type="button"
            disabled={busy}
            onClick={() => openModal({ kind: 'reconcile', row })}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <ShieldCheck size={14} /> Rapprocher
          </button>
        )}
        {canRequestRefund && (
          <button
            type="button"
            disabled={busy}
            onClick={() => openModal({ kind: 'requestRefund', row })}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
          >
            <RotateCcw size={14} /> Rembourser
          </button>
        )}
        {canConfirmRefund && (
          <button
            type="button"
            disabled={busy}
            onClick={() => openModal({ kind: 'confirmRefund', row })}
            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            <CheckCircle2 size={14} /> Confirmer remb.
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Paiements Orange Money & livraisons moto
          </h2>
          <p className="text-sm text-slate-500">
            Suivez la préparation, la remise par code à usage unique et le
            rapprochement financier.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              tab === 'orders'
                ? 'bg-[#0B1636] text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Commandes & remises
          </button>
          {isManager && (
            <button
              type="button"
              onClick={() => setTab('tariff')}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                tab === 'tariff'
                  ? 'bg-[#0B1636] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Tarifs & zones moto
            </button>
          )}
        </div>
      </div>

      {tab === 'orders' && (
        <>
          <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
            <CreditCard size={16} className="mt-0.5 shrink-0" />
            <span>
              Les paiements Orange Money confirmés en ligne ne créent aucune
              entrée dans la caisse espèces. Le rapprochement financier reste
              séparé de la session de caisse du jour.
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase text-slate-500">
                À préparer
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {summary.toPrepare}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase text-slate-500">
                Prêtes / En livraison
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {summary.readyOrTransit}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase text-slate-500">
                Remises terminées
              </p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">
                {summary.delivered}
              </p>
            </div>
            {isManager && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  À rapprocher
                </p>
                <p className="mt-1 text-2xl font-bold text-amber-700">
                  {summary.toReconcile}
                </p>
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
              <form
                className="relative flex-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  setPage(1);
                  setSearchQuery(searchInput);
                }}
              >
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={
                    isManager
                      ? 'Rechercher par n° de suivi ou référence Orange…'
                      : 'Rechercher par n° de suivi exact…'
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-4 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </form>
              <button
                type="button"
                onClick={loadOrders}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw size={15} /> Actualiser
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="m-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Chargement des commandes Orange Money…
              </div>
            ) : rows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Aucune commande en ligne trouvée.
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                        <th className="px-4 py-3">Commande</th>
                        <th className="px-4 py-3">Client & mode</th>
                        <th className="px-4 py-3">Montants</th>
                        <th className="px-4 py-3">Paiement / Statut</th>
                        <th className="px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map((row) => {
                        const payBadge = PAYMENT_LABELS[row.state] || {
                          label: row.state,
                          className: 'bg-slate-100 text-slate-700',
                        };
                        const shipBadge = FULFILMENT_LABELS[
                          row.commande.statut
                        ] || {
                          label: row.commande.statut,
                          className: 'bg-slate-100 text-slate-700',
                        };
                        const latestAttempt = row.attempts?.[0];
                        return (
                          <tr key={row.commandeId} className="align-top">
                            <td className="px-4 py-3">
                              <p className="font-mono font-bold text-slate-900">
                                {row.commande.numeroSuivi}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {row.commande.lignes
                                  .map((l) => `${l.quantite}× ${l.nomProduit}`)
                                  .join(', ')}
                              </p>
                              {row.courier && (
                                <p className="mt-1 text-xs font-medium text-indigo-700">
                                  Livreur : {row.courier}
                                </p>
                              )}
                              {row.handoverFailures >= 5 && (
                                <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                                  <AlertTriangle size={12} /> Code verrouillé
                                  (5 échecs)
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-semibold text-slate-900">
                                {row.commande.nomClient}
                              </p>
                              {row.commande.telephone && (
                                <p className="text-xs text-slate-600">
                                  {row.commande.telephone}
                                </p>
                              )}
                              <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-600">
                                {row.commande.modeReception === 'LIVRAISON' ? (
                                  <Truck size={13} />
                                ) : (
                                  <MapPin size={13} />
                                )}
                                {row.shipping?.label ||
                                  (row.commande.modeReception === 'LIVRAISON'
                                    ? 'Livraison moto'
                                    : 'Retrait Akwa')}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-bold text-slate-900">
                                {formatFcfa(row.totalXaf)}
                              </p>
                              <p className="text-xs text-slate-500">
                                Art. {formatFcfa(row.itemsXaf)} · Livr.{' '}
                                {formatFcfa(row.deliveryXaf)}
                              </p>
                              {isManager && row.receipt?.reconciledAt && (
                                <p className="mt-1 text-xs text-emerald-700">
                                  Rapproché (frais{' '}
                                  {formatFcfa(row.receipt.feeXaf)})
                                </p>
                              )}
                              {isManager && latestAttempt?.providerId && (
                                <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                                  OM: {latestAttempt.providerId}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${payBadge.className}`}
                                >
                                  {payBadge.label}
                                </span>
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${shipBadge.className}`}
                                >
                                  {shipBadge.label}
                                </span>
                                {latestAttempt?.environment &&
                                  latestAttempt.environment !== 'production' && (
                                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                                      {latestAttempt.environment}
                                    </span>
                                  )}
                              </div>
                            </td>
                            <td className="px-4 py-3">{renderActions(row)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-3 p-4 md:hidden">
                  {rows.map((row) => {
                    const payBadge = PAYMENT_LABELS[row.state] || {
                      label: row.state,
                      className: 'bg-slate-100 text-slate-700',
                    };
                    const shipBadge = FULFILMENT_LABELS[
                      row.commande.statut
                    ] || {
                      label: row.commande.statut,
                      className: 'bg-slate-100 text-slate-700',
                    };
                    return (
                      <div
                        key={row.commandeId}
                        className="space-y-3 rounded-xl border border-slate-200 p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-mono text-sm font-bold text-slate-900">
                              {row.commande.numeroSuivi}
                            </p>
                            <p className="text-xs text-slate-600">
                              {row.commande.nomClient}
                            </p>
                          </div>
                          <p className="text-sm font-bold text-slate-900">
                            {formatFcfa(row.totalXaf)}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${payBadge.className}`}
                          >
                            {payBadge.label}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${shipBadge.className}`}
                          >
                            {shipBadge.label}
                          </span>
                        </div>
                        {renderActions(row)}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
              <span>Page {page}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:opacity-40"
                >
                  Précédent
                </button>
                <button
                  type="button"
                  disabled={!hasMore || loading}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:opacity-40"
                >
                  Suivant
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {tab === 'tariff' && isManager && (
        <form
          onSubmit={handlePublishTariff}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Grille tarifaire & zones moto (révision {tariffRevision})
              </h3>
              <p className="text-xs text-slate-500">
                Toute publication incrémente la révision et invalide les anciens
                devis non payés.
              </p>
            </div>
            <button
              type="button"
              onClick={loadTariff}
              disabled={tariffLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw size={14} /> Recharger
            </button>
          </div>

          {tariffError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {tariffError}
            </div>
          )}

          {tariffLoading ? (
            <p className="text-sm text-slate-500">Chargement de la grille…</p>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="text-xs font-semibold text-slate-700">
                  Base (FCFA)
                  <input
                    type="number"
                    min={1}
                    value={tariffSettings.fare.baseXaf}
                    onChange={(e) =>
                      setTariffSettings((s) => ({
                        ...s,
                        fare: { ...s.fare, baseXaf: Number(e.target.value) },
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Distance incluse (m)
                  <input
                    type="number"
                    min={0}
                    value={tariffSettings.fare.includedMeters}
                    onChange={(e) =>
                      setTariffSettings((s) => ({
                        ...s,
                        fare: {
                          ...s.fare,
                          includedMeters: Number(e.target.value),
                        },
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Temps inclus (s)
                  <input
                    type="number"
                    min={0}
                    value={tariffSettings.fare.includedSeconds}
                    onChange={(e) =>
                      setTariffSettings((s) => ({
                        ...s,
                        fare: {
                          ...s.fare,
                          includedSeconds: Number(e.target.value),
                        },
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Par km suppl. (FCFA)
                  <input
                    type="number"
                    min={0}
                    value={tariffSettings.fare.perKmXaf}
                    onChange={(e) =>
                      setTariffSettings((s) => ({
                        ...s,
                        fare: { ...s.fare, perKmXaf: Number(e.target.value) },
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Par minute suppl. (FCFA)
                  <input
                    type="number"
                    min={0}
                    value={tariffSettings.fare.perMinuteXaf}
                    onChange={(e) =>
                      setTariffSettings((s) => ({
                        ...s,
                        fare: {
                          ...s.fare,
                          perMinuteXaf: Number(e.target.value),
                        },
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Arrondi final (FCFA)
                  <input
                    type="number"
                    min={1}
                    value={tariffSettings.fare.roundXaf}
                    onChange={(e) =>
                      setTariffSettings((s) => ({
                        ...s,
                        fare: { ...s.fare, roundXaf: Number(e.target.value) },
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="text-xs font-semibold text-slate-700">
                  Distance max (m)
                  <input
                    type="number"
                    min={1}
                    value={tariffSettings.maxMeters}
                    onChange={(e) =>
                      setTariffSettings((s) => ({
                        ...s,
                        maxMeters: Number(e.target.value),
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Poids max (kg)
                  <input
                    type="number"
                    step="0.1"
                    min={0.1}
                    value={tariffSettings.maxWeight}
                    onChange={(e) =>
                      setTariffSettings((s) => ({
                        ...s,
                        maxWeight: Number(e.target.value),
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Volume max (L)
                  <input
                    type="number"
                    step="0.1"
                    min={0.1}
                    value={tariffSettings.maxVolume}
                    onChange={(e) =>
                      setTariffSettings((s) => ({
                        ...s,
                        maxVolume: Number(e.target.value),
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                Zones, polygones & carrefours (JSON validé côté serveur)
                <textarea
                  rows={10}
                  value={zonesJson}
                  onChange={(e) => setZonesJson(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs"
                />
              </label>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={tariffSaving}
                  className="rounded-xl bg-[#0B1636] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#13224e] disabled:opacity-50"
                >
                  {tariffSaving
                    ? 'Publication…'
                    : `Publier la révision ${tariffRevision + 1}`}
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="online-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="online-modal-title"
                  className="text-lg font-bold text-slate-900"
                >
                  {modal.kind === 'dispatch' && 'Expédier au livreur'}
                  {modal.kind === 'handover' && 'Valider la remise du colis'}
                  {modal.kind === 'renewCode' && 'Renouveler le code de remise'}
                  {modal.kind === 'reconcile' && 'Rapprocher le paiement Orange'}
                  {modal.kind === 'requestRefund' && 'Demander un remboursement'}
                  {modal.kind === 'confirmRefund' &&
                    'Confirmer le remboursement complet'}
                </h3>
                <p className="font-mono text-xs text-primary">
                  {modal.row.commande.numeroSuivi} ·{' '}
                  {formatFcfa(modal.row.totalXaf)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setModal(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={submitModal} className="mt-5 space-y-4">
              {modal.kind === 'dispatch' && (
                <label className="block text-sm font-medium text-slate-700">
                  Nom ou identifiant du livreur
                  <input
                    ref={firstInputRef}
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={courier}
                    onChange={(e) => setCourier(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
              )}

              {modal.kind === 'handover' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Code de remise à 6 chiffres (communiqué par le client)
                    <input
                      ref={firstInputRef}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={handoverCode}
                      onChange={(e) =>
                        setHandoverCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-lg tracking-widest"
                    />
                  </label>
                  <p className="mt-2 text-xs text-slate-500">
                    Tentatives restantes :{' '}
                    <strong>{Math.max(0, 5 - modal.row.handoverFailures)}</strong>
                    . Ce code est distinct du PIN Orange Money.
                  </p>
                </div>
              )}

              {modal.kind === 'renewCode' && (
                <label className="block text-sm font-medium text-slate-700">
                  Motif du renouvellement
                  <input
                    ref={firstInputRef}
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
              )}

              {modal.kind === 'reconcile' && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-slate-700">
                    Frais Orange Money constatés (FCFA)
                    <input
                      ref={firstInputRef}
                      type="number"
                      min={0}
                      max={modal.row.totalXaf}
                      required
                      value={feeInput}
                      onChange={(e) => setFeeInput(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </label>
                  <p className="text-xs text-slate-600">
                    Net rapproché :{' '}
                    <strong>
                      {formatFcfa(
                        modal.row.totalXaf - (Number(feeInput) || 0),
                      )}
                    </strong>
                  </p>
                </div>
              )}

              {modal.kind === 'requestRefund' && (
                <label className="block text-sm font-medium text-slate-700">
                  Motif du remboursement
                  <input
                    ref={firstInputRef}
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
              )}

              {modal.kind === 'confirmRefund' && (
                <div className="space-y-3">
                  <label className="block text-sm font-medium text-slate-700">
                    Référence du remboursement Orange
                    <input
                      ref={firstInputRef}
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={refundRef}
                      onChange={(e) => setRefundRef(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block text-sm font-medium text-slate-700">
                    Motif / confirmation
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="flex items-start gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={stockReturned}
                      onChange={(e) => setStockReturned(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      J’atteste que la totalité des articles de la commande a
                      été physiquement retournée en stock.
                    </span>
                  </label>
                </div>
              )}

              {modalError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  {modalError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busyId === modal.row.commandeId}
                  className="rounded-lg bg-[#0B1636] px-4 py-2 text-sm font-bold text-white hover:bg-[#13224e] disabled:opacity-50"
                >
                  Confirmer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

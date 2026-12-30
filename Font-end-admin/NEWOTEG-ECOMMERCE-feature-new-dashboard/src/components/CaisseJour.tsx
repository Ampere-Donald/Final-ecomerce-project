import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Wallet,
  ArrowLeft,
  ArrowUpRight,
  ArrowDownRight,
  Plus,
  Lock,
  Clock,
  AlertCircle,
  X,
  RefreshCw,
  CheckCircle2,
  FileText,
  Printer,
  Search,
  PiggyBank,
  Landmark,
} from 'lucide-react';
import { caisseJourApi, coffreApi, factureApi, getApiErrorMessage } from '../services/api';
import { useAdminAuth } from '../context/AdminAuthContext';
import { FileCaissier } from './FileCaissier';
import { ReceiptGenerator } from './ReceiptGenerator';
import { FactureVirtuelleModal } from './FactureVirtuelleModal';
import { useToast } from './ui/Toast';
import { Proformas } from './Proformas';
import { Invoices } from './Invoices';
import { CashierDesktopTopBar } from '../features/cashier-pos/CashierDesktopShell';

import { DailyCashReport } from './DailyCashReport';
import { doualaDay, type Movement as Operation } from './dailyReport';

interface CaisseJourData {
  id: string;
  date: string;
  ouvertureAt: string;
  fermetureAt?: string | null;
  statut: 'OUVERTE' | 'FERMEE';
  soldeCloture?: string | number | null;
  solde: number;
  destination?: {
    type: 'COFFRE' | 'CAISSE_GLOBALE';
    coffre?: { id: string; nom: string } | null;
  } | null;
}

interface CoffreDestination {
  id: string;
  nom: string;
  statut: 'ACTIF' | 'ATTEINT' | 'CLOTURE';
  soldeActuel: number | string;
  objectifMontant?: number | string | null;
}

interface FactureJour {
  id: string;
  numero: string;
  type: 'FACTURE' | 'TICKET_CAISSE' | 'BON_VENTE';
  dateEmission: string;
  totalTTC: number | string;
  methodePaiement: string;
  printCount: number;
  vendeur?: { nom: string } | null;
  caissier?: { nom: string } | null;
  client?: { nom: string; telephone?: string } | null;
  lignes?: Array<{ nomProduit: string; quantite: number; prixUnitaireTTC?: number | string; sousTotalTTC: number | string }>;
}

const fmtFCFA = (n: number | string): string => {
  const v = typeof n === 'string' ? parseFloat(n) : n;
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
    .format(v || 0)
    .replace(/ |\s/g, ' ') + ' FCFA';
};

const fmtDateLong = (d: string): string =>
  new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(d));

const fmtHeure = (d: string): string =>
  new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(d)).replace(':', 'h');

export const CaisseJour = () => {
  const { admin } = useAdminAuth();
  const isCashier = admin?.role === 'CAISSIER';
  const [cj, setCj] = useState<CaisseJourData | null>(null);
  const [pending, setPending] = useState<number | null>(null);
  const [sales, setSales] = useState<{ count: number; total: number }>();
  const [operations, setOperations] = useState<Operation[]>([]);
  const [facturesJour, setFacturesJour] = useState<FactureJour[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'encaisser' | 'encaissements' | 'mouvements' | 'rapport' | 'proformas' | 'factures'>(
    isCashier ? 'encaissements' : 'encaisser',
  );
  const [searchFacture, setSearchFacture] = useState('');
  const [printingFacture, setPrintingFacture] = useState<string | null>(null);
  const [receiptFacture, setReceiptFacture] = useState<FactureJour | null>(null);

  // Modal ajout opération
  const [showAdd, setShowAdd] = useState(false);
  const [addType, setAddType] = useState<'ENTREE' | 'SORTIE'>('SORTIE');
  const [addMontant, setAddMontant] = useState('');
  const [addMotif, setAddMotif] = useState('');
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Modal fermeture
  const [showFermer, setShowFermer] = useState(false);
  const [fermerNote, setFermerNote] = useState('');
  const [fermerCoffreId, setFermerCoffreId] = useState('');
  const [coffres, setCoffres] = useState<CoffreDestination[]>([]);
  const [fermerSubmitting, setFermerSubmitting] = useState(false);
  const [fermerError, setFermerError] = useState<string | null>(null);

  // Modal réouverture (SUPER_ADMIN uniquement)
  const [showRouvrir, setShowRouvrir] = useState(false);
  const [rouvrirSubmitting, setRouvrirSubmitting] = useState(false);
  const [rouvrirError, setRouvrirError] = useState<string | null>(null);

  // Modal facture virtuelle
  const [showFV, setShowFV] = useState(false);
  const [fvFactureId, setFvFactureId] = useState<string | null>(null);

  const toast = useToast();

  const requestId = React.useRef(0);
  const charger = async () => {
    const request = ++requestId.current;
    setError(null);
    try {
      const data = await caisseJourApi.aujourdhui();
      const [detail, factures, coffreData] = await Promise.all([
        caisseJourApi.getOne(data.id),
        factureApi.getAll({ jour: data.date.slice(0, 10) }).catch(() => null),
        coffreApi.getAll().catch(() => []),
      ]);
      if (request !== requestId.current) return;
      setCj({ ...data, ...detail.caisseJour, solde: detail.solde ?? data.solde,
        destination: detail.destination ?? data.destination });
      setOperations(detail.operations);
      setSales(detail.sales);
      setPending(detail.pending ?? null);
      if (!Array.isArray(factures)) setError('Liste des factures indisponible. Rafraîchissez la session.');
      setFacturesJour(Array.isArray(factures) ? factures : []);
      setCoffres(
        Array.isArray(coffreData)
          ? coffreData.filter((coffre: CoffreDestination) => coffre.statut === 'ACTIF')
          : [],
      );
    } catch (e: any) {
      if (request !== requestId.current) return;
      setCj(null);
      setError(getApiErrorMessage(e, 'Erreur de chargement.'));
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    charger();
    const id = setInterval(charger, 15000);
    return () => { clearInterval(id); requestId.current++; };
  }, []);

  const { entrees, sorties } = useMemo(() => {
    let e = 0;
    let s = 0;
    for (const op of operations) {
      if (op.annulee) continue;
      const v = typeof op.montant === 'string' ? parseFloat(op.montant) : op.montant;
      if (op.typeOperation === 'ENTREE') e += v;
      else s += v;
    }
    return { entrees: e, sorties: s };
  }, [operations]);

  const encaissementsDuJour = useMemo(() => {
    if (!cj?.date) return [];
    const target = cj.date.slice(0, 10);
    return facturesJour.filter((f) => doualaDay(new Date(f.dateEmission)) === target);
  }, [cj?.date, facturesJour]);

  const encaissementsFiltres = useMemo(() => {
    const q = searchFacture.trim().toLowerCase();
    if (!q) return encaissementsDuJour;
    return encaissementsDuJour.filter(
      (f) =>
        f.numero.toLowerCase().includes(q) ||
        f.vendeur?.nom.toLowerCase().includes(q) ||
        f.caissier?.nom.toLowerCase().includes(q) ||
        f.client?.nom.toLowerCase().includes(q),
    );
  }, [encaissementsDuJour, searchFacture]);

  const totalEncaissements = useMemo(
    () => encaissementsDuJour.reduce((sum, f) => sum + (Number(f.totalTTC) || 0), 0),
    [encaissementsDuJour],
  );

  const handlePrintFacture = (f: FactureJour) => {
    setReceiptFacture(f);
  };

  const handleAddOperation = async () => {
    if (!cj) return;
    setAddError(null);
    const montant = parseFloat(addMontant);
    if (!Number.isFinite(montant) || montant <= 0) {
      setAddError('Montant invalide.');
      return;
    }
    if (!addMotif.trim()) {
      setAddError('Le motif est obligatoire.');
      return;
    }
    setAddSubmitting(true);
    try {
      await caisseJourApi.addOperation(cj.id, {
        typeOperation: addType,
        montant,
        motif: addMotif.trim(),
      });
      setShowAdd(false);
      setAddMontant('');
      setAddMotif('');
      setAddType('SORTIE');
      await charger();
    } catch (e: any) {
      const msg = e?.response?.data?.message || e?.message;
      setAddError(Array.isArray(msg) ? msg.join(', ') : String(msg));
    } finally {
      setAddSubmitting(false);
    }
  };

  const handleFermer = async () => {
    if (!cj) return;
    setFermerError(null);
    setFermerSubmitting(true);
    try {
      await caisseJourApi.fermer(cj.id, {
        note: fermerNote.trim() || undefined,
        coffreId: fermerCoffreId || undefined,
      });
      setActiveTab('rapport');
      setShowFermer(false);
      setFermerNote('');
      setFermerCoffreId('');
      await charger();
    } catch (e: any) {
      const msg = e?.response?.data?.message || e?.message;
      setFermerError(Array.isArray(msg) ? msg.join(', ') : String(msg));
    } finally {
      setFermerSubmitting(false);
    }
  };

  const handleRouvrir = async () => {
    if (!cj) return;
    setRouvrirError(null);
    setRouvrirSubmitting(true);
    try {
      await caisseJourApi.rouvrir(cj.id);
      setShowRouvrir(false);
      await charger();
    } catch (e: any) {
      const msg = e?.response?.data?.message || e?.message;
      setRouvrirError(Array.isArray(msg) ? msg.join(', ') : String(msg));
    } finally {
      setRouvrirSubmitting(false);
    }
  };

  if (loading) {
    return <div className="text-center text-slate-400 py-12">Chargement…</div>;
  }

  if (!cj) {
    return (
      <div className="space-y-5 py-8">
        {isCashier && (
          <Link
            to="/file-caissier"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-white hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <ArrowLeft size={16} />
            Retour aux encaissements
          </Link>
        )}
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500">
          <p role="alert">{error || 'Caisse du jour indisponible.'}</p>
          <button type="button" className="min-h-11 font-bold text-primary" onClick={charger}>Réessayer</button>
        </div>
      </div>
    );
  }

  const ouverte = cj.statut === 'OUVERTE';
  const tabs = isCashier
    ? ([
        ['encaissements', 'Encaissements du jour'],
        ['mouvements', 'Mouvements'],
        ['rapport', 'Rapport du jour'],
        ['proformas', 'Proformas'],
        ['factures', 'Factures'],
      ] as const)
    : ([
        ['encaisser', 'À encaisser'],
        ['encaissements', 'Encaissements'],
        ['mouvements', 'Mouvements'],
        ['rapport', 'Rapport du jour'],
        ['proformas', 'Proformas'],
        ['factures', 'Factures'],
      ] as const);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={isCashier ? 'min-[1200px]:h-full min-[1200px]:overflow-hidden min-[1200px]:bg-slate-50' : 'space-y-6'}
    >
      {isCashier && <div className="hidden min-[1200px]:block"><CashierDesktopTopBar caisseStatus={cj.statut} /></div>}
      <div className={isCashier ? 'space-y-6 min-[1200px]:h-[calc(100%-4rem)] min-[1200px]:overflow-y-auto min-[1200px]:px-8 min-[1200px]:py-6 min-[1200px]:[&_.rounded-2xl]:rounded-md' : 'contents'}>
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isCashier ? 'Session de caisse' : 'Caisse du jour'}
          </h1>
          <p className="text-slate-500 text-sm">
            {fmtDateLong(cj.date)} — Ouverte à {fmtHeure(cj.ouvertureAt)}
            {cj.fermetureAt && ` — Fermée à ${fmtHeure(cj.fermetureAt)}`}
          </p>
          {isCashier && (
            <p className="mt-1 text-xs text-slate-400">
              Suivez les encaissements et gérez l’ouverture, les mouvements et la fermeture de votre caisse.
            </p>
          )}
        </div>
        <div className="cash-session-actions flex w-full flex-wrap items-center gap-2 lg:w-auto">
          {isCashier && (
            <Link
              to="/file-caissier"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-white hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 min-[1200px]:hidden"
            >
              <ArrowLeft size={16} />
              Retour aux encaissements
            </Link>
          )}
          <button
            onClick={charger}
            className="flex min-h-11 items-center gap-2 px-3 py-2 text-sm font-medium text-slate-600 hover:text-primary border border-slate-200 rounded-lg"
          >
            <RefreshCw size={14} />
            Rafraîchir
          </button>
          {ouverte && (
            <>
              <button
                onClick={() => setShowAdd(true)}
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
              >
                <Plus size={14} />
                Opération
              </button>
              <button
                onClick={() => setShowFermer(true)}
                className="flex items-center gap-2 px-3 py-2 text-sm font-bold bg-red-600 text-white rounded-lg hover:bg-red-700"
              >
                <Lock size={14} />
                Fermer la caisse
              </button>
            </>
          )}
          {!ouverte && admin?.role === 'SUPER_ADMIN' && (
            <button
              onClick={() => setShowRouvrir(true)}
              className="flex items-center gap-2 px-3 py-2 text-sm font-bold bg-amber-500 text-white rounded-lg hover:bg-amber-600"
            >
              <RefreshCw size={14} />
              Rouvrir la caisse
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-700 border border-red-200">
          <AlertCircle size={16} />
          <span className="text-sm">{error}</span>
        </div>
      )}

      {!ouverte && (
        <div className="flex items-center gap-2 p-4 rounded-xl bg-slate-100 text-slate-700">
          <Lock size={18} />
          {Number(cj.soldeCloture ?? cj.solde) === 0 ? <span>Caisse fermée · solde nul.</span> : <span>
            Caisse fermée. Solde de clôture transféré vers{' '}
            <strong>
              {cj.destination?.type === 'COFFRE'
                ? `le coffre ${cj.destination.coffre?.nom || ''}`
                : 'la caisse globale'}
            </strong>
            {' : '}
            <strong>{fmtFCFA(cj.soldeCloture ?? cj.solde)}</strong>
          </span>}
        </div>
      )}

      <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-2">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            aria-pressed={activeTab === key}
            onClick={() => setActiveTab(key)}
            className={`min-h-11 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === key ? 'bg-primary text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'rapport' ? (
        <DailyCashReport data={{ caisseJour: cj, operations, destination: cj.destination, sales, pending }} expanded />
      ) : <div className="grid grid-cols-2 gap-3 md:grid-cols-3 sm:gap-4">
        <div className="col-span-2 md:col-span-1 bg-white p-5 rounded-2xl border border-slate-200">
          <div className="flex items-center gap-2 text-sm text-slate-500 mb-2">
            <Wallet size={16} className="text-primary" />
            Solde tous modes
          </div>
          <p className="text-3xl font-bold text-primary">{fmtFCFA(cj.solde)}</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <div className="flex items-center gap-2 text-sm text-slate-500 mb-2">
            <ArrowUpRight size={16} className="text-emerald-600" />
            Entrées du jour
          </div>
          <p className="break-words text-xl sm:text-2xl font-bold text-emerald-600">+{fmtFCFA(entrees)}</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <div className="flex items-center gap-2 text-sm text-slate-500 mb-2">
            <ArrowDownRight size={16} className="text-red-600" />
            Sorties du jour
          </div>
          <p className="break-words text-xl sm:text-2xl font-bold text-red-600">−{fmtFCFA(sorties)}</p>
        </div>
      </div>}

      {activeTab === 'encaisser' && !isCashier && (
        <FileCaissier />
      )}

      {activeTab === 'encaissements' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-sm text-slate-500">Encaissements du jour</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{encaissementsDuJour.length}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-sm text-slate-500">Montant encaissé</p>
              <p className="mt-1 text-2xl font-bold text-primary">{fmtFCFA(totalEncaissements)}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white">
            <div className="flex flex-col gap-3 border-b border-slate-100 p-5 md:flex-row md:items-center md:justify-between">
              <div>
                <h3 className="font-bold text-slate-900">Tickets et factures du jour</h3>
                <p className="text-sm text-slate-500">Historique imprimable des ventes encaissées aujourd'hui.</p>
              </div>
              <div className="relative w-full md:w-80">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={searchFacture}
                  onChange={(e) => setSearchFacture(e.target.value)}
                  placeholder="Rechercher numero, client..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-primary"
                />
              </div>
            </div>

            {encaissementsFiltres.length === 0 ? (
              <div className="py-12 text-center text-slate-400">
                <FileText size={36} className="mx-auto mb-2 opacity-40" />
                <p className="text-sm">Aucun encaissement trouve pour cette date.</p>
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3 text-left">Numero</th>
                        <th className="px-4 py-3 text-left">Type</th>
                        <th className="px-4 py-3 text-left">Heure</th>
                        <th className="px-4 py-3 text-left">Vendeur</th>
                        <th className="px-4 py-3 text-left">Client</th>
                        <th className="px-4 py-3 text-right">Total</th>
                        <th className="px-4 py-3 text-center">Impressions</th>
                        <th className="px-4 py-3 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {encaissementsFiltres.map((f) => (
                        <tr key={f.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900">{f.numero}</td>
                          <td className="px-4 py-3">
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                              {f.type === 'TICKET_CAISSE' ? 'Ticket' : 'Facture'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-500">{fmtHeure(f.dateEmission)}</td>
                          <td className="px-4 py-3 text-slate-700">{f.vendeur?.nom ?? '-'}</td>
                          <td className="px-4 py-3 text-slate-600">{f.client?.nom ?? 'Comptoir'}</td>
                          <td className="px-4 py-3 text-right font-bold text-primary">{fmtFCFA(f.totalTTC)}</td>
                          <td className="px-4 py-3 text-center text-slate-500">{f.printCount || 0}</td>
                          <td className="px-4 py-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => handlePrintFacture(f)}
                                disabled={printingFacture === f.id}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                                title="Imprimer"
                              >
                                <Printer size={13} />
                                {printingFacture === f.id ? '...' : 'Imprimer'}
                              </button>
                              <button
                                onClick={() => { setFvFactureId(f.id); setShowFV(true); }}
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                                title="Facture virtuelle"
                              >
                                <FileText size={13} />
                                FV
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* ── Cards (mobile) ── */}
                <div className="md:hidden divide-y divide-slate-100">
                  {encaissementsFiltres.map((f) => (
                    <div key={f.id} className="p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-mono text-xs font-bold text-slate-900">{f.numero}</p>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          {f.type === 'TICKET_CAISSE' ? 'Ticket' : 'Facture'}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                        <span>{fmtHeure(f.dateEmission)} · {f.vendeur?.nom ?? '-'}</span>
                        <span className="font-bold text-primary text-sm">{fmtFCFA(f.totalTTC)}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">{f.client?.nom ?? 'Comptoir'}</p>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-[11px] text-slate-400">{f.printCount || 0} impression{(f.printCount || 0) !== 1 ? 's' : ''}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handlePrintFacture(f)}
                            disabled={printingFacture === f.id}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-slate-100 px-3 text-xs font-medium text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                            title="Imprimer"
                          >
                            <Printer size={13} />
                            {printingFacture === f.id ? '...' : 'Imprimer'}
                          </button>
                          <button
                            onClick={() => { setFvFactureId(f.id); setShowFV(true); }}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-blue-50 px-3 text-xs font-medium text-blue-700 hover:bg-blue-100"
                            title="Facture virtuelle"
                          >
                            <FileText size={13} />
                            FV
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {activeTab === 'mouvements' && (
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <h3 className="font-bold text-slate-900">Opérations</h3>
        </div>
        {operations.length === 0 ? (
          <div className="text-center text-slate-400 py-12">
            <Clock size={36} className="mx-auto mb-2 opacity-40" />
            <p className="text-sm">Aucune opération aujourd'hui.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {operations.map((op) => (
              <div
                key={op.id}
                className={`flex items-center gap-3 p-4 ${op.annulee ? 'opacity-50' : ''}`}
              >
                <div
                  className={`p-2 rounded-lg ${
                    op.typeOperation === 'ENTREE'
                      ? 'bg-emerald-50 text-emerald-600'
                      : 'bg-red-50 text-red-600'
                  }`}
                >
                  {op.typeOperation === 'ENTREE' ? (
                    <ArrowUpRight size={16} />
                  ) : (
                    <ArrowDownRight size={16} />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {op.motif}
                    {op.annulee && (
                      <span className="ml-2 text-xs text-slate-400">(annulée)</span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500">
                    {fmtHeure(op.dateOperation)}
                  </p>
                </div>
                <p
                  className={`text-base font-bold whitespace-nowrap ${
                    op.typeOperation === 'ENTREE' ? 'text-emerald-600' : 'text-red-600'
                  }`}
                >
                  {op.typeOperation === 'ENTREE' ? '+' : '−'}
                  {fmtFCFA(op.montant)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      )}


      {activeTab === 'proformas' && <Proformas />}

      {activeTab === 'factures' && <Invoices />}

      {/* Modal Ajouter opération */}
      <AnimatePresence>
        {showAdd && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
            onClick={() => !addSubmitting && setShowAdd(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between p-5 border-b border-slate-100">
                <h3 className="font-bold text-lg text-slate-900">
                  Nouvelle opération
                </h3>
                <button
                  onClick={() => !addSubmitting && setShowAdd(false)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="p-5 space-y-4">
                <div>
                  <p className="text-sm font-semibold text-slate-700 mb-2">Type</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(['ENTREE', 'SORTIE'] as const).map((t) => (
                      <button
                        key={t}
                        onClick={() => setAddType(t)}
                        className={`flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium ${
                          addType === t
                            ? t === 'ENTREE'
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                              : 'border-red-600 bg-red-50 text-red-700'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {t === 'ENTREE' ? (
                          <ArrowUpRight size={14} />
                        ) : (
                          <ArrowDownRight size={14} />
                        )}
                        {t === 'ENTREE' ? 'Entrée' : 'Sortie'}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-sm font-semibold text-slate-700">
                    Montant (FCFA)
                  </label>
                  <input
                    type="number"
                    aria-label="Montant en FCFA"
                    inputMode="numeric"
                    value={addMontant}
                    onChange={(e) => setAddMontant(e.target.value)}
                    min={1}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    placeholder="Ex : 15000"
                  />
                </div>
                <div>
                  <label className="text-sm font-semibold text-slate-700">
                    Motif <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    aria-label="Motif"
                    list="motifs-caisse"
                    value={addMotif}
                    onChange={(e) => setAddMotif(e.target.value)}
                    maxLength={255}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    placeholder="Ex : Achat fournitures bureau"
                  />
                  <datalist id="motifs-caisse">
                    {(addType === 'ENTREE'
                      ? ['Report de caisse', 'Apport', 'Retour d’avance', 'Emprunt']
                      : ['Achat de marchandises', 'Transport', 'Dépôt banque', 'Épargne', 'Frais de transfert', 'Remise au responsable']
                    ).map(label => <option key={label} value={label} />)}
                  </datalist>
                  <p className="mt-2 text-xs text-slate-600">Précisez le bénéficiaire et le moyen de paiement. Les ventes encaissées sont déjà enregistrées.</p>
                </div>
                {addError && (
                  <div className="flex items-center gap-2 p-2 rounded bg-red-50 text-red-700 text-sm border border-red-200">
                    <AlertCircle size={14} />
                    {addError}
                  </div>
                )}
              </div>
              <div className="p-5 border-t border-slate-100 flex gap-2">
                <button
                  onClick={() => !addSubmitting && setShowAdd(false)}
                  disabled={addSubmitting}
                  className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-50 disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  onClick={handleAddOperation}
                  disabled={addSubmitting}
                  className="flex-1 px-4 py-2.5 bg-primary text-white font-bold rounded-lg hover:bg-opacity-90 disabled:opacity-50"
                >
                  {addSubmitting ? 'Enregistrement…' : 'Enregistrer'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Fermer la caisse */}
      <AnimatePresence>
        {showFermer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
            onClick={() => !fermerSubmitting && setShowFermer(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between p-5 border-b border-slate-100">
                <h3 className="font-bold text-lg text-slate-900">
                  Fermer la caisse du jour
                </h3>
                <button
                  onClick={() => !fermerSubmitting && setShowFermer(false)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="p-5 space-y-4">
                <div className="p-3 bg-amber-50 rounded-lg text-amber-900 text-sm">
                  {pending != null && pending > 0 && (
                    <Link to="/file-caissier" className="mb-2 block font-bold underline">{pending} ticket(s) à vérifier avant de fermer</Link>
                  )}
                  <p>
                    Vérifiez les tickets en attente, les espèces et les paiements mobiles. Le solde tous modes de{' '}
                    <strong>{fmtFCFA(cj.solde)}</strong> sera transféré vers{' '}
                    <strong>
                      {fermerCoffreId
                        ? `le coffre ${coffres.find((coffre) => coffre.id === fermerCoffreId)?.nom || ''}`
                        : 'la caisse globale'}
                    </strong>
                    {' '}et la session sera clôturée.
                  </p>
                </div>
                <fieldset>
                  <legend className="text-sm font-semibold text-slate-700">
                    Destination du solde
                  </legend>
                  <div className="mt-2 max-h-52 space-y-2 overflow-y-auto pr-1">
                    <label
                      className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border p-3 ${
                        fermerCoffreId === ''
                          ? 'border-primary bg-indigo-50/60'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="destination-caisse"
                        value=""
                        checked={fermerCoffreId === ''}
                        onChange={() => setFermerCoffreId('')}
                        className="h-4 w-4 accent-primary"
                      />
                      <Landmark size={20} className="text-slate-600" />
                      <span>
                        <strong className="block text-sm text-slate-900">Caisse globale</strong>
                        <span className="text-xs text-slate-500">Destination habituelle</span>
                      </span>
                    </label>
                    {coffres.map((coffre) => {
                      const projected = Number(coffre.soldeActuel || 0) + Number(cj.solde || 0);
                      return (
                        <label
                          key={coffre.id}
                          className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border p-3 ${
                            fermerCoffreId === coffre.id
                              ? 'border-primary bg-indigo-50/60'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <input
                            type="radio"
                            name="destination-caisse"
                            value={coffre.id}
                            checked={fermerCoffreId === coffre.id}
                            onChange={() => setFermerCoffreId(coffre.id)}
                            className="h-4 w-4 accent-primary"
                          />
                          <PiggyBank size={20} className="text-primary" />
                          <span className="min-w-0 flex-1">
                            <strong className="block truncate text-sm text-slate-900">{coffre.nom}</strong>
                            <span className="text-xs text-slate-500">
                              Après transfert : {fmtFCFA(projected)}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  {coffres.length === 0 && (
                    <p className="mt-2 text-xs text-slate-500">
                      Aucun coffre actif. Le transfert restera disponible vers la caisse globale.
                    </p>
                  )}
                </fieldset>
                <div>
                  <label className="text-sm font-semibold text-slate-700">
                    Note (optionnel)
                  </label>
                  <input
                    type="text"
                    aria-label="Note de clôture"
                    value={fermerNote}
                    onChange={(e) => setFermerNote(e.target.value)}
                    maxLength={140}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    placeholder="Espèces comptées, écart ou observation"
                  />
                </div>
                {fermerError && (
                  <div className="flex items-center gap-2 p-2 rounded bg-red-50 text-red-700 text-sm border border-red-200">
                    <AlertCircle size={14} />
                    {fermerError}
                  </div>
                )}
              </div>
              <div className="p-5 border-t border-slate-100 flex gap-2">
                <button
                  onClick={() => !fermerSubmitting && setShowFermer(false)}
                  disabled={fermerSubmitting}
                  className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-50 disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  onClick={handleFermer}
                  disabled={fermerSubmitting}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 text-white font-bold rounded-lg hover:bg-red-700 disabled:opacity-50"
                >
                  <CheckCircle2 size={16} />
                  {fermerSubmitting ? 'Fermeture…' : 'Fermer et transférer'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Rouvrir la caisse — SUPER_ADMIN uniquement */}
      <AnimatePresence>
        {showRouvrir && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
            onClick={() => !rouvrirSubmitting && setShowRouvrir(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between p-5 border-b border-slate-100">
                <h3 className="font-bold text-lg text-slate-900">
                  Rouvrir la caisse du jour
                </h3>
                <button
                  onClick={() => !rouvrirSubmitting && setShowRouvrir(false)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="p-5 space-y-4">
                <div className="p-4 bg-amber-50 rounded-lg border border-amber-200 text-amber-900 text-sm space-y-2">
                  <p className="font-bold flex items-center gap-2">
                    <AlertCircle size={16} />
                    Action sensible — Traçabilité activée
                  </p>
                  <p>
                    Cette action réouvrira la caisse fermée du{' '}
                    <strong>{cj ? fmtDateLong(cj.date) : ''}</strong>.
                  </p>
                  <p>
                    Elle sera <strong>enregistrée dans l'audit</strong> avec votre
                    identifiant, l'heure et la date. Toute réouverture non justifiée
                    engage votre responsabilité.
                  </p>
                </div>
                {rouvrirError && (
                  <div className="flex items-center gap-2 p-2 rounded bg-red-50 text-red-700 text-sm border border-red-200">
                    <AlertCircle size={14} />
                    {rouvrirError}
                  </div>
                )}
              </div>
              <div className="p-5 border-t border-slate-100 flex gap-2">
                <button
                  onClick={() => !rouvrirSubmitting && setShowRouvrir(false)}
                  disabled={rouvrirSubmitting}
                  className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-50 disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  onClick={handleRouvrir}
                  disabled={rouvrirSubmitting}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-500 text-white font-bold rounded-lg hover:bg-amber-600 disabled:opacity-50"
                >
                  <RefreshCw size={16} />
                  {rouvrirSubmitting ? 'Réouverture…' : 'Confirmer la réouverture'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal facture virtuelle */}
      {showFV && fvFactureId && (
        <FactureVirtuelleModal
          factureReelleId={fvFactureId}
          onClose={() => { setShowFV(false); setFvFactureId(null); }}
          onSuccess={(pending) => {
            setShowFV(false);
            setFvFactureId(null);
            toast.success(pending ? 'Demande envoyée au SUPER_ADMIN pour approbation.' : 'Facture virtuelle créée !');
          }}
        />
      )}

      {receiptFacture && (
        <ReceiptGenerator
          documentId={receiptFacture.id}
          printCount={receiptFacture.printCount || 0}
          type={receiptFacture.type === 'FACTURE' ? 'facture' : receiptFacture.type === 'BON_VENTE' ? 'bonVente' : 'ticket'}
          numero={receiptFacture.numero}
          dateVente={receiptFacture.dateEmission}
          vendeur={receiptFacture.vendeur?.nom}
          methodePaiement={receiptFacture.methodePaiement}
          montantTotal={Number(receiptFacture.totalTTC)}
          client={receiptFacture.client ? { nom: receiptFacture.client.nom, telephone: receiptFacture.client.telephone } : undefined}
          lignes={(receiptFacture.lignes || []).map((l) => ({
            nomProduit: l.nomProduit,
            quantite: l.quantite,
            prixUnitaire: Number(l.prixUnitaireTTC ?? (l.quantite > 0 ? Number(l.sousTotalTTC) / l.quantite : 0)),
            sousTotal: Number(l.sousTotalTTC),
          }))}
          onPrintRecorded={({ printCount }) => {
            setFacturesJour((prev) =>
              prev.map((item) => item.id === receiptFacture.id ? { ...item, printCount } : item),
            );
            setReceiptFacture((current) => current ? { ...current, printCount } : current);
          }}
          onClose={() => setReceiptFacture(null)}
        />
      )}
      </div>
    </motion.div>
  );
};


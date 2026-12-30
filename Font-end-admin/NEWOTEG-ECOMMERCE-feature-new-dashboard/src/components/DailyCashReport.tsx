import { useEffect, useMemo, useState } from 'react';
import { Copy, ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { caisseJourApi } from '../services/api';
import { amount, dailyReport, doualaDay, hour, type Movement, type ReportDay } from './dailyReport';

interface ReportData {
  caisseJour: ReportDay;
  operations: Movement[];
  sales?: { count: number; total: number };
  pending?: number | null;
  destination?: { type: string; note?: string; coffre?: { nom: string } | null } | null;
}

const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-primary hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-primary';

export function DailyCashReport({ data, expanded = false }: { data: ReportData; expanded?: boolean }) {
  const { caisseJour: day, operations, destination, sales, pending } = data;
  const report = useMemo(() => dailyReport(operations), [operations]);
  const [copy, setCopy] = useState<'done' | 'failed' | null>(null);
  const closed = day.statut === 'FERMEE';
  const date = day.date.slice(0, 10).split('-').reverse().join('/');
  const due = !closed && (day.date.slice(0, 10) < doualaDay() || hour(new Date()) >= '18:30');
  const status = closed ? 'Clôturée' + (day.fermetureAt ? ' à ' + hour(day.fermetureAt) : '')
    : due ? 'Clôture à faire' : 'En cours · clôture à 18 h 30';
  const target = destination?.coffre?.nom || (destination?.type === 'CAISSE_GLOBALE' ? 'Caisse globale' : '');
  const recorded = closed && day.soldeCloture != null ? Number(day.soldeCloture) : null;
  const mismatch = recorded !== null && recorded !== report.balance;
  const totals = [
    ['Encaissements', report.collected],
    ['Autres entrées', report.other],
    ['Sorties', report.outgoing],
    [closed ? 'Solde de clôture' : 'Solde courant', recorded ?? report.balance],
  ] as const;
  const ticketLabel = sales && `${sales.count} ticket(s) · Ventes TTC ${amount(sales.total)} FCFA, crédit inclus`;
  const text = [
    'X-electronic · Rapport du ' + date + ' · ' + status,
    'Tous modes de paiement · FCFA',
    ...(ticketLabel ? [ticketLabel] : []),
    ...(destination?.note ? ['Note · ' + destination.note] : []),
    ...totals.map(([label, value]) => label + '  ' + amount(value)),
    ...(mismatch ? ['À vérifier · solde recalculé ' + amount(report.balance)] : []),
    ...report.payments.map(p => 'Dont ' + p.method + '  ' + amount(p.value)),
    ...(target ? ['Destination · ' + target] : []),
    '', 'Mouvements et soldes successifs',
    ...report.rows.map(row => [
      hour(row.dateOperation), row.motif, row.method, row.operateur?.nom,
      (row.signed >= 0 ? '+' : '') + amount(row.signed) + ' → ' + amount(row.balance),
    ].filter(Boolean).join(' · ')),
  ].join('\n');
  useEffect(() => { setCopy(null); }, [text]);

  async function copyReport() {
    try {
      await navigator.clipboard.writeText(text);
      setCopy('done');
    } catch {
      setCopy('failed');
    }
  }

  return (
    <section aria-label="Rapport de caisse" className="surface overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0B1636]">Rapport du {date}</h2>
          <p className="mt-1 text-xs font-medium text-slate-600">Tous modes de paiement · FCFA · Douala</p>
        </div>
        <span className={'rounded-lg px-3 py-2 text-sm font-semibold ' + (closed ? 'bg-emerald-50 text-emerald-800' : due ? 'bg-amber-50 text-amber-900' : 'bg-indigo-50 text-primary')}>{status}</span>
      </div>
      <dl className="grid grid-cols-2 gap-px bg-slate-200 tabular-nums lg:grid-cols-4">
        {totals.map(([label, value], i) => (
          <div key={label} className={'min-w-0 p-4 sm:px-6 ' + (i === 3 ? 'bg-[#0B1636] text-white' : 'bg-slate-50')}>
            <dt className="text-sm font-medium">{label}</dt>
            <dd className={'mt-1 break-words font-display text-xl font-bold xl:text-2xl ' + (i === 2 ? 'text-rose-800' : '')}>{amount(value)}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-3 px-4 py-4 sm:px-6">
        {ticketLabel && <p className="text-sm font-semibold">{ticketLabel}</p>}
        {pending != null && pending > 0 && <Link className="block font-semibold text-amber-900 underline" to="/file-caissier">{pending} ticket(s) en attente</Link>}
        {report.payments.length > 0 && (
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
            {report.payments.map(({ method, value }) => <span key={method}>{method} <strong className="ml-1 tabular-nums text-slate-900">{amount(value)}</strong></span>)}
          </div>
        )}
        <p className="text-xs text-slate-600">Les encaissements incluent les acomptes et règlements de crédit. Les autres entrées incluent les reports saisis.</p>
        {target && <p className="text-sm">Destination du solde · <strong>{target}</strong></p>}
        {destination?.note && <p className="break-words text-sm">Note de clôture · {destination.note}</p>}
        {mismatch && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">À vérifier · les mouvements donnent {amount(report.balance)} FCFA. Le solde enregistré à la clôture diffère.</p>}
        <details open={expanded}>
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 border-t border-slate-200 text-sm font-bold text-primary focus-visible:ring-2"><ChevronDown size={16} aria-hidden />Journal des mouvements ({report.rows.length})</summary>
          {report.rows.length === 0 ? <p className="text-sm text-slate-600">Aucun mouvement validé.</p> :
            <div className="max-h-96 overflow-auto" tabIndex={0} role="region" aria-label="Mouvements chronologiques">
              <table className="w-full text-left text-xs tabular-nums sm:text-sm">
                <thead className="sticky top-0 bg-slate-50 text-slate-600"><tr>
                  <th className="py-2">Motif</th><th className="text-right">Montant</th><th className="text-right">Solde</th>
                </tr></thead>
                <tbody className="divide-y divide-slate-100">{report.rows.map(row => (
                  <tr key={row.id}>
                    <td className="py-2 pr-1 [overflow-wrap:anywhere]">{row.motif}<span className="block text-xs text-slate-600">{[hour(row.dateOperation), row.method, row.operateur?.nom].filter(Boolean).join(' · ')}</span></td>
                    <td className={'whitespace-nowrap text-right ' + (row.signed < 0 ? 'text-rose-800' : 'text-emerald-800')}>{row.signed >= 0 && '+'}{amount(row.signed)}</td>
                    <td className="whitespace-nowrap pl-2 text-right font-bold">{amount(row.balance)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>}
        </details>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={button} onClick={copyReport}><Copy size={16} aria-hidden />Copier le rapport</button>
          <span role="status" className="text-sm text-emerald-800">{copy === 'done' && 'Rapport copié'}</span>
        </div>
        {copy === 'failed' && <label className="block text-sm">Sélectionnez puis copiez le texte
          <textarea readOnly onFocus={e => e.target.select()} value={text} className="mt-2 h-44 w-full rounded-lg border p-3" /></label>}
      </div>
    </section>
  );
}

export function DashboardCashReport({ refreshed }: { refreshed: Date | null }) {
  const today = doualaDay();
  const [chosen, setChosen] = useState('');
  const date = chosen || today;
  const [state, setState] = useState<{ date: string; data?: ReportData; message?: string }>();
  useEffect(() => {
    let current = true;
    async function fetchReport() {
      try {
        const [session] = await caisseJourApi.historique(date, date);
        if (!current) return;
        if (!session) {
          setState({ date, message: 'Aucune caisse enregistrée pour cette date.' });
          return;
        }
        const data = await caisseJourApi.getOne(session.id);
        if (!data?.caisseJour?.date?.startsWith(date) || !Array.isArray(data.operations)) throw new Error();
        if (current) setState({ date, data });
      } catch {
        if (current) setState({ date, message: 'Rapport indisponible. Cliquez sur Actualiser pour réessayer.' });
      }
    }
    void fetchReport();
    return () => { current = false; };
  }, [date, refreshed]);

  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">Journée
        <input type="date" className={button} value={date} max={today} onChange={event => setChosen(event.target.value === today ? '' : event.target.value)} />
      </label>
      {chosen && <button type="button" className={button} onClick={() => setChosen('')}>Aujourd’hui</button>}
      <Link className={button + ' sm:ml-auto'} to="/caisse-jour">Session du jour</Link>
    </div>
    {state?.date === date && state.data ? <DailyCashReport data={state.data} /> :
      <p className="rounded-xl bg-white p-4 text-sm" role="status">{state?.date === date ? state.message : 'Chargement du rapport…'}</p>}
  </div>;
}

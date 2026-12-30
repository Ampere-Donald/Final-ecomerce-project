import { paymentMethodLabel } from '../features/pos-shared/paymentMethods';

export interface Movement {
  id: string;
  dateOperation: string;
  typeOperation: 'ENTREE' | 'SORTIE';
  montant: string | number;
  motif: string;
  annulee: boolean;
  venteId?: string | null;
  reglementId?: string | null;
  vente?: { methodePaiement: string } | null;
  reglement?: { methodePaiement: string } | null;
  operateur?: { nom: string } | null;
}

export interface ReportDay {
  date: string;
  statut: 'OUVERTE' | 'FERMEE';
  fermetureAt?: string | null;
  soldeCloture?: string | number | null;
}

export const doualaDay = (date = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Douala' }).format(date);

const time = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Africa/Douala', hour: '2-digit', minute: '2-digit',
});
export const hour = (date: string | Date) => time.format(new Date(date));
const formatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
export const amount = (value: number) => formatter.format(value).replace(/\s/g, ' ');

export function dailyReport(operations: Movement[]) {
  let collected = 0, other = 0, outgoing = 0;
  const payments = new Map<string, number>();
  // Les montants décimaux sont additionnés en centièmes, puis affichés en FCFA.
  const rows = operations.filter(op => !op.annulee)
    .sort((a, b) => Date.parse(a.dateOperation) - Date.parse(b.dateOperation) || a.id.localeCompare(b.id))
    .map(op => {
      const cents = Math.round(Number(op.montant) * 100);
      const incoming = op.typeOperation === 'ENTREE';
      const linked = incoming && (op.venteId || op.reglementId);
      const method = linked
        ? paymentMethodLabel(op.reglement?.methodePaiement || op.vente?.methodePaiement || 'À préciser')
        : '';
      if (!incoming) outgoing += cents;
      else if (linked) {
        collected += cents;
        payments.set(method, (payments.get(method) || 0) + cents);
      } else other += cents;
      return {
        ...op, method, signed: (incoming ? cents : -cents) / 100,
        balance: (collected + other - outgoing) / 100,
      };
    });
  return {
    rows, collected: collected / 100, other: other / 100, outgoing: outgoing / 100,
    balance: (collected + other - outgoing) / 100,
    payments: Array.from(payments, ([method, cents]) => ({ method, value: cents / 100 })),
  };
}

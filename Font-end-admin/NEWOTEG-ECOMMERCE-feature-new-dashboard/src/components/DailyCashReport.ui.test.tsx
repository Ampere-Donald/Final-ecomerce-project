import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DailyCashReport } from './DailyCashReport';
import { dailyReport, doualaDay, type Movement } from './dailyReport';

const movement = (id: number, value: number): Movement => ({
  id: String(id), montant: String(Math.abs(value)), typeOperation: value > 0 ? 'ENTREE' : 'SORTIE',
  motif: 'Mouvement ' + id, annulee: false, dateOperation: new Date(Date.UTC(2026, 11, 26, 8, id)).toISOString(),
});

describe('Rapport journalier', () => {
  it('retrouve les soldes du 26 décembre avec les apports séparés des ventes', () => {
    const ops = [54400, 250, -2000, -900, 28000, 100000, -162000].map((value, i) => movement(i, value));
    ops[0].venteId = 'ticket';
    const report = dailyReport([...ops.reverse(), { ...movement(8, 5000), annulee: true }]);
    expect(report.rows.map(row => row.balance)).toEqual([54400, 54650, 52650, 51750, 79750, 179750, 17750]);
    expect(report).toMatchObject({ collected: 54400, other: 128250, outgoing: 164900, balance: 17750 });
  });

  it('compte une seule fois le règlement et conserve son moyen de paiement', () => {
    const report = dailyReport([{ ...movement(0, 1500), venteId: 'v', reglementId: 'r',
      vente: { methodePaiement: 'CREDIT' }, reglement: { methodePaiement: 'ORANGE_MOBILE_MONEY' } }]);
    expect(report.payments).toEqual([{ method: 'Orange Money', value: 1500 }]);
    expect(report.balance).toBe(1500);
  });

  it('signale un changement après la clôture et conserve un solde enregistré nul', () => {
    render(<DailyCashReport data={{ caisseJour: { statut: 'FERMEE', date: '2026-12-26', soldeCloture: 0 },
      operations: [movement(1, 500)] }} />);
    expect(screen.getByRole('alert').textContent).toContain('500 FCFA');
    expect(screen.getByText('Solde de clôture').nextElementSibling?.textContent).toBe('0');
  });

  it('bascule à minuit à Douala', () => {
    expect(doualaDay(new Date('2026-12-31T23:00Z'))).toBe('2027-01-01');
  });
});

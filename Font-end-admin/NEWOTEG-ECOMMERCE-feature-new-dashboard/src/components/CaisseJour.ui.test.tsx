import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReceiptGenerator } from './ReceiptGenerator';
import { buildTicketEscPos } from '../services/ticketEscpos';
import { confirmWide, setPaperWidth } from '../services/ticketPaper';
import { CaisseJour } from './CaisseJour';

const apiMocks = vi.hoisted(() => ({
  aujourdhui: vi.fn(),
  getOne: vi.fn(),
  fermer: vi.fn(),
  print: vi.fn(),
  record: vi.fn(),
  getFactures: vi.fn(),
  getCoffres: vi.fn(),
}));

vi.mock('../services/api', () => ({
  caisseJourApi: {
    aujourdHui: apiMocks.aujourdhui,
    aujourdhui: apiMocks.aujourdhui,
    getOne: apiMocks.getOne,
    fermer: apiMocks.fermer,
  },
  documentPrintApi: { record: apiMocks.record },
  factureApi: { getAll: apiMocks.getFactures },
  coffreApi: { getAll: apiMocks.getCoffres },
  getApiErrorMessage: (_error: unknown, fallback: string) => fallback,
}));

vi.mock('../context/AdminAuthContext', () => ({
  useAdminAuth: () => ({
    admin: { id: 'cashier-1', nom: 'Caissier Test', username: 'caissier_test', role: 'CAISSIER' },
  }),
}));

vi.mock('./ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));

vi.mock('./FileCaissier', () => ({ FileCaissier: () => null }));
vi.mock('qz-tray', () => ({ default: {
  security: { setCertificatePromise: vi.fn(), setSignatureAlgorithm: vi.fn(), setSignaturePromise: vi.fn() },
  websocket: { isActive: () => true },
  printers: {
    find: async () => ['EPSON TM-T20II'],
    setPrinterCallbacks: vi.fn(), startListening: vi.fn(), getStatus: vi.fn(), stopListening: vi.fn(),
  },
  configs: { create: (printer: string) => printer },
  print: apiMocks.print,
} }));
vi.mock('./FactureVirtuelleModal', () => ({ FactureVirtuelleModal: () => null }));
vi.mock('./Proformas', () => ({ Proformas: () => null }));
vi.mock('./Invoices', () => ({ Invoices: () => null }));
vi.mock('../features/cashier-pos/CashierDesktopShell', () => ({
  CashierDesktopTopBar: () => <div>Barre caisse</div>,
}));

describe('CaisseJour', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.aujourdhui.mockResolvedValue({
      id: 'day-1',
      date: '2026-07-24T00:00:00.000Z',
      ouvertureAt: '2026-07-24T08:00:00.000Z',
      statut: 'OUVERTE',
      solde: 75_000,
    });
    apiMocks.getOne.mockResolvedValue({ operations: [] });
    apiMocks.getFactures.mockResolvedValue([]);
    apiMocks.getCoffres.mockResolvedValue([
      { id: 'vault-1', nom: 'Coffre urgence', statut: 'ACTIF', soldeActuel: 25_000 },
      { id: 'vault-closed', nom: 'Coffre clôturé', statut: 'CLOTURE', soldeActuel: 40_000 },
    ]);
    apiMocks.fermer.mockResolvedValue({ id: 'day-1', statut: 'FERMEE' });
  });

  it.each([80, 58, '80-wide'] as const)('réimprime le même ticket ESC/POS en profil %s', async profile => {
    const paper = profile === '80-wide' ? 80 : profile;
    setPaperWidth(paper);
    localStorage.setItem('newoteg_printer_name','EPSON TM-T20II');
    confirmWide(profile === '80-wide');
    const user = userEvent.setup();
    const dateVente = '2026-07-24T10:00:00.000Z';
    const lignes = [
      { nomProduit: 'Adaptateur vidéo DisplayPort vers HDMI avec câble renforcé et alimentation USB', quantite: 2, prixUnitaire: 617280, sousTotal: 1234560 },
      { nomProduit: 'Câble', quantite: 3, prixUnitaire: 1000, sousTotal: 3000 },
    ];
    apiMocks.record.mockResolvedValueOnce({ printCount: 1, mode: 'ORIGINAL' })
      .mockResolvedValueOnce({ printCount: 2, mode: 'DUPLICATA' });
    const original = render(<ReceiptGenerator autoPrint type="ticket" documentId="t1" numero="T-001"
      dateVente={dateVente} vendeur="Paul" lignes={lignes} montantTotal={1237560}
      methodePaiement="ESPECES" onClose={vi.fn()} />);
    await waitFor(() => expect(apiMocks.record).toHaveBeenCalledTimes(1));
    original.unmount();

    apiMocks.getFactures.mockResolvedValue([{
      id: 't1', type: 'TICKET_CAISSE', numero: 'T-001', dateEmission: dateVente,
      vendeur: { nom: 'Paul' }, totalTTC: '1237560', methodePaiement: 'ESPECES', printCount: 1,
      lignes: lignes.map(l => ({ ...l, sousTotalTTC: String(l.sousTotal) })),
    }]);
    render(<MemoryRouter><CaisseJour /></MemoryRouter>);
    await user.click((await screen.findAllByTitle('Imprimer'))[0]);
    expect(await screen.findByText('DUPLICATA')).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: 'Imprimer' }).at(-1)!);
    await waitFor(() => expect(apiMocks.record).toHaveBeenCalledTimes(2));
    expect(apiMocks.record).toHaveBeenLastCalledWith(expect.objectContaining({
      documentId: 't1', documentType: 'TICKET', status: 'SUCCESS', printerName: 'EPSON TM-T20II',
    }));
    expect(apiMocks.print).toHaveBeenCalledTimes(2);
    for (const [index, duplicate] of [false, true].entries()) {
      const payload = apiMocks.print.mock.calls[index][1][0].data;
      const expected = buildTicketEscPos({lignes, montantTotal:1237560, dateVente, numero:'T-001',
        vendeur:'Paul', methodePaiement:'Espèces', duplicate}, profile);
      expect(payload === Buffer.from(expected).toString('base64')).toBe(true);
    }
    const [job] = apiMocks.print.mock.calls[1][1];
    expect(job).toMatchObject({ type: 'raw', format: 'command', flavor: 'base64' });
    expect(screen.getAllByText('2').length).toBeGreaterThan(0);
  });

  it('corrige un ancien réglage 58 mm dans le duplicata sans lancer un deuxième envoi', async () => {
    const user = userEvent.setup();
    setPaperWidth(58);
    confirmWide(false);
    apiMocks.record.mockResolvedValueOnce({ printCount: 3, mode: 'DUPLICATA' });
    render(<ReceiptGenerator type="ticket" documentId="t31" numero="TIC-2026-0031" printCount={2}
      lignes={[{ nomProduit: 'Crochet à vis métallique', quantite: 1, prixUnitaire: 800, sousTotal: 800 },
        { nomProduit: 'GRAISSE A DESSOUDER JYD 80g PM', quantite: 1, prixUnitaire: 500, sousTotal: 500 },
        { nomProduit: 'BOUGIE COLLE GM', quantite: 1, prixUnitaire: 200, sousTotal: 200 }]}
      montantTotal={1500} methodePaiement="ESPECES" onClose={vi.fn()} />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Rouleau' }), '80');
    expect(screen.getByText(/Ticket V5 · Centré sans coupure/)).toBeTruthy();
    expect(apiMocks.print).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Imprimer' }));
    await waitFor(() => expect(apiMocks.print).toHaveBeenCalledTimes(1));
    const bytes = Buffer.from(apiMocks.print.mock.calls[0][1][0].data, 'base64');
    expect(bytes.readUInt16LE(13)).toBe(416);
    expect(localStorage.getItem('newoteg_ticket_paper_mm')).toBe('80');
  });

  it('imprime le ticket TIC-2026-0036 sous la limite matérielle de 420 points sans bannière bloquante', async () => {
    const user = userEvent.setup();
    localStorage.clear();
    setPaperWidth(80);
    confirmWide(false);
    localStorage.setItem('newoteg_printer_name', 'EPSON TM-T20II');
    apiMocks.record.mockResolvedValueOnce({ printCount: 1, mode: 'ORIGINAL' });
    render(<ReceiptGenerator type="ticket" documentId="t36" numero="TIC-2026-0036" printCount={0}
      lignes={[
        { nomProduit: '2N2222', quantite: 4, prixUnitaire: 100, sousTotal: 400 },
        { nomProduit: '1N5408 - Diode redresseuse axiale puissance', quantite: 2, prixUnitaire: 200, sousTotal: 400 },
        { nomProduit: '2N 2907', quantite: 3, prixUnitaire: 100, sousTotal: 300 },
        { nomProduit: '1N5392 - Diode redresseuse axiale', quantite: 1, prixUnitaire: 100, sousTotal: 100 },
        { nomProduit: '2N 3906', quantite: 2, prixUnitaire: 100, sousTotal: 200 },
        { nomProduit: '2N 3904', quantite: 2, prixUnitaire: 100, sousTotal: 200 },
      ]}
      montantTotal={1600} methodePaiement="ESPECES" onClose={vi.fn()} />);

    expect(screen.getByText(/Ticket V5 · Centré sans coupure/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Débloquer/i })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Imprimer' }));
    await waitFor(() => expect(apiMocks.print).toHaveBeenCalledTimes(1));
    const rasterBytes = Buffer.from(apiMocks.print.mock.calls[0][1][0].data, 'base64');
    expect(rasterBytes.readUInt16LE(13)).toBe(416);
  });

  it('ne duplique pas une tâche hors ligne et permet la reprise après reconnexion', async () => {
    const user = userEvent.setup();
    apiMocks.print.mockRejectedValueOnce(new Error('Imprimante hors ligne.'));
    apiMocks.record.mockResolvedValueOnce({}).mockResolvedValueOnce({ printCount: 1, mode: 'ORIGINAL' });
    render(<ReceiptGenerator autoPrint type="ticket" documentId="t2" numero="T-002" vendeur="Paul"
      lignes={[{ nomProduit: 'Câble', quantite: 1, prixUnitaire: 900, sousTotal: 900 }]}
      montantTotal={900} methodePaiement="ESPECES" onClose={vi.fn()} />);
    expect(await screen.findByRole('alert', {}, {timeout: 3000})).toBeTruthy();
    expect(document.querySelector('iframe')).toBeNull();
    expect(apiMocks.record).toHaveBeenCalledWith(expect.objectContaining({status:'FAILED', errorCode:'QUEUE_BLOCKED'}));
    await user.click(screen.getByRole('button', {name:'Réessayer'}));
    await waitFor(() => expect(apiMocks.record).toHaveBeenCalledTimes(2), {timeout:3000});
    expect(apiMocks.print.mock.calls[0]).toEqual(apiMocks.print.mock.calls[1]);
    expect(apiMocks.record).toHaveBeenLastCalledWith(expect.objectContaining({status:'SUCCESS'}));
  });

  it('permet au caissier de choisir un coffre actif avant la fermeture', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CaisseJour />
      </MemoryRouter>,
    );

    await user.click(await screen.findByRole('button', { name: 'Fermer la caisse' }));

    expect((screen.getByRole('radio', { name: /Caisse globale/i }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole('radio', { name: /Coffre clôturé/i })).toBeNull();

    await user.click(screen.getByRole('radio', { name: /Coffre urgence/i }));
    expect(screen.getByText(/Après transfert : 100 000 FCFA/i)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Fermer et transférer' }));

    await waitFor(() => {
      expect(apiMocks.fermer).toHaveBeenCalledWith('day-1', {
        note: undefined,
        coffreId: 'vault-1',
      });
    });
  });
});

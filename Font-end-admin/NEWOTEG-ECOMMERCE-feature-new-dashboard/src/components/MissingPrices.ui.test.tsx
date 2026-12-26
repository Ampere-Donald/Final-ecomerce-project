import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MissingPrices } from './MissingPrices';
import {
  cataloguePricingApi,
  parseFcfaInput,
  type PricingResult,
} from '../services/cataloguePricing';
import { can } from '../utils/permissions';

vi.mock('../services/cataloguePricing', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/cataloguePricing')>()),
  cataloguePricingApi: { list: vi.fn(), complete: vi.fn() },
}));
const auth = vi.hoisted(() => ({ role: 'VENDEUR' }));
vi.mock('../context/AdminAuthContext', () => ({ useAdminAuth: () => ({ admin: auth }) }));
const toast = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock('./ui/Toast', () => ({ useToast: () => toast }));

const item = {
  estActif: true,
  id: 'p1',
  version: 4,
  nomProduit: 'Condensateur 1000 µF',
  marque: 'Test',
  code: 'COND-1000',
  imageUrl: null,
  prixDetail: null,
  prixGros: null,
  prixDemiGros: null,
  quantiteStock: 20,
  categorie: { id: 'c1', nom: 'Condensateurs' },
};
const makeResult = (): PricingResult => ({
  data: [{ ...item }],
  total: 1,
  page: 1,
  limit: 18,
  totalPages: 1,
  summary: { totalCount: 10, missingCount: 1, pricedCount: 9 },
  categories: [{ id: 'c1', nom: 'Condensateurs', count: 1 }],
  recentActivity: [],
});

const renderPrices = (path = '/prix-a-renseigner') => render(
  <MemoryRouter initialEntries={[path]}><MissingPrices /></MemoryRouter>,
);

describe('Prix à renseigner', () => {
  let result: PricingResult;
  beforeEach(() => {
    vi.clearAllMocks();
    auth.role = 'VENDEUR';
    result = makeResult();
    vi.mocked(cataloguePricingApi.list).mockImplementation(async () => result);
    vi.mocked(cataloguePricingApi.complete).mockImplementation(async () => {
      result = {
        ...result,
        data: [],
        total: 0,
        summary: { totalCount: 10, missingCount: 0, pricedCount: 10 },
      };
      return { prixDetail: 1500 };
    });
  });

  it.each(['ADMIN', 'SUPER_ADMIN'])('affiche le prix d’achat en lecture seule pour %s', async (role) => {
    auth.role = role;
    result.data[0].dernierCoutAchatFcfa = '600.50';
    renderPrices();
    const article = await screen.findByRole('article', { name: item.nomProduit });
    expect(within(article).getByText(/600,5 FCFA/)).toBeTruthy();
    expect(within(article).getByText('Calculer par majoration')).toBeTruthy();
  });

  it.each(['VENDEUR', 'CAISSIER', 'MANAGER'])('garde le coût hors de l’écran pour %s', async (role) => {
    auth.role = role;
    result.data[0].dernierCoutAchatFcfa = '600';
    renderPrices();
    const article = await screen.findByRole('article', { name: item.nomProduit });
    expect(within(article).queryByText('Dernier prix d’achat / unité')).toBeNull();
    expect(within(article).getByLabelText(/Prix de vente détail/)).toBeTruthy();
  });

  it('filtre les arrivages et suggère un prix de vente modifiable', async () => {
    auth.role = 'SUPER_ADMIN';
    result.data[0].dernierCoutAchatFcfa = '600';
    const user = userEvent.setup();
    renderPrices();
    const article = await screen.findByRole('article', { name: item.nomProduit });
    await user.click(screen.getByLabelText('Arrivages des 30 derniers jours'));
    await waitFor(() => expect(cataloguePricingApi.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ recentPurchases: 'true', page: 1 }),
      expect.any(AbortSignal),
    ));
    await user.click(within(article).getByText('Calculer par majoration'));
    await user.clear(within(article).getByLabelText('Détail (%)'));
    await user.clear(within(article).getByLabelText('Demi-gros (%)'));
    await user.clear(within(article).getByLabelText('Gros (%)', { exact: true }));
    await user.type(within(article).getByLabelText('Détail (%)'), '30');
    await user.click(within(article).getByRole('button', { name: 'Utiliser ces prix' }));
    const field = within(article).getByLabelText(/Prix de vente détail/) as HTMLInputElement;
    expect(field.value).toBe('780');
    await user.type(within(article).getByLabelText('Détail (%)'), '{Enter}');
    expect(cataloguePricingApi.complete).not.toHaveBeenCalled();
    await user.clear(field);
    await user.type(field, '800');
    await user.click(within(article).getByRole('button', { name: /Enregistrer le prix/ }));
    await waitFor(() => expect(cataloguePricingApi.complete).toHaveBeenCalledWith('p1', {
      prixDetail: 800, version: 4,
    }));
  });

  it('enregistre un prix, retire l’article de la file et affiche la fin du travail', async () => {
    const user = userEvent.setup();
    renderPrices();
    const article = await screen.findByRole('article', {
      name: item.nomProduit,
    });
    await user.type(within(article).getByLabelText(/Prix de vente détail/), '1 500');
    await user.click(
      within(article).getByRole('button', {
        name: `Enregistrer le prix de ${item.nomProduit}`,
      }),
    );
    await screen.findByText('Tous les prix sont renseignés');
    expect(cataloguePricingApi.complete).toHaveBeenCalledWith('p1', {
      prixDetail: 1500,
      version: 4,
    });
    expect(screen.queryByRole('article', { name: item.nomProduit })).toBeNull();
    expect(toast.success).toHaveBeenCalled();
  });

  it('compare les prix du lot sans ouvrir la saisie pour un article déjà tarifé', async () => {
    auth.role = 'SUPER_ADMIN';
    result.lot = { id: 'lot', fournisseur: 'Fournisseur', dateAchat: '2026-11-28T12:00:00.000Z' };
    result.data[0] = {
      ...item, prixDetail: 1150, prixWeb: 1100, estActif: false,
      desactiveLe: null, coutAchatLotFcfa: 600, quantiteLot: 10,
    };
    renderPrices('/prix-a-renseigner?achatId=lot');
    const article = within(await screen.findByRole('article', { name: item.nomProduit }));
    expect(article.getByText('10 reçus dans ce lot')).toBeTruthy();
    expect(article.getByText('600 FCFA')).toBeTruthy();
    expect(article.getByText('Prix en ligne')).toBeTruthy();
    expect(article.getByRole('link', { name: 'Vérifier le prix au comptoir' }).getAttribute('href'))
      .toBe('/revision-catalogue?article=p1&etat=PRIX_COMPTOIR_A_VERIFIER');
    expect(article.queryByRole('button', { name: /Enregistrer le prix/ })).toBeNull();
    const user = userEvent.setup();
    expect(article.queryByText(/^1.020 FCFA$/)).toBeNull();
    const detailRate = screen.getByLabelText('Détail (%)', { exact: true });
    await user.clear(detailRate);
    await user.type(detailRate, '70');
    expect(article.getByText(/^1.020 FCFA$/)).toBeTruthy();
    expect(cataloguePricingApi.complete).not.toHaveBeenCalled();
    await user.click(screen.getByLabelText('Prix manquants uniquement'));
    await waitFor(() => expect(cataloguePricingApi.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ achatId: 'lot', missingOnly: 'true' }), expect.any(AbortSignal),
    ));
  });

  it('applique les trois pourcentages au coût du lot choisi avec validation explicite', async () => {
    auth.role = 'ADMIN';
    result.lot = { id: 'lot', fournisseur: 'Fournisseur', dateAchat: '2026-11-28T12:00:00.000Z' };
    result.data[0] = { ...item, dernierCoutAchatFcfa: '900', coutAchatLotFcfa: 600 };
    const user = userEvent.setup();
    renderPrices('/prix-a-renseigner?achatId=lot');
    const article = await screen.findByRole('article', { name: item.nomProduit });
    const rates = within(screen.getByRole('region', { name: 'Majorations du lot' }));
    expect(cataloguePricingApi.list).toHaveBeenCalledWith(expect.objectContaining({ achatId: 'lot' }), expect.any(AbortSignal));
    expect(within(article).getByText('600 FCFA')).toBeTruthy();
    await user.clear(rates.getByLabelText('Détail (%)'));
    await user.clear(rates.getByLabelText('Demi-gros (%)'));
    await user.clear(rates.getByLabelText('Gros (%)', { exact: true }));
    await user.type(rates.getByLabelText('Détail (%)'), '30');
    await user.type(rates.getByLabelText('Demi-gros (%)'), '20,5');
    await user.type(rates.getByLabelText('Gros (%)', { exact: true }), '40');
    const applyPrices = within(article).getByRole('button', { name: 'Utiliser ces prix' });
    expect((applyPrices as HTMLButtonElement).disabled).toBe(true);
    await user.clear(rates.getByLabelText('Gros (%)', { exact: true }));
    await user.type(rates.getByLabelText('Gros (%)', { exact: true }), '10');
    await user.click(applyPrices);
    expect(cataloguePricingApi.complete).not.toHaveBeenCalled();
    expect((within(article).getByLabelText(/Prix de vente détail/) as HTMLInputElement).value).toBe('780');
    expect((within(article).getByLabelText('Gros · FCFA', { exact: true }) as HTMLInputElement).value).toBe('660');
    await user.click(within(article).getByRole('button', { name: /Enregistrer le prix/ }));
    await waitFor(() => expect(cataloguePricingApi.complete).toHaveBeenCalledWith('p1', {
      prixDetail: 780, prixDemiGros: 723, prixGros: 660, version: 4,
    }));
  });

  it.each([false, true])('propose 70/50/30 sans écrire avant validation (lot : %s)', async (lot) => {
    auth.role = 'ADMIN';
    if (lot) result.lot = { id: 'lot', fournisseur: 'Fournisseur', dateAchat: '2026-11-28T12:00:00.000Z' };
    result.data[0] = { ...item, dernierCoutAchatFcfa: lot ? '900' : '1000', coutAchatLotFcfa: lot ? 1000 : undefined };
    const user = userEvent.setup();
    renderPrices(lot ? '/prix-a-renseigner?achatId=lot' : '/prix-a-renseigner');
    const article = within(await screen.findByRole('article', { name: item.nomProduit }));
    if (!lot) await user.click(article.getByText('Calculer par majoration'));
    const markup = lot ? within(screen.getByRole('region', { name: 'Majorations du lot' })) : article;
    for (const [label, rate] of [['Détail (%)', '70'], ['Demi-gros (%)', '50'], ['Gros (%)', '30']]) {
      expect((markup.getByLabelText(label, { exact: true }) as HTMLInputElement).value).toBe(rate);
    }
    expect((article.getByLabelText(/Prix de vente détail/) as HTMLInputElement).value).toBe('');
    await user.click(article.getByRole('button', { name: 'Utiliser ces prix' }));
    expect(cataloguePricingApi.complete).not.toHaveBeenCalled();
    await user.click(article.getByRole('button', { name: /Enregistrer le prix/ }));
    await waitFor(() => expect(cataloguePricingApi.complete).toHaveBeenCalledWith('p1', {
      prixDetail: 1700, prixDemiGros: 1500, prixGros: 1300, version: 4,
    }));
  });

  it('n’écrase pas un demi-gros existant lorsqu’un détail manque', async () => {
    auth.role = 'ADMIN';
    result.data[0] = { ...item, dernierCoutAchatFcfa: '1000', prixDemiGros: 1450 };
    const user = userEvent.setup();
    renderPrices();
    const article = within(await screen.findByRole('article', { name: item.nomProduit }));
    await user.click(article.getByText('Calculer par majoration'));
    await user.click(article.getByRole('button', { name: 'Utiliser ces prix' }));
    await user.click(article.getByRole('button', { name: /Enregistrer le prix/ }));
    await waitFor(() => expect(cataloguePricingApi.complete).toHaveBeenCalledWith('p1', {
      prixDetail: 1700, prixGros: 1300, version: 4,
    }));
  });

  it('garde la catégorie choisie visible quand son dernier article reçoit un prix', async () => {
    const user = userEvent.setup();
    renderPrices();
    await screen.findByRole('article', { name: item.nomProduit });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filtrer par catégorie' }), 'c1');
    await user.type(screen.getByLabelText(/Prix de vente détail/), '1500');
    vi.mocked(cataloguePricingApi.complete).mockImplementationOnce(async () => {
      result = { ...result, data: [], total: 0, categories: [] };
      return { prixDetail: 1500 };
    });
    await user.click(screen.getByRole('button', { name: `Enregistrer le prix de ${item.nomProduit}` }));
    await screen.findByText('Aucun article pour ces filtres');
    expect((screen.getByRole('combobox', { name: 'Filtrer par catégorie' }) as HTMLSelectElement).value).toBe('c1');
    expect(screen.getByRole('option', { name: 'Condensateurs (0)' })).toBeTruthy();
  });

  it.each([404, 503])('explique une indisponibilité du serveur (%s) et permet de recharger', async (status) => {
    const user = userEvent.setup();
    vi.mocked(cataloguePricingApi.list).mockRejectedValueOnce({
      response: { status, data: { message: 'Cannot GET /api/catalogue-pricing?page=1&limit=18' } },
    });
    renderPrices();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('La rubrique des prix est temporairement indisponible.');
    expect(screen.queryByText(/Cannot GET/)).toBeNull();
    expect(screen.queryByText('Chargement des articles…')).toBeNull();
    expect(screen.queryByText('Chargement de la progression…')).toBeNull();
    expect(screen.getByText('Progression indisponible')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBeNull();
    expect(screen.queryByText('Tous les prix sont renseignés')).toBeNull();
    await user.click(within(alert).getByRole('button', { name: 'Réessayer' }));
    await screen.findByRole('article', { name: item.nomProduit });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('90 %')).toBeTruthy();
  });

  it('permet une recherche et une catégorie sans perdre les choix affichés', async () => {
    const user = userEvent.setup();
    renderPrices();
    await screen.findByRole('article', { name: item.nomProduit });
    await user.type(screen.getByRole('searchbox'), 'COND');
    await waitFor(() =>
      expect(cataloguePricingApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'COND' }),
        expect.any(AbortSignal),
      ),
    );
    await user.click(screen.getByRole('button', { name: /Condensateurs.*1/ }));
    await waitFor(() =>
      expect(cataloguePricingApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ categoryId: 'c1' }),
        expect.any(AbortSignal),
      ),
    );
  });

  it('explique un conflit concurrent et ne relance aucune écriture', async () => {
    const user = userEvent.setup();
    vi.mocked(cataloguePricingApi.complete).mockRejectedValue({
      response: {
        status: 409,
        data: { message: 'Un prix a déjà été renseigné.' },
      },
    });
    renderPrices();
    const article = await screen.findByRole('article', {
      name: item.nomProduit,
    });
    await user.type(within(article).getByLabelText(/Prix de vente détail/), '1500');
    await user.click(
      within(article).getByRole('button', {
        name: `Enregistrer le prix de ${item.nomProduit}`,
      }),
    );
    await screen.findByRole('alert');
    expect(cataloguePricingApi.complete).toHaveBeenCalledTimes(1);
    expect(
      screen.getAllByText('Un prix a déjà été renseigné.').length,
    ).toBeGreaterThan(0);
  });

  it('retrouve une saisie non enregistrée après un changement de filtre', async () => {
    const user = userEvent.setup();
    vi.mocked(cataloguePricingApi.list).mockImplementation(async params => params?.search === 'autre' ? { ...result, data: [], total: 0 } : result);
    renderPrices();
    const article = await screen.findByRole('article', { name: item.nomProduit });
    await user.type(within(article).getByLabelText(/Prix de vente détail/), '1500');
    await user.type(screen.getByRole('searchbox'), 'autre');
    await screen.findByText('Aucun article pour ces filtres');
    await user.clear(screen.getByRole('searchbox'));
    const restored = await screen.findByRole('article', { name: item.nomProduit });
    expect((within(restored).getByLabelText(/Prix de vente détail/) as HTMLInputElement).value).toBe('1500');
    expect(cataloguePricingApi.complete).not.toHaveBeenCalled();
  });

  it('conserve la saisie quand le serveur échoue et propose de réessayer', async () => {
    const user = userEvent.setup();
    vi.mocked(cataloguePricingApi.complete).mockRejectedValue(
      new Error('offline'),
    );
    renderPrices();
    const article = await screen.findByRole('article', {
      name: item.nomProduit,
    });
    const input = within(article).getByLabelText(
      /Prix de vente détail/,
    ) as HTMLInputElement;
    await user.type(input, '1500');
    await user.click(
      within(article).getByRole('button', {
        name: `Enregistrer le prix de ${item.nomProduit}`,
      }),
    );
    await screen.findByRole('alert');
    expect(input.value).toBe('1500');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('refuse un montant ambigu avant de contacter le serveur', async () => {
    const user = userEvent.setup();
    renderPrices();
    const article = await screen.findByRole('article', {
      name: item.nomProduit,
    });
    await user.type(within(article).getByLabelText(/Prix de vente détail/), '1e3');
    await user.click(
      within(article).getByRole('button', {
        name: `Enregistrer le prix de ${item.nomProduit}`,
      }),
    );
    await screen.findByRole('alert');
    expect(cataloguePricingApi.complete).not.toHaveBeenCalled();
  });

  it.each(['ADMIN', 'SUPER_ADMIN', 'VENDEUR', 'CAISSIER', 'MANAGER'])(
    'ouvre le chantier au rôle %s',
    (role) => {
      expect(can.renseignerPrixManquants(role)).toBe(true);
    },
  );
  it.each(['', '1e3', '1,5', '-1', '0', 'Infinity'])('rejette %s', (value) => {
    expect(parseFcfaInput(value)).toBeNull();
  });
});

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { CatalogueRevision } from './CatalogueRevision';
const api = vi.hoisted(() => ({ list: vi.fn(), detail: vi.fn(), categories: vi.fn(), equipe: vi.fn(), action: vi.fn(), overview: vi.fn(), presence: vi.fn().mockResolvedValue({}), releasePresence: vi.fn().mockResolvedValue({}) }));
vi.mock('../features/catalogue-revision/api', async original => ({ ...await original<typeof import('../features/catalogue-revision/api')>(), revisionApi: api }));
const login = vi.hoisted(() => ({ role: 'ADMIN' }));
vi.mock('../context/AdminAuthContext', () => ({ useAdminAuth: () => ({ admin: { id: 'admin1', nom: 'Équipe', role: login.role } }) }));
vi.mock('../context/FlowShellContext', () => ({ useFlowShellFocus: vi.fn() }));
vi.mock('../services/api', () => ({ getApiErrorMessage: (_err: unknown, fallback: string) => fallback }));
const first = { id: 'p1', nomProduit: 'Article A', prixDetail: 1500, prixDemiGros: 1200, prixGros: 1000, prixPromo: null, finPromo: null, quantiteGros: null, quantiteStock: 4, categorieId: 'c1', sousCategorieId: null, categorie: { nom: 'Composants' }, prixRevision: 1, classementRevision: 1, commercialRevision: 1, prixVerifieRevision: null, classementVerifieRevision: null, estActif: true };
const second = { ...first, id: 'p2', nomProduit: 'Article B' };
beforeEach(() => {
  login.role = 'ADMIN'; vi.clearAllMocks(); localStorage.clear(); sessionStorage.clear();
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  api.overview.mockResolvedValue({ total: { total: 2, remaining: 2, pending: 0, discussion: 0, complete: 0 } });
  api.categories.mockResolvedValue([{ id: 'c1', nom: 'Composants', sousCategories: [] }]); api.equipe.mockResolvedValue([]);
  api.list.mockResolvedValue({ data: [first, second], total: 2, page: 1, lastPage: 1, counts: { A_VERIFIER: 2 } });
  api.detail.mockImplementation(async id => ({ produit: id === first.id ? first : second, propositions: [], historique: [] }));
  api.action.mockImplementation(async () => { api.list.mockResolvedValue({ data: [second], total: 1, page: 1, lastPage: 1, counts: { A_VERIFIER: 1 } }); return {}; });
});
it.each([
  [/Prix à vérifier/, 'PRIX_A_VERIFIER'],
  [/Relevé boutique/, 'RELEVE_BOUTIQUE'],
  [/Prix à arbitrer/, 'ARBITRAGE_PRIX'],
] as const)('ouvre le contrôle des prix pour %s sans valider les autres sujets', async (name, etat) => {
  const user = userEvent.setup();
  render(<MemoryRouter><CatalogueRevision /></MemoryRouter>);
  await user.click(await screen.findByRole('button', { name }));
  await waitFor(() => expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ etat })));
  await user.click(screen.getByRole('button', { name: 'Commencer la vérification' }));
  await screen.findByText(/Seul le contrôle « Prix »/);
  await user.click(screen.getByRole('button', { name: 'Valider et suivant' }));
  await waitFor(() => expect(api.action).toHaveBeenCalledWith('p1', expect.objectContaining({ sujet: 'PRIX' })));
});
it('valide directement la fiche correcte et conserve les propositions à examiner', async () => {
  const user = userEvent.setup();
  const ready = { ...first, imageUrl: 'https://example.com/product.webp', identificationRevision: 4, photoRevision: 7 };
  const flagged = { ...ready, id: second.id, nomProduit: second.nomProduit,
    propositionsCatalogue: [{ id: 'note', auteurNom: 'Équipe', type: 'DISCUSSION', changements: {} }] };
  api.list.mockResolvedValue({ data: [ready, flagged], total: 2, page: 1, lastPage: 1, counts: {} });
  render(<MemoryRouter initialEntries={['/revision-catalogue?etat=A_VERIFIER']}><CatalogueRevision /></MemoryRouter>);
  const buttons = await screen.findAllByRole('button', { name: 'Marquer Article A comme vérifié' });
  expect(screen.queryByRole('button', { name: 'Marquer Article B comme vérifié' })).toBeNull();
  await user.click(buttons[0]);
  await screen.findByText('Article A a été marqué comme vérifié.');
  expect(api.action).toHaveBeenCalledExactlyOnceWith('p1', expect.objectContaining({
    action: 'VALIDER', sujet: 'COMPLET', verificationDirecte: true, identificationRevision: 4, photoRevision: 7,
  }));
  expect(api.detail).not.toHaveBeenCalled();
  expect(api.list).toHaveBeenLastCalledWith({ etat: 'A_VERIFIER' });
});

it('enchaîne la vérification de plusieurs articles et conserve le filtre de catégorie', async () => {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/revision-catalogue?categorieId=c1']}><CatalogueRevision /></MemoryRouter>);
  await screen.findByText(/Articles 1 à [12] sur 2/);
  await user.click(screen.getByRole('button', { name: 'Commencer la vérification' }));
  await screen.findByRole('heading', { name: 'Article A' });
  await user.click(screen.getByRole('button', { name: /Tout valider et suivant/ }));
  await screen.findByRole('heading', { name: 'Article B' });
  expect(api.action).toHaveBeenCalledWith('p1', expect.objectContaining({ action: 'VALIDER', sujet: 'COMPLET' }));
  expect(api.list).toHaveBeenLastCalledWith({ categorieId: 'c1' });
  await user.click(screen.getByRole('button', { name: /Liste/ }));
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Révision du catalogue' })).toBeTruthy());
});

it('ouvre directement le premier article de la page suivante en conservant les filtres', async () => {
  const user = userEvent.setup();
  api.list.mockImplementation(async params => ({
    data: params.page === '2' ? [second] : [first],
    total: 2, page: params.page === '2' ? 2 : 1, lastPage: 2,
    counts: { A_VERIFIER: 2 },
  }));
  render(<MemoryRouter initialEntries={['/revision-catalogue?categorieId=c1']}><CatalogueRevision /></MemoryRouter>);
  await screen.findByText(/Articles 1 à [12] sur 2/);
  await user.click(screen.getByRole('button', { name: 'Commencer la vérification' }));
  await screen.findByRole('heading', { name: 'Article A' });
  await user.click(screen.getByRole('button', { name: /Passer/ }));
  await screen.findByRole('heading', { name: 'Article B' });
  expect(api.list).toHaveBeenCalledWith({ categorieId: 'c1', page: '2' });
  expect(api.action).not.toHaveBeenCalled();
});

it('choisit une catégorie et une sous-catégorie visibles puis conserve le parcours', async () => {
  const user = userEvent.setup();
  api.categories.mockResolvedValue([{ id: 'c1', nom: 'Composants', sousCategories: [{ id: 'sc1', nom: 'Condensateurs' }] }]);
  render(<MemoryRouter><CatalogueRevision /></MemoryRouter>);
  await screen.findByText(/Articles 1 à 2 sur 2/);
  await user.click(screen.getByRole('button', { name: 'Choisir une catégorie' }));
  await user.click(screen.getByRole('button', { name: /Composants.*articles/ }));
  await user.click(screen.getByRole('button', { name: /Condensateurs.*articles/ }));
  await waitFor(() => expect(api.list).toHaveBeenLastCalledWith({ categorieId: 'c1', sousCategorieId: 'sc1', page: '1' }));
  expect(screen.getAllByText('Composants / Condensateurs').length).toBeGreaterThan(0);
  await user.click(screen.getByRole('button', { name: 'Commencer la vérification' }));
  await screen.findByRole('heading', { name: 'Article A' });
  await user.click(screen.getByRole('button', { name: 'Passer' }));
  await screen.findByRole('heading', { name: 'Article B' });
  expect(api.action).not.toHaveBeenCalled();
});
it('propose la reprise du dernier article avec ses filtres pour le même compte', async () => {
  const user = userEvent.setup();
  localStorage.setItem('newoteg:catalogue-session:v1:admin1', JSON.stringify({ query: 'categorieId=c1&article=p2', label: 'Article B' }));
  render(<MemoryRouter><CatalogueRevision /></MemoryRouter>);
  await user.click(screen.getByRole('button', { name: 'Reprendre' }));
  await screen.findByRole('heading', { name: 'Article B' });
  expect(api.list).toHaveBeenLastCalledWith({ categorieId: 'c1' });
});

it.each(['VENDEUR', 'CAISSIER', 'MANAGER'])('permet au rôle %s de vérifier sans ouvrir ni modifier la fiche', async (role) => {
  login.role = role;
  const user = userEvent.setup();
  const ready = { ...first, imageUrl: 'https://example.com/product.webp', identificationRevision: 4, photoRevision: 7 };
  api.list.mockResolvedValue({ data: [ready], total: 1, page: 1, lastPage: 1, counts: { A_VERIFIER: 1 } });
  render(<MemoryRouter initialEntries={['/revision-catalogue?etat=A_VERIFIER']}><CatalogueRevision /></MemoryRouter>);
  await user.click(await screen.findByRole('button', { name: 'Marquer Article A comme vérifié' }));
  await screen.findByText('Article A a été marqué comme vérifié.');
  expect(api.action).toHaveBeenCalledExactlyOnceWith('p1', expect.objectContaining({
    action: 'VALIDER', sujet: 'COMPLET', verificationDirecte: true, identificationRevision: 4, photoRevision: 7,
  }));
  expect(api.action.mock.calls[0][1]).not.toHaveProperty('changements');
  expect(api.detail).not.toHaveBeenCalled();
  expect(screen.queryByText(/Examiner et valider la sélection/)).toBeNull();
});

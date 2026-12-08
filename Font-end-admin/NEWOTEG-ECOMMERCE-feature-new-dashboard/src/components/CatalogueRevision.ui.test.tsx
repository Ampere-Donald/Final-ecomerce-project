import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { CatalogueRevision } from './CatalogueRevision';
const api = vi.hoisted(() => ({ list: vi.fn(), detail: vi.fn(), categories: vi.fn(), equipe: vi.fn(), action: vi.fn(), overview: vi.fn(), presence: vi.fn().mockResolvedValue({}), releasePresence: vi.fn().mockResolvedValue({}) }));
vi.mock('../features/catalogue-revision/api', async original => ({ ...await original<typeof import('../features/catalogue-revision/api')>(), revisionApi: api }));
vi.mock('../context/AdminAuthContext', () => ({ useAdminAuth: () => ({ admin: { id: 'admin1', nom: 'Admin', role: 'ADMIN' } }) }));
vi.mock('../context/FlowShellContext', () => ({ useFlowShellFocus: vi.fn() }));
vi.mock('../services/api', () => ({ getApiErrorMessage: (_err: unknown, fallback: string) => fallback }));
const first = { id: 'p1', nomProduit: 'Article A', prixDetail: 1500, prixDemiGros: 1200, prixGros: 1000, prixPromo: null, finPromo: null, quantiteGros: null, quantiteStock: 4, categorieId: 'c1', sousCategorieId: null, categorie: { nom: 'Composants' }, prixRevision: 1, classementRevision: 1, commercialRevision: 1, prixVerifieRevision: null, classementVerifieRevision: null, estActif: true };
const second = { ...first, id: 'p2', nomProduit: 'Article B' };
beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear(); sessionStorage.clear();
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  api.overview.mockResolvedValue({ total: { total: 2, remaining: 2, pending: 0, discussion: 0, complete: 0 } });
  api.categories.mockResolvedValue([{ id: 'c1', nom: 'Composants', sousCategories: [] }]); api.equipe.mockResolvedValue([]);
  api.list.mockResolvedValue({ data: [first, second], total: 2, page: 1, lastPage: 1, counts: { A_VERIFIER: 2 } });
  api.detail.mockImplementation(async id => ({ produit: id === first.id ? first : second, propositions: [], historique: [] }));
  api.action.mockImplementation(async () => { api.list.mockResolvedValue({ data: [second], total: 1, page: 1, lastPage: 1, counts: { A_VERIFIER: 1 } }); return {}; });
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

it('enregistre réellement une correction partielle et affiche la confirmation sur la fiche suivante', async () => {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/revision-catalogue?categorieId=c1&article=p1']}><CatalogueRevision /></MemoryRouter>);
  await screen.findByRole('heading', { name: 'Article A' });
  await user.selectOptions(screen.getByLabelText('Contrôle à enregistrer'), 'PRIX');
  const input = screen.getByRole('textbox', { name: 'Prix détail' });
  await user.clear(input);
  await user.type(input, '1800');
  await user.click(screen.getByRole('button', { name: /Valider et suivant/ }));
  await screen.findByRole('heading', { name: 'Article B' });
  expect(api.action).toHaveBeenCalledWith('p1', expect.objectContaining({
    action: 'VALIDER', sujet: 'PRIX', changements: { prixDetail: 1800 },
  }));
  expect(screen.getByText('Décision enregistrée.')).toBeTruthy();
});

it('affiche une erreur près du bouton, conserve la correction et permet un renvoi idempotent', async () => {
  const user = userEvent.setup();
  api.action.mockRejectedValueOnce(new Error('network'));
  render(<MemoryRouter initialEntries={['/revision-catalogue?article=p1']}><CatalogueRevision /></MemoryRouter>);
  await screen.findByRole('heading', { name: 'Article A' });
  await user.selectOptions(screen.getByLabelText('Contrôle à enregistrer'), 'PRIX');
  const input = screen.getByRole('textbox', { name: 'Prix détail' });
  await user.clear(input);
  await user.type(input, '1800');
  await user.click(screen.getByRole('button', { name: /Valider et suivant/ }));
  const alert = await screen.findByRole('alert');
  expect(alert.closest('footer')).toBeTruthy();
  expect(alert.textContent).toContain('Envoi impossible');
  expect((screen.getByRole('textbox', { name: 'Prix détail' }) as HTMLInputElement).value).toBe('1800');
  const sent = api.action.mock.calls[0][1];
  await user.click(screen.getByRole('button', { name: /Confirmer l’envoi précédent/ }));
  await screen.findByRole('heading', { name: 'Article B' });
  expect(api.action.mock.calls[1][1]).toEqual(sent);
});

it('ne rétablit pas un prix ancien quand un autre membre l’a déjà modifié', async () => {
  const user = userEvent.setup();
  const fresh = { ...first, prixDetail: 1800, prixRevision: 2 };
  api.detail.mockImplementation(async id => ({ produit: id === 'p1' ? fresh : second, propositions: [], historique: [] }));
  localStorage.setItem('newoteg:catalogue-draft:v1:admin1:p1', JSON.stringify({
    form: { nomProduit: 'Article A corrigé', prixDetail: '1500' },
    base: first, subject: 'COMPLET', commentaire: '',
  }));
  render(<MemoryRouter initialEntries={['/revision-catalogue?article=p1']}><CatalogueRevision /></MemoryRouter>);
  await screen.findByRole('heading', { name: 'Article A' });
  expect((screen.getByRole('button', { name: /Tout valider et suivant/ }) as HTMLButtonElement).disabled).toBe(true);
  await user.click(screen.getByRole('button', { name: /J’ai comparé, utiliser la version actuelle/ }));
  expect((screen.getByRole('textbox', { name: 'Prix détail' }) as HTMLInputElement).value).toBe('1800');
  expect((screen.getByRole('textbox', { name: 'Nom de l’article' }) as HTMLInputElement).value).toBe('Article A corrigé');
  await user.click(screen.getByRole('button', { name: /Tout valider et suivant/ }));
  await screen.findByRole('heading', { name: 'Article B' });
  expect(api.action).toHaveBeenCalledWith('p1', expect.objectContaining({
    prixRevision: 2, changements: { nomProduit: 'Article A corrigé' },
  }));
});

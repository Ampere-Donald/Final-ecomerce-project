import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Employes } from './Employes';

const mocks = vi.hoisted(() => ({
  getAll: vi.fn(),
  update: vi.fn(),
  resetPassword: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  role: 'SUPER_ADMIN',
}));
vi.mock('../context/AdminAuthContext', () => ({
  useAdminAuth: () => ({ admin: { id: 'super-1', role: mocks.role } }),
}));
vi.mock('../services/api', () => ({
  adminAccountApi: { getAll: mocks.getAll, update: mocks.update, resetPassword: mocks.resetPassword },
  caisseJourApi: {},
  primeApi: {},
}));
vi.mock('./ui/Toast', () => ({
  useToast: () => ({ success: mocks.success, error: mocks.error }),
  errorMessage: (error: Error) => error.message,
}));

const employee = { id: 'employee-1', username: 'caissier_test', nom: 'Caissier Test', role: 'CAISSIER', isActive: true };

describe('Réinitialisation des accès depuis la fiche Employés', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.role = 'SUPER_ADMIN';
    mocks.getAll.mockResolvedValue([employee]);
    mocks.update.mockResolvedValue(employee);
    mocks.resetPassword.mockResolvedValue({});
  });

  async function openDetail() {
    render(<Employes />);
    fireEvent.click(await screen.findByTitle('Voir le détail'));
  }

  it('réinitialise uniquement le PIN du caissier après confirmation', async () => {
    await openDetail();
    fireEvent.click(screen.getByRole('button', { name: 'Réinitialiser le PIN' }));
    const dialog = screen.getByRole('dialog', { name: 'Réinitialiser le PIN' });
    const submit = within(dialog).getByRole('button', { name: /^Réinitialiser$/ });
    fireEvent.change(within(dialog).getByLabelText('Nouveau PIN'), { target: { value: '048273' } });
    fireEvent.change(within(dialog).getByLabelText('Confirmer le nouveau code'), { target: { value: '048274' } });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText('Confirmer le nouveau code'), { target: { value: '048273' } });
    fireEvent.click(submit);
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(employee.id, { pin: '048273', mustChangeCredential: true }));
    expect(mocks.resetPassword).not.toHaveBeenCalled();
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith('PIN réinitialisé.'));
  });

  it('utilise le reset mot de passe pour un administrateur', async () => {
    mocks.getAll.mockResolvedValue([{ ...employee, role: 'ADMIN' }]);
    await openDetail();
    fireEvent.click(screen.getByRole('button', { name: 'Réinitialiser le mot de passe' }));
    const dialog = screen.getByRole('dialog', { name: 'Réinitialiser le mot de passe' });
    fireEvent.change(within(dialog).getByLabelText('Nouveau mot de passe'), { target: { value: 'test-password-8' } });
    fireEvent.change(within(dialog).getByLabelText('Confirmer le nouveau code'), { target: { value: 'test-password-8' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Réinitialiser$/ }));
    await waitFor(() => expect(mocks.resetPassword).toHaveBeenCalledWith(employee.id, 'test-password-8'));
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('ne propose pas le reset à un utilisateur non super admin', async () => {
    mocks.role = 'ADMIN';
    await openDetail();
    expect(screen.queryByRole('button', { name: 'Réinitialiser le PIN' })).toBeNull();
  });
  it('accorde puis retire uniquement la permission catalogue du caissier', async () => {
    mocks.update.mockResolvedValueOnce({ ...employee, peutCorrigerCatalogueDirectement: true });
    mocks.update.mockResolvedValueOnce({ ...employee, peutCorrigerCatalogueDirectement: false });
    await openDetail();
    fireEvent.click(screen.getByRole('button', { name: 'Autoriser la validation directe' }));
    await screen.findByRole('button', { name: 'Retirer la validation directe' });
    expect(mocks.update).toHaveBeenNthCalledWith(1, employee.id, { peutCorrigerCatalogueDirectement: true });
    fireEvent.click(screen.getByRole('button', { name: 'Retirer la validation directe' }));
    await screen.findByRole('button', { name: 'Autoriser la validation directe' });
    expect(mocks.update).toHaveBeenNthCalledWith(2, employee.id, { peutCorrigerCatalogueDirectement: false });
  });
  it('masque cette permission pour un administrateur non propriétaire', async () => {
    mocks.role = 'ADMIN';
    await openDetail();
    expect(screen.queryByRole('button', { name: 'Autoriser la validation directe' })).toBeNull();
    expect(mocks.update).not.toHaveBeenCalled();
  });

});

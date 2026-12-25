import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OnlineOrdersPanel } from './OnlineOrdersPanel';

const api = vi.hoisted(() => ({
  listOrders: vi.fn(),
  operateOrder: vi.fn(),
  getTariff: vi.fn(),
  publishTariff: vi.fn(),
}));
const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
  show: vi.fn(),
}));
const identity = vi.hoisted(() => ({ role: 'ADMIN' }));

vi.mock('../services/api', () => ({ onlineAdminApi: api }));
vi.mock('../context/AdminAuthContext', () => ({
  useAdminAuth: () => ({ admin: { id: 'u1', role: identity.role } }),
}));
vi.mock('./ui/Toast', () => ({ useToast: () => toast }));

const baseRow = {
  commandeId: 'cmd-1',
  state: 'PAID',
  createdAt: '2026-12-21T09:00:00Z',
  itemsXaf: 1500,
  deliveryXaf: 850,
  totalXaf: 2350,
  preparedAt: '2026-12-21T09:05:00Z',
  courier: 'Livreur 1',
  handoverFailures: 0,
  shipping: { kind: 'STOP', label: 'Akwa • Camp Yabassi', priceXaf: 850 },
  commande: {
    numeroSuivi: 'CMD-OM-001',
    nomClient: 'Client Test',
    modeReception: 'LIVRAISON',
    statut: 'EN_LIVRAISON',
    telephone: '690000001',
    lignes: [{ nomProduit: 'Ventilateur', quantite: 1 }],
  },
  receipt: {
    id: 'rcpt-1',
    paidAt: '2026-12-21T09:01:00Z',
    feeXaf: null,
    reconciledAt: null,
    refundedAt: null,
  },
  attempts: [{ environment: 'sandbox', status: 'PAID', providerId: 'OM-123' }],
};

describe('OnlineOrdersPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.operateOrder.mockResolvedValue({ ok: true });
    api.getTariff.mockResolvedValue({
      revision: 1,
      actorId: 'u1',
      settings: {
        origin: { lat: 4.05, lng: 9.7 },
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
      },
    });
    api.publishTariff.mockResolvedValue({
      revision: 2,
      actorId: 'u1',
      settings: {
        origin: { lat: 4.05, lng: 9.7 },
        maxMeters: 14000,
        maxWeight: 10,
        maxVolume: 100,
        fare: {
          baseXaf: 600,
          includedMeters: 2000,
          includedSeconds: 600,
          perKmXaf: 75,
          perMinuteXaf: 10,
          roundXaf: 50,
        },
        zones: [],
      },
    });
  });

  it('allows CAISSIER to submit a 6-digit handover code without manager actions', async () => {
    identity.role = 'CAISSIER';
    api.listOrders.mockResolvedValue({ hasMore: false, rows: [baseRow] });

    render(<OnlineOrdersPanel />);
    const buttons = await screen.findAllByRole('button', {
      name: /Valider remise/i,
    });
    expect(screen.queryByRole('button', { name: /Préparer/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Rapprocher/i })).toBeNull();
    expect(
      screen.queryByRole('button', { name: /Tarifs & zones moto/i }),
    ).toBeNull();

    fireEvent.click(buttons[0]);
    const input = await screen.findByLabelText(/Code de remise à 6 chiffres/i);
    fireEvent.change(input, { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }));

    await waitFor(() =>
      expect(api.operateOrder).toHaveBeenCalledWith('cmd-1', {
        action: 'handover',
        code: '123456',
      }),
    );
  });

  it('allows VENDEUR to prepare and dispatch without handover or reconcile actions', async () => {
    identity.role = 'VENDEUR';
    api.listOrders.mockResolvedValue({
      hasMore: false,
      rows: [
        {
          ...baseRow,
          commande: { ...baseRow.commande, statut: 'CONFIRMEE' },
        },
      ],
    });

    render(<OnlineOrdersPanel />);
    const dispatchButtons = await screen.findAllByRole('button', {
      name: /Expédier/i,
    });
    expect(
      screen.queryByRole('button', { name: /Valider remise/i }),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: /Rapprocher/i })).toBeNull();

    fireEvent.click(dispatchButtons[0]);
    const courierInput = await screen.findByLabelText(/Nom ou identifiant/i);
    fireEvent.change(courierInput, { target: { value: 'Moto Akwa 2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }));

    await waitFor(() =>
      expect(api.operateOrder).toHaveBeenCalledWith('cmd-1', {
        action: 'dispatch',
        courier: 'Moto Akwa 2',
      }),
    );
  });

  it('allows ADMIN to reconcile payment and publish a moto tariff revision', async () => {
    identity.role = 'ADMIN';
    api.listOrders.mockResolvedValue({ hasMore: false, rows: [baseRow] });

    render(<OnlineOrdersPanel />);
    const reconcileButtons = await screen.findAllByRole('button', {
      name: /Rapprocher/i,
    });
    fireEvent.click(reconcileButtons[0]);
    const feeInput = await screen.findByLabelText(
      /Frais Orange Money constatés/i,
    );
    fireEvent.change(feeInput, { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }));

    await waitFor(() =>
      expect(api.operateOrder).toHaveBeenCalledWith('cmd-1', {
        action: 'reconcile',
        feeXaf: 25,
      }),
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Tarifs & zones moto/i }),
    );
    const baseInput = await screen.findByLabelText(/Base \(FCFA\)/i);
    fireEvent.change(baseInput, { target: { value: '600' } });
    fireEvent.click(
      screen.getByRole('button', { name: /Publier la révision 2/i }),
    );

    await waitFor(() =>
      expect(api.publishTariff).toHaveBeenCalledWith(
        expect.objectContaining({
          revision: 1,
          settings: expect.objectContaining({
            fare: expect.objectContaining({ baseXaf: 600 }),
          }),
        }),
      ),
    );
  });
});

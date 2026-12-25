import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { DatabaseService } from '../database/database.service';
import { returnOrderStock } from '../commande/order-transitions';
import { handoverCode, OnlineOperations } from './operations';
import type { Settings } from './moto';

jest.mock('../commande/order-transitions', () => ({
  returnOrderStock: jest.fn().mockResolvedValue(undefined),
}));

const mockedReturnOrderStock = returnOrderStock as jest.MockedFunction<
  typeof returnOrderStock
>;

const validSettings: Settings = {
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
  zones: [
    {
      id: 'akwa',
      label: 'Akwa',
      active: true,
      boundary: [
        { lat: 3.9, lng: 9.6 },
        { lat: 3.9, lng: 9.8 },
        { lat: 4.2, lng: 9.8 },
        { lat: 4.2, lng: 9.6 },
      ],
      stops: [
        {
          id: 'camp-yabassi',
          label: 'Camp Yabassi',
          point: { lat: 4.05, lng: 9.7 },
          priceXaf: 850,
        },
      ],
    },
  ],
};

function makeHarness(initialCheckout?: Record<string, any>) {
  const state = {
    checkout: initialCheckout ? structuredClone(initialCheckout) : null,
    events: [] as any[],
    tariffs: [] as any[],
  };

  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    webCheckout: {
      findUnique: jest.fn(async () => state.checkout),
      update: jest.fn(async ({ data }) => {
        const next = { ...data };
        if (next.handoverFailures?.increment) {
          next.handoverFailures =
            state.checkout!.handoverFailures + next.handoverFailures.increment;
        }
        Object.assign(state.checkout!, next);
        return state.checkout;
      }),
    },
    webReceipt: {
      update: jest.fn(async ({ data }) => {
        Object.assign(state.checkout!.receipt, data);
        return state.checkout!.receipt;
      }),
    },
    commande: {
      update: jest.fn(async ({ data }) => {
        const next = { ...data };
        if (next.version?.increment) {
          next.version = state.checkout!.commande.version + next.version.increment;
        }
        Object.assign(state.checkout!.commande, next);
        return state.checkout!.commande;
      }),
    },
    webPaymentEvent: {
      create: jest.fn(async ({ data }) => {
        state.events.push(data);
        return data;
      }),
    },
    motoTariff: {
      findFirst: jest.fn(async () => state.tariffs[state.tariffs.length - 1] ?? null),
      create: jest.fn(async ({ data }) => {
        state.tariffs.push(data);
        return data;
      }),
    },
  };

  const db = {
    webCheckout: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    motoTariff: {
      findFirst: jest.fn(async () => state.tariffs[state.tariffs.length - 1] ?? null),
    },
    $transaction: jest.fn(async (cb: (t: typeof tx) => Promise<any>) => cb(tx)),
  };

  return {
    ops: new OnlineOperations(db as unknown as DatabaseService),
    db,
    tx,
    state,
  };
}

function baseCheckout(overrides: Record<string, any> = {}) {
  return {
    commandeId: 'cmd-1',
    state: 'PAID',
    totalXaf: 2350,
    preparedAt: null,
    courier: null,
    handoverHash: null,
    handoverExpiresAt: null,
    handoverFailures: 0,
    commande: {
      id: 'cmd-1',
      numeroSuivi: 'CMD-001',
      modeReception: 'LIVRAISON',
      statut: 'CONFIRMEE',
      montantTotal: 2350,
      version: 1,
      dateLivraison: null,
      dateAnnulation: null,
    },
    receipt: {
      id: 'rcpt-1',
      commandeId: 'cmd-1',
      paidAt: new Date(),
      feeXaf: null,
      reconciledAt: null,
      refundXaf: null,
      refundReference: null,
      refundedAt: null,
    },
    ...overrides,
  };
}

describe('OnlineOperations', () => {
  const previousKey = process.env.OM_VAULT_KEY;

  beforeAll(() => {
    process.env.OM_VAULT_KEY = randomBytes(32).toString('base64');
  });

  afterAll(() => {
    if (previousKey === undefined) delete process.env.OM_VAULT_KEY;
    else process.env.OM_VAULT_KEY = previousKey;
  });

  beforeEach(() => {
    mockedReturnOrderStock.mockClear();
  });

  describe('list', () => {
    it('rejects invalid page or search parameters', async () => {
      const { ops } = makeHarness();
      await expect(ops.list({ id: 'u1', role: 'ADMIN' }, 0, '')).rejects.toThrow(
        BadRequestException,
      );
      await expect(
        ops.list({ id: 'u1', role: 'ADMIN' }, 1, 'x'.repeat(101)),
      ).rejects.toThrow(BadRequestException);
    });

    it('hides shipping, telephone and finance fields for CAISSIER', async () => {
      const { ops, db } = makeHarness();
      await ops.list({ id: 'c1', role: 'CAISSIER' }, 1, 'CMD-001');
      const arg = db.webCheckout.findMany.mock.calls[0][0];
      expect(arg.select.shipping).toBe(false);
      expect(arg.select.commande.select.telephone).toBe(false);
      expect(arg.select.receipt.select.feeXaf).toBe(false);
      expect(arg.select.receipt.select.reconciledAt).toBe(false);
      expect(arg.select.receipt.select.refundXaf).toBe(false);
      expect(arg.select.attempts.select.providerId).toBe(false);
      expect(arg.select.attempts.select.payerSuffix).toBe(false);
      expect(arg.where.OR).toEqual([{ commande: { numeroSuivi: 'CMD-001' } }]);
    });

    it('exposes finance fields and provider search for ADMIN and SUPER_ADMIN', async () => {
      const { ops, db } = makeHarness();
      await ops.list({ id: 'a1', role: 'ADMIN' }, 1, 'TXN-123');
      const arg = db.webCheckout.findMany.mock.calls[0][0];
      expect(arg.select.shipping).toBe(true);
      expect(arg.select.commande.select.telephone).toBe(true);
      expect(arg.select.receipt.select.feeXaf).toBe(true);
      expect(arg.select.receipt.select.reconciledAt).toBe(true);
      expect(arg.select.receipt.select.refundXaf).toBe(true);
      expect(arg.select.attempts.select.providerId).toBe(true);
      expect(arg.select.attempts.select.payerSuffix).toBe(true);
      expect(arg.where.OR).toEqual([
        { commande: { numeroSuivi: 'TXN-123' } },
        { attempts: { some: { providerId: 'TXN-123' } } },
      ]);
    });
  });

  describe('change RBAC', () => {
    it('enforces role boundaries for CAISSIER and VENDEUR', async () => {
      const { ops } = makeHarness(baseCheckout());
      const cashier = { id: 'c1', role: 'CAISSIER' };
      const seller = { id: 's1', role: 'VENDEUR' };

      await expect(
        ops.change('cmd-1', { action: 'prepare' }, cashier),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        ops.change('cmd-1', { action: 'dispatch', courier: 'Moto 1' }, cashier),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        ops.change('cmd-1', { action: 'reconcile', feeXaf: 10 }, cashier),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        ops.change('cmd-1', { action: 'handover', code: '123456' }, seller),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        ops.change('cmd-1', { action: 'reconcile', feeXaf: 10 }, seller),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws NotFoundException when checkout is absent', async () => {
      const { ops } = makeHarness();
      await expect(
        ops.change('missing', { action: 'prepare' }, { id: 'a1', role: 'ADMIN' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('prepare, renewCode and dispatch', () => {
    it('prepares order with hashed 6-digit code and resets failures on renewCode', async () => {
      const { ops, state } = makeHarness(baseCheckout());
      const seller = { id: 's1', role: 'VENDEUR' };
      const admin = { id: 'a1', role: 'ADMIN' };

      await ops.change('cmd-1', { action: 'prepare' }, seller);
      expect(state.checkout!.preparedAt).toBeInstanceOf(Date);
      expect(state.checkout!.handoverHash).toMatch(/^[0-9a-f]{64}$/);
      expect(state.checkout!.handoverFailures).toBe(0);

      state.checkout!.handoverFailures = 3;
      await expect(
        ops.change('cmd-1', { action: 'renewCode' }, admin),
      ).rejects.toThrow(ConflictException);

      await ops.change(
        'cmd-1',
        { action: 'renewCode', reason: 'Code perdu par le client' },
        admin,
      );
      expect(state.checkout!.handoverFailures).toBe(0);
      expect(state.checkout!.handoverHash).toMatch(/^[0-9a-f]{64}$/);
    });

    it('dispatches only prepared delivery orders with a valid courier label', async () => {
      const { ops, state } = makeHarness(baseCheckout());
      const seller = { id: 's1', role: 'VENDEUR' };

      await expect(
        ops.change('cmd-1', { action: 'dispatch', courier: 'Moto 1' }, seller),
      ).rejects.toThrow(ConflictException);

      await ops.change('cmd-1', { action: 'prepare' }, seller);
      await expect(
        ops.change('cmd-1', { action: 'dispatch', courier: 'x' }, seller),
      ).rejects.toThrow(ConflictException);

      await ops.change('cmd-1', { action: 'dispatch', courier: 'Moto Akwa 1' }, seller);
      expect(state.checkout!.courier).toBe('Moto Akwa 1');
      expect(state.checkout!.commande.statut).toBe('EN_LIVRAISON');
    });
  });

  describe('handover', () => {
    it('increments failures on bad code, blocks at 5 or when expired, and clears hash on valid code', async () => {
      const { ops, state } = makeHarness(baseCheckout());
      const seller = { id: 's1', role: 'VENDEUR' };
      const cashier = { id: 'c1', role: 'CAISSIER' };

      await ops.change('cmd-1', { action: 'prepare' }, seller);
      await ops.change('cmd-1', { action: 'dispatch', courier: 'Moto 2' }, seller);
      const validCode = handoverCode('cmd-1', state.checkout!.handoverExpiresAt);

      await expect(
        ops.change('cmd-1', { action: 'handover', code: '000000' }, cashier),
      ).rejects.toThrow(BadRequestException);
      expect(state.checkout!.handoverFailures).toBe(1);

      state.checkout!.handoverFailures = 5;
      await expect(
        ops.change('cmd-1', { action: 'handover', code: validCode }, cashier),
      ).rejects.toThrow(ConflictException);

      state.checkout!.handoverFailures = 0;
      const past = new Date(Date.now() - 1000);
      state.checkout!.handoverExpiresAt = past;
      await expect(
        ops.change('cmd-1', { action: 'handover', code: validCode }, cashier),
      ).rejects.toThrow(ConflictException);

      await ops.change(
        'cmd-1',
        { action: 'renewCode', reason: 'Expiration' },
        { id: 'a1', role: 'ADMIN' },
      );
      const freshCode = handoverCode('cmd-1', state.checkout!.handoverExpiresAt);
      const result = await ops.change(
        'cmd-1',
        { action: 'handover', code: freshCode },
        cashier,
      );
      expect(result).toEqual({ ok: true });
      expect(state.checkout!.commande.statut).toBe('LIVREE');
      expect(state.checkout!.handoverHash).toBeNull();
      expect(state.checkout!.handoverExpiresAt).toBeNull();
    });
  });

  describe('reconcile and refund', () => {
    it('records reconciliation fee once and rejects out-of-range fees', async () => {
      const { ops, state } = makeHarness(baseCheckout());
      const admin = { id: 'a1', role: 'ADMIN' };

      await expect(
        ops.change('cmd-1', { action: 'reconcile', feeXaf: 2351 }, admin),
      ).rejects.toThrow(ConflictException);

      await ops.change('cmd-1', { action: 'reconcile', feeXaf: 35 }, admin);
      expect(state.checkout!.receipt.feeXaf).toBe(35);
      expect(state.checkout!.receipt.reconciledAt).toBeInstanceOf(Date);

      await expect(
        ops.change('cmd-1', { action: 'reconcile', feeXaf: 35 }, admin),
      ).rejects.toThrow(ConflictException);
    });

    it('processes full refund request/confirm and returns stock', async () => {
      const { ops, state } = makeHarness(baseCheckout());
      const admin = { id: 'a1', role: 'SUPER_ADMIN' };

      await ops.change(
        'cmd-1',
        { action: 'requestRefund', reason: 'Client indisponible' },
        admin,
      );
      expect(state.checkout!.state).toBe('REFUND_PENDING');
      expect(state.checkout!.handoverHash).toBeNull();

      await ops.change(
        'cmd-1',
        {
          action: 'confirmRefund',
          reference: 'REF-OM-9988',
          reason: 'Remboursement effectué et retour stock vérifié',
        },
        admin,
      );
      expect(state.checkout!.state).toBe('REFUNDED');
      expect(state.checkout!.receipt.refundReference).toBe('REF-OM-9988');
      expect(state.checkout!.receipt.refundXaf).toBe(2350);
      expect(state.checkout!.commande.statut).toBe('ANNULEE');
      expect(mockedReturnOrderStock).toHaveBeenCalledTimes(1);
    });
  });

  describe('publish tariff', () => {
    it('allows only ADMIN/SUPER_ADMIN and enforces optimistic revision', async () => {
      const { ops, state } = makeHarness();
      await expect(
        ops.publish({ id: 'v1', role: 'VENDEUR' }, 0, validSettings),
      ).rejects.toThrow(ForbiddenException);

      const rev1 = await ops.publish(
        { id: 'a1', role: 'ADMIN' },
        0,
        validSettings,
      );
      expect(rev1.revision).toBe(1);
      expect(state.tariffs).toHaveLength(1);

      await expect(
        ops.publish({ id: 'a1', role: 'ADMIN' }, 0, validSettings),
      ).rejects.toThrow(ConflictException);

      const rev2 = await ops.publish(
        { id: 'a2', role: 'SUPER_ADMIN' },
        1,
        validSettings,
      );
      expect(rev2.revision).toBe(2);
    });
  });
});

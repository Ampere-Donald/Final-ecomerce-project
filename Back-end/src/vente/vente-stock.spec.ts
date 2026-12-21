import { VenteService } from './vente.service';

describe('Direct checkout and pending shop tickets', () => {
  const line = { produitId: 'one', quantite: 1, prixUnitaire: 500 };
  function fixture() {
    const tx = {
      $queryRawUnsafe: jest.fn(),
      ligneTicket: {
        groupBy: jest
          .fn()
          .mockResolvedValue([{ produitId: 'one', _sum: { quantite: 1 } }]),
      },
      produit: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: 'one', nomProduit: 'Ventilateur', quantiteStock: 2 },
          ]),
        findUnique: jest.fn(),
      },
      vente: { create: jest.fn() },
    };
    const db = { $transaction: (fn: any) => fn(tx) };
    const service = new VenteService(db as any, {} as any, {} as any);
    return {
      tx,
      create: (lines: (typeof line)[]) =>
        service.create({
          montantTotal: 1000,
          methodePaiement: 'ESPECES',
          lignesVente: lines,
        }),
    };
  }
  it('serializes with the storefront and aggregates duplicate lines before selling', async () => {
    const { tx, create } = fixture();
    await expect(create([line, line])).rejects.toMatchObject({
      response: { code: 'STOCK_INSUFFISANT_AVANT_CAISSE' },
    });
    expect(tx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('pg_advisory_xact_lock'),
      'newoteg:ticket-stock:one',
    );
    expect(tx.$queryRawUnsafe.mock.invocationCallOrder[0]).toBeLessThan(
      tx.produit.findMany.mock.invocationCallOrder[0],
    );
    expect(tx.vente.create).not.toHaveBeenCalled();
  });
  it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    'rejects quantity %s before the stock calculation',
    async (quantite) => {
      const { tx, create } = fixture();
      await expect(create([{ ...line, quantite }])).rejects.toMatchObject({
        status: 400,
      });
      expect(tx.produit.findUnique).not.toHaveBeenCalled();
    },
  );
});

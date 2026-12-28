import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { CatalogueMutationDto } from './catalogue-revisions.dto';
import { BadRequestException, ConflictException, ForbiddenException, ValidationPipe } from '@nestjs/common';
import { CatalogueRevisionsService } from './catalogue-revisions.service';

describe('Vérification directe du catalogue', () => {
  const dto = {
    action: 'VALIDER',
    sujet: 'COMPLET',
    verificationDirecte: true,
    operationId: 'draft-operation',
    prixRevision: 2,
    classementRevision: 2,
    commercialRevision: 2,
    identificationRevision: 2,
    photoRevision: 2,
  };
  const admin = { id: 'admin', role: 'ADMIN' };

  it('isole les prix non vérifiés sans inclure les propositions en attente', async () => {
    const produit = {
      fields: { prixRevision: 'prixRevision' },
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    };
    const service = new CatalogueRevisionsService({ produit, $queryRaw: async () => [{ id: "p1" }] } as any);
    const list = await service.list({ etat: 'PRIX_A_VERIFIER' });
    expect(list.counts).toHaveProperty('PRIX_A_VERIFIER');
    for (const [etat, id] of [['RELEVE_BOUTIQUE', { notIn: ['p1'] }], ['ARBITRAGE_PRIX', { in: ['p1'] }]] as const) {
      expect(list.counts).toHaveProperty(etat);
      await service.list({ etat });
      const filters = produit.findMany.mock.calls.at(-1)![0].where.AND[1].AND;
      expect(filters).toEqual([...produit.findMany.mock.calls[0][0].where.AND[1].AND, { id }]);
    }
    expect(produit.findMany.mock.calls[0][0].where.AND[1]).toEqual({
      AND: [
        { propositionsCatalogue: { none: { statut: 'EN_ATTENTE' } } },
        { OR: [
          { prixVerifieRevision: null },
          { NOT: { prixVerifieRevision: { equals: 'prixRevision' } } },
        ] },
      ],
    });
  });

  it('protège une proposition apparue depuis le chargement de la liste', async () => {
    const update = jest.fn();
    const count = jest.fn().mockResolvedValue(1);
    const tx = {
      $queryRawUnsafe: jest.fn(),
      catalogueEvenement: { findUnique: jest.fn().mockResolvedValue(null) },
      produit: { findUnique: jest.fn().mockResolvedValue({ ...dto, estActif: true }), update },
      catalogueProposition: { count },
    };
    const service = new CatalogueRevisionsService({ $transaction: (fn) => fn(tx) } as any);
    await expect(service.mutate('product', dto, admin)).rejects.toBeInstanceOf(ConflictException);
    expect(count).toHaveBeenCalledWith({ where: { produitId: 'product', statut: 'EN_ATTENTE' } });
    expect(update).not.toHaveBeenCalled();
  });

  it('préserve la vérification du prix comptoir d’une référence vendue en ligne', async () => {
    const count = jest.fn();
    const tx = {
      $queryRawUnsafe: jest.fn(),
      catalogueEvenement: { findUnique: jest.fn().mockResolvedValue(null) },
      produit: { findUnique: jest.fn().mockResolvedValue({
        ...dto, estActif: false, desactiveLe: null, prixWeb: 1500, prixVerifieRevision: null,
      }) },
      catalogueProposition: { count },
    };
    const service = new CatalogueRevisionsService({ $transaction: (fn) => fn(tx) } as any);
    await expect(service.mutate('product', dto, admin)).rejects.toThrow('Vérifiez le prix comptoir');
    expect(count).not.toHaveBeenCalled();
  });

  it('autorise la révision individuelle avec délégation, avec archivage réservé aux admins', async () => {
    const actor = { id: 'reviewer', role: 'CAISSIER', peutValiderCatalogue: true };
    const transaction = jest.fn().mockResolvedValue({});
    const service = new CatalogueRevisionsService({ $transaction: transaction } as any);
    await service.mutate('product', dto, actor);
    expect(transaction).toHaveBeenCalledTimes(1);
    await expect(service.mutate('product', { ...dto, action: 'ARCHIVER', sujet: 'ARCHIVAGE' }, actor))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it('interdit une modification de prix et respecte les rôles existants', async () => {
    const service = new CatalogueRevisionsService({} as any);
    await expect(service.mutate('product', { ...dto, changements: { prixDetail: 55 } }, admin))
      .rejects.toBeInstanceOf(BadRequestException);
    await expect(service.mutate('product', { ...dto, verificationDirecte: false }, { id: 'vendor', role: 'VENDEUR' }))
      .rejects.toBeInstanceOf(ForbiddenException);
  });
  it('accepte un prix seul après transformation HTTP sans accepter les champs hors sujet', async () => {
    const pipe = new ValidationPipe({ transform: true, whitelist: true });
    const actor = { id: 'seller', role: 'VENDEUR' };
    const { verificationDirecte, ...base } = dto;
    const product = { ...base, id: 'product', estActif: true, prixDetail: 1500 };
    const create = jest.fn().mockResolvedValue({ id: 'proposal' });
    const tx = {
      $queryRawUnsafe: jest.fn(),
      produit: { findUnique: jest.fn().mockResolvedValue(product) },
      catalogueEvenement: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn() },
      catalogueProposition: { create },
    };
    const service = new CatalogueRevisionsService({ $transaction: (fn) => fn(tx) } as any);
    const payload = (changements: object) => pipe.transform(
      { ...base, operationId: randomUUID(), action: 'PROPOSER', sujet: 'PRIX', changements },
      { type: 'body', metatype: CatalogueMutationDto },
    );
    await service.mutate('product', await payload({ prixDetail: 1400 }), actor);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ changements: { prixDetail: 1400 } }),
    }));
    await expect(service.mutate('product', await payload({ prixDetail: 1400, marque: null }), actor))
      .rejects.toThrow('Les champs proposés ne correspondent pas au sujet.');
    expect(create).toHaveBeenCalledTimes(1);
  });

  it.each(['VENDEUR', 'CAISSIER', 'MANAGER'])('enregistre uniquement la vérification existante pour %s', async (role) => {
    const product = { id: 'product', ...dto, estActif: true, categorieId: 'category', nomProduit: 'Article', prixDetail: 1500,
      imageUrl: 'https://example.test/product.jpg' };
    const update = jest.fn().mockResolvedValue(product);
    const create = jest.fn();
    const tx = {
      $queryRawUnsafe: jest.fn(),
      catalogueEvenement: { findUnique: jest.fn().mockResolvedValue(null), create },
      produit: { findUnique: jest.fn().mockResolvedValue(product), update },
      categorie: { findUnique: jest.fn().mockResolvedValue({ id: 'category' }) },
      catalogueProposition: { count: jest.fn().mockResolvedValue(0), updateMany: jest.fn() },
    };
    const actor = { id: 'employee', role };
    const service = new CatalogueRevisionsService({ $transaction: (fn) => fn(tx) } as any);
    await service.mutate('product', dto, actor);
    expect(update.mock.calls.map(([call]) => Object.keys(call.data).sort())).toEqual([
      ['version'],
      ['prixVerifieAt', 'prixVerifiePar', 'prixVerifieRevision'],
      ['classementVerifieAt', 'classementVerifiePar', 'classementVerifieRevision'],
      ['identificationVerifieAt', 'identificationVerifiePar', 'identificationVerifieRevision'],
      ['photoVerifieAt', 'photoVerifiePar', 'photoVerifieRevision'],
    ]);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ acteurId: 'employee', action: 'VALIDER_COMPLET' }) }));
    await expect(service.mutate('product', { ...dto, changements: { prixDetail: 7 } }, actor)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.mutate('product', { ...dto, action: 'ACCEPTER', verificationDirecte: false, propositionId: 'id' }, actor)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.mutate('product', { ...dto, action: 'ARCHIVER', verificationDirecte: false, sujet: 'ARCHIVAGE' }, actor)).rejects.toBeInstanceOf(ForbiddenException);
  });

});

describe('Correction directe des tarifs ordinaires par un vendeur', () => {
  const seller = { id: 'seller', role: 'VENDEUR' };
  const request = {
    operationId: 'seller-price',
    action: 'VALIDER',
    sujet: 'PRIX',
    prixRevision: 1,
    classementRevision: 1,
    commercialRevision: 1,
  };
  const product = {
    id: 'sku', prixRevision: 1, commercialRevision: 1,
    estActif: true, prixDetail: 1500, prixDemiGros: 1200, prixGros: 1000,
  };
  it('enregistre le nouveau détail via le circuit révisé et journalise le vendeur', async () => {
    const updated = { ...product, prixDetail: 1600, prixRevision: 2 };
    const update = jest.fn().mockResolvedValue(updated);
    const create = jest.fn();
    const tx = {
      $queryRawUnsafe: jest.fn(), catalogueEvenement: { findUnique: jest.fn().mockResolvedValue(null), create },
      catalogueProposition: { updateMany: jest.fn() },
      produit: { findUnique: jest.fn().mockResolvedValueOnce(product).mockResolvedValue(updated), update },
    };
    const service = new CatalogueRevisionsService({ $transaction: (fn) => fn(tx) } as any);
    await expect(service.mutate('sku', { ...request, changements: { prixDetail: 1600 } }, seller)).resolves.toMatchObject({ produit: updated });
    expect(update).toHaveBeenCalledWith({ where: { id: 'sku' }, data: { prixDetail: 1600, version: { increment: 1 } } });
    expect(update).toHaveBeenCalledWith({ where: { id: 'sku' }, data: {
      prixVerifieRevision: 2, prixVerifieAt: expect.any(Date), prixVerifiePar: 'seller',
    } });
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ acteurId: 'seller', action: 'VALIDER_PRIX' }) }));
  });
  it('ne confère ni acceptation, ni archivage, ni modification hors tarifs usuels', async () => {
    const tx = jest.fn();
    const service = new CatalogueRevisionsService({ $transaction: tx } as any);
    const valid = { ...request, changements: { prixDetail: 1600 } };
    for (const input of [
      { ...valid, changements: {} },
      { ...valid, propositionId: 'colleague' },
      { ...valid, action: 'ACCEPTER', propositionId: 'colleague' },
      { ...valid, sujet: 'COMPLET' },
      { ...valid, action: 'ARCHIVER', sujet: 'ARCHIVAGE' },
      { ...valid, changements: { prixPromo: 1300 } },
      { ...valid, changements: { prixDetail: 1600, quantiteGros: 12 } },
    ]) {
      await expect(service.mutate('sku', input, seller)).rejects.toBeInstanceOf(ForbiddenException);
    }
    for (const role of ['CAISSIER', 'MANAGER'])
      await expect(service.mutate('sku', valid, { id: role, role })).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx).not.toHaveBeenCalled();
  });
});

describe('Délégation individuelle de correction du caissier', () => {
  const actor = { id: 'cashier', role: 'CAISSIER', peutCorrigerCatalogueDirectement: true };
  const request = {
    operationId: 'cashier-price', action: 'VALIDER', sujet: 'PRIX',
    prixRevision: 1, classementRevision: 1, commercialRevision: 1,
    changements: { prixDetail: 1600 },
  };
  const product = { id: 'sku', prixRevision: 1, commercialRevision: 1, estActif: true, prixDetail: 1500 };
  it('enregistre une correction mais préserve les propositions en attente', async () => {
    const updated = { ...product, prixDetail: 1600, prixRevision: 2 };
    const update = jest.fn().mockResolvedValue(updated);
    const count = jest.fn().mockResolvedValueOnce(0).mockResolvedValueOnce(1);
    const tx = {
      $queryRawUnsafe: jest.fn(), catalogueEvenement: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn() },
      catalogueProposition: { count, updateMany: jest.fn() },
      produit: { findUnique: jest.fn().mockResolvedValueOnce(product).mockResolvedValueOnce(updated).mockResolvedValueOnce(updated).mockResolvedValue(product), update },
    };
    const service = new CatalogueRevisionsService({ $transaction: (fn) => fn(tx) } as any);
    await expect(service.mutate('sku', request, actor)).resolves.toMatchObject({ produit: updated });
    expect(update).toHaveBeenCalledWith({ where: { id: 'sku' }, data: { prixDetail: 1600, version: { increment: 1 } } });
    await expect(service.mutate('sku', request, actor)).rejects.toThrow('Une proposition est en attente');
    expect(count).toHaveBeenLastCalledWith({ where: { produitId: 'sku', statut: 'EN_ATTENTE', sujet: { in: ['PRIX', 'COMPLET'] } } });
    expect(update).toHaveBeenCalledTimes(2);
  });
  it('interdit décisions sur propositions, archivage et traitement en lot', async () => {
    const tx = jest.fn();
    const service = new CatalogueRevisionsService({ $transaction: tx } as any);
    for (const raw of [
      { ...request, propositionId: 'other' },
      { ...request, action: 'ACCEPTER', propositionId: 'other' },
      { ...request, action: 'REFUSER', propositionId: 'other' },
      { ...request, action: 'ARCHIVER', sujet: 'ARCHIVAGE' },
    ]) await expect(service.mutate('sku', raw, actor)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.mutate('sku', request, { ...actor, peutCorrigerCatalogueDirectement: false })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.batch({ items: [{ ...request, produitId: 'sku' }] }, actor)).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx).not.toHaveBeenCalled();
  });
});

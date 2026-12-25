import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PhotoSearchService } from './photo-search.service';

jest.mock('./public-catalogue', () => ({
  publicCatalogue: jest.fn(async (_db: any, params: any, _now: Date, ids: string[]) => ({
    data: ids.map((id) => ({
      id,
      nomProduit: `Produit ${id}`,
      prixDetail: 1500,
      quantiteStock: 4,
      quantiteDisponibleVente: 4,
      cmupActuel: 999,
      dernierCoutAchatFcfa: 800,
    })),
    meta: { total: ids.length, page: 1, limit: params.limit, lastPage: 1 },
  })),
}));

const sampleFile = (overrides: Partial<Express.Multer.File> = {}): Express.Multer.File => ({
  fieldname: 'file',
  originalname: 'test.jpg',
  encoding: '7bit',
  mimetype: 'image/jpeg',
  buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]),
  size: 8,
  stream: null as any,
  destination: '',
  filename: '',
  path: '',
  ...overrides,
});

describe('PhotoSearchService', () => {
  const createService = (
    queryRawImpl: jest.Mock,
    geminiImpl: jest.Mock,
  ) => {
    const db = { $queryRaw: queryRawImpl } as any;
    const gemini = { generateJsonFromImage: geminiImpl } as any;
    return {
      service: new PhotoSearchService(db, gemini),
      db,
      gemini,
    };
  };

  it('rejette un fichier manquant, vide ou au format non supporté', async () => {
    const { service } = createService(jest.fn(), jest.fn());
    await expect(service.searchByPhoto(undefined)).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      service.searchByPhoto(sampleFile({ buffer: Buffer.alloc(0) })),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.searchByPhoto(sampleFile({ mimetype: 'image/gif' })),
    ).rejects.toThrow(BadRequestException);
  });

  it('priorise un match exact sur markings et déduplique les résultats multi-passes', async () => {
    const queryRaw = jest.fn(async (sql: any) => {
      const text = JSON.stringify(sql);
      if (text.includes('tda7294')) {
        return [
          { id: 'prod-exact', stock: 5, exact: true },
          { id: 'prod-shared', stock: 2, exact: false },
        ];
      }
      if (text.includes('amplificateur')) {
        return [
          { id: 'prod-shared', stock: 2, exact: false },
          { id: 'prod-generic', stock: 8, exact: false },
        ];
      }
      return [];
    });
    const gemini = jest.fn().mockResolvedValue({
      label: 'Amplificateur audio TDA7294',
      labelEn: 'Audio amplifier TDA7294',
      categoryHint: 'Circuit intégré',
      brand: 'ST',
      markings: ['TDA7294'],
      searchTerms: ['amplificateur audio'],
      confidence: 'haute',
    });

    const { service } = createService(queryRaw, gemini);
    const result = await service.searchByPhoto(sampleFile(), { limit: 10 });

    expect(result.analysis.markings).toEqual(['TDA7294']);
    expect(result.data.map((p: any) => p.id)).toEqual([
      'prod-exact',
      'prod-shared',
      'prod-generic',
    ]);
    // Costs must never leak publicly
    expect(result.data[0].cmupActuel).toBeUndefined();
    expect(result.data[0].dernierCoutAchatFcfa).toBeUndefined();
  });

  it('retombe sur categoryHint lorsque les passes principales retournent peu de résultats', async () => {
    const queryRaw = jest.fn(async (sql: any) => {
      const text = JSON.stringify(sql);
      if (text.includes('multimetre')) {
        return [{ id: 'prod-fallback', stock: 3, exact: false }];
      }
      return [];
    });
    const gemini = jest.fn().mockResolvedValue({
      label: 'Appareil de mesure numérique',
      labelEn: 'Digital meter',
      categoryHint: 'Multimètre',
      brand: null,
      markings: ['UT33C+'],
      searchTerms: ['testeur inconnu'],
      confidence: 'moyenne',
    });

    const { service } = createService(queryRaw, gemini);
    const result = await service.searchByPhoto(sampleFile());

    expect(result.data.map((p: any) => p.id)).toEqual(['prod-fallback']);
  });

  it('met en cache l’analyse Gemini par SHA-256 tout en relisant la base fraîche', async () => {
    const queryRaw = jest
      .fn()
      .mockResolvedValue([{ id: 'prod-1', stock: 1, exact: true }]);
    const gemini = jest.fn().mockResolvedValue({
      label: 'Diode 1N4007',
      labelEn: 'Diode 1N4007',
      categoryHint: 'Diode',
      brand: null,
      markings: ['1N4007'],
      searchTerms: ['diode 1N4007'],
      confidence: 'haute',
    });

    const { service } = createService(queryRaw, gemini);
    await service.searchByPhoto(sampleFile());
    await service.searchByPhoto(sampleFile());

    expect(gemini).toHaveBeenCalledTimes(1);
    expect(queryRaw.mock.calls.length).toBeGreaterThanOrEqual(4);
  });

  it('propage ServiceUnavailableException si Gemini est indisponible', async () => {
    const gemini = jest
      .fn()
      .mockRejectedValue(
        new ServiceUnavailableException('Quota IA atteint.'),
      );
    const { service } = createService(jest.fn(), gemini);
    await expect(service.searchByPhoto(sampleFile())).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
});

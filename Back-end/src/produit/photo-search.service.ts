import {
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import sharp from 'sharp';
import { DatabaseService } from '../database/database.service';
import { GeminiClient } from '../equivalence/gemini.client';
import { webListingSql } from '../pricing/web-listing';
import { documentedSearchMatch } from './documented-search';
import { publicCatalogue } from './public-catalogue';
import { masquerCouts } from './public-product';
import {
  componentReferencePattern,
  normalizeSalesSearch,
  normalizedSearchSql,
  SearchColumn,
} from './search-normalization';

export interface PhotoSearchAnalysis {
  label: string;
  labelEn: string;
  categoryHint: string;
  brand: string | null;
  markings: string[];
  searchTerms: string[];
  confidence: 'haute' | 'moyenne' | 'faible';
}

interface RankedCandidate {
  id: string;
  score: number;
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);
const CACHE_MAX_ENTRIES = 100;
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_LIMIT = 24;
const DEFAULT_LIMIT = 12;

const STOP_WORDS = new Set([
  'les', 'des', 'une', 'pour', 'avec', 'sans', 'dans', 'sur', 'par', 'aux',
  'the', 'and', 'for', 'with', 'from', 'unit', 'pcs', 'piece', 'pieces',
  'set', 'kit', 'lot', 'noir', 'blanc', 'bleu', 'rouge', 'vert', 'jaune',
  'black', 'white', 'blue', 'red', 'green', 'yellow', 'petit', 'grand',
  'moyen', 'mini', 'new', 'type', 'size', 'modele', 'model',
]);

const PHOTO_ANALYSIS_SCHEMA = {
  type: 'OBJECT',
  properties: {
    label: { type: 'STRING' },
    labelEn: { type: 'STRING' },
    categoryHint: { type: 'STRING' },
    brand: { type: 'STRING', nullable: true },
    markings: { type: 'ARRAY', items: { type: 'STRING' } },
    searchTerms: { type: 'ARRAY', items: { type: 'STRING' } },
    confidence: { type: 'STRING', enum: ['haute', 'moyenne', 'faible'] },
  },
  required: [
    'label',
    'labelEn',
    'categoryHint',
    'markings',
    'searchTerms',
    'confidence',
  ],
};

const PHOTO_ANALYSIS_PROMPT = `Tu analyses la photo d'un client de la boutique NEWOTEG (électronique, composants électroniques, circuits intégrés, transistors, condensateurs, diodes, alimentations, chargeurs, câbles, adaptateurs, audio, outillage, multimètres, piles/batteries).
Identifie précisément l'article visible et lis TOUS les marquages/références imprimés sur le composant, le boîtier ou l'emballage (ex: TDA7294, IRF540, UT33C+, EP60552, 1N4007, 100uF 160V, HDMI, etc.).
Règles strictes:
- N'invente jamais de référence ni de marque illisible.
- label: désignation courte en français.
- labelEn: désignation courte en anglais.
- categoryHint: famille probable en français (ex: Circuit intégré, Transistor, Condensateur, Multimètre, Adaptateur, Pince, Tournevis, Pile, Câble).
- brand: marque clairement visible ou null.
- markings: tableau des codes/références/valeurs exacts lisibles (max 6).
- searchTerms: 2 à 5 requêtes courtes classées de la plus spécifique à la plus générale (max 5).
- confidence: haute (marquage/modèle nettement lisible), moyenne (type clair sans référence exacte), faible (photo floue/partielle).`;

const containsLike = (value: string) =>
  `%${value.replace(/[\\%_]/g, '\\$&')}%`;

function cleanStringList(values: unknown, maxItems: number): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const text = String(raw || '').trim().slice(0, 80);
    if (text.length < 2) continue;
    const key = normalizeSalesSearch(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

@Injectable()
export class PhotoSearchService {
  private readonly logger = new Logger(PhotoSearchService.name);
  private readonly analysisCache = new Map<
    string,
    { at: number; analysis: PhotoSearchAnalysis }
  >();

  constructor(
    private readonly db: DatabaseService,
    private readonly gemini: GeminiClient,
  ) {}

  async searchByPhoto(
    file: Express.Multer.File | undefined,
    options: { inStock?: boolean; limit?: number } = {},
  ) {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Aucune image valide n’a été fournie.');
    }
    const mime = String(file.mimetype || '').toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mime)) {
      throw new BadRequestException(
        'Formats acceptés : JPEG, PNG ou WebP uniquement.',
      );
    }

    const safeLimit = Number.isFinite(options.limit)
      ? Math.min(MAX_LIMIT, Math.max(1, Math.floor(options.limit!)))
      : DEFAULT_LIMIT;
    const inStock = Boolean(options.inStock);
    const now = new Date();

    const normalized = await this.normalizeImage(file.buffer, mime);
    const hash = createHash('sha256').update(normalized.buffer).digest('hex');
    const analysis = await this.analyzeImageCached(hash, normalized);

    const rankedIds = await this.rankMatchingProductIds(analysis, safeLimit);
    const result = rankedIds.length
      ? await publicCatalogue(
          this.db,
          { page: 1, limit: safeLimit, inStock },
          now,
          rankedIds,
        )
      : { data: [], meta: { total: 0, page: 1, limit: safeLimit, lastPage: 0 } };

    const publicData = (result.data || []).map((p: any) =>
      masquerCouts(p, now, true),
    );

    return {
      analysis,
      data: publicData,
      meta: {
        total: publicData.length,
        limit: safeLimit,
      },
    };
  }

  private async normalizeImage(
    buffer: Buffer,
    fallbackMime: string,
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    try {
      const output = await sharp(buffer, {
        limitInputPixels: 24_000_000,
        failOn: 'none',
      })
        .rotate()
        .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 82 })
        .toBuffer();
      return { buffer: output, mimeType: 'image/jpeg' };
    } catch (err: any) {
      this.logger.warn(
        `Normalisation image ignorée (fallback brut): ${err?.message || err}`,
      );
      return {
        buffer,
        mimeType: fallbackMime === 'image/jpg' ? 'image/jpeg' : fallbackMime,
      };
    }
  }

  private async analyzeImageCached(
    hash: string,
    image: { buffer: Buffer; mimeType: string },
  ): Promise<PhotoSearchAnalysis> {
    const cached = this.analysisCache.get(hash);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      // Refresh LRU insertion order
      this.analysisCache.delete(hash);
      this.analysisCache.set(hash, cached);
      return cached.analysis;
    }
    if (cached) {
      this.analysisCache.delete(hash);
    }

    const raw = await this.gemini.generateJsonFromImage(
      PHOTO_ANALYSIS_PROMPT,
      {
        mimeType: image.mimeType,
        dataBase64: image.buffer.toString('base64'),
      },
      PHOTO_ANALYSIS_SCHEMA,
      25000,
    );

    const analysis = this.sanitizeAnalysis(raw);

    if (this.analysisCache.size >= CACHE_MAX_ENTRIES) {
      const oldestKey = this.analysisCache.keys().next().value;
      if (oldestKey) this.analysisCache.delete(oldestKey);
    }
    this.analysisCache.set(hash, { at: Date.now(), analysis });

    return analysis;
  }

  private sanitizeAnalysis(raw: any): PhotoSearchAnalysis {
    const label = String(raw?.label || '').trim().slice(0, 120);
    const labelEn = String(raw?.labelEn || label).trim().slice(0, 120);
    const categoryHint = String(raw?.categoryHint || '').trim().slice(0, 80);
    const brandRaw = raw?.brand == null ? '' : String(raw.brand).trim();
    const brand = brandRaw ? brandRaw.slice(0, 60) : null;
    const markings = cleanStringList(raw?.markings, 6);
    const searchTerms = cleanStringList(raw?.searchTerms, 5);
    const confidence =
      raw?.confidence === 'haute' ||
      raw?.confidence === 'moyenne' ||
      raw?.confidence === 'faible'
        ? raw.confidence
        : 'faible';

    return {
      label: label || markings[0] || searchTerms[0] || 'Article électronique',
      labelEn: labelEn || markings[0] || searchTerms[0] || 'Electronic item',
      categoryHint,
      brand,
      markings,
      searchTerms,
      confidence,
    };
  }

  private async rankMatchingProductIds(
    analysis: PhotoSearchAnalysis,
    limit: number,
  ): Promise<string[]> {
    const scores = new Map<string, number>();
    const perPassLimit = Math.max(limit * 2, 24);
    const record = (rows: Array<{ id: string; stock?: number; exact?: boolean }>, baseScore: number) => {
      for (const row of rows) {
        if (!row?.id) continue;
        const score =
          baseScore +
          (row.exact ? 40 : 0) +
          (Number(row.stock || 0) > 0 ? 10 : 0);
        const prev = scores.get(row.id) ?? 0;
        if (score > prev) scores.set(row.id, score);
      }
    };

    // Pass 1: exact markings / references (highest precision)
    for (let i = 0; i < analysis.markings.length; i++) {
      const term = analysis.markings[i];
      const rows = await this.findCandidatesForTerm(term, perPassLimit, true);
      record(rows, 1000 - i * 20);
    }

    // Pass 2: ranked searchTerms + brand/category combo
    const termQueries = [...analysis.searchTerms];
    if (analysis.brand && analysis.categoryHint) {
      termQueries.push(`${analysis.brand} ${analysis.categoryHint}`);
    }
    for (let i = 0; i < termQueries.length; i++) {
      const rows = await this.findCandidatesForTerm(
        termQueries[i],
        perPassLimit,
        false,
      );
      record(rows, 600 - i * 20);
    }

    // Pass 3: fallback keywords if fewer than 6 unique matches so far
    if (scores.size < 6) {
      const fallbackSources = [
        analysis.categoryHint,
        analysis.brand || '',
        ...analysis.searchTerms,
        analysis.label,
      ].filter(Boolean);
      const keywords: string[] = [];
      const seenKw = new Set<string>();
      for (const source of fallbackSources) {
        const normalized = normalizeSalesSearch(source);
        for (const token of normalized.split(' ')) {
          if (token.length < 3 || STOP_WORDS.has(token) || seenKw.has(token)) {
            continue;
          }
          seenKw.add(token);
          keywords.push(token);
          if (keywords.length >= 6) break;
        }
        if (keywords.length >= 6) break;
      }

      for (let i = 0; i < keywords.length; i++) {
        const rows = await this.findCandidatesForTerm(
          keywords[i],
          perPassLimit,
          false,
        );
        record(rows, 250 - i * 10);
      }
    }

    const ranked: RankedCandidate[] = Array.from(scores.entries())
      .map(([id, score]) => ({ id, score }))
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
      .slice(0, limit);

    return ranked.map((entry) => entry.id);
  }

  private async findCandidatesForTerm(
    rawTerm: string,
    limit: number,
    exactPriority: boolean,
  ): Promise<Array<{ id: string; stock: number; exact: boolean }>> {
    const normalized = normalizeSalesSearch(rawTerm);
    if (normalized.length < 2) return [];

    const pattern = containsLike(normalized);
    const refPattern = componentReferencePattern(rawTerm.trim());
    const refMatch = refPattern
      ? Prisma.sql`(btrim(p.nom_produit) ~* ${refPattern} OR btrim(p.code) ~* ${refPattern})`
      : Prisma.sql`FALSE`;
    const fields: SearchColumn[] = [
      'p.nom_produit',
      'p.designation_en',
      'p.marque',
      'p.code_famille',
      'p.code',
      'p.description',
      'c.nom',
    ];
    const likeMatch = Prisma.join(
      fields.map(
        (field) =>
          Prisma.sql`${Prisma.raw(normalizedSearchSql(field))} LIKE ${pattern}`,
      ),
      ' OR ',
    );
    const docMatch = documentedSearchMatch(normalized, undefined, refPattern);

    const exactExpr = Prisma.sql`(
      ${Prisma.raw(normalizedSearchSql('p.code'))} = ${normalized}
      OR ${Prisma.raw(normalizedSearchSql('p.nom_produit'))} = ${normalized}
      OR ${refMatch}
      OR ${documentedSearchMatch(normalized, 'REFERENCE_FABRICANT', refPattern)}
    )`;

    const whereMatch = exactPriority
      ? Prisma.sql`(${exactExpr} OR ${likeMatch} OR ${docMatch})`
      : Prisma.sql`(${likeMatch} OR ${refMatch} OR ${docMatch})`;

    const rows = await this.db.$queryRaw<
      Array<{ id: string; stock: number; exact: boolean }>
    >(Prisma.sql`
      SELECT
        p.id,
        p.quantite_stock::integer AS stock,
        ${exactExpr} AS exact
      FROM produit p
      JOIN categorie c ON c.id = p.id_categorie
      WHERE ${webListingSql}
        AND ${whereMatch}
      ORDER BY
        exact DESC,
        (p.quantite_stock > 0) DESC,
        p.date_ajout DESC,
        p.id ASC
      LIMIT ${limit}
    `);

    return rows || [];
  }
}

export const PHOTO_SEARCH_MAX_RAW_BYTES = 12 * 1024 * 1024;
export const PHOTO_SEARCH_MAX_UPLOAD_DIMENSION = 1024;
export const PHOTO_SEARCH_SKIP_COMPRESSION_BYTES = 350 * 1024;
export const PHOTO_SEARCH_SESSION_KEY = 'newoteg_photo_search_v1';
export const PHOTO_SEARCH_ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

const CONFIDENCE_LABELS = {
  haute: { fr: 'Correspondance précise', en: 'High confidence' },
  moyenne: { fr: 'Correspondance probable', en: 'Medium confidence' },
  faible: { fr: 'Correspondance approximative', en: 'Low confidence' },
};

export function confidenceLabel(confidence, lang = 'fr') {
  const entry = CONFIDENCE_LABELS[confidence] || CONFIDENCE_LABELS.faible;
  return lang === 'en' ? entry.en : entry.fr;
}

export function validatePhotoFile(file) {
  if (!file) {
    return { ok: false, errorFr: 'Veuillez sélectionner une image.', errorEn: 'Please select an image.' };
  }
  const type = String(file.type || '').toLowerCase();
  if (!PHOTO_SEARCH_ALLOWED_TYPES.includes(type)) {
    return {
      ok: false,
      errorFr: 'Formats acceptés : JPEG, PNG ou WebP uniquement.',
      errorEn: 'Accepted formats: JPEG, PNG, or WebP only.',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      errorFr: 'Le fichier image semble vide.',
      errorEn: 'The image file appears to be empty.',
    };
  }
  if (file.size > PHOTO_SEARCH_MAX_RAW_BYTES) {
    return {
      ok: false,
      errorFr: 'Image trop volumineuse (12 Mo maximum).',
      errorEn: 'Image is too large (12 MB max).',
    };
  }
  return { ok: true };
}

export async function preparePhotoForSearch(file) {
  if (
    !file ||
    typeof document === 'undefined' ||
    typeof createImageBitmap !== 'function' ||
    (file.size <= PHOTO_SEARCH_SKIP_COMPRESSION_BYTES && file.type === 'image/jpeg')
  ) {
    return file;
  }

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const maxSide = Math.max(bitmap.width, bitmap.height);
    const scale = maxSide > PHOTO_SEARCH_MAX_UPLOAD_DIMENSION
      ? PHOTO_SEARCH_MAX_UPLOAD_DIMENSION / maxSide
      : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.82),
    );
    if (!blob || blob.size === 0 || (blob.size >= file.size && file.type === 'image/jpeg')) {
      return file;
    }
    const baseName = String(file.name || 'photo').replace(/\.[^.]+$/, '') || 'photo';
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  } finally {
    if (bitmap && typeof bitmap.close === 'function') bitmap.close();
  }
}

export async function createThumbnailDataUrl(file, maxDimension = 180) {
  if (
    !file ||
    typeof document === 'undefined' ||
    typeof createImageBitmap !== 'function'
  ) {
    return '';
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const maxSide = Math.max(bitmap.width, bitmap.height);
    const scale = maxSide > maxDimension ? maxDimension / maxSide : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(bitmap, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.72);
  } catch {
    return '';
  } finally {
    if (bitmap && typeof bitmap.close === 'function') bitmap.close();
  }
}

export function buildPhotoRefinementChips(analysis, maxChips = 5) {
  if (!analysis || typeof analysis !== 'object') return [];
  const seen = new Set();
  const chips = [];
  const candidates = [
    ...(Array.isArray(analysis.markings) ? analysis.markings : []),
    ...(Array.isArray(analysis.searchTerms) ? analysis.searchTerms : []),
    analysis.label,
  ];
  for (const raw of candidates) {
    const value = String(raw || '').trim();
    if (value.length < 2) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    chips.push(value);
    if (chips.length >= maxChips) break;
  }
  return chips;
}

export async function searchProductsByPhoto(
  file,
  { client, adapt = (x) => x, signal, inStock = false, limit = 12 } = {},
) {
  if (!client || typeof client.post !== 'function') {
    throw new Error('HTTP client is required for photo search.');
  }
  const formData = new FormData();
  formData.append('file', file);
  const params = new URLSearchParams();
  if (inStock) params.set('inStock', 'true');
  if (Number.isFinite(limit) && limit > 0) params.set('limit', String(Math.floor(limit)));
  const qs = params.toString();
  const { data } = await client.post(
    `/produits/search-by-photo${qs ? `?${qs}` : ''}`,
    formData,
    { signal, timeout: 30000 },
  );
  const rows = Array.isArray(data?.data) ? data.data : [];
  return {
    analysis: data?.analysis || null,
    products: rows.map(adapt),
    total: Number(data?.meta?.total ?? rows.length),
  };
}

export function savePhotoSearchSession(session, storage = globalThis.window?.sessionStorage) {
  if (!storage || !session || typeof session !== 'object') return false;
  try {
    const payload = {
      analysis: session.analysis || null,
      products: Array.isArray(session.products) ? session.products.slice(0, 24) : [],
      thumbnail: typeof session.thumbnail === 'string' ? session.thumbnail : '',
      createdAt: Date.now(),
    };
    storage.setItem(PHOTO_SEARCH_SESSION_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadPhotoSearchSession(storage = globalThis.window?.sessionStorage) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(PHOTO_SEARCH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.products)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPhotoSearchSession(storage = globalThis.window?.sessionStorage) {
  if (!storage) return;
  try {
    storage.removeItem(PHOTO_SEARCH_SESSION_KEY);
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

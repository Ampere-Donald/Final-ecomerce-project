import { productImageUrl } from '../utils/productImageUrl.js';
import { readProductContent } from './productContent.js';
import { SITE_ORIGIN } from './routeMetadata.js';

export function productPreviewImage(value) {
  const href = productImageUrl(typeof value === 'string' ? value.trim() : value, SITE_ORIGIN);
  if (!href) return null;
  try {
    const url = new URL(href);
    return url.protocol === 'https:' && !url.username && !url.password && !url.search
      ? url.href
      : null;
  } catch {
    return null;
  }
}

export function productPreviewDescription(documentation, description, name, lang = 'fr') {
  const summary = readProductContent(documentation, lang)?.summary || description;
  if (typeof summary === 'string' && summary.trim())
    return summary.replace(/\s+/g, ' ').trim().slice(0, 200);
  return name.slice(0, 120) + (lang === 'en'
    ? ' — X-Electronic, the NEWOTEG electronics shop.'
    : ' — X-Electronic, la boutique électronique de NEWOTEG.');
}

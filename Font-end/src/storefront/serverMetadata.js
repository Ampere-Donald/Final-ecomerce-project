import { pageMetadata, SITE_ORIGIN } from './routeMetadata.js';
import { seoFamily } from './seoFamilies.js';
import { seoBrand } from './seoBrands.js';

const publicPages = new Set(['/', '/catalogue', '/comparer', '/projets', '/offres',
  '/arrivages', '/equivalences', '/guides', '/faq', '/livraison', '/about',
  '/contact', '/terms', '/privacy', '/devis']);
const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

export function staticPublicMetadata(url) {
  let path = url.pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (path === '/index.html') path = '/';
  // No session, language cookie, private document or unverified dynamic record.
  return publicPages.has(path) || seoFamily(path) || seoBrand(path) ? pageMetadata(path, url.search, 'fr') : null;
}

export function renderFallbackMetadata(html, meta) {
  if (!meta || !html.includes('</head>')) return html;
  // Only replace tags owned by our built index.html, never arbitrary page content.
  const clean = html
    .replace(/<title\b[^>]*\bdata-newoteg-fallback[^>]*>[\s\S]*?<\/title>/gi, '')
    .replace(/<script\b[^>]*\bdata-newoteg-fallback[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<(?:meta|link)\b[^>]*\bdata-newoteg-fallback[^>]*>/gi, '');
  const tag = (attribute, key, value) => `<meta data-newoteg-fallback ${attribute}="${key}" content="${escape(value)}" />`;
  const image = meta.image || `${SITE_ORIGIN}/logo.png`;
  const tags = [
    `<title data-newoteg-fallback>${escape(meta.title)}</title>`,
    tag('name', 'description', meta.description), tag('name', 'robots', meta.robots),
    tag('property', 'og:type', meta.type || 'website'), tag('property', 'og:site_name', 'X-Electronic / NEWOTEG'),
    tag('property', 'og:locale', 'fr_CM'), tag('property', 'og:title', meta.title),
    tag('property', 'og:description', meta.description), tag('property', 'og:image', image),
    tag('name', 'twitter:card', 'summary'), tag('name', 'twitter:title', meta.title),
    tag('name', 'twitter:description', meta.description),
    ...(meta.image ? [tag('name', 'twitter:image', image)] : []),
  ];
  if (meta.canonical) tags.push(
    `<link data-newoteg-fallback rel="canonical" href="${escape(meta.canonical)}" />`,
    tag('property', 'og:url', meta.canonical),
  );
  if (Array.isArray(meta.breadcrumb) && meta.breadcrumb.length > 0) {
    const schema = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: meta.breadcrumb.map((entry, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: entry.name,
        item: entry.item,
      })),
    };
    tags.push(`<script type="application/ld+json" data-newoteg-fallback data-newoteg-breadcrumb>${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>`);
  }
  return clean.replace('</head>', () => tags.join('\n') + '\n</head>');
}

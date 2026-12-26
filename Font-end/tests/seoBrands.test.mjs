import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.js';
import { seoBrands, seoBrand, brandPath, brandParameters, brandMatchesProduct } from '../src/storefront/seoBrands.js';
import { pageMetadata } from '../src/storefront/routeMetadata.js';
import { staticPublicMetadata, renderFallbackMetadata } from '../src/storefront/serverMetadata.js';
import { isApplicationDocument } from '../src/storefront/documentRoutes.js';
import { catalogueQuery, canRenderCatalogue } from '../src/storefront/catalogueQuery.js';
import { renderSitemapResponse } from '../src/storefront/publicSitemap.js';

test('brand pages expose unique indexable routes, metadata and BreadcrumbList JSON-LD', () => {
  assert.equal(seoBrands.length, 14);
  assert.equal(new Set(seoBrands.map(brandPath)).size, seoBrands.length);
  for (const slug of ['philips', 'sony', 'panasonic', 'samsung', 'epica', 'sharp', 'stargold', 'toshiba', 'uni-t', 'hiwatt']) {
    assert.ok(seoBrand('/marques/' + slug), slug);
  }
  for (const brand of seoBrands) {
    const path = brandPath(brand);
    assert.equal(seoBrand(path.toUpperCase() + '/'), brand);
    assert.equal(isApplicationDocument(path), true);
    assert.equal(canRenderCatalogue(new URL('https://newoteg.com' + path)), true);
    const query = catalogueQuery(brandParameters(new URLSearchParams('page=2'), brand), path);
    assert.equal(query.query, brand.query);
    assert.equal(query.page, 2);
    const meta = pageMetadata(path);
    assert.equal(meta.robots, 'index, follow');
    assert.equal(meta.canonical, 'https://newoteg.com' + path);
    assert.ok(meta.title.includes('Douala, Cameroun'));
    assert.equal(pageMetadata(path, '?page=2').canonical, 'https://newoteg.com' + path + '?page=2');
    assert.equal(staticPublicMetadata(new URL('https://newoteg.com' + path)).title, meta.title);
    const html = renderFallbackMetadata('<head></head>', meta);
    assert.ok(html.includes('data-newoteg-breadcrumb'));
    assert.ok(html.includes('"@type":"BreadcrumbList"'));
    assert.ok(html.includes(brand.name));
    const repeated = renderFallbackMetadata(html, meta);
    assert.equal((repeated.match(/data-newoteg-breadcrumb/g) || []).length, 1);
  }
  assert.equal(seoBrand('/marques/not-a-brand'), null);
  assert.equal(isApplicationDocument('/marques/not-a-brand'), false);
});

test('brand refinements stay non-indexable and unknown brand slugs return 404', async () => {
  const brand = seoBrand('/marques/epica');
  for (const q of ['?search=other', '?sort=price-asc', '?instock=true', '?category=abc', '?page=0', '?page=-1', '?page=1.5', '?page=2&page=3']) {
    assert.equal(pageMetadata(brandPath(brand), q).robots, 'noindex, follow', q);
  }
  const env = { ASSETS: { fetch: async () => new Response('<html><head></head><body><div id="root"></div></body></html>', { headers: { 'content-type': 'text/html' } }) } };
  const okRes = await worker.fetch(new Request('https://newoteg.com/marques/uni-t'), env);
  assert.equal(okRes.status, 200);
  const okHtml = await okRes.text();
  assert.ok(okHtml.includes('UNI-T'));
  assert.ok(okHtml.includes('data-newoteg-breadcrumb'));
  const missRes = await worker.fetch(new Request('https://newoteg.com/marques/not-a-brand'), env);
  assert.equal(missRes.status, 404);
});

test('brandMatchesProduct handles hyphen/case normalization and sitemap includes matched brands', () => {
  const hiwatt = seoBrand('/marques/hiwatt');
  const unit = seoBrand('/marques/uni-t');
  assert.equal(brandMatchesProduct(hiwatt, { marque: 'Hi-Watt', nomProduit: 'Pile 9V' }), true);
  assert.equal(brandMatchesProduct(unit, { marque: '', nomProduit: 'MULTIMETRE UNIT 33C+' }), true);
  assert.equal(brandMatchesProduct(unit, { marque: 'Epica', nomProduit: 'Tournevis' }), false);

  const id = '13d2ff99-cd90-430d-b713-be98828f51cd';
  const xml = renderSitemapResponse([{ id, nomProduit: 'Pile 9V HIWATT BLEUE', marque: 'Hiwatt', categorieId: null, sousCategorieId: null }]);
  assert.ok(xml.includes('https://newoteg.com/marques/hiwatt'));
  assert.ok(!xml.includes('https://newoteg.com/marques/epica'));
});

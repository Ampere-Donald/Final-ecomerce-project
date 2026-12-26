import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.js';
import { seoGuides, seoGuide, guidePath, guideMetadata } from '../src/storefront/seoGuides.js';
import { pageMetadata } from '../src/storefront/routeMetadata.js';
import { staticPublicMetadata, renderFallbackMetadata } from '../src/storefront/serverMetadata.js';
import { isApplicationDocument } from '../src/storefront/documentRoutes.js';
import { publicStaticPaths, renderSitemapResponse } from '../src/storefront/publicSitemap.js';

test('guide hub and articles expose unique indexable routes, Article + BreadcrumbList JSON-LD and valid internal links', () => {
  assert.equal(seoGuides.length, 6);
  assert.equal(new Set(seoGuides.map(guidePath)).size, seoGuides.length);

  const hubMeta = pageMetadata('/guides');
  assert.equal(hubMeta.robots, 'index, follow');
  assert.equal(hubMeta.canonical, 'https://newoteg.com/guides');
  assert.ok(hubMeta.title.includes('Douala, Cameroun'));
  assert.ok(publicStaticPaths.includes('/guides'));

  for (const guide of seoGuides) {
    const path = guidePath(guide);
    assert.equal(seoGuide(path.toUpperCase() + '/'), guide);
    assert.equal(isApplicationDocument(path), true);
    assert.ok(publicStaticPaths.includes(path), `Missing from sitemap static paths: ${path}`);

    for (const rel of guide.relatedLinks) {
      assert.equal(isApplicationDocument(rel.to), true, `Broken relatedLink in ${guide.slug}: ${rel.to}`);
    }

    const meta = pageMetadata(path);
    assert.equal(meta.robots, 'index, follow');
    assert.equal(meta.canonical, 'https://newoteg.com' + path);
    assert.equal(meta.type, 'article');
    assert.equal(meta.title, guideMetadata(guide, 'fr').title);
    assert.equal(staticPublicMetadata(new URL('https://newoteg.com' + path)).title, meta.title);

    const html = renderFallbackMetadata('<head></head>', meta);
    assert.ok(html.includes('data-newoteg-breadcrumb'));
    assert.ok(html.includes('"@type":"BreadcrumbList"'));
    assert.ok(html.includes('data-newoteg-article'));
    assert.ok(html.includes('"@type":"Article"'));

    const repeated = renderFallbackMetadata(html, meta);
    assert.equal((repeated.match(/data-newoteg-breadcrumb/g) || []).length, 1);
    assert.equal((repeated.match(/data-newoteg-article/g) || []).length, 1);
  }

  assert.equal(seoGuide('/guides/not-a-guide'), null);
  assert.equal(isApplicationDocument('/guides/not-a-guide'), false);
});

test('worker serves /guides and guide articles with SSR JSON-LD and returns 404 for unknown slugs', async () => {
  const env = {
    ASSETS: {
      fetch: async () =>
        new Response('<html><head></head><body><div id="root"></div></body></html>', {
          headers: { 'content-type': 'text/html' },
        }),
    },
  };

  const hubRes = await worker.fetch(new Request('https://newoteg.com/guides'), env);
  assert.equal(hubRes.status, 200);
  const hubHtml = await hubRes.text();
  assert.ok(hubHtml.includes('Guides pratiques'));

  const articleRes = await worker.fetch(
    new Request('https://newoteg.com/guides/quel-multimetre-choisir-cameroun'),
    env,
  );
  assert.equal(articleRes.status, 200);
  const articleHtml = await articleRes.text();
  assert.ok(articleHtml.includes('data-newoteg-breadcrumb'));
  assert.ok(articleHtml.includes('data-newoteg-article'));
  assert.ok(articleHtml.includes('Quel multimètre choisir au Cameroun'));

  const missRes = await worker.fetch(new Request('https://newoteg.com/guides/not-a-guide'), env);
  assert.equal(missRes.status, 404);
});

test('sitemap includes /guides and all 6 guide article URLs', () => {
  const xml = renderSitemapResponse([
    {
      id: '13d2ff99-cd90-430d-b713-be98828f51cd',
      nomProduit: 'Pile 9V HIWATT',
      marque: 'Hiwatt',
      categorieId: null,
      sousCategorieId: null,
    },
  ]);
  assert.ok(xml.includes('https://newoteg.com/guides</loc>'));
  for (const guide of seoGuides) {
    assert.ok(xml.includes(`https://newoteg.com${guidePath(guide)}</loc>`));
  }
});

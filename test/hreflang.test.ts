import test from 'node:test';
import assert from 'node:assert/strict';
import { checkHreflangCode, generateHreflang, validateHreflangRows, parseHreflangTags, checkHreflangHtml, renderHreflangSitemap } from '../src/lib/hreflang.ts';

const rows = [
  { lang: 'en', url: 'https://example.com/' },
  { lang: 'es', url: 'https://example.com/es/' },
  { lang: 'ja', url: 'https://example.com/ja/' },
];

test('hreflang: generates link tags with auto x-default pointing at the first row', () => {
  const r = generateHreflang(rows);
  assert.equal(r.ok, true);
  assert.equal(r.tags[0], '<link rel="alternate" hreflang="en" href="https://example.com/" />');
  assert.equal(r.tags[3], '<link rel="alternate" hreflang="x-default" href="https://example.com/" />');
  assert.equal(r.tags.length, 4);
  assert.match(r.html, /hreflang="ja" href="https:\/\/example\.com\/ja\/"/);
});

test('hreflang: defaultRow none or specific row index', () => {
  const none = generateHreflang(rows, { defaultRow: 'none' });
  assert.equal(none.tags.length, 3);
  assert.ok(none.warnings.some((w) => /No x-default/.test(w)));

  const idx = generateHreflang(rows, { defaultRow: 1 });
  assert.equal(idx.tags[3], '<link rel="alternate" hreflang="x-default" href="https://example.com/es/" />');
});

test('hreflang: does not duplicate an explicit x-default row', () => {
  const r = generateHreflang([...rows, { lang: 'x-default', url: 'https://example.com/en/' }]);
  assert.equal(r.ok, true);
  assert.equal(r.tags.filter((t) => t.includes('x-default')).length, 1);
});

test('hreflang: code validation accepts canonical and normalizes casing', () => {
  assert.equal(checkHreflangCode('en').valid, true);
  assert.equal(checkHreflangCode('en-US').valid, true);
  assert.equal(checkHreflangCode('es-419').valid, true);
  assert.equal(checkHreflangCode('zh-Hans').valid, true);
  assert.equal(checkHreflangCode('x-default').valid, true);
  const loose = checkHreflangCode('EN-us');
  assert.equal(loose.valid, true);
  assert.equal(loose.canonical, 'en-US');
  assert.ok(loose.message && loose.message.includes('en-US'));
  assert.equal(checkHreflangCode('english').valid, false);
  assert.equal(checkHreflangCode('e').valid, false);
  assert.equal(checkHreflangCode('').valid, false);
});

test('hreflang: catches duplicate language, relative URL, invalid URL and http warning', () => {
  const r = validateHreflangRows([
    { lang: 'en', url: 'https://example.com/' },
    { lang: 'en', url: 'https://example.com/en/' },
    { lang: 'fr', url: '/fr/' },
    { lang: 'de', url: 'http://example.com/de/' },
    { lang: 'bad code', url: 'https://example.com/x/' },
  ], { defaultRow: 'none' });
  assert.ok(r.errors.some((e) => /duplicate language “en”/.test(e)));
  assert.ok(r.errors.some((e) => /must be absolute/.test(e)));
  assert.ok(r.errors.some((e) => /not a valid hreflang code/.test(e)));
  assert.ok(r.warnings.some((w) => /http:\/\//.test(w)));
});

test('hreflang: self-reference warning when pageUrl is not among the rows', () => {
  const r = validateHreflangRows(rows, { pageUrl: 'https://example.com/fr/' });
  assert.ok(r.warnings.some((w) => /self-referencing/.test(w)));
  const ok = validateHreflangRows(rows, { pageUrl: 'https://example.com/ja/' });
  assert.ok(!ok.warnings.some((w) => /self-referencing/.test(w)));
});

test('hreflang: sitemap XML lists every page with all alternates', () => {
  const r = generateHreflang(rows);
  assert.equal(r.sitemapPages, 3);
  assert.match(r.sitemapXml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/);
  assert.match(r.sitemapXml, /xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/);
  assert.equal((r.sitemapXml.match(/<url>/g) || []).length, 3);
  assert.equal((r.sitemapXml.match(/<xhtml:link /g) || []).length, 12);
  assert.match(r.sitemapXml, /<loc>https:\/\/example\.com\/es\/<\/loc>/);
  assert.match(r.sitemapXml, /hreflang="x-default"/);
});

test('hreflang: parseHreflangTags handles attribute order, single quotes and multiline HTML', () => {
  const html = `
    <link href='https://example.com/' rel='alternate' hreflang='en' />
    <link rel="canonical" href="https://example.com/" />
    <LINK REL="alternate" HREFLANG="fr" HREF="https://example.com/fr/">
  `;
  const parsed = parseHreflangTags(html);
  assert.deepEqual(parsed, [
    { lang: 'en', url: 'https://example.com/' },
    { lang: 'fr', url: 'https://example.com/fr/' },
  ]);
});

test('hreflang: checkHreflangHtml reports empty and duplicate results', () => {
  const none = checkHreflangHtml('<html><head></head></html>');
  assert.equal(none.found, 0);
  assert.ok(none.errors.length === 1);

  const dup = checkHreflangHtml('<link rel="alternate" hreflang="en" href="https://a.com/"><link rel="alternate" hreflang="en" href="https://a.com/en/">');
  assert.equal(dup.found, 2);
  assert.ok(dup.errors.some((e) => /duplicate language/.test(e)));

  const valid = checkHreflangHtml('<link rel="alternate" hreflang="en" href="https://a.com/"><link rel="alternate" hreflang="ja" href="https://a.com/ja/"><link rel="alternate" hreflang="x-default" href="https://a.com/">', 'https://a.com/');
  assert.equal(valid.errors.length, 0);
  assert.equal(valid.warnings.length, 0);
});

test('hreflang: renderHreflangSitemap escapes ampersands in URLs', () => {
  const sm = renderHreflangSitemap([{ lang: 'en', url: 'https://example.com/?a=1&b=2' }, { lang: 'x-default', url: 'https://example.com/?a=1&b=2' }]);
  assert.match(sm.xml, /href="https:\/\/example\.com\/\?a=1&amp;b=2"/);
  assert.equal(sm.pages, 1);
});
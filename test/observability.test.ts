import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { onRequestGet as healthGet } from '../functions/api/health.js';
import { checkSite, parseSitemapLocs, isToolPath, toolSlugFromPath } from '../scripts/live-check.mjs';

const root = path.resolve(import.meta.dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

test('health endpoint: returns ok JSON with build info and no-store cache', async () => {
  const res = await healthGet({ env: { CF_PAGES_COMMIT_SHA: 'abc123', CF_PAGES_BRANCH: 'master' } });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /application\/json/);
  assert.match(res.headers.get('cache-control') || '', /no-store/);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, 'codetiny');
  assert.equal(body.commit, 'abc123');
  assert.equal(body.branch, 'master');
  assert.ok(!Number.isNaN(Date.parse(body.time)));
});

test('health endpoint: works without env bindings', async () => {
  const res = await healthGet({});
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.commit, '');
});

test('analytics hooks: BaseLayout reports errors, copy actions, failed API calls and slow pages', () => {
  const src = read('src/layouts/BaseLayout.astro');
  for (const ev of [
    'tool_view', 'tool_start', 'tool_click', 'tool_copy', 'tool_download', 'file_upload', 'link_click', 'search', 'faq_open',
    'js_error', 'asset_error', 'api_error', 'page_slow',
  ]) {
    assert.ok(src.includes(`'${ev}'`), `missing analytics event ${ev}`);
  }
  // v54: content_group 经 __AV_GA_GROUP__ 交给 /cookie-consent.js，在 analytics 同意后 config 时带上
  assert.ok(src.includes("window.__AV_GA_GROUP__ = pageType"), 'page_view should carry content_group');
  assert.ok(read('public/cookie-consent.js').includes('content_group: group'), 'consent script should pass content_group to gtag config');
  assert.ok(src.includes("pageType = 'home'") && src.includes("pageType = 'category'") && src.includes("pageType = 'tool'") && src.includes("let pageType = 'page'"), 'every page should be classified home/category/tool/page');
  assert.ok(src.includes('HTMLAnchorElement'), 'programmatic a.click() downloads should be tracked');
  assert.ok(src.includes('unhandledrejection'), 'should capture unhandled promise rejections');
  assert.ok(src.includes('window.__ctTrack'), 'should expose __ctTrack for the fetch wrapper');
  assert.ok(src.includes("url.indexOf('/api/') !== -1"), 'fetch wrapper should watch /api/ calls');
});

test('uptime: workflow runs the live check on a schedule and can be triggered manually', () => {
  const wf = read('.github/workflows/uptime.yml');
  assert.match(wf, /cron:\s*'[^']+'/);
  assert.match(wf, /workflow_dispatch:/);
  assert.match(wf, /node scripts\/live-check\.mjs https:\/\/codetiny\.org/);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['check:live'], 'node scripts/live-check.mjs');
});

test('live-check: parses sitemap locs and classifies tool pages', () => {
  const locs = parseSitemapLocs('<urlset><url><loc>https://codetiny.org/</loc></url><url><loc>https://codetiny.org/stopwatch/</loc></url></urlset>');
  assert.deepEqual(locs, ['https://codetiny.org/', 'https://codetiny.org/stopwatch/']);
  assert.equal(isToolPath('/'), false);
  assert.equal(isToolPath('/json/'), false);
  assert.equal(isToolPath('/about/'), false);
  assert.equal(isToolPath('/stopwatch/'), true);
  assert.equal(isToolPath('/ja/stopwatch/'), true);
  assert.equal(toolSlugFromPath('/ja/stopwatch/'), 'stopwatch');
  assert.equal(toolSlugFromPath('/stopwatch/'), 'stopwatch');
});

function mockFetch(routes: Record<string, { status?: number; body: string }>) {
  return async (url: string) => {
    const key = url.replace('https://example.test', '') || '/';
    const r = routes[key];
    if (!r) return new Response('not found', { status: 404 });
    return new Response(r.body, { status: r.status ?? 200 });
  };
}

const bigHtml = (slug: string) => `<html><body><div data-tool="${slug}"></div>${'x'.repeat(1500)}</body></html>`;

test('live-check: passes when every sitemap URL is 200 and every tool page has its marker', async () => {
  const routes = {
    '/api/health': { body: '{"ok":true,"service":"codetiny"}' },
    '/sitemap-index.xml': { body: '<sitemapindex><sitemap><loc>https://example.test/sitemap-0.xml</loc></sitemap></sitemapindex>' },
    '/sitemap-0.xml': { body: '<urlset><url><loc>https://example.test/</loc></url><url><loc>https://example.test/stopwatch/</loc></url><url><loc>https://example.test/json/</loc></url></urlset>' },
    '/': { body: bigHtml('home') },
    '/stopwatch/': { body: bigHtml('stopwatch') },
    '/json/': { body: bigHtml('json-cat') },
  };
  const r = await checkSite({ baseUrl: 'https://example.test', fetchImpl: mockFetch(routes) as any });
  assert.equal(r.ok, true, r.errors.join('\n'));
  assert.equal(r.checked, 3);
  assert.equal(r.toolPages, 1);
});

test('live-check: reports 500 pages, missing markers, broken health and missing sitemap', async () => {
  const routes = {
    '/api/health': { status: 500, body: 'oops' },
    '/sitemap-index.xml': { body: '<sitemapindex><sitemap><loc>https://example.test/sitemap-0.xml</loc></sitemap></sitemapindex>' },
    '/sitemap-0.xml': { body: '<urlset><url><loc>https://example.test/</loc></url><url><loc>https://example.test/stopwatch/</loc></url><url><loc>https://example.test/broken/</loc></url></urlset>' },
    '/': { body: bigHtml('home') },
    '/stopwatch/': { body: '<html><body>no workspace here, the page still has plenty of bytes so size check passes ' + 'y'.repeat(1600) + '</body></html>' },
  };
  const r = await checkSite({ baseUrl: 'https://example.test', fetchImpl: mockFetch(routes) as any });
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e: string) => e.includes('/api/health → HTTP 500')));
  assert.ok(r.errors.some((e: string) => e.includes('/stopwatch/ → missing tool workspace marker data-tool="stopwatch"')));
  assert.ok(r.errors.some((e: string) => e.includes('/broken/ → HTTP 404')));

  const noSitemap = await checkSite({ baseUrl: 'https://example.test', fetchImpl: mockFetch({ '/api/health': { body: '{"ok":true}' } }) as any });
  assert.equal(noSitemap.ok, false);
  assert.ok(noSitemap.errors.some((e: string) => e.includes('sitemap')));

  const badHealth = await checkSite({
    baseUrl: 'https://example.test',
    fetchImpl: mockFetch({ '/api/health': { body: '<html>not json</html>' }, '/sitemap-index.xml': { body: 'x' } }) as any,
  });
  assert.ok(badHealth.errors.some((e: string) => e.includes('/api/health → response is not JSON')));
});

test('batch 6 tools: all 12 registered in ToolPage and pure-frontend network tools marked client-only', () => {
  const src = read('src/components/ToolPage.astro');
  const block = /const registry: Record<string, any> = \{([\s\S]*?)\n\};/.exec(src);
  assert.ok(block);
  const slugs = [
    'css-formatter', 'hex-converter', 'unicode-converter',
    'robots-txt-generator', 'http-status-codes', 'user-agent-parser',
    'bcrypt-generator', 'random-number-generator', 'barcode-generator',
    'stopwatch', 'age-calculator', 'image-compressor',
  ];
  for (const s of slugs) assert.ok(block![1].includes(`'${s}'`), `${s} missing from registry`);
  const setBlock = /const clientOnlyNetwork = new Set\(\[([\s\S]*?)\]\);/.exec(src);
  assert.ok(setBlock);
  for (const s of ['robots-txt-generator', 'http-status-codes', 'user-agent-parser']) {
    assert.ok(setBlock![1].includes(`'${s}'`), `${s} should be client-only (no server lookup)`);
  }
  for (const s of slugs) {
    const html = read(`dist/${s}/index.html`);
    assert.ok(html.includes(`data-tool="${s}"`), `${s} page missing workspace marker`);
    assert.ok(html.includes('application/ld+json'), `${s} page missing JSON-LD`);
  }
});

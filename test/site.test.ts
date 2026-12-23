import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tools, toolBySlug } from '../src/data/tools.ts';
import { CATEGORIES, categoryById, categoryJsonLd } from '../src/config/categories.ts';
import { nav } from '../src/config/site.ts';

const root = path.resolve(import.meta.dirname, '..');

test('tools registry: slugs are unique and URL-safe', () => {
  const seen = new Set<string>();
  for (const t of tools) {
    assert.ok(!seen.has(t.slug), `duplicate slug: ${t.slug}`);
    seen.add(t.slug);
    assert.match(t.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  }
});

test('tools registry: each tool has required content fields and sensible SEO lengths', () => {
  const cats = new Set<string>(CATEGORIES.map((c) => c.id));
  for (const t of tools) {
    assert.ok(cats.has(t.category), `${t.slug}: bad category ${t.category}`);
    assert.ok(t.title.length >= 50 && t.title.length <= 62, `${t.slug}: title length ${t.title.length}`);
    assert.ok(t.description.length >= 138 && t.description.length <= 170, `${t.slug}: description length ${t.description.length}`);
    assert.ok(t.h1.length > 0 && t.intro.length > 30, `${t.slug}: missing h1/intro`);
    assert.ok(Array.isArray(t.steps) && t.steps.length >= 2, `${t.slug}: needs >=2 steps`);
    assert.ok(Array.isArray(t.faq) && t.faq.length >= 2, `${t.slug}: needs >=2 FAQ items`);
    assert.match(t.updated, /^\d{4}-\d{2}-\d{2}$/, `${t.slug}: updated date format`);
  }
});

test('tools registry: every tool is registered in ToolPage.astro (same key set)', () => {
  const src = fs.readFileSync(path.join(root, 'src/components/ToolPage.astro'), 'utf8');
  const block = /const registry: Record<string, any> = \{([\s\S]*?)\n\};/.exec(src);
  assert.ok(block, 'registry object not found in ToolPage.astro');
  const keys = new Set([...block![1].matchAll(/^\s*'([^']+)':/gm)].map((m) => m[1]));
  for (const t of tools) assert.ok(keys.has(t.slug), `tool not registered in ToolPage: ${t.slug}`);
  assert.equal(keys.size, tools.length, 'registry has entries without a matching tool in tools.ts');
});

test('tools registry: toolBySlug finds tools and returns undefined for unknown', () => {
  assert.equal(toolBySlug('json-viewer')?.slug, 'json-viewer');
  assert.equal(toolBySlug('does-not-exist'), undefined);
});

test('pages: every category has an index page and network tools have API helpers', () => {
  const cats = [...new Set(tools.map((t) => t.category))];
  for (const c of cats) {
    assert.ok(fs.existsSync(path.join(root, 'src/pages', c, 'index.astro')), `missing category page: ${c}`);
  }
  for (let f of ['dns', 'whois', 'ssl', 'headers']) {
    assert.ok(fs.existsSync(path.join(root, 'functions/api', f + '.js')), `missing function: ${f}`);
  }
});

test('build output (if present): every tool page exists in dist', (t) => {
  const dist = path.join(root, 'dist');
  if (!fs.existsSync(dist)) {
    t.skip('dist not built yet');
    return;
  }
  for (const tool of tools) {
    const html = path.join(dist, tool.slug, 'index.html');
    assert.ok(fs.existsSync(html), `missing built page: /${tool.slug}/`);
  }
  assert.ok(fs.existsSync(path.join(dist, 'sitemap-index.xml')));
  assert.ok(fs.existsSync(path.join(dist, 'robots.txt')));
});

test('analytics: GA4 measurement ID is configured and wired into BaseLayout', () => {
  const src = fs.readFileSync(path.join(root, 'src/layouts/BaseLayout.astro'), 'utf8');
  assert.match(src, /PUBLIC_GA_ID[^\n]*site\.gaId/, 'BaseLayout should read PUBLIC_GA_ID with site.gaId fallback');
  // v54: 不再直出 gtag.js；默认 denied，同意后由 /cookie-consent.js 动态加载
  assert.doesNotMatch(src, /<script[^>]+googletagmanager\.com\/gtag\/js/);
  assert.match(src, /gtag\('consent',\s*'default'/);
  assert.match(src, /window\.__AV_GA4__\s*=\s*gaId/);
  assert.match(src, /\/cookie-consent\.js\?v=\d+/);
  const consent = fs.readFileSync(path.join(root, 'public/cookie-consent.js'), 'utf8');
  assert.match(consent, /googletagmanager\.com\/gtag\/js\?id=/);
  const cfg = fs.readFileSync(path.join(root, 'src/config/site.ts'), 'utf8');
  const m = /gaId:\s*'([^']*)'/.exec(cfg);
  assert.ok(m, 'gaId field should exist in site config');
  assert.match(m![1], /^G-[A-Z0-9]{6,}$/, 'gaId should be a GA4 measurement ID like G-XXXXXXX');
});

test('adsense: client ID is configured and script is wired when enabled', () => {
  const cfg = fs.readFileSync(path.join(root, 'src/config/site.ts'), 'utf8');
  assert.match(cfg, /adsenseClientId:\s*'ca-pub-\d{10,}'/, 'adsenseClientId should be ca-pub-XXXX');
  assert.match(cfg, /adsEnabled:\s*true/, 'adsEnabled should be true to load the AdSense verification script');
  const layout = fs.readFileSync(path.join(root, 'src/layouts/BaseLayout.astro'), 'utf8');
  assert.doesNotMatch(layout, /<script[^>]+pagead2\.googlesyndication\.com/);
  assert.match(layout, /window\.__AV_ADS_CLIENT__\s*=\s*adsClient/);
  const consent = fs.readFileSync(path.join(root, 'public/cookie-consent.js'), 'utf8');
  assert.match(consent, /pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=/);
});

test('seo: googleSiteVerification field exists and BaseLayout renders the meta tag', () => {
  const cfg = fs.readFileSync(path.join(root, 'src/config/site.ts'), 'utf8');
  assert.match(cfg, /googleSiteVerification:\s*'/, 'site config should have googleSiteVerification');
  const layout = fs.readFileSync(path.join(root, 'src/layouts/BaseLayout.astro'), 'utf8');
  assert.match(layout, /name="google-site-verification"\s+content=\{site\.googleSiteVerification\}/);
});

test('categories: every tool category has metadata, a page, nav entry and JSON-LD', () => {
  const ids = CATEGORIES.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate category id');
  for (const c of CATEGORIES) {
    assert.equal(categoryById(c.id).href, `/${c.id}/`);
    assert.ok(c.title.length >= 40 && c.title.length <= 70, `${c.id}: category title length ${c.title.length}`);
    assert.ok(c.description.length >= 100 && c.description.length <= 175, `${c.id}: category description length ${c.description.length}`);
  }
  for (const cat of new Set(tools.map((t) => t.category))) {
    assert.ok(ids.includes(cat), `category missing metadata: ${cat}`);
    assert.ok(fs.existsSync(path.join(root, 'src/pages', cat, 'index.astro')), `missing category page: ${cat}`);
    assert.ok(nav.some((n) => n.href === `/${cat}/`), `category missing from nav: ${cat}`);
  }
  const jl = categoryJsonLd(categoryById('time'), tools.filter((t) => t.category === 'time'), 'https://codetiny.org') as any;
  const types = jl['@graph'].map((g: any) => g['@type']);
  assert.deepEqual(types, ['CollectionPage', 'BreadcrumbList', 'ItemList']);
  assert.equal(jl['@graph'][2].numberOfItems, tools.filter((t) => t.category === 'time').length);
  assert.equal(jl['@graph'][1].itemListElement.length, 2);
});

test('batch 5 tools: all 11 are registered with their intended categories', () => {
  const expected: Record<string, string> = {
    'password-generator': 'dev',
    'aes-encrypt-decrypt': 'dev',
    'markdown-editor': 'text',
    'morse-code-translator': 'text',
    'remove-duplicate-lines': 'text',
    'roman-numeral-converter': 'convert',
    'number-to-words': 'convert',
    'date-calculator': 'time',
    'timezone-converter': 'time',
    'keyboard-tester': 'dev',
    'xpath-tester': 'dev',
  };
  const page = fs.readFileSync(path.join(root, 'src/components/ToolPage.astro'), 'utf8');
  for (const [slug, cat] of Object.entries(expected)) {
    const t = toolBySlug(slug);
    assert.ok(t, `missing tool ${slug}`);
    assert.equal(t!.category, cat, `${slug}: category`);
    const m = new RegExp(`'${slug}':\\s*(\\w+)`).exec(page);
    assert.ok(m, `${slug}: not in ToolPage registry`);
    assert.ok(fs.existsSync(path.join(root, 'src/components/tools', m![1] + '.astro')), `${slug}: component ${m![1]}.astro missing`);
  }
});

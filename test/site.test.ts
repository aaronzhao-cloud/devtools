import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tools, toolBySlug } from '../src/data/tools.ts';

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
  const cats = new Set(['json', 'diagram', 'text', 'network', 'convert', 'image', 'dev']);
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
  assert.match(src, /googletagmanager\.com\/gtag\/js\?id=/);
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
  assert.match(layout, /pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=/);
});

test('seo: googleSiteVerification field exists and BaseLayout renders the meta tag', () => {
  const cfg = fs.readFileSync(path.join(root, 'src/config/site.ts'), 'utf8');
  assert.match(cfg, /googleSiteVerification:\s*'/, 'site config should have googleSiteVerification');
  const layout = fs.readFileSync(path.join(root, 'src/layouts/BaseLayout.astro'), 'utf8');
  assert.match(layout, /name="google-site-verification"\s+content=\{site\.googleSiteVerification\}/);
});

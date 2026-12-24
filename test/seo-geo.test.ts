import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tools, toolBySlug } from '../src/data/tools.ts';
import { CATEGORIES, categoryById } from '../src/config/categories.ts';
import { site } from '../src/config/site.ts';
import { TOOL_PAIRS, pairedWith } from '../src/data/tool-pairs.ts';
import { sitemapLastmods } from '../src/lib/sitemap-meta.ts';
import { buildLlmsFull, toolPageMarkdown, categoryPageMarkdown, homePageMarkdown } from '../src/lib/llms.ts';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');

test('tool pairs: every slug exists, no self references, symmetric lookup works', () => {
  const slugs = new Set(tools.map((t) => t.slug));
  for (const [slug, list] of Object.entries(TOOL_PAIRS)) {
    assert.ok(slugs.has(slug), `pair key is not a real tool: ${slug}`);
    assert.ok(Array.isArray(list) && list.length > 0, `pair list empty for ${slug}`);
    for (const s of list) {
      assert.ok(slugs.has(s), `${slug} pairs with unknown tool ${s}`);
      assert.notEqual(s, slug, `${slug} pairs with itself`);
    }
    assert.equal(new Set(list).size, list.length, `${slug} has duplicate pairs`);
  }
  // reverse lookup: a tool that someone lists as a pair shows up in its own pairedWith list
  assert.ok(pairedWith('json-to-python').includes('json-to-kotlin'));
  assert.ok(pairedWith('jwt-decoder').includes('jwt-encoder'));
  assert.ok(!pairedWith('json-to-python').includes('json-to-python'));
});

test('sitemap lastmod: every tool page dated from updated; categories and home use the newest date in scope', () => {
  const map = sitemapLastmods();
  for (const t of tools) {
    assert.equal(map[`/${t.slug}/`], t.updated);
    assert.equal(map[`/${t.slug}/guide/`], t.updated);
  }
  for (const c of CATEGORIES) {
    const dates = tools.filter((t) => t.category === c.id).map((t) => t.updated).sort();
    assert.equal(map[c.href], dates[dates.length - 1], `category ${c.id}`);
  }
  const all = tools.map((t) => t.updated).sort();
  assert.equal(map['/'], all[all.length - 1]);
  assert.equal(map['/about/'], undefined);
  // custom input
  const m2 = sitemapLastmods(
    [{ ...tools[0], slug: 'a', category: 'json', updated: '2026-01-01' }, { ...tools[0], slug: 'b', category: 'json', updated: '2026-03-04' }] as any,
    [{ ...CATEGORIES[0], id: 'json', href: '/json/' }] as any,
  );
  assert.deepEqual(m2, { '/a/': '2026-01-01', '/a/guide/': '2026-01-01', '/b/': '2026-03-04', '/b/guide/': '2026-03-04', '/json/': '2026-03-04', '/': '2026-03-04' });
});

test('llms-full: covers every tool with URL, steps and FAQs, and llms.txt links to it', () => {
  const full = buildLlmsFull(site, tools, CATEGORIES);
  for (const t of tools) {
    assert.ok(full.includes(`URL: https://codetiny.org/${t.slug}/`), `missing URL for ${t.slug}`);
    assert.ok(full.includes(`### ${t.name}`), `missing heading for ${t.slug}`);
    assert.ok(full.includes(t.faq[0].q), `missing FAQ for ${t.slug}`);
  }
  assert.ok(full.includes('How to use:'));
  assert.ok(full.length > 60000, `llms-full seems too short: ${full.length}`);
  assert.ok(full.includes('## JSON tools'));
  assert.ok(full.includes('## Dev & Test tools'));
  const llmsTxt = fs.readFileSync(path.join(root, 'src/pages/llms.txt.ts'), 'utf8');
  assert.match(llmsTxt, /llms-full\.txt/);
});

test('llms.txt page includes a FAQ section for AI answer engines (2026-12-24)', () => {
  const llmsTxt = fs.readFileSync(path.join(root, 'src/pages/llms.txt.ts'), 'utf8');
  assert.match(llmsTxt, /## FAQ/);
  assert.match(llmsTxt, /### Is CodeTiny free\?/);
  assert.match(llmsTxt, /### Do my inputs leave my device\?/);
  assert.match(llmsTxt, /edge helper/);
});

test('markdown pages: tool, category and home markdown contain the key content', () => {
  const t = toolBySlug('json-to-kotlin')!;
  const md = toolPageMarkdown(t, categoryById(t.category), site.domain);
  assert.match(md, /^# JSON to Kotlin\n/);
  assert.ok(md.includes('URL: https://codetiny.org/json-to-kotlin/'));
  assert.ok(md.includes('## How to use'));
  assert.ok(md.includes('## FAQ'));
  assert.ok(md.includes(t.faq[1].a));
  assert.ok(md.includes('Last updated: ' + t.updated));

  const cat = categoryById('json');
  const cmd = categoryPageMarkdown(cat, tools.filter((x) => x.category === 'json'), site.domain);
  assert.match(cmd, /^# JSON tools/);
  assert.ok(cmd.includes('[JSON to Kotlin](https://codetiny.org/json-to-kotlin/)'));

  const home = homePageMarkdown(site, tools, CATEGORIES);
  assert.match(home, /^# CodeTiny — free online developer tools/);
  assert.ok(home.includes('## Developer & Testing tools'));
  assert.ok(home.includes(`${tools.length} free online developer`));
});

/* ---------------- functions/_middleware.js (Markdown for Agents) ---------------- */

const { onRequest } = await import('../functions/_middleware.js');

function ctx(url: string, accept: string, opts: { method?: string; mdStatus?: number; mdBody?: string } = {}) {
  const calls = { next: 0, assets: [] as string[] };
  const MD = opts.mdBody ?? '# JSON Formatter\n\nMarkdown twin body';
  const context = {
    request: new Request(url, { method: opts.method ?? 'GET', headers: accept ? { accept } : {} }),
    next: async () => {
      calls.next++;
      return new Response('<html><body>HTML</body></html>', { status: 200, headers: { 'content-type': 'text/html' } });
    },
    env: {
      ASSETS: {
        fetch: async (input: any) => {
          const u = typeof input === 'string' ? input : input.url;
          calls.assets.push(u);
          const status = opts.mdStatus ?? (u.endsWith('/md/json-formatter.md') || u.endsWith('/md/index.md') || u.endsWith('/md/json.md') ? 200 : 404);
          return new Response(status === 200 ? MD : 'not found', { status });
        },
      },
    },
  };
  return { context, calls };
}

test('markdown middleware: serves markdown twin when Accept asks for text/markdown', async () => {
  for (const [url, mdFile] of [
    ['https://codetiny.org/json-formatter/', '/md/json-formatter.md'],
    ['https://codetiny.org/json-formatter', '/md/json-formatter.md'],
    ['https://codetiny.org/', '/md/index.md'],
    ['https://codetiny.org/json/', '/md/json.md'],
  ] as const) {
    const { context, calls } = ctx(url, 'text/markdown, text/html;q=0.9');
    const res = await onRequest(context);
    assert.equal(res.status, 200, url);
    assert.match(res.headers.get('content-type') || '', /text\/markdown/);
    assert.equal(res.headers.get('vary'), 'Accept');
    assert.ok(Number(res.headers.get('x-markdown-tokens')) > 0);
    assert.match(await res.text(), /^# JSON Formatter/);
    assert.equal(calls.next, 0);
    assert.equal(calls.assets[0], 'https://codetiny.org' + mdFile);
  }
});

test('markdown middleware: normal browser requests pass straight through without touching ASSETS', async () => {
  for (const accept of ['text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', '', 'application/json', '*/*']) {
    const { context, calls } = ctx('https://codetiny.org/json-formatter/', accept);
    const res = await onRequest(context);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/html/);
    assert.equal(calls.next, 1);
    assert.equal(calls.assets.length, 0);
  }
});

test('markdown middleware: non-GET, real files, deep paths and missing twins fall back to HTML', async () => {
  let r = ctx('https://codetiny.org/json-formatter/', 'text/markdown', { method: 'POST' });
  await onRequest(r.context);
  assert.equal(r.calls.next, 1);

  for (const url of ['https://codetiny.org/_astro/x.css', 'https://codetiny.org/sitemap-index.xml', 'https://codetiny.org/llms.txt', 'https://codetiny.org/og.png', 'https://codetiny.org/md/json-formatter.md']) {
    r = ctx(url, 'text/markdown');
    await onRequest(r.context);
    assert.equal(r.calls.next, 1, url);
    assert.equal(r.calls.assets.length, 0, url);
  }
  // missing markdown twin → next()
  r = ctx('https://codetiny.org/about/', 'text/markdown');
  await onRequest(r.context);
  assert.equal(r.calls.next, 1);
  assert.equal(r.calls.assets[0], 'https://codetiny.org/md/about.md');
  // ASSETS throws → next()
  r = ctx('https://codetiny.org/json-formatter/', 'text/markdown');
  (r.context.env.ASSETS as any).fetch = async () => { throw new Error('boom'); };
  await onRequest(r.context);
  assert.equal(r.calls.next, 1);
  // HEAD returns headers with no body
  r = ctx('https://codetiny.org/json-formatter/', 'text/markdown', { method: 'HEAD' });
  const h = await onRequest(r.context);
  assert.equal(h.status, 200);
  assert.equal(await h.text(), '');
});

/* ---------------- built output (dist) ---------------- */

test('build output: home H1, sitemap lastmod, llms-full, markdown twins and paired links', (t) => {
  if (!fs.existsSync(dist)) { t.skip('dist not built yet'); return; }
  const home = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  assert.match(home, /<title>Free Online Developer Tools — JSON, Encoding, Network &amp; More<\/title>/);
  assert.match(home, /<h1[^>]*>Free online developer tools<\/h1>/);
  assert.ok(home.includes('Browse developer tools by category'));
  assert.ok(!home.includes('Why use CodeTiny?'), 'Why copy lives on /about/ now');
  const aboutPage = fs.readFileSync(path.join(dist, 'about', 'index.html'), 'utf8');
  assert.match(aboutPage, /<h2[^>]*>Why use CodeTiny\?<\/h2>/);
  assert.match(home, /<h3[^>]*>JSON tools<\/h3>/);

  const sm = fs.readFileSync(path.join(dist, 'sitemap-0.xml'), 'utf8');
  assert.ok(sm.includes('<lastmod>'), 'sitemap has no lastmod');
  assert.match(sm, /<loc>https:\/\/codetiny\.org\/json-to-kotlin\/<\/loc><lastmod>/);
  assert.match(sm, /<loc>https:\/\/codetiny\.org\/<\/loc><lastmod>/);
  assert.ok((sm.match(/<lastmod>/g) || []).length >= 87);

  const full = fs.readFileSync(path.join(dist, 'llms-full.txt'), 'utf8');
  assert.ok(full.includes('### Favicon Generator') && full.includes('A: '));
  assert.ok(fs.existsSync(path.join(dist, 'md', 'json-formatter.md')));
  assert.ok(fs.existsSync(path.join(dist, 'md', 'index.md')));
  assert.ok(fs.existsSync(path.join(dist, 'md', 'json.md')));
  assert.ok(fs.existsSync(path.join(dist, 'md', 'favicon-generator.md')));

  const kt = fs.readFileSync(path.join(dist, 'json-to-kotlin', 'index.html'), 'utf8');
  const rel = kt.slice(kt.indexOf('Related tools'), kt.indexOf('Related tools') + 900);
  assert.ok(rel.includes('/json-to-python/'), 'paired tool should lead the Related tools section');
  assert.ok(rel.includes('/json-to-java-record/'));
  const jwt = fs.readFileSync(path.join(dist, 'jwt-encoder', 'index.html'), 'utf8');
  const jr = jwt.slice(jwt.indexOf('Related tools'), jwt.indexOf('Related tools') + 500);
  assert.ok(jr.includes('/jwt-decoder/'));
});

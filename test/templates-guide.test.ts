import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  GUIDE_TITLE,
  GUIDE_H1,
  GUIDE_DESCRIPTION,
  GUIDE_UPDATED,
  GUIDE_REFERENCES,
  GUIDE_FAQS,
  JSON_CHEATSHEET_TOOLS,
  JSON_ERROR_CASES,
  buildCheatSheetLlmsSection,
} from '../src/lib/json-cheatsheet.ts';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');

function decodeEntities(html: string): string {
  return html
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function visibleText(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' '),
  ).trim();
}

test('templates guide: metadata is locked to SEO lengths and a single H1', () => {
  assert.ok(GUIDE_TITLE.length >= 50 && GUIDE_TITLE.length <= 60, `title length ${GUIDE_TITLE.length}`);
  assert.ok(GUIDE_DESCRIPTION.length >= 140 && GUIDE_DESCRIPTION.length <= 160, `description length ${GUIDE_DESCRIPTION.length}`);
  assert.equal(GUIDE_H1, 'JSON Cheat Sheet Guide');
  assert.match(GUIDE_UPDATED, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(GUIDE_REFERENCES.length, 3);
  for (const ref of GUIDE_REFERENCES) {
    assert.match(ref.url, /^https:\/\//);
    assert.ok(ref.label && ref.note);
  }
});

test('templates guide: FAQ data is complete and unique', () => {
  assert.equal(GUIDE_FAQS.length, 8);
  const seen = new Set<string>();
  for (const f of GUIDE_FAQS) {
    assert.ok(f.q.endsWith('?'));
    assert.ok(f.a.length >= 60, 'FAQ answer should be substantive');
    assert.ok(!seen.has(f.q), `duplicate FAQ: ${f.q}`);
    seen.add(f.q);
  }
  assert.ok(GUIDE_FAQS.some((f) => /comments/i.test(f.q)));
  assert.ok(GUIDE_FAQS.some((f) => /trailing commas/i.test(f.q)));
  assert.ok(GUIDE_FAQS.some((f) => /upload/i.test(f.q)));
});

test('templates guide: llms-full section covers the page, guide, rules and FAQ', () => {
  const section = buildCheatSheetLlmsSection('https://codetiny.org');
  assert.ok(section.includes('## JSON Cheat Sheet & guide'));
  assert.ok(section.includes('URL: https://codetiny.org/templates/'));
  assert.ok(section.includes('URL: https://codetiny.org/templates/guide/'));
  assert.ok(section.includes('Markdown download: https://codetiny.org/templates/json-cheat-sheet.md'));
  for (const f of GUIDE_FAQS) {
    assert.ok(section.includes(`Q: ${f.q}`));
    assert.ok(section.includes(`A: ${f.a}`));
  }
  assert.ok(section.includes(`Last updated: ${GUIDE_UPDATED}`));
  assert.ok(section.endsWith('\n'));

  const custom = buildCheatSheetLlmsSection('https://example.test/');
  assert.ok(custom.includes('URL: https://example.test/templates/guide/'));
  assert.ok(!custom.includes('https://codetiny.org'));
});

test('templates guide: source wires JSON-LD, visible FAQ, references and internal links', () => {
  const guide = fs.readFileSync(path.join(root, 'src/pages/templates/guide.astro'), 'utf8');
  const main = fs.readFileSync(path.join(root, 'src/pages/templates/index.astro'), 'utf8');
  assert.equal((guide.match(/<h1/g) || []).length, 1);
  assert.ok(guide.includes('<h1>{GUIDE_H1}</h1>'));
  assert.ok(guide.includes("'@type': 'Article'"));
  assert.ok(guide.includes("'@type': 'FAQPage'"));
  assert.ok(guide.includes("'@type': 'BreadcrumbList'"));
  assert.ok(guide.includes('GUIDE_FAQS.map((f) => ('));
  assert.ok(guide.includes('<details>') && guide.includes('<summary>{f.q}</summary>'));
  assert.ok(guide.includes('GUIDE_REFERENCES.map'));
  assert.ok(guide.includes('JSON_ERROR_CASES.map'));
  assert.ok(guide.includes('JSON_CHEATSHEET_TOOLS.map'));
  assert.ok(guide.includes('href="/templates/"'));
  assert.ok(guide.includes('href="/json/"'));
  assert.ok(guide.includes('href="/about/"'));
  assert.ok(guide.includes('href="/terms/"'));
  assert.ok(guide.includes('CHEATSHEET_DOWNLOAD_PATH'));
  assert.equal((main.match(/href="\/templates\/guide\/"/g) || []).length, 1, 'main page should have one light guide link');

  const llmsTxt = fs.readFileSync(path.join(root, 'src/pages/llms.txt.ts'), 'utf8');
  assert.ok(llmsTxt.includes('/templates/'));
  assert.ok(llmsTxt.includes('/templates/guide/'));
  assert.ok(llmsTxt.includes('/templates/json-cheat-sheet.md'));
  const llmsFull = fs.readFileSync(path.join(root, 'src/pages/llms-full.txt.ts'), 'utf8');
  assert.ok(llmsFull.includes('buildCheatSheetLlmsSection'));
});

test('templates guide: built pages have metadata, JSON-LD, visible FAQ and links', (t) => {
  const guideFile = path.join(dist, 'templates', 'guide', 'index.html');
  if (!fs.existsSync(guideFile)) { t.skip('dist not built yet'); return; }
  const html = fs.readFileSync(guideFile, 'utf8');
  assert.ok(html.includes(`<title>${GUIDE_TITLE.replace(/&/g, '&amp;')}</title>`));
  assert.match(html, /<meta name="description" content="Use the JSON cheat sheet guide/);
  assert.ok(html.includes('<link rel="canonical" href="https://codetiny.org/templates/guide/">'));
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.match(html, /<h1[^>]*>JSON Cheat Sheet Guide<\/h1>/);

  const scripts = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const graph = scripts.flatMap((s) => (Array.isArray(s['@graph']) ? s['@graph'] : [s]));
  const types = graph.map((n) => n['@type']);
  assert.ok(types.includes('Article'));
  assert.ok(types.includes('FAQPage'));
  assert.ok(types.includes('BreadcrumbList'));
  const faqPage = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faqPage.mainEntity.length, GUIDE_FAQS.length);
  const visible = visibleText(html);
  for (let i = 0; i < GUIDE_FAQS.length; i++) {
    const f = GUIDE_FAQS[i];
    assert.equal(faqPage.mainEntity[i].name, f.q);
    assert.equal(faqPage.mainEntity[i].acceptedAnswer.text, f.a);
    assert.ok(visible.includes(f.q), `visible question missing: ${f.q}`);
    assert.ok(visible.includes(f.a), `visible answer missing: ${f.q}`);
    assert.match(html, /<details[\s>]/, 'FAQ should render as details');
  }
  assert.equal((html.match(/<details[\s>]/g) || []).length, GUIDE_FAQS.length);
  for (const item of JSON_ERROR_CASES) {
    assert.ok(html.includes(`id="error-${item.id}"`), `missing error anchor ${item.id}`);
    assert.ok(html.includes(`href="/templates/#error-${item.id}"`));
  }
  for (const tool of JSON_CHEATSHEET_TOOLS) {
    assert.ok(html.includes(`href="${tool.href}"`), `missing tool link ${tool.href}`);
  }
  assert.ok(visible.includes('RFC 8259'));
  assert.ok(visible.split(/\s+/).length >= 800, `guide visible words too low: ${visible.split(/\s+/).length}`);

  const main = fs.readFileSync(path.join(dist, 'templates', 'index.html'), 'utf8');
  assert.ok(main.includes('href="/templates/guide/"'));
  assert.equal((main.match(/<h1\b/g) || []).length, 1);
  assert.ok(!main.includes('"FAQPage"'), 'main page should not include FAQPage schema');
  const mainVisible = visibleText(main);
  for (const forbidden of ['How it works', 'FAQ', 'What is', 'What checks', 'Questions']) {
    assert.ok(!mainVisible.includes(forbidden), `main page should not include "${forbidden}"`);
  }

  const sitemap = fs.readFileSync(path.join(dist, 'sitemap-0.xml'), 'utf8');
  assert.ok(sitemap.includes('<loc>https://codetiny.org/templates/</loc>'));
  assert.ok(sitemap.includes('<loc>https://codetiny.org/templates/guide/</loc>'));
  const llms = fs.readFileSync(path.join(dist, 'llms.txt'), 'utf8');
  assert.ok(llms.includes('https://codetiny.org/templates/'));
  assert.ok(llms.includes('https://codetiny.org/templates/guide/'));
  const llmsFull = fs.readFileSync(path.join(dist, 'llms-full.txt'), 'utf8');
  assert.ok(llmsFull.includes('## JSON Cheat Sheet & guide'));
  assert.ok(llmsFull.includes(GUIDE_FAQS[0].a));
});

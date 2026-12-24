// 首页 v2：热度排序 / New 标 / 首屏实时 JSON 示例 / 更多免费工具外链目录 / 手机分类条
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tools } from '../src/data/tools.ts';
import { POPULAR_ORDER, sortByPopular, rankOf, isNewTool, oneLine, NEW_SLUGS } from '../src/data/popular.ts';
import { MORE_GROUPS, MORE_TOOLS, moreToolUrl } from '../src/data/more-tools.ts';
import { CATEGORIES } from '../src/config/categories.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '..', 'dist');
const read = (p: string) => fs.readFileSync(path.join(dist, p), 'utf8');

test('popular order: every tool ranked once, no unknown slugs, JSON Formatter is #1', () => {
  const slugs = tools.map((t) => t.slug);
  assert.equal(POPULAR_ORDER.length, slugs.length, 'POPULAR_ORDER should list every tool exactly once');
  assert.equal(new Set(POPULAR_ORDER).size, POPULAR_ORDER.length, 'no duplicate slugs in POPULAR_ORDER');
  for (const s of POPULAR_ORDER) assert.ok(slugs.includes(s), `unknown slug in POPULAR_ORDER: ${s}`);
  for (const s of slugs) assert.ok(POPULAR_ORDER.includes(s), `tool missing from POPULAR_ORDER: ${s}`);
  assert.equal(POPULAR_ORDER[0], 'json-formatter');
  assert.equal(rankOf('json-formatter'), 0);
  assert.equal(rankOf('not-a-real-slug'), 1000);
});

test('sortByPopular: follows the ranked list, unlisted tools go last A–Z', () => {
  const sorted = sortByPopular(tools);
  assert.equal(sorted[0].slug, 'json-formatter');
  assert.equal(sorted[1].slug, 'base64-encode-decode');
  const fake = [
    { slug: 'zzz', name: 'Zeta' },
    { slug: 'aaa', name: 'Alpha' },
    { slug: 'json-formatter', name: 'JSON Formatter' },
  ];
  assert.deepEqual(sortByPopular(fake).map((x) => x.slug), ['json-formatter', 'aaa', 'zzz']);
});

test('New badge only marks the latest batch, not every recently updated tool', () => {
  assert.deepEqual(NEW_SLUGS, ['json-to-dart', 'json-to-swift', 'json-to-zod', 'yaml-to-json', 'curl-to-code']);
  for (const s of NEW_SLUGS) assert.ok(tools.some((t) => t.slug === s), `${s} should exist`);
  assert.equal(isNewTool('json-to-dart'), true);
  assert.equal(isNewTool('keyboard-tester'), false);
});

test('oneLine: first sentence, trimmed, never mid-word when short enough', () => {
  assert.equal(oneLine('Format, validate and minify JSON in your browser. Pick 2-space or 4-space.'), 'Format, validate and minify JSON in your browser.');
  const cut = oneLine('A '.repeat(80) + 'sentence.', 40);
  assert.ok(cut.length <= 40 && cut.endsWith('…'));
});

test('more tools: 55 unique external tools in 5 groups, none duplicates a native CodeTiny page', () => {
  assert.equal(MORE_GROUPS.length, 5);
  assert.equal(MORE_TOOLS.length, 55);
  const seen = new Set<string>();
  const native = new Set(tools.map((t) => t.slug));
  for (const g of MORE_GROUPS) {
    assert.ok(g.tools.length > 0, `${g.id} should not be empty`);
    for (const t of g.tools) {
      assert.ok(!seen.has(t.slug), `duplicate more-tool: ${t.slug}`);
      seen.add(t.slug);
      // codetiny 已有的同名工具不放进外链区（例如 date-calculator / qr-code-generator / password-generator / barcode-generator / image-converter / keyboard-tester）
      assert.ok(!native.has(t.slug), `${t.slug} is already a native tool`);
      assert.ok(!['compress-image', 'placeholder-generator'].includes(t.slug), `${t.slug} has a native equivalent`);
      assert.equal(moreToolUrl(t.slug), `https://aivista.app/tools/${t.slug}/`);
      assert.ok(t.name.length > 2 && t.blurb.length > 10);
    }
  }
});

test('build output: home hero has SSR live JSON output, ranked popular list, category filter, more-tools links', () => {
  const home = read('index.html');
  // 首屏实时示例：格式化后的真实结果直接写在 HTML 里（不靠 JS 才有内容）
  assert.match(home, /data-demo-in/);
  assert.match(home, /data-demo-out[^>]*>\s*\{\s*&quot;id&quot;: 1024,/);
  assert.ok(home.includes('0 network requests'));
  // 排名列表：第 1 名是 JSON Formatter，带 01 序号
  assert.ok(home.includes('Most popular tools'));
  assert.match(home, /<span class="pop-rank"[^>]*>01<\/span>[\s\S]{0,200}JSON Formatter/);
  // 分类筛选 + 排序
  assert.ok(home.includes('data-sort') && home.includes('data-cat-filter="json"'));
  assert.ok(home.includes('Most popular') && home.includes('A → Z'));
  // 更多免费工具：主页只留精简入口，不再铺 55 个外链/大段说明文字
  assert.ok(home.includes('href="/more-tools/"'));
  assert.ok(home.includes('Browse all 55 tools'));
  assert.ok(!home.includes('aivista.app/tools/'), 'home should not inline the 55 external links any more');
  assert.ok(!home.includes('class="more-card"'));
  assert.ok(!home.includes('Why use CodeTiny?'), 'long copy moved to /about/');
  // 卡片不再用 emoji 图标 / 分类角标
  assert.ok(!home.includes('class="card-tag"'));
  // 首页 ItemList JSON-LD（前 10 名热度）
  assert.ok(home.includes('"@type":"ItemList"'));
  assert.ok(home.includes('"numberOfItems":10'));
});

test('build output: category page is sorted by popularity and has the category pills', () => {
  const json = read('json/index.html');
  assert.ok(json.includes('class="pills"'));
  const firstCard = /class="card"[\s\S]{0,1200}?<b[^>]*>([^<]+)/.exec(json);
  assert.ok(firstCard, 'category page should render cards');
  assert.equal(firstCard![1].trim(), 'JSON Formatter');
  assert.ok(!json.includes('Most popular tools'), 'popular block is home-only');
});

test('build output: mobile category bar is present on home and tool pages', () => {
  const home = read('index.html');
  assert.ok(home.includes('class="mnav"'));
  for (const c of CATEGORIES) assert.ok(home.includes(`href="${c.href}"`));
  const tool = read('json-formatter/index.html');
  assert.ok(tool.includes('class="mnav"'), 'tool pages need the mobile category bar too');
});
test('build output: /more-tools/ holds all 55 external tools; About holds the Why copy', () => {
  const mt = read('more-tools/index.html');
  assert.match(mt, /<h1[^>]*>More free tools<\/h1>/);
  assert.ok(mt.includes('rel="canonical" href="https://codetiny.org/more-tools/"'));
  for (const g of MORE_GROUPS) {
    assert.ok(mt.includes(`id="${g.id}"`), `missing group anchor ${g.id}`);
    assert.ok(mt.includes(g.label.replace(/&/g, '&amp;')), `missing group label ${g.label}`);
  }
  for (const t of MORE_TOOLS) {
    assert.ok(mt.includes(`href="https://aivista.app/tools/${t.slug}/"`), `more-tools should link ${t.slug}`);
  }
  assert.ok(mt.includes('target="_blank" rel="noopener"'));
  assert.ok(mt.includes('opens on'));
  assert.ok(mt.includes('href="/"') && mt.includes('Back to all CodeTiny developer tools'));
  assert.ok(!mt.includes('data-demo-in'), 'inner page should not carry the home hero demo');

  const about = read('about/index.html');
  assert.match(about, /<h2[^>]*>Why use CodeTiny\?<\/h2>/);
  assert.ok(about.includes('href="/more-tools/"'));
});

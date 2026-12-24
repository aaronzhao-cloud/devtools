import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tools } from '../src/data/tools.ts';
import { CATEGORIES } from '../src/config/categories.ts';

const root = path.resolve(import.meta.dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

test('how-it-works: standalone guide page with real tool screens, full index and FAQ schema', () => {
  const page = read('src/pages/how-it-works.astro');
  // FAQ + Breadcrumb + WebPage JSON-LD
  assert.ok(page.includes("'@type': 'FAQPage'"));
  assert.ok(page.includes("'@type': 'BreadcrumbList'"));
  assert.ok(page.includes('mainEntity'));
  // 真工具截图文件都必须存在
  const shots = [...page.matchAll(/'\/guide\/([a-z0-9-]+\.jpg)'/g)].map((m) => m[1]);
  assert.ok(shots.length >= 6, `expected >= 6 screenshots, got ${shots.length}`);
  for (const f of shots) assert.ok(fs.existsSync(path.join(root, 'public/guide', f)), `missing public/guide/${f}`);
  // 页面按分类列出全部工具（内链枢纽）+ 站点级 FAQ 可展开
  assert.ok(page.includes('CATEGORIES.map'));
  assert.ok(page.includes('byCat(t.slug)') || page.includes('toolHref(t.slug)'));
  assert.ok(page.includes('FAQS.map'));
  // 全站导航/页脚有内页入口
  const layout = read('src/layouts/BaseLayout.astro');
  assert.ok(layout.includes('/how-it-works/'));
  const site = read('src/config/site.ts');
  assert.ok(site.includes("'/how-it-works/'"));
  // 工具总数与分类数量口径一致（页面文案动态取 tools.length）
  assert.ok(tools.length >= 80);
  assert.equal(CATEGORIES.reduce((n, c) => n + tools.filter((t) => t.category === c.id).length, 0), tools.length);
});

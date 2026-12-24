import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { infer } from '../src/lib/json-code.ts';
import { toKotlinDataClasses, toPythonDataclasses } from '../src/lib/json-code.ts';
import { tools } from '../src/data/tools.ts';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

test('Kotlin kotlinx.serialization output: @Serializable, @SerialName and imports', () => {
  const root = infer({ user: { 'user-name': 'Ada', val: 1 }, tags: ['a'] });
  const out = toKotlinDataClasses(root, 'User', { serializer: 'kotlinx' });
  assert.match(out, /^import kotlinx\.serialization\.SerialName\nimport kotlinx\.serialization\.Serializable\n\n@Serializable\ndata class User\(/);
  assert.match(out, /@Serializable\ndata class User2\(/);
  assert.match(out, /@SerialName\("user-name"\) val user_name: String/);
  // keyword properties keep backticks without a redundant annotation
  assert.match(out, /val `val`: Long/);
  assert.doesNotMatch(out, /@SerializedName/);
  // no renamed keys → no unused SerialName import
  const plain = toKotlinDataClasses(infer({ id: 1, name: 'x' }), 'Simple', { serializer: 'kotlinx' });
  assert.match(plain, /^import kotlinx\.serialization\.Serializable\n\n@Serializable\ndata class Simple\(/);
  assert.doesNotMatch(plain, /SerialName/);
  // default stays Gson-compatible
  assert.match(toKotlinDataClasses(infer({ 'user-name': 'a' }), 'Row'), /@SerializedName\("user-name"\)/);
});

test('Python Pydantic v2 output: BaseModel classes, Field aliases, Optional defaults, valid syntax', () => {
  const r = infer({ 'user-name': 'Ada', age: 30, vip: null, class: 1, address: { 'zip-code': '1' }, items: [{ sku: 'A' }] });
  for (const f of (r as any).fields) if (f.node.t === 'null') f.optional = true;
  const out = toPythonDataclasses(r, 'User', { model: 'pydantic' });
  assert.match(out, /^from __future__ import annotations\nfrom typing import Any, Optional\nfrom pydantic import BaseModel, Field\n\n/);
  assert.match(out, /class User\(BaseModel\):\n/);
  assert.match(out, /    user_name: str = Field\(alias="user-name"\)/);
  assert.match(out, /    age: int\n/);
  assert.match(out, /    vip: Optional\[Any\] = None/);
  assert.match(out, /    class_: int = Field\(alias="class"\)/);
  assert.match(out, /    address: Address\n/);
  assert.match(out, /    items: list\[Item\]/);
  assert.match(out, /class Address\(BaseModel\):\n    zip_code: str = Field\(alias="zip-code"\)/);
  assert.match(out, /class Item\(BaseModel\):\n    sku: str/);
  assert.doesNotMatch(out, /@dataclass/);
  // Optional + renamed key
  const optTree = infer({ 'nick-name': null }) as any;
  optTree.fields[0].optional = true;
  const opt = toPythonDataclasses(optTree, 'Row', { model: 'pydantic' });
  assert.match(opt, /nick_name: Optional\[Any\] = Field\(default=None, alias="nick-name"\)/);
  // null without the optional tick stays a required (nullable) Any field
  assert.match(toPythonDataclasses(infer({ 'nick-name': null }), 'Row', { model: 'pydantic' }), /nick_name: Any = Field\(alias="nick-name"\)/);
  // empty object model
  assert.match(toPythonDataclasses(infer({}), 'Empty', { model: 'pydantic' }), /class Empty\(BaseModel\):\n    pass/);
  // default stays dataclasses
  assert.match(toPythonDataclasses(infer({ a: 1 }), 'A'), /@dataclass\nclass A:/);

  // both outputs must compile as real Python
  const sample = JSON.stringify({ 'user-name': 'Ada', age: 30, note: null, class: 2, address: { 'zip-code': 'x' }, items: [{ sku: 'A' }] });
  const tree = infer(JSON.parse(sample));
  for (const f of (tree as any).fields) if (f.node.t === 'null') f.optional = true;
  for (const code of [toPythonDataclasses(tree, 'User'), toPythonDataclasses(tree, 'User', { model: 'pydantic' })]) {
    execFileSync('python3', ['-c', 'import sys; compile(sys.stdin.read(), "<gen>", "exec")'], { input: code });
  }
});

test('favicon generator: 192 and 512 PWA icons are generated and included in the HTML snippet', () => {
  const src = read('src/components/tools/FaviconGeneratorTool.astro');
  assert.ok(src.includes('const SIZES = [16, 32, 48, 180, 192, 512]'));
  assert.ok(src.includes('android-chrome-${size}x${size}.png'));
  assert.ok(src.includes('href="/android-chrome-192x192.png"'));
  assert.ok(src.includes('href="/android-chrome-512x512.png"'));
  const t = tools.find((x) => x.slug === 'favicon-generator')!;
  assert.ok(t.faq.some((f) => f.a.includes('512')));
});

test('ads: ads.txt, adsense account meta, loader on every page, AdSlot stays hidden without slot id', (t) => {
  assert.equal(read('public/ads.txt').trim(), 'google.com, pub-4539828417898921, DIRECT, f08c47fec0942fa0');
  const ad = read('src/components/AdSlot.astro');
  assert.ok(ad.includes('Boolean(slot)'), 'AdSlot must require a slot id');
  assert.ok(ad.includes("'ad_view'"), 'AdSlot should report ad_view when visible');
  if (!fs.existsSync(dist)) { t.skip('dist not built'); return; }
  assert.equal(read('dist/ads.txt').trim(), 'google.com, pub-4539828417898921, DIRECT, f08c47fec0942fa0');
  const home = read('dist/index.html');
  assert.match(home, /<meta name="google-adsense-account" content="ca-pub-4539828417898921">/);
  // v54: AdSense 脚本不直出，营销同意后由 /cookie-consent.js 动态注入
  assert.ok(home.includes('window.__AV_ADS_CLIENT__ = adsClient') && home.includes('const adsClient = "ca-pub-4539828417898921"'));
  assert.ok(home.includes('/cookie-consent.js?v='));
  assert.ok(!home.includes('pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'));
  assert.ok(!home.includes('class="ad-slot"'), 'no empty ad boxes while slot ids are empty');
  assert.ok(!read('dist/json-formatter/index.html').includes('class="ad-slot"'));
});

test('build output: every page loads GA4, tracks content_group and has the funnel events', (t) => {
  if (!fs.existsSync(dist)) { t.skip('dist not built'); return; }
  const pages: [string, string][] = [
    ['dist/index.html', 'home'],
    ['dist/json/index.html', 'category'],
    ['dist/json-formatter/index.html', 'tool'],
    ['dist/about/index.html', 'page'],
    ['dist/privacy/index.html', 'page'],
    ['dist/terms/index.html', 'page'],
    ['dist/404.html', 'page'],
    ['dist/json-to-kotlin/index.html', 'tool'],
    ['dist/dns-lookup/index.html', 'tool'],
  ];
  for (const [file, type] of pages) {
    const html = read(file);
    assert.ok(html.includes('const gaId = "G-FH50YWW2QB"') && html.includes('window.__AV_GA4__ = gaId'), `${file} missing GA4 id`);
    assert.ok(html.includes('/cookie-consent.js?v='), `${file} missing consent script`);
    assert.ok(!/<script[^>]+googletagmanager\.com\/gtag\/js/.test(html), `${file} loads gtag.js before consent`);
    assert.ok(html.includes('content_group'), `${file} missing content_group`);
    assert.ok(html.includes(`const pageType = "${type}";`), `${file} should be content_group=${type}`);
    for (const ev of ['tool_view', 'tool_start', 'tool_click', 'tool_download', 'link_click', 'faq_open']) {
      assert.ok(html.includes(`'${ev}'`), `${file} missing event ${ev}`);
    }
  }
  // tool page workspace carries category + mode for tool_view
  const jf = read('dist/json-formatter/index.html');
  assert.match(jf, /data-tool="json-formatter" data-tool-category="json" data-tool-mode="client"/);
  const dns = read('dist/dns-lookup/index.html');
  assert.match(dns, /data-tool="dns-lookup" data-tool-category="network" data-tool-mode="server"/);
  // link sections for link_click attribution; explanatory blocks live on the guide page
  assert.match(jf, /<section[^>]*data-track-section="related"[^>]*>/);
  assert.ok(jf.includes('href="/json-formatter/guide/"'));
  assert.ok(!jf.includes('data-track-section="faq"'));
  const jfg = read('dist/json-formatter/guide/index.html');
  assert.ok(jfg.includes('id="faq"') && jfg.includes('"@type":"FAQPage"') || (jfg.includes('id="faq"') && jfg.includes("'@type': 'FAQPage'")));
  assert.match(read('dist/index.html'), /data-track-section="tool_list"/);
  assert.match(read('dist/index.html'), /data-track-section="categories"/);
  assert.match(read('dist/json/index.html'), /data-track-section="category_list"/);
  // new generator options are in the built tool pages
  assert.ok(read('dist/json-to-kotlin/index.html').includes('class="jt-lib"'));
  assert.ok(read('dist/json-to-kotlin/index.html').includes('kotlinx.serialization'));
  assert.ok(read('dist/json-to-python/index.html').includes('class="jt-model"'));
  assert.ok(read('dist/json-to-python/index.html').includes('Pydantic v2'));
});

test('long-tail copy: key tools mention the target variant phrases', () => {
  const get = (slug: string) => tools.find((x) => x.slug === slug)!;
  assert.match(get('json-to-kotlin').title + get('json-to-kotlin').intro, /kotlinx\.serialization/);
  assert.match(get('json-to-python').title + get('json-to-python').intro, /Pydantic/);
  assert.match(get('jwt-encoder').title, /JWT Generator/);
  assert.match(get('favicon-generator').title, /192\/512|PWA/);
  assert.match(get('chmod-calculator').title, /Linux File Permissions/);
  const faqText = (slug: string) => get(slug).faq.map((f) => f.q + ' ' + f.a).join(' ');
  assert.ok(faqText('chmod-calculator').includes('chmod 755'));
  assert.ok(faqText('cron-expression-generator').includes('0 9 * * 1-5'));
  assert.ok(faqText('jwt-decoder').includes('without the secret'));
  assert.ok(faqText('bcrypt-generator').includes('$2y$'));
});

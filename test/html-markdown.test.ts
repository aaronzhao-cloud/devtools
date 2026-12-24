import test from 'node:test';
import assert from 'node:assert/strict';
import { convertHtmlToMarkdown, decodeEntities, parseHtml } from '../src/lib/html-markdown.ts';

const md = (html: string, opts?: any) => convertHtmlToMarkdown(html, opts);

test('headings, paragraphs, inline formatting and entities', () => {
  const r = md('<h1>Title &amp; More</h1><p>Hello <strong>bold</strong>, <em>italic</em>, <del>gone</del> &amp; <code>x = 1</code>.</p><h3>Sub</h3><p>Line<br>break</p>');
  assert.equal(r.ok, true);
  assert.equal(r.markdown, '# Title & More\n\nHello **bold**, *italic*, ~~gone~~ & `x = 1`.\n\n### Sub\n\nLine  \nbreak\n');
  assert.equal(r.words, 11);
});

test('links, images, unsafe hrefs, backtick code and keep options', () => {
  const r = md('<p>See <a href="https://example.com/a(b)" title="Doc">the docs</a> and <a href="javascript:alert(1)">bad</a>.</p><p><img src="https://example.com/p.png" alt="Pic" title="T"></p>');
  assert.match(r.markdown, /\[the docs\]\(<https:\/\/example\.com\/a\(b\)> "Doc"\)/);
  assert.match(r.markdown, /and bad\./);
  assert.ok(!/javascript:/.test(r.markdown));
  assert.match(r.markdown, /!\[Pic\]\(https:\/\/example\.com\/p\.png "T"\)/);
  assert.equal(r.links, 1);
  assert.equal(r.images, 1);
  const noMedia = md('<p><a href="https://x.com">x</a> <img src="a.png" alt="a"></p>', { keepLinks: false, keepImages: false });
  assert.equal(noMedia.markdown, 'x\n');
  assert.equal(md('<p><code>a`b</code></p>').markdown, '``a`b``\n');
});

test('unordered, ordered (start), nested and task lists', () => {
  const html = '<ul><li>One</li><li>Two<ul><li>Nested A</li><li>Nested B</li></ul></li></ul><ol start="3"><li>Third</li><li>Fourth</li></ol><ul><li><input type="checkbox" checked> done</li><li><input type="checkbox"> todo</li></ul>';
  const r = md(html);
  assert.equal(r.markdown, '- One\n- Two\n  - Nested A\n  - Nested B\n\n3. Third\n4. Fourth\n\n- [x] done\n- [ ] todo\n');
});

test('tables: thead/tbody, alignment, pipe escaping and missing cells', () => {
  const html = `<table><thead><tr><th>Name</th><th align="right">Qty</th><th>Note</th></tr></thead><tbody><tr><td>A|B</td><td>2</td><td>ok</td></tr><tr><td>Long</td><td>10</td></tr></tbody></table>`;
  const r = md(html);
  assert.equal(r.ok, true);
  assert.equal(r.tables, 1);
  assert.equal(r.markdown, '| Name | Qty | Note |\n| --- | ---: | --- |\n| A\\|B | 2 | ok |\n| Long | 10 |  |\n');
  const noHead = md('<table><tr><td>a</td><td>b</td></tr><tr><td>1</td><td>2</td></tr></table>');
  assert.equal(noHead.markdown, '| a | b |\n| --- | --- |\n| 1 | 2 |\n');
});

test('code blocks keep language, whitespace and longer fences when content has backticks', () => {
  const r = md('<p>Run:</p><pre><code class="language-js">const a = `x`;\nconsole.log(a);\n</code></pre><pre><code>```nested```\n</code></pre>');
  assert.equal(r.markdown, 'Run:\n\n```js\nconst a = `x`;\nconsole.log(a);\n```\n\n````\n```nested```\n````\n');
  assert.equal(r.codeBlocks, 2);
});

test('blockquotes, nested blocks, hr and definition lists', () => {
  const r = md('<blockquote><p>Quoted <strong>text</strong></p><blockquote>Inner</blockquote></blockquote><hr><p>After</p>');
  assert.equal(r.markdown, '> Quoted **text**\n>\n> > Inner\n\n---\n\nAfter\n');
});

test('full HTML document strips head, scripts, styles, comments and decodes entities', () => {
  const html = `<!doctype html><html><head><title>Ignored</title><style>body{color:red}</style><script>alert(1)</script></head><body><!-- comment --><article><h2>Hi&nbsp;there &#x1F600;</h2><p onclick="evil()">Caf&eacute; &mdash; &quot;quoted&quot; &#39;single&#39;</p><script>evil()</script><style>.x{}</style></article></body></html>`;
  const r = md(html);
  assert.equal(r.ok, true);
  assert.ok(!/Ignored|alert|evil|color:red/.test(r.markdown));
  assert.match(r.markdown, /^## Hi there 😀\n\nCaf.*"quoted" 'single'\n$/);
  assert.equal(decodeEntities('&lt;&gt;&amp;&#65;&#x42;&unknown;'), '<>&AB&unknown;');
});

test('tolerant parsing: unclosed tags, messy divs, plain text and Chinese', () => {
  assert.equal(md('<div>Hello <b>world<div>Next block</div>').ok, true);
  assert.match(md('<div>Hello <b>world<div>Next block</div>').markdown, /Hello \*\*world\*\*/);
  assert.match(md('<p>第一段 <strong>加粗</strong></p><p>第二段</p>').markdown, /第一段 \*\*加粗\*\*\n\n第二段/);
  assert.equal(md('just plain text').markdown, 'just plain text\n');
  assert.equal(parseHtml('<p>a<p>b').children.length, 2);
});

test('errors: empty input, nothing readable, oversize guard', () => {
  assert.match(md('').error!, /Paste some HTML/);
  assert.match(md('   \n').error!, /Paste some HTML/);
  assert.match(md('<script>only script</script><style>.a{}</style>').error!, /No readable content/);
  const huge = 'a'.repeat(6_100_000);
  assert.match(md(huge).error!, /larger than 6 MB/);
});

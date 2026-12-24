import test from 'node:test';
import assert from 'node:assert/strict';
import { convertMarkdownToHtml, sanitizeMarkdownHtml, buildPreviewDocument } from '../src/lib/markdown-html.ts';

test('GFM headings, tables, task lists and fenced code render correctly', () => {
  const md = '# Title\n\nParagraph with **bold**, *em* and `code`.\n\n- [x] done\n- [ ] todo\n\n| Name | Qty |\n|:-----|----:|\n| A | 2 |\n\n```js\nconst x = 1;\n```\n';
  const r = convertMarkdownToHtml(md);
  assert.equal(r.ok, true);
  assert.match(r.html, /<h1>Title<\/h1>/);
  assert.match(r.html, /<strong>bold<\/strong>/);
  assert.match(r.html, /<input type="checkbox" disabled checked>/);
  assert.match(r.html, /<input type="checkbox" disabled>/);
  assert.match(r.html, /<table>[\s\S]*<th align="left">Name<\/th>[\s\S]*<th align="right">Qty<\/th>/);
  assert.match(r.html, /<pre><code class="language-js">const x = 1;\n<\/code><\/pre>/);
  assert.equal(r.tables, 1);
  assert.equal(r.tasks, 2);
  assert.equal(r.codeBlocks, 1);
  assert.equal(r.headings, 1);
  assert.equal(r.removed.tags, 0);
  assert.equal(r.removed.attributes, 0);
  assert.equal(r.removed.unsafeUrls, 0);
});

test('links and images are kept, with titles', () => {
  const r = convertMarkdownToHtml('[OpenAI](https://openai.com "Site") and ![Pic](https://example.com/a.png "Alt")');
  assert.match(r.html, /<a href="https:\/\/openai\.com" title="Site">OpenAI<\/a>/);
  assert.match(r.html, /<img src="https:\/\/example\.com\/a\.png" alt="Pic" title="Alt">/);
  assert.equal(r.links, 1);
  assert.equal(r.images, 1);
});

test('XSS: raw script, event handlers, javascript: links and data: images are neutralized', () => {
  const md = `<script>alert(1)</script>\n\nHello <img src=x onerror=alert(2)> <b onclick="evil()">bold</b>\n\n[x](javascript:alert(3)) [ok](https://ok.com)\n\n![bad](data:text/html;base64,PHNjcmlwdD4=) ![good](data:image/png;base64,iVBORw0KGgo=)\n\n<iframe src="https://evil.com"></iframe>\n\n<a href="  JaVaScRiPt:alert(4)">raw</a>\n\n[css](java&#x09;script:alert(5))`;
  const r = convertMarkdownToHtml(md);
  assert.equal(r.ok, true);
  assert.ok(!/<script/i.test(r.html));
  assert.ok(!/onerror|onclick/i.test(r.html));
  assert.ok(!/javascript:/i.test(r.html));
  assert.ok(!/<iframe/i.test(r.html));
  assert.ok(!/data:text\/html/i.test(r.html));
  assert.match(r.html, /<a href="#" title="">?x<\/a>|<a href="#">x<\/a>/);
  assert.match(r.html, /<a href="https:\/\/ok\.com">ok<\/a>/);
  assert.match(r.html, /<strong>bold<\/strong>/);
  assert.match(r.html, /src="data:image\/png;base64,iVBORw0KGgo="/);
  assert.ok(r.removed.tags >= 2);
  assert.ok(r.removed.attributes >= 2);
  assert.ok(r.removed.unsafeUrls >= 3);
});

test('sanitizer handles raw HTML edge cases: comments, unknown tags, unclosed tags, meta refresh', () => {
  const { html, removed } = sanitizeMarkdownHtml('<div class="x"><p>Hi <span style="color:red">there</span><br/></p></div><!-- secret --><meta http-equiv="refresh" content="0;url=https://evil.com"><p>unclosed <strong>bold');
  assert.equal(html, '<p>Hi there<br></p><p>unclosed <strong>bold</strong></p>');
  assert.ok(removed.tags >= 4);
  assert.equal(sanitizeMarkdownHtml('<a href="vbscript:msgbox(1)">x</a>').html, '<a href="#">x</a>');
  assert.equal(sanitizeMarkdownHtml('<img src="https://x.com/a.png" alt="a" width="10" onload="x()">').html, '<img src="https://x.com/a.png" alt="a">');
});

test('errors for empty input and script-only input; stats counted', () => {
  assert.match(convertMarkdownToHtml('  \n').error!, /Paste some Markdown/);
  assert.match(convertMarkdownToHtml('<script>alert(1)</script>').error!, /Nothing left after sanitizing/);
  const r = convertMarkdownToHtml('## A\n\n### B\n\n[1](https://a.com) [2](https://b.com)\n\n| a |\n| - |\n| 1 |\n\n```\ncode\n```');
  assert.equal(r.headings, 2);
  assert.equal(r.links, 2);
  assert.equal(r.tables, 1);
  assert.equal(r.codeBlocks, 1);
  assert.ok(r.words > 0);
});

test('preview document is self-contained and escapes nothing dangerous inside body', () => {
  const doc = buildPreviewDocument('<p>Hi</p>', { dark: false });
  assert.match(doc, /^<!doctype html>/);
  assert.match(doc, /background:#ffffff/);
  assert.match(doc, /<body><p>Hi<\/p><\/body>/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cssFormatDownloadName,
  cssErrorSnippet,
  cssLineColumnAt,
  formatCssDocument,
  highlightCssLines,
} from '../src/lib/css-formatter.ts';

const SAMPLE = `.card,.btn{display:flex;gap:12px;padding:16px 20px;background:#fff}
.card:hover{transform:translateY(-1px)}
@media (max-width:640px){.card,.btn{flex-direction:column;padding:12px}}
@import url("tokens.css");`;

test('css formatter: expands rules, splits selectors and indents media queries', () => {
  const r = formatCssDocument(SAMPLE);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.match(r.output, /^\.card,\n\.btn \{\n  display: flex;\n  gap: 12px;\n  padding: 16px 20px;\n  background: #fff;\n\}/);
  assert.match(r.output, /\n\n\.card:hover \{\n  transform: translateY\(-1px\);\n\}/);
  assert.match(r.output, /\n\n@media \(max-width: 640px\) \{\n  \.card,\n  \.btn \{\n    flex-direction: column;\n    padding: 12px;\n  \}\n\}/);
  assert.match(r.output, /@import url\("tokens\.css"\);/);
  assert.ok(r.output.endsWith('\n'));
  assert.equal(r.stats.rules, 3);
  assert.equal(r.stats.atRules, 2);
  assert.equal(r.stats.selectors, 5);
  assert.equal(r.stats.declarations, 7);
});

test('css formatter: indent, selector and blank-line options are honoured', () => {
  const r = formatCssDocument('.a,.b{color:red}.c{margin:0}', {
    indent: '4',
    selectorPerLine: false,
    blankLineBetweenRules: false,
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.output, '.a, .b {\n    color: red;\n}\n.c {\n    margin: 0;\n}\n');
  const tab = formatCssDocument('.a{color:red}', { indent: 'tab' });
  assert.equal(tab.ok, true);
  if (tab.ok) assert.match(tab.output, /\n\tcolor: red;/);
});

test('css formatter: nested rules, & selectors and keyframes format cleanly', () => {
  const src = '.card{padding:8px;&:hover{color:red}.title{font-weight:700}@media (min-width:600px){padding:16px}}';
  const r = formatCssDocument(src, { blankLineBetweenRules: false });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(
    r.output,
    '.card {\n  padding: 8px;\n  &:hover {\n    color: red;\n  }\n  .title {\n    font-weight: 700;\n  }\n  @media (min-width: 600px) {\n    padding: 16px;\n  }\n}\n',
  );
  const kf = formatCssDocument('@keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}}', { blankLineBetweenRules: false });
  assert.equal(kf.ok, true);
  if (kf.ok) assert.match(kf.output, /@keyframes pulse \{\n  0%,\n  100% \{\n    opacity: 1;\n  \}\n  50% \{\n    opacity: \.5;\n  \}\n\}/);
});

test('css formatter: sort properties and strip comments are opt-in', () => {
  const src = '/* note */ .x{z-index:1;color:red;background:#fff;--x: 1px}';
  const plain = formatCssDocument(src);
  assert.equal(plain.ok, true);
  if (!plain.ok) return;
  assert.match(plain.output, /\/\* note \*\//);
  assert.ok(plain.output.indexOf('z-index') < plain.output.indexOf('background'));
  const sorted = formatCssDocument(src, { sortProperties: true, stripComments: true });
  assert.equal(sorted.ok, true);
  if (!sorted.ok) return;
  assert.ok(!sorted.output.includes('note'));
  assert.equal(
    sorted.output,
    '.x {\n  --x: 1px;\n  background: #fff;\n  color: red;\n  z-index: 1;\n}\n',
  );
});

test('css minifier: strips comments, whitespace and trailing semicolons safely', () => {
  const src = `/*! Theme v1 */
/* note */
.card .title > a :hover {
  margin: 0 auto;
  width: calc(100% - 2rem);
  content: "a; b}";
}
@media (max-width: 600px) and (min-width: 100px) { .card { padding: 12px; } }`;
  const r = formatCssDocument(src, { mode: 'min' });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(
    r.output,
    '/*! Theme v1 */.card .title>a :hover{margin:0 auto;width:calc(100% - 2rem);content:"a; b}"}@media(max-width:600px) and (min-width:100px){.card{padding:12px}}',
  );
  assert.ok(!r.output.includes('note'));
  assert.ok(!r.output.includes(';}'));
});

test('css minifier: keeps license comments optional and semicolons before nested rules', () => {
  const src = '/*! MIT */ /* drop */ .card{color:red;&:hover{color:blue}}';
  const keep = formatCssDocument(src, { mode: 'min' });
  assert.equal(keep.ok, true);
  if (keep.ok) assert.equal(keep.output, '/*! MIT */.card{color:red;&:hover{color:blue}}');
  const drop = formatCssDocument(src, { mode: 'min', keepLicenseComments: false });
  assert.equal(drop.ok, true);
  if (drop.ok) assert.equal(drop.output, '.card{color:red;&:hover{color:blue}}');
});

test('css round-trip: minify(format(css)) matches direct minify', () => {
  const src = '.x,.y{a:1;b:2}@media screen and (max-width:500px){.z{c:3}}';
  const f = formatCssDocument(src);
  assert.equal(f.ok, true);
  if (!f.ok) return;
  const a = formatCssDocument(src, { mode: 'min' });
  const b = formatCssDocument(f.output, { mode: 'min' });
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  if (a.ok && b.ok) assert.equal(a.output, b.output);
});

test('css formatter: reports exact line and column for brace, string, comment and paren errors', () => {
  const open = formatCssDocument('.a {\n  color: red;\n');
  assert.equal(open.ok, false);
  if (!open.ok) {
    assert.match(open.message, /Unbalanced braces/);
    assert.equal(open.line, 1);
    assert.equal(open.column, 4);
    assert.match(open.snippet, /> 1 \| \.a \{/);
  }
  const close = formatCssDocument('.a { color: red; }\n}');
  assert.equal(close.ok, false);
  if (!close.ok) {
    assert.match(close.message, /Unexpected closing brace/);
    assert.equal(close.line, 2);
    assert.equal(close.column, 1);
  }
  const str = formatCssDocument('.a {\n  content: "oops;\n}');
  assert.equal(str.ok, false);
  if (!str.ok) {
    assert.match(str.message, /Unclosed string/);
    assert.equal(str.line, 2);
    assert.equal(str.column, 12);
  }
  const com = formatCssDocument('/* never closed');
  assert.equal(com.ok, false);
  if (!com.ok) assert.match(com.message, /Unclosed comment/);
  const paren = formatCssDocument('.a { width: calc(100% - 2px; }');
  assert.equal(paren.ok, false);
  if (!paren.ok) assert.match(paren.message, /Unclosed parenthesis|Unexpected closing brace/);
  const empty = formatCssDocument('   \n  ');
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.line, 1);
});

test('css formatter: keeps descendant selector space and url/string contents intact', () => {
  const src = 'a :hover{background:url("img/a b.png");color:red}';
  const f = formatCssDocument(src);
  assert.equal(f.ok, true);
  if (f.ok) assert.match(f.output, /^a :hover \{\n  background: url\("img\/a b\.png"\);/);
  const m = formatCssDocument(src, { mode: 'min' });
  assert.equal(m.ok, true);
  if (m.ok) assert.equal(m.output, 'a :hover{background:url("img/a b.png");color:red}');
});

test('css download names follow format/minify mode', () => {
  assert.equal(cssFormatDownloadName('', 'format'), 'styles.formatted.css');
  assert.equal(cssFormatDownloadName('', 'min'), 'styles.min.css');
  assert.equal(cssFormatDownloadName('theme.css', 'format'), 'theme.formatted.css');
  assert.equal(cssFormatDownloadName('theme.min.css', 'format'), 'theme.css');
  assert.equal(cssFormatDownloadName('theme.css', 'min'), 'theme.min.css');
  assert.equal(cssFormatDownloadName('theme.min.css', 'min'), 'theme.min.css');
  assert.equal(cssFormatDownloadName('raw.txt', 'min'), 'raw.txt.min.css');
});

test('css highlighter escapes markup and tags properties inside blocks', () => {
  const lines = highlightCssLines('.x[data-x="<b>"] {\n  color: "red <blue>";\n}');
  assert.equal(lines.length, 3);
  assert.ok(lines[0].includes('&lt;b&gt;'));
  assert.ok(!lines[0].includes('<b>'));
  assert.ok(lines[1].includes('cfm-t-property'));
  assert.ok(lines[1].includes('cfm-t-string'));
  assert.ok(lines[1].includes('&lt;blue&gt;'));
});

test('css line/column and snippet helpers handle offsets past the end', () => {
  const text = 'a{b:c}\nd{e:f}';
  assert.deepEqual(cssLineColumnAt(text, 0), { line: 1, column: 1 });
  assert.deepEqual(cssLineColumnAt(text, 7), { line: 2, column: 1 });
  assert.deepEqual(cssLineColumnAt(text, 999), { line: 2, column: 7 });
  assert.match(cssErrorSnippet(text, 7), /> 2 \| d\{e:f\}/);
});
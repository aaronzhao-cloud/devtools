import test from 'node:test';
import assert from 'node:assert/strict';
import { minifyHtml, formatHtml, minifyJs, formatJs, minifyCssText } from '../src/lib/html-minifier.ts';

test('minifyHtml: removes comments and collapses whitespace but keeps block structure', () => {
  const html = `<!DOCTYPE html>
  <html>
    <head>
      <!-- remove me -->
      <!--[if IE]><link rel="x"><![endif]-->
    </head>
    <body>
      <div class="card">
        <h1>  Hello   <span>world</span>  </h1>
        <p>a &amp; b</p>
      </div>
    </body>
  </html>`;
  const r = minifyHtml(html);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(!r.value.includes('remove me'));
  assert.ok(r.value.includes('<!--[if IE]>'));
  assert.ok(r.value.includes('<h1>Hello <span>world</span></h1>'));
  assert.ok(r.value.includes('<p>a &amp; b</p>'));
  assert.ok(r.after < r.before);
  assert.ok(!/>\s+</.test(r.value));
});

test('minifyHtml: preserves pre/textarea and minifies inline style/js/ld+json', () => {
  const html = `<style>  body { color : red;  margin: 0; } </style>
<pre>  keep
    me  </pre>
<textarea>  raw   text </textarea>
<script>const x = 1;\n// note\nconsole.log( x );</script>
<script type="application/ld+json">{ "@context": "https://schema.org", "@type": "FAQPage" }</script>`;
  const r = minifyHtml(html);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.value.includes('<style>body{color:red;margin:0}</style>'));
  assert.ok(r.value.includes('<pre>  keep\n    me  </pre>'));
  assert.ok(r.value.includes('<textarea>  raw   text </textarea>'));
  assert.ok(r.value.includes('<script>const x=1;console.log(x);</script>'));
  assert.ok(r.value.includes('<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage"}</script>'));
});

test('minifyHtml: can keep comments and strip attribute quotes', () => {
  const r = minifyHtml('<div class="card" id="main" data-x="a b"> <!-- keep --> </div>', { removeComments: false, removeAttributeQuotes: true });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.value.includes('<!-- keep -->'));
  assert.ok(r.value.includes('<div class=card id=main data-x="a b">'));
});

test('minifyHtml: rejects empty input', () => {
  assert.equal(minifyHtml('').ok, false);
  assert.equal(minifyHtml('  \n ').ok, false);
});

test('minifyJs: strips comments, compresses spacing and protects strings, templates and regex', () => {
  const src = `
    function add(a, b) {
      // line comment
      /* block comment */
      const re = /a b\\/c/g;
      const s = "hello   world";
      const t = \`x \${ a + b }  y\`;
      return a + b + re.source.length + s.length + t.length;
    }`;
  const r = minifyJs(src);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(!r.value.includes('comment'));
  assert.ok(r.value.includes('/a b\\/c/g'));
  assert.ok(r.value.includes('"hello   world"'));
  assert.ok(r.value.includes('`x ${ a + b }  y`'));
  new Function(r.value); // still valid JavaScript
  assert.ok(r.after < r.before);
});

test('minifyJs: keeps ASI-significant newlines and spaces between operators', () => {
  const r = minifyJs('let a = 1\nlet b = 2\na = b\n++a\nreturn'.replace('return', 'x = a + +b; console.log(x)'));
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.value.includes('let a=1\nlet b=2'));
  assert.ok(r.value.includes('a=b\n++a'));
  assert.ok(r.value.includes('x=a+ +b'));
  new Function(r.value);
});

test('minifyJs: keeps license comments when asked and handles empty input', () => {
  const r = minifyJs('/*! license */\nconst x = 1; /* drop */', { keepLicense: true });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.ok(r.value.includes('/*! license */'));
    assert.ok(!r.value.includes('drop'));
  }
  assert.equal(minifyJs('  ').ok, false);
  assert.equal(minifyJs('const s = "unterminated').ok, false);
});

test('formatJs: produces readable, re-parseable code', () => {
  const r = formatJs('function hi(a){if(a>1){return`x${a+1}`;}else{return /a\\/b/.test("a/b");}}');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.value.includes('  if (a > 1) {'));
  assert.ok(r.value.includes('} else {'));
  new Function(r.value);
  const min = minifyJs(r.value);
  assert.equal(min.ok, true);
});

test('formatHtml: indents nested blocks and keeps raw content', () => {
  const r = formatHtml('<html><body><div class="x"><h1>Hello <b>world</b></h1><p>Text</p><pre>  a\n b</pre></div></body></html>');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.value.includes('  <body>'));
  assert.ok(r.value.includes('    <div class="x">'));
  assert.ok(r.value.includes('      <p>'));
  assert.ok(r.value.includes('  a\n b'));
  assert.ok(r.value.includes('</html>\n'));
  assert.equal(formatHtml('').ok, false);
});

test('minifyCssText: delegates to the CSS minifier', () => {
  const r = minifyCssText('/* c */ body { color : red;  margin: 0 auto; }');
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value, 'body{color:red;margin:0 auto}');
  assert.equal(minifyCssText('').ok, false);
});
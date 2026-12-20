import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCss, minifyCss } from '../src/lib/markup.ts';

test('css format: declarations, selectors and nested @media get indented', () => {
  const r = formatCss('.a{color:red;margin:0 auto} h1:hover{font-family:"Open Sans", sans-serif;}');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(
    r.value,
    '.a {\n  color: red;\n  margin: 0 auto;\n}\n\nh1:hover {\n  font-family: "Open Sans", sans-serif;\n}\n',
  );
});

test('css format: @media keeps its prelude on one line and indents inner rules', () => {
  const r = formatCss('@media (max-width:600px) and (min-width:100px){.a > b,.c{color:red}}');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.match(r.value, /^@media \(max-width: 600px\) and \(min-width: 100px\) \{\n  \.a > b, \.c \{\n    color: red;\n  \}\n\}\n$/);
});

test('css format: respects custom indent, keeps strings/calc and top-level @import', () => {
  const r = formatCss('@import url("x.css"); .a{width:calc(100% - 10px);content:"a; b}"}', '    ');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.match(r.value, /@import url\("x\.css"\);/);
  assert.match(r.value, /\n {4}width: calc\(100% - 10px\);/);
  // The "}" inside the string must not end the block early.
  assert.match(r.value, /content: "a; b\}";/);
});

test('css format: reports unbalanced braces, unclosed strings and comments', () => {
  const open = formatCss('.a { color: red');
  assert.equal(open.ok, false);
  if (!open.ok) assert.match(open.message, /Unbalanced braces/);
  const close = formatCss('.a { color: red } }');
  assert.equal(close.ok, false);
  if (!close.ok) assert.match(close.message, /Unexpected closing brace/);
  const str = formatCss('.a { content: "oops }');
  assert.equal(str.ok, false);
  if (!str.ok) assert.match(str.message, /Unclosed string/);
  const com = formatCss('/* never closed');
  assert.equal(com.ok, false);
  if (!com.ok) assert.match(com.message, /Unclosed comment/);
  const empty = minifyCss('   ');
  assert.equal(empty.ok, false);
});

test('css minify: strips comments and whitespace, keeps calc spacing and required keyword spaces', () => {
  const src = '@media (max-width: 600px) and (min-width: 100px) { .a > b , .c { color : red ; margin: calc(100% - 10px); } } /* note */ h1:hover { padding: 0 1px ; }';
  const r = minifyCss(src);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value, '@media(max-width:600px) and (min-width:100px){.a>b,.c{color:red;margin:calc(100% - 10px)}}h1:hover{padding:0 1px}');
  assert.ok(!r.value.includes('note'));
  assert.ok(!r.value.includes(';}'));
});

test('css minify: keeps license comments and drops ; before }', () => {
  const r = minifyCss('/*! keep */ .a { color: red; background: url("a b.png"); }');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value, '/*! keep */.a{color:red;background:url("a b.png")}');
});

test('css round-trip: format then minify equals direct minify', () => {
  const src = '.x,.y{a:1;b:2}@media screen and (max-width:500px){.z{c:3}}';
  const f = formatCss(src);
  assert.equal(f.ok, true);
  if (!f.ok) return;
  const m1 = minifyCss(src);
  const m2 = minifyCss(f.value);
  assert.equal(m1.ok && m2.ok && m1.value, m2.ok ? m2.value : '');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlToJsx, toJsxAttrName, cssStyleToJsxObject } from '../src/lib/html-to-jsx.ts';

test('html-to-jsx: renames HTML attributes and leaves data-/aria- untouched', () => {
  const r = htmlToJsx('<label for="email" class="field" tabindex="0" data-id="7" aria-hidden="true" maxlength="20">Email</label>');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes('htmlFor="email"'));
  assert.ok(r.code.includes('className="field"'));
  assert.ok(r.code.includes('tabIndex="0"'));
  assert.ok(r.code.includes('data-id="7"'));
  assert.ok(r.code.includes('aria-hidden="true"'));
  assert.ok(r.code.includes('maxLength="20"'));
  assert.ok(!r.code.includes('class='));
  assert.equal(toJsxAttrName('stroke-width'), 'strokeWidth');
  assert.equal(toJsxAttrName('ARIA-LABEL'), 'aria-label');
});

test('html-to-jsx: converts inline style strings into JSX objects', () => {
  const r = htmlToJsx('<div style="color: red; font-size: 14px; -webkit-transform: scale(1); --brand: #fff; background-image: url(a;b.png)">x</div>');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes("style={{ color: 'red', fontSize: '14px', WebkitTransform: 'scale(1)', '--brand': '#fff', backgroundImage: 'url(a;b.png)' }}"));
  assert.equal(r.stats.styles, 1);
  const bad = cssStyleToJsxObject(';;');
  assert.equal(bad.count, 0);
});

test('html-to-jsx: turns event attributes into arrow functions', () => {
  const r = htmlToJsx('<button onclick="alert(\'hi\')" onkeydown="if(e.key===\'Escape\') close()">Go</button>');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes("onClick={() => { alert('hi') }}"));
  assert.ok(r.code.includes('onKeyDown={() => {'));
  assert.equal(r.stats.events, 2);
});

test('html-to-jsx: self-closes void and empty elements, escapes braces in text', () => {
  const r = htmlToJsx('<div><img src="a.png" alt=""><br><input type="text" disabled><span></span><p>Use {x} and {y}</p></div>');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes('<img src="a.png" alt="" />'));
  assert.ok(r.code.includes('<br />'));
  assert.ok(r.code.includes('<input type="text" disabled />'));
  assert.ok(r.code.includes('<span></span>'));
  assert.ok(r.code.includes('Use &#123;x&#125; and &#123;y&#125;'));
});

test('html-to-jsx: converts comments and wraps multiple roots in a fragment', () => {
  const r = htmlToJsx('<!-- note --><h1>Title</h1><p>Body</p>');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes('{/* note */}'));
  assert.ok(r.code.includes('<>'));
  assert.ok(r.code.includes('</>'));
  assert.ok(r.warnings.some((w) => /fragment/i.test(w)));
});

test('html-to-jsx: optional function component wrapper with validation', () => {
  const r = htmlToJsx('<div class="hero"><h1>Hi</h1></div>', { wrapper: true, componentName: 'HeroCard' });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.startsWith('export default function HeroCard() {\n  return (\n'));
  assert.ok(r.code.trimEnd().endsWith('}'));
  const bad = htmlToJsx('<p>x</p>', { wrapper: true, componentName: 'not valid' });
  assert.equal(bad.ok, true);
  if (bad.ok) {
    assert.ok(bad.code.includes('export default function Component()'));
    assert.ok(bad.warnings.some((w) => /Component name/.test(w)));
  }
});

test('html-to-jsx: renames input value to defaultValue and handles inline script/style', () => {
  const r = htmlToJsx('<div><input value="ab"><style>.a{color:red}</style><script>console.log("`x`")</script></div>');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes('defaultValue="ab"'));
  assert.ok(r.warnings.some((w) => /defaultValue/.test(w)));
  assert.ok(r.code.includes('dangerouslySetInnerHTML={{ __html: `.a{color:red}` }}'));
  assert.ok(r.code.includes('dangerouslySetInnerHTML={{ __html: `console.log("\\`x\\`")` }}'));
  assert.ok(r.warnings.filter((w) => /dangerouslySetInnerHTML/.test(w)).length === 2);
});

test('html-to-jsx: handles attribute values containing quotes or braces', () => {
  const r = htmlToJsx(`<div title='say "hi"' data-json='{"a":1}'></div>`);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes(`title={"say \\"hi\\""}`) || r.code.includes(`title={'say "hi"'}`));
  assert.ok(r.code.includes(`data-json={'{"a":1}'}`));
});

test('html-to-jsx: tolerates unclosed tags, doctype, and rejects empty / element-free input', () => {
  const r = htmlToJsx('<!DOCTYPE html><div><p>one<p>two</div>');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.warnings.some((w) => /DOCTYPE/.test(w)));
  assert.ok(r.code.includes('<p>one</p>'));
  assert.ok(r.code.includes('<p>two</p>'));
  assert.equal(htmlToJsx('').ok, false);
  assert.equal(htmlToJsx('   ').ok, false);
  assert.equal(htmlToJsx('just plain text').ok, false);
});
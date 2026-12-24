import test from 'node:test';
import assert from 'node:assert/strict';
import { validateXml, xmlElementCounts } from '../src/lib/xml-validate.ts';

const SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://codetiny.org/</loc><priority>1.0</priority></url>
  <url><loc>https://codetiny.org/json-formatter/</loc></url>
</urlset>`;

test('xml-validate: valid sitemap with declaration, namespace and CDATA', () => {
  const r = validateXml(SITEMAP);
  assert.equal(r.ok, true);
  assert.equal(r.errors.length, 0);
  assert.equal(r.stats.root, 'urlset');
  assert.equal(r.stats.elements, 6);
  assert.equal(r.stats.maxDepth, 3);
  assert.deepEqual(r.stats.namespaces, ['http://www.sitemaps.org/schemas/sitemap/0.9']);
  const c = validateXml('<a><![CDATA[if (x < y) & true]]></a>');
  assert.equal(c.ok, true);
});

test('xml-validate: reports mismatched and unclosed tags with line numbers', () => {
  const a = validateXml('<root>\n  <a>1</b>\n</root>');
  assert.equal(a.ok, false);
  assert.equal(a.errors[0].line, 2);
  assert.match(a.errors[0].message, /expected <\/a> but found <\/b>/);
  const b = validateXml('<root>\n  <a>1');
  assert.equal(b.ok, false);
  const msgs = b.errors.map((e) => e.message).join(' ');
  assert.match(msgs, /Unclosed element <a>/);
  assert.match(msgs, /Unclosed element <root>/);
  assert.ok(b.errors.some((e) => e.line === 2));
});

test('xml-validate: catches duplicate roots, text outside root and extra closing tags', () => {
  assert.equal(validateXml('<a/><b/>').ok, false);
  assert.match(validateXml('<a/><b/>').errors[0].message, /Multiple root elements/);
  assert.match(validateXml('<a/> trailing').errors[0].message, /after the root element closes/);
  assert.match(validateXml('leading <a/>').errors[0].message, /before the root element/);
  assert.match(validateXml('<a>x</a></a>').errors[0].message, /no element is open/);
});

test('xml-validate: attribute errors — unquoted values, duplicates, missing equals', () => {
  const unq = validateXml('<a href=foo>bar</a>');
  assert.equal(unq.ok, false);
  assert.match(unq.errors[0].message, /must be quoted/);
  const dup = validateXml('<a x="1" x="2"/>');
  assert.equal(dup.ok, false);
  assert.match(dup.errors[0].message, /Duplicate attribute x/);
  const noEq = validateXml('<a disabled/>');
  assert.equal(noEq.ok, false);
  assert.match(noEq.errors[0].message, /missing '= "value"'/);
  const lt = validateXml('<a title="x < y"/>');
  assert.equal(lt.ok, false);
  assert.match(lt.errors[0].message, /not allowed in attribute/);
});

test('xml-validate: entity checks distinguish bare & from undefined entities', () => {
  const bare = validateXml('<a>Tom & Jerry</a>');
  assert.equal(bare.ok, false);
  assert.match(bare.errors[0].message, /Unescaped '&'/);
  const undef = validateXml('<a>&nbsp;</a>');
  assert.equal(undef.ok, false);
  assert.match(undef.errors[0].message, /Undefined entity &nbsp;/);
  const good = validateXml('<a>&amp; &lt; &#169; &#x1F600; &quot;x&quot;</a>');
  assert.equal(good.ok, true);
});

test('xml-validate: XML declaration must be first; comments cannot contain --; CDATA outside root', () => {
  assert.equal(validateXml(' <?xml version="1.0"?><a/>').ok, false);
  assert.equal(validateXml('<!-- a -- b --><a/>').ok, false);
  assert.equal(validateXml('<![CDATA[x]]><a/>').ok, false);
  assert.equal(validateXml('<!-- fine --><a/><!-- also fine -->').ok, true);
});

test('xml-validate: warns about undeclared namespace prefixes but stays valid', () => {
  const r = validateXml('<x:root><x:child/></x:root>');
  assert.equal(r.ok, true);
  assert.match(r.warnings[0].message, /without an xmlns:x declaration/);
  const ok = validateXml('<x:root xmlns:x="urn:demo"><x:child/></x:root>');
  assert.equal(ok.ok, true);
  assert.equal(ok.warnings.length, 0);
});

test('xml-validate: handles DOCTYPE with internal subset, text before/after and empty input', () => {
  const doc = `<?xml version="1.0"?>
<!DOCTYPE note [
  <!ELEMENT note (to, body)>
  <!ENTITY writer "Ada">
]>
<note><to>Tove</to><body>Hi</body></note>`;
  const r = validateXml(doc);
  assert.equal(r.ok, true, r.errors.map((e) => e.message).join(';'));
  assert.equal(r.stats.root, 'note');
  assert.equal(validateXml('').ok, false);
});

test('xml-validate: element counts', () => {
  const counts = xmlElementCounts(SITEMAP);
  assert.equal(counts.find((c) => c.name === 'url')?.count, 2);
  assert.equal(counts.find((c) => c.name === 'loc')?.count, 2);
});

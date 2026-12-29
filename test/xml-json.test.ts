import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseXml,
  xmlToJsonValue,
  jsonToXmlDoc,
  jsonErrorSnippet,
  xmlJsonDownloadMeta,
} from '../src/lib/xml-json.ts';
import { toolBySlug } from '../src/data/tools.ts';

const XML_BOOK = `<?xml version="1.0" encoding="UTF-8"?>
<book id="bk-101">
  <title>Clean Code</title>
  <author>Robert C. Martin</author>
  <price currency="USD">34.99</price>
  <tags>
    <tag>programming</tag>
    <tag>software</tag>
  </tags>
</book>`;

test('parseXml captures elements, attributes, repeated children and depth', () => {
  const res = parseXml(XML_BOOK);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.root.name, 'book');
  assert.equal(res.root.attrs.id, 'bk-101');
  assert.equal(res.root.children.length, 4);
  assert.equal(res.stats.elements, 7);
  assert.equal(res.stats.attributes, 2);
  assert.equal(res.stats.depth, 3);
});

test('parseXml handles CDATA, comments, entities, namespaces and DOCTYPE', () => {
  const xml = `<?xml version="1.0"?>
<!DOCTYPE note [<!ELEMENT note (#PCDATA)>]>
<!-- hidden comment -->
<soap:Envelope xmlns:soap="http://example.com/soap">
  <soap:Body>
    <note><![CDATA[a < b && c]]></note>
    <text>A &amp; B &#65; &lt;ok&gt;</text>
  </soap:Body>
</soap:Envelope>`;
  const res = xmlToJsonValue(xml, { convertTypes: true });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.deepEqual(res.value, {
    'soap:Envelope': {
      '@xmlns:soap': 'http://example.com/soap',
      'soap:Body': {
        note: 'a < b && c',
        text: 'A & B A <ok>',
      },
    },
  });
});

test('parseXml reports mismatched, unclosed and malformed tags with line/column + snippet', () => {
  const mismatch = parseXml('<root>\n  <a>1</a>\n  <b>2</c>\n</root>');
  assert.equal(mismatch.ok, false);
  if (!mismatch.ok) {
    assert.match(mismatch.message, /Mismatched closing tag/);
    assert.equal(mismatch.line, 3);
    assert.ok(mismatch.column && mismatch.column > 0);
    assert.match(mismatch.snippet || '', /\^/);
  }

  const unclosed = parseXml('<root><item>1</root>');
  assert.equal(unclosed.ok, false);
  if (!unclosed.ok) assert.match(unclosed.message, /Mismatched closing tag/);

  const missingClose = parseXml('<root><item>1');
  assert.equal(missingClose.ok, false);
  if (!missingClose.ok) assert.match(missingClose.message, /Unclosed element <item>/);

  const badAttr = parseXml('<root><item id=1 /></root>');
  assert.equal(badAttr.ok, false);
  if (!badAttr.ok) assert.match(badAttr.message, /must be wrapped in quotes/);
});

test('parseXml rejects empty input, multiple roots and text outside root', () => {
  for (const xml of ['', '   ', '<a/><b/>', 'text<a/>', '<a/>text']) {
    const res = parseXml(xml);
    assert.equal(res.ok, false, `expected failure for ${JSON.stringify(xml)}`);
  }
});

test('xmlToJsonValue maps attributes, repeated elements and text', () => {
  const res = xmlToJsonValue(XML_BOOK);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.deepEqual(res.value, {
    book: {
      '@id': 'bk-101',
      title: 'Clean Code',
      author: 'Robert C. Martin',
      price: { '@currency': 'USD', '#text': '34.99' },
      tags: { tag: ['programming', 'software'] },
    },
  });
  assert.ok(res.json.includes('\n  "book": {'));
});

test('xmlToJsonValue options: ignore attributes, custom text key, alwaysArray, convertTypes, sortKeys, indent', () => {
  const xml = '<cfg b="2" a="1"><n>42</n><ok>true</ok><x>001</x></cfg>';
  const res = xmlToJsonValue(xml, {
    attrPrefix: '',
    textKey: '_text',
    convertTypes: true,
    sortKeys: true,
    indent: 4,
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.deepEqual(res.value, { cfg: { n: 42, ok: true, x: '001' } });
  // sorted keys with 4-space indentation
  const keys = Object.keys((res.value as Record<string, Record<string, unknown>>).cfg);
  assert.deepEqual(keys, ['n', 'ok', 'x']);
  assert.ok(res.json.startsWith('{\n    "cfg": {'));

  const textKeyRes = xmlToJsonValue('<p id="1">Hi</p>', { textKey: '_t' });
  assert.equal(textKeyRes.ok, true);
  if (textKeyRes.ok) assert.deepEqual(textKeyRes.value, { p: { '@id': '1', _t: 'Hi' } });

  const arr = xmlToJsonValue('<r><a>1</a></r>', { alwaysArray: true });
  assert.equal(arr.ok, true);
  if (arr.ok) assert.deepEqual(arr.value, { r: [{ a: ['1'] }] });
});

test('jsonToXmlDoc emits nested XML, repeats array tags and escapes text', () => {
  const res = jsonToXmlDoc(
    { name: 'A & B <tag>', ok: true, nothing: null, empty: [], list: [{ id: 1 }, { id: 2 }], address: { city: 'SZ' } },
    { rootName: 'root' }
  );
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.ok(res.xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n'));
  assert.match(res.xml, /<name>A &amp; B &lt;tag&gt;<\/name>/);
  assert.match(res.xml, /<ok>true<\/ok>/);
  assert.match(res.xml, /<nothing\/>/);
  assert.match(res.xml, /<empty\/>/);
  assert.equal((res.xml.match(/<id>/g) || []).length, 2);
  assert.match(res.xml, /<address>\n    <city>SZ<\/city>\n  <\/address>/);
});

test('jsonToXmlDoc maps @keys to attributes and #text to text content', () => {
  const res = jsonToXmlDoc(
    { '@id': '1', title: 'A & B "quoted"', price: { '@currency': 'USD', '#text': 9.5 }, blank: null },
    { rootName: 'note' }
  );
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.match(res.xml, /<note id="1">/);
  assert.match(res.xml, /<title>A &amp; B "quoted"<\/title>/);
  assert.match(res.xml, /<price currency="USD">9\.5<\/price>/);
  assert.match(res.xml, /<blank\/>/);
});

test('jsonToXmlDoc options: declaration, selfClosing, attributes off, sort, root array, safe names', () => {
  const noDecl = jsonToXmlDoc({ b: 1, a: null }, { rootName: 'my root', declaration: false, selfClosing: false, sortKeys: true });
  assert.equal(noDecl.ok, true);
  if (noDecl.ok) {
    assert.equal(noDecl.xml, '<my_root>\n  <a></a>\n  <b>1</b>\n</my_root>\n');
  }

  const rawAttrs = jsonToXmlDoc({ '@id': '1', '#text': 'hi' }, { rootName: 'p', useAttributes: false, declaration: false });
  assert.equal(rawAttrs.ok, true);
  if (rawAttrs.ok) assert.match(rawAttrs.xml, /<_id>1<\/_id>/);

  const arr = jsonToXmlDoc([{ id: 1 }, { id: 2 }], { rootName: 'items', declaration: false });
  assert.equal(arr.ok, true);
  if (arr.ok) {
    assert.match(arr.xml, /<items>\n  <item>\n    <id>1<\/id>\n  <\/item>\n  <item>\n    <id>2<\/id>\n  <\/item>\n<\/items>/);
  }

  const unsafe = jsonToXmlDoc({ '1st key': 'v', 'ok-key': 1 }, { rootName: 'my root', declaration: false });
  assert.equal(unsafe.ok, true);
  if (unsafe.ok) {
    assert.match(unsafe.xml, /<my_root>/);
    assert.match(unsafe.xml, /<_1st_key>v<\/_1st_key>/);
    assert.match(unsafe.xml, /<ok-key>1<\/ok-key>/);
  }
});

test('round-trip XML → JSON → XML keeps attributes and repeated tags', () => {
  const json = xmlToJsonValue(XML_BOOK);
  assert.equal(json.ok, true);
  if (!json.ok) return;
  const xml = jsonToXmlDoc(json.value, { rootName: 'book' });
  assert.equal(xml.ok, true);
  if (!xml.ok) return;
  // The wrapper key is `book`, so the root element nests once more — verify the inner content.
  assert.match(xml.xml, /<book id="bk-101">/);
  assert.match(xml.xml, /<tag>programming<\/tag>/);
  assert.match(xml.xml, /<tag>software<\/tag>/);
});

test('jsonErrorSnippet extracts line/column and caret snippet', () => {
  const raw = '{\n  "a": 1,\n  "b": 2,\n}';
  let err: unknown;
  try {
    JSON.parse(raw);
  } catch (e) {
    err = e;
  }
  const info = jsonErrorSnippet(raw, err);
  assert.ok(info.line && info.line >= 1);
  assert.match(info.snippet || '', /\^/);
  assert.match(info.message, /JSON/);
});

test('xmlJsonDownloadMeta picks extension and MIME type', () => {
  assert.deepEqual(xmlJsonDownloadMeta('xml2json'), { fileName: 'converted.json', mime: 'application/json' });
  assert.deepEqual(xmlJsonDownloadMeta('json2xml'), { fileName: 'converted.xml', mime: 'application/xml' });
});

test('registry xml-to-json and json-to-xml entries have real examples, FAQ, troubleshooting and updated dates', () => {
  for (const slug of ['xml-to-json', 'json-to-xml']) {
    const tool = toolBySlug(slug);
    assert.ok(tool, `${slug} entry exists`);
    assert.ok(tool!.title.length >= 55 && tool!.title.length <= 60, `${slug} title length ${tool!.title.length}`);
    assert.ok(
      tool!.description.length >= 140 && tool!.description.length <= 160,
      `${slug} description length ${tool!.description.length}`
    );
    assert.ok(tool!.faq.length >= 5, `${slug} has at least 5 FAQ`);
    assert.ok((tool!.troubleshoot?.length || 0) >= 3, `${slug} has troubleshooting`);
    assert.equal(tool!.examples?.length, 2, `${slug} has 2 examples`);
    assert.equal(tool!.updated, '2026-12-30');
  }

  const xmlEntry = toolBySlug('xml-to-json')!;
  for (const ex of xmlEntry.examples!) {
    const res = xmlToJsonValue(ex.input);
    assert.equal(res.ok, true);
    if (res.ok) assert.equal(res.json, ex.output, `xml-to-json example "${ex.title}" must match real output`);
  }

  const jsonEntry = toolBySlug('json-to-xml')!;
  for (const ex of jsonEntry.examples!) {
    const res = jsonToXmlDoc(JSON.parse(ex.input), { rootName: /<([A-Za-z_][\w.-]*)/.exec(ex.output)?.[1] || 'root' });
    assert.equal(res.ok, true);
    if (res.ok) assert.equal(res.xml, ex.output, `json-to-xml example "${ex.title}" must match real output`);
  }
});
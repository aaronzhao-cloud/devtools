import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatXmlDocument,
  highlightXmlLines,
  xmlErrorSnippet,
  xmlFormatDownloadName,
  xmlLineColumnAt,
} from '../src/lib/xml-formatter.ts';
import { toolBySlug } from '../src/data/tools.ts';

function ok(xml: string, opts: Parameters<typeof formatXmlDocument>[1] = {}) {
  const res = formatXmlDocument(xml, opts);
  assert.equal(res.ok, true, res.ok ? '' : `${res.message} @ ${res.line}:${res.column}`);
  if (!res.ok) throw new Error('unexpected');
  return res;
}

test('formatXmlDocument pretty-prints one-line XML with 2-space default and keeps inline text', () => {
  const res = ok('<?xml version="1.0" encoding="UTF-8"?><catalog><book id="1"><title>XML Basics</title><price>9.99</price></book><book id="2"><title>More XML</title><price>12.50</price></book></catalog>');
  assert.equal(
    res.output,
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<catalog>',
      '  <book id="1">',
      '    <title>XML Basics</title>',
      '    <price>9.99</price>',
      '  </book>',
      '  <book id="2">',
      '    <title>More XML</title>',
      '    <price>12.50</price>',
      '  </book>',
      '</catalog>',
    ].join('\n'),
  );
  assert.equal(res.root, 'catalog');
  assert.equal(res.stats.elements, 7);
  assert.equal(res.stats.attributes, 2);
  assert.equal(res.stats.maxDepth, 3);
  assert.equal(res.stats.outputLines, 11);
});

test('formatXmlDocument supports 4-space, tab, attribute sorting and one attribute per line', () => {
  const xml = '<root z="1" a="2"><item b="x" a="y"/></root>';
  const four = ok(xml, { indent: '4', sortAttributes: true });
  assert.equal(four.output, '<root a="2" z="1">\n    <item a="y" b="x"/>\n</root>');
  const tab = ok(xml, { indent: 'tab' });
  assert.match(tab.output, /\n\t<item/);
  const lines = ok(xml, { attrsPerLine: true, sortAttributes: true });
  assert.equal(
    lines.output,
    ['<root', '  a="2"', '  z="1">', '  <item', '    a="y"', '    b="x"/>', '</root>'].join('\n'),
  );
  const noSort = ok('<root b="1" a="2"/>');
  assert.equal(noSort.output, '<root b="1" a="2"/>');
});

test('formatXmlDocument preserves comments, CDATA, PI, DOCTYPE and entities; stripComments removes comments', () => {
  const xml = '<?xml version="1.0"?><!DOCTYPE note [<!ENTITY x "y">]><!-- gate --><root><![CDATA[a < b & c]]><item>Fish &amp; chips</item></root>';
  const res = ok(xml);
  assert.match(res.output, /<!DOCTYPE note \[<!ENTITY x "y">\]>/);
  assert.match(res.output, /<!-- gate -->/);
  assert.match(res.output, /<root>\n  <!\[CDATA\[a < b & c\]\]>\n  <item>Fish &amp; chips<\/item>\n<\/root>/);
  assert.equal(res.stats.comments, 1);
  assert.equal(res.stats.cdata, 1);
  const stripped = ok(xml, { stripComments: true });
  assert.doesNotMatch(stripped.output, /<!-- gate -->/);
  assert.equal(stripped.stats.comments, 0);
  assert.match(stripped.output, /<!\[CDATA\[a < b & c\]\]>/);
});

test('formatXmlDocument minifies, trims inter-tag whitespace and can drop comments', () => {
  const xml = '<?xml version="1.0"?>\n<!-- top -->\n<root z="1" a="2">\n  <item>  Text here  </item>\n  <empty />\n</root>\n';
  const res = ok(xml, { mode: 'min', sortAttributes: true });
  assert.equal(res.output, '<?xml version="1.0"?><!-- top --><root a="2" z="1"><item>Text here</item><empty/></root>');
  assert.equal(res.stats.outputLines, 1);
  const noComments = ok(xml, { mode: 'min', stripComments: true });
  assert.equal(noComments.output, '<?xml version="1.0"?><root z="1" a="2"><item>Text here</item><empty/></root>');
  const minCdata = ok('<r>  <![CDATA[  keep  ]]>  <x> y </x>  </r>', { mode: 'min' });
  assert.equal(minCdata.output, '<r><![CDATA[  keep  ]]><x>y</x></r>');
});

test('formatXmlDocument is idempotent for formatted output', () => {
  const src = '<root b="2" a="1"><item>One</item><!-- keep --><group><x>1</x><y>2</y></group></root>';
  const first = ok(src, { sortAttributes: true });
  const second = ok(first.output, { sortAttributes: true });
  assert.equal(second.output, first.output);
});

test('formatXmlDocument reports mismatched, unclosed and stray closing tags with line, column and snippet', () => {
  const mismatch = formatXmlDocument('<root>\n  <item>\n  </other>\n</root>');
  assert.equal(mismatch.ok, false);
  if (!mismatch.ok) {
    assert.equal(mismatch.line, 3);
    assert.equal(mismatch.column, 3);
    assert.match(mismatch.message, /Mismatched closing tag <\/other>: expected <\/item>/);
    assert.match(mismatch.snippet, /> 3 \|   <\/other>/);
    assert.match(mismatch.snippet, /\n\s+\|\s+\^/);
  }
  const unclosed = formatXmlDocument('<root>\n  <price>9.99');
  assert.equal(unclosed.ok, false);
  if (!unclosed.ok) {
    assert.equal(unclosed.line, 2);
    assert.equal(unclosed.column, 3);
    assert.match(unclosed.message, /Unclosed tag <price> opened at line 2, column 3/);
  }
  const stray = formatXmlDocument('<root/></extra>');
  assert.equal(stray.ok, false);
  if (!stray.ok) assert.match(stray.message, /Unexpected closing tag <\/extra>/);
});

test('formatXmlDocument validates roots, comments, CDATA, PI, attributes and bare ampersands', () => {
  const empty = formatXmlDocument('   \n ');
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.match(empty.message, /Paste some XML first/);

  const twoRoots = formatXmlDocument('<a/><b/>');
  assert.equal(twoRoots.ok, false);
  if (!twoRoots.ok) {
    assert.match(twoRoots.message, /Multiple root elements found \(second root <b>\)/);
    assert.equal(twoRoots.line, 1);
    assert.equal(twoRoots.column, 5);
  }

  const comment = formatXmlDocument('<root><!-- never ends</root>');
  assert.equal(comment.ok, false);
  if (!comment.ok) assert.match(comment.message, /Unclosed comment/);

  const cdata = formatXmlDocument('<root><![CDATA[oops</root>');
  assert.equal(cdata.ok, false);
  if (!cdata.ok) assert.match(cdata.message, /Unclosed CDATA/);

  const pi = formatXmlDocument('<?xml version="1.0"<root/>');
  assert.equal(pi.ok, false);
  if (!pi.ok) assert.match(pi.message, /Unclosed processing instruction/);

  const dup = formatXmlDocument('<root a="1" a="2"/>');
  assert.equal(dup.ok, false);
  if (!dup.ok) {
    assert.match(dup.message, /Duplicate attribute "a"/);
    assert.equal(dup.column, 13);
  }

  const unquoted = formatXmlDocument('<root id=42/>');
  assert.equal(unquoted.ok, false);
  if (!unquoted.ok) assert.match(unquoted.message, /must use quotes/);

  const noValue = formatXmlDocument('<input checked/>');
  assert.equal(noValue.ok, false);
  if (!noValue.ok) assert.match(noValue.message, /needs a quoted value/);

  const noSpace = formatXmlDocument('<root a="1"b="2"/>');
  assert.equal(noSpace.ok, false);
  if (!noSpace.ok) assert.match(noSpace.message, /put a space between attributes/);

  const bare = formatXmlDocument('<root>\n  Fish & chips\n</root>');
  assert.equal(bare.ok, false);
  if (!bare.ok) {
    assert.equal(bare.line, 2);
    assert.equal(bare.column, 8);
    assert.match(bare.message, /Bare & in text/);
    assert.match(bare.snippet, /> 2 \|   Fish & chips/);
  }
  const bareAttr = formatXmlDocument('<root url="a&b"/>');
  assert.equal(bareAttr.ok, false);
  if (!bareAttr.ok) assert.match(bareAttr.message, /Bare & in attribute "url"/);

  const badLt = formatXmlDocument('<root a="x<y"/>');
  assert.equal(badLt.ok, false);
  if (!badLt.ok) assert.match(badLt.message, /unescaped </);

  const entity = formatXmlDocument('<root>Fish &amp; chips &#38; &#x26;</root>');
  assert.equal(entity.ok, true);
});

test('xmlLineColumnAt and xmlErrorSnippet identify lines and columns', () => {
  const text = 'one\ntwo\n  three';
  assert.deepEqual(xmlLineColumnAt(text, 0), { line: 1, column: 1 });
  assert.deepEqual(xmlLineColumnAt(text, 4), { line: 2, column: 1 });
  assert.deepEqual(xmlLineColumnAt(text, 10), { line: 3, column: 3 });
  const snip = xmlErrorSnippet(text, 10, 1);
  assert.match(snip, /> 3 \|   three/);
  assert.match(snip, /\|\s+\^/);
});

test('highlightXmlLines escapes HTML and keeps spans balanced per line', () => {
  const xml = '<root a="1 &amp; 2"><!-- <script>alert(1)</script> --><item>1 &lt; 2</item></root>';
  const lines = highlightXmlLines(xml);
  assert.equal(lines.length, 1);
  assert.doesNotMatch(lines[0], /<script>/);
  assert.match(lines[0], /&lt;script&gt;/);
  assert.match(lines[0], /class="xfm-comment"/);
  assert.match(lines[0], /class="xfm-tag">root/);
  assert.match(lines[0], /class="xfm-attr">a/);
  assert.match(lines[0], /class="xfm-str">&quot;1 &amp;amp; 2&quot;/);
  const multi = highlightXmlLines('<root\n  a="1"\n  b="2">\n  <item>Hi</item>\n</root>');
  assert.equal(multi.length, 5);
  for (const line of multi) {
    assert.equal((line.match(/<span\b/g) || []).length, (line.match(/<\/span>/g) || []).length, line);
  }
});

test('xmlFormatDownloadName handles empty, original names and uppercase extensions', () => {
  assert.equal(xmlFormatDownloadName(undefined, 'format'), 'formatted.xml');
  assert.equal(xmlFormatDownloadName('', 'min'), 'minified.xml');
  assert.equal(xmlFormatDownloadName('orders.xml', 'format'), 'orders.formatted.xml');
  assert.equal(xmlFormatDownloadName('C:\\tmp\\feed.RSS', 'min'), 'feed.minified.xml');
  assert.equal(xmlFormatDownloadName('notes.txt', 'format'), 'notes.txt.formatted.xml');
});

test('tools.ts xml-formatter copy is complete and examples match the real algorithm', () => {
  const tool = toolBySlug('xml-formatter');
  assert.ok(tool, 'xml-formatter entry exists');
  assert.ok(tool!.title.length >= 55 && tool!.title.length <= 60, `title length ${tool!.title.length}`);
  assert.ok(tool!.description.length >= 140 && tool!.description.length <= 160, `description length ${tool!.description.length}`);
  assert.equal(tool!.updated, '2026-12-30');
  assert.ok(tool!.faq.length >= 5, `FAQ count ${tool!.faq.length}`);
  assert.ok((tool!.troubleshoot?.length || 0) >= 3, 'has troubleshooting');
  assert.equal(tool!.examples?.length, 2);
  for (const ex of tool!.examples!) {
    const res = ok(ex.input);
    assert.equal(res.output, ex.output, `example "${ex.title}" must match default formatter output`);
  }
  assert.match(tool!.intro, /mismatched or unclosed tags/);
  assert.match(tool!.intro, /line, column/);
  assert.ok(tool!.faq.some((f) => /XSD|DTD/.test(f.a)), 'states schema validation limit');
  assert.ok(tool!.faq.some((f) => /uploaded/i.test(f.q + f.a)), 'states privacy');
});

test('XmlFormatterTool component wires the local engine, options, upload, errors and export', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile('src/components/tools/XmlFormatterTool.astro', 'utf8');
  for (const marker of [
    'formatXmlDocument',
    'highlightXmlLines',
    'xmlFormatDownloadName',
    'Sort attributes A→Z',
    'One attribute per line',
    'Remove comments',
    'Drop an XML file here',
    'Jump to error',
    'Use output as input',
    'Load sample',
    'Copy XML',
    'Download .xml',
    'xfm-error',
    'xfm-kpi',
    'data-xfm',
  ]) {
    assert.ok(src.includes(marker), `component should include ${marker}`);
  }
  assert.ok(src.includes('Read locally') || src.includes('read locally'), 'states local file handling');
  assert.ok(src.includes('5 MB'), 'states file size limit');
  assert.ok(src.includes('navigator.clipboard') && src.includes('Blob'), 'copy and download implemented');
  assert.ok(src.includes('stopPropagation()'), 'shortcut does not double-fire the site primary-action shortcut');
  assert.ok(!src.includes('fetch('), 'no network upload');
});

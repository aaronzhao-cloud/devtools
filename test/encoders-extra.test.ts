import test from 'node:test';
import assert from 'node:assert/strict';
import { textToHex, hexToText, escapeUnicode, unescapeUnicode, escapeHtmlEntities, htmlEntityStats, listHtmlEntities, hexByteRows } from '../src/lib/encoders.ts';

test('hex: text to hex uses UTF-8 bytes with optional uppercase and separator', () => {
  assert.equal(textToHex('Hi'), '48 69');
  assert.equal(textToHex('Hi', { upper: true, separator: '' }), '4869');
  assert.equal(textToHex('Hi', { separator: ':' }), '48:69');
  assert.equal(textToHex('é'), 'c3 a9');
  assert.equal(textToHex('😀'), 'f0 9f 98 80');
  assert.equal(textToHex(''), '');
});

test('hex: hex to text round-trips UTF-8 and accepts common separators/prefixes', () => {
  for (const s of ['Hello', 'héllo 世界', '😀 emoji 🎉', 'line1\nline2']) {
    const r = hexToText(textToHex(s));
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.value, s);
  }
  assert.deepEqual(hexToText('0x48 0x69'), { ok: true, value: 'Hi' });
  assert.deepEqual(hexToText('\\x48\\x69'), { ok: true, value: 'Hi' });
  assert.deepEqual(hexToText('48,69;20-41'), { ok: true, value: 'Hi A' });
  assert.deepEqual(hexToText('4869'), { ok: true, value: 'Hi' });
});

test('hex: hex to text rejects bad input with clear messages', () => {
  const empty = hexToText('   ');
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.match(empty.message, /Paste some hex/);
  const bad = hexToText('zz');
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.match(bad.message, /unexpected character "z"/);
  const odd = hexToText('486');
  assert.equal(odd.ok, false);
  if (!odd.ok) assert.match(odd.message, /even number/);
  const notUtf8 = hexToText('ff fe');
  assert.equal(notUtf8.ok, false);
  if (!notUtf8.ok) assert.match(notUtf8.message, /not valid UTF-8/);
  const latin = hexToText('ff', { latin1: true });
  assert.equal(latin.ok, true);
  if (latin.ok) assert.equal(latin.value, 'ÿ');
});

test('unicode: escape supports js, es6, html and uplus formats', () => {
  assert.equal(escapeUnicode('Hello 世界 😀'), 'Hello \\u4E16\\u754C \\uD83D\\uDE00');
  assert.equal(escapeUnicode('Hello 世界 😀', { format: 'es6' }), 'Hello \\u4E16\\u754C \\u{1F600}');
  assert.equal(escapeUnicode('Hi 世', { format: 'html' }), 'Hi &#x4E16;');
  assert.equal(escapeUnicode('Hi 世', { format: 'uplus' }), 'U+4E16');
  assert.equal(escapeUnicode('Hi', { asciiOnly: false }), '\\u0048\\u0069');
  assert.equal(escapeUnicode('Hi 世', { format: 'uplus', asciiOnly: false }), 'U+0048 U+0069 U+0020 U+4E16');
  assert.equal(escapeUnicode(''), '');
});

test('unicode: unescape decodes every supported notation and round-trips', () => {
  const samples: Array<[string, string]> = [
    ['\\u4E16\\u754C', '世界'],
    ['\\uD83D\\uDE00', '😀'],
    ['\\u{1F600}', '😀'],
    ['\\x48\\x69', 'Hi'],
    ['U+4E16 U+754C', '世界'],
    ['&#x4E16;&#x754C;', '世界'],
    ['&#19990;&#30028;', '世界'],
    ['plain text', 'plain text'],
  ];
  for (const [input, want] of samples) {
    const r = unescapeUnicode(input);
    assert.equal(r.ok, true, input);
    if (r.ok) assert.equal(r.value, want, input);
  }
  for (const fmt of ['js', 'es6', 'html', 'uplus'] as const) {
    const src = 'Hi 世界 😀';
    const e = escapeUnicode(src, { format: fmt });
    const back = unescapeUnicode(e);
    assert.equal(back.ok, true, fmt);
    if (back.ok) assert.equal(back.value, fmt === 'uplus' ? '世界😀' : src, fmt);
  }
  assert.deepEqual(unescapeUnicode('U+0048 U+0069'), { ok: true, value: 'Hi' });
});

test('unicode: unescape rejects out-of-range code points', () => {
  const r = unescapeUnicode('\\u{110000}');
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.message, /Invalid code point/);
  const h = unescapeUnicode('&#x110000;');
  assert.equal(h.ok, false);
});

test('HTML entity extended modes and stats', () => {
  const src = `<a href="x">Tom & Jerry</a>`;
  assert.equal(escapeHtmlEntities(src, 'minimal'), '&lt;a href="x"&gt;Tom &amp; Jerry&lt;/a&gt;');
  assert.equal(escapeHtmlEntities(`'&"`, 'numeric'), '&#39;&#38;&#34;');
  assert.equal(escapeHtmlEntities(`'&"`, 'named'), '&#39;&amp;&quot;');
  const st = htmlEntityStats('Tom &amp; Jerry &#39;ok&#x27;');
  assert.deepEqual(st, { entities: 3, numeric: 2, named: 1, remaining: 26 });
  const list = listHtmlEntities('a &lt; b &#65; &unknown;');
  assert.equal(list.length, 2);
  assert.equal(list[0].raw, '&lt;');
  assert.equal(list[0].decoded, '<');
  assert.equal(list[1].code, 'U+0041');
});

test('hexByteRows offsets and error cases', () => {
  const ok = hexByteRows('48 65 6c 6c 6f 21 20 7e 41');
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.equal(ok.rows.length, 2);
    assert.equal(ok.rows[0].offset, '0000');
    assert.equal(ok.rows[0].hex, '48 65 6C 6C 6F 21 20 7E');
    assert.equal(ok.rows[0].ascii, 'Hello! ~');
    assert.equal(ok.rows[1].hex, '41');
  }
  const bad = hexByteRows('48 zz');
  assert.ok(!bad.ok);
});

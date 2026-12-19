import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  unescapeHtml,
  encodeBase64,
  decodeBase64,
  jsonToXml,
  pad2,
  formatLocalDate,
} from '../src/lib/encoders.ts';

test('escapeHtml / unescapeHtml round-trip', () => {
  const raw = `<a href="x" data-y='z'>& "q" 's'</a>`;
  const esc = escapeHtml(raw);
  assert.equal(esc, '&lt;a href=&quot;x&quot; data-y=&#39;z&#39;&gt;&amp; &quot;q&quot; &#39;s&#39;&lt;/a&gt;');
  assert.equal(unescapeHtml(esc), raw);
});

test('unescapeHtml: named, decimal and hex entities; unknown stays as-is', () => {
  assert.equal(unescapeHtml('a&amp;b&lt;c&gt;d&quot;e&apos;f&nbsp;g'), 'a&b<c>d"e\'f\u00a0g');
  assert.equal(unescapeHtml('&#65;&#x42;&#X43;'), 'ABC');
  assert.equal(unescapeHtml('&unknown; &amp'), '&unknown; &amp');
});

test('Base64: UTF-8 round-trip incl. Chinese and emoji', () => {
  const s = '你好, CodeTiny 👋';
  const enc = encodeBase64(s);
  assert.equal(enc, '5L2g5aW9LCBDb2RlVGlueSDwn5GL');
  const dec = decodeBase64(enc);
  assert.deepEqual(dec, { ok: true, value: s });
});

test('Base64: URL-safe variant has no + / = and still decodes', () => {
  const bin = (...b: number[]) => String.fromCharCode(...b);
  const std = btoa(bin(0xfb, 0xff, 0xfe, 0x3e));
  assert.ok(std.includes('+') || std.includes('/'));
  const input = '???>>>';
  const urlSafe = encodeBase64(input, true);
  assert.doesNotMatch(urlSafe, /[+/=]/);
  const back = decodeBase64(urlSafe);
  assert.deepEqual(back, { ok: true, value: input });
});

test('Base64: decode tolerates whitespace and returns error for garbage', () => {
  assert.deepEqual(decodeBase64(' SGVsbG8= \n'), { ok: true, value: 'Hello' });
  const bad = decodeBase64('!!!not-base64!!!');
  assert.equal(bad.ok, false);
});

test('jsonToXml: nested objects, arrays, escaping, null/empty', () => {
  const xml = jsonToXml(
    { name: 'A & B <tag>', ok: true, n: 3, nothing: null, empty: [], list: [{ id: 1 }, { id: 2 }], address: { city: 'SZ' } },
    'root'
  );
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n'));
  assert.match(xml, /<name>A &amp; B &lt;tag&gt;<\/name>/);
  assert.match(xml, /<ok>true<\/ok>/);
  assert.match(xml, /<n>3<\/n>/);
  assert.match(xml, /<nothing\/>/);
  assert.match(xml, /<empty\/>/);
  assert.match(xml, /<list>\n\s+<id>1<\/id>\n\s+<\/list>/);
  assert.equal((xml.match(/<id>/g) || []).length, 2);
  assert.match(xml, /<address>\n\s+<city>SZ<\/city>\n\s+<\/address>/);
});

test('jsonToXml: unsafe keys / root names are sanitized into valid tags', () => {
  const xml = jsonToXml({ '1st key': 'v', 'ok-key': 1 }, 'my root');
  assert.match(xml, /<my_root>/);
  assert.match(xml, /<_1st_key>v<\/_1st_key>/);
  assert.match(xml, /<ok-key>1<\/ok-key>/);
});

test('pad2 / formatLocalDate', () => {
  assert.equal(pad2(3), '03');
  assert.equal(pad2(12), '12');
  const d = new Date(2026, 0, 5, 7, 8, 9);
  assert.equal(formatLocalDate(d), '2026-01-05 07:08:09');
});
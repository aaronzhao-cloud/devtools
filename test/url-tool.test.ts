import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeUrl,
  decodeUrl,
  findBadPercent,
  escapedChars,
  charLabel,
  visibleDecoded,
} from '../src/lib/url-tool.ts';

test('encodeUrl: component vs full URI vs form (+ for spaces)', () => {
  assert.equal(encodeUrl('hello world&lang=中文', 'component'), 'hello%20world%26lang%3D%E4%B8%AD%E6%96%87');
  assert.equal(encodeUrl('https://example.com/a b?q=中文&x=1', 'uri'), 'https://example.com/a%20b?q=%E4%B8%AD%E6%96%87&x=1');
  assert.equal(encodeUrl('hello world+a', 'form'), 'hello+world%2Ba');
  assert.equal(encodeUrl('a/b?c=1', 'component'), 'a%2Fb%3Fc%3D1');
  assert.equal(encodeUrl('🚀', 'component'), '%F0%9F%9A%80');
});

test('decodeUrl: round-trips UTF-8, emoji and mixed input', () => {
  const src = 'hello world&lang=中文 🚀';
  const enc = encodeUrl(src, 'component');
  const dec = decodeUrl(enc);
  assert.equal(dec.ok, true);
  if (dec.ok) {
    assert.equal(dec.value, src);
    assert.ok(dec.changes.some((c) => c.decoded === '中'));
    assert.ok(dec.changes.some((c) => c.decoded === ' '));
  }
});

test('decodeUrl: plusAsSpace decodes form encoding and counts pluses', () => {
  const dec = decodeUrl('hello+world%21+a%2Bb', { plusAsSpace: true });
  assert.equal(dec.ok, true);
  if (dec.ok) {
    assert.equal(dec.value, 'hello world! a+b');
    assert.equal(dec.plusCount, 2);
  }
  const noPlus = decodeUrl('hello+world');
  assert.equal(noPlus.ok, true);
  if (noPlus.ok) assert.equal(noPlus.value, 'hello+world');
});

test('decodeUrl: malformed percent escapes give a position and short reason', () => {
  const bad = decodeUrl('abc%ZZdef');
  assert.equal(bad.ok, false);
  if (!bad.ok) {
    assert.equal(bad.code, 'bad-hex');
    assert.equal(bad.position, 3);
    assert.match(bad.message, /position 4/);
    assert.match(bad.message, /%ZZ/);
  }
  const trunc = decodeUrl('abc%2');
  assert.equal(trunc.ok, false);
  if (!trunc.ok) {
    assert.equal(trunc.code, 'truncated');
    assert.equal(trunc.position, 3);
  }
  assert.deepEqual(findBadPercent('100%25 ok'), null);
  assert.deepEqual(findBadPercent('a%2'), { position: 1, truncated: true });
});

test('decodeUrl: invalid UTF-8 byte sequence is reported, not silently garbled', () => {
  const r = decodeUrl('%E4%B8');
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.equal(r.code, 'utf8');
    assert.match(r.message, /UTF-8/);
  }
});

test('escapedChars lists unique escaped characters with counts and U+ codes', () => {
  const list = escapedChars('a b c&中', 'component');
  const byChar = Object.fromEntries(list.map((x) => [x.char, x]));
  assert.equal(byChar[' '].encoded, '%20');
  assert.equal(byChar[' '].count, 2);
  assert.equal(byChar['&'].encoded, '%26');
  assert.equal(byChar['中'].encoded, '%E4%B8%AD');
  assert.equal(byChar['中'].code, 'U+4E2D');
  assert.equal(list.some((x) => x.char === 'a'), false);
  const form = escapedChars('a b', 'form');
  assert.equal(form[0].encoded, '+');
  const uri = escapedChars('a b/c?d=1', 'uri');
  assert.equal(uri.some((x) => x.char === '/'), false);
});

test('charLabel and visibleDecoded make invisible characters readable', () => {
  assert.equal(charLabel(' '), 'space');
  assert.equal(charLabel('\n'), 'newline');
  assert.equal(charLabel('&'), '&');
  assert.equal(visibleDecoded(' '), 'space');
  assert.equal(visibleDecoded('中'), '中');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeTextToBase64,
  encodeBytesToBase64,
  decodeBase64Detailed,
  detectBytes,
  hexPreview,
  formatBytes,
} from '../src/lib/base64-tool.ts';

test('encodes UTF-8 text, emoji and URL-safe / wrapped / data URI variants', () => {
  assert.equal(encodeTextToBase64('Hello'), 'SGVsbG8=');
  const uni = encodeTextToBase64('你好，世界! 🚀');
  assert.equal(encodeTextToBase64('Hello?'), 'SGVsbG8/');
  assert.equal(encodeTextToBase64('Hi?>', { urlSafe: true }), 'SGk_Pg');
  assert.equal(encodeTextToBase64('Hello?'.repeat(20), { wrap: true }).split('\n').every((l) => l.length <= 76), true);
  assert.equal(encodeTextToBase64('Hi', { dataUri: true }), 'data:text/plain;charset=utf-8;base64,SGk=');
  const dec = decodeBase64Detailed(uni);
  assert.equal(dec.ok, true);
  if (dec.ok) assert.equal(new TextDecoder().decode(dec.bytes), '你好，世界! 🚀');
});

test('encodes bytes as data URI with custom mime and ignores wrap/url-safe for data URIs', () => {
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  assert.equal(encodeBytesToBase64(bytes, { dataUri: true, mime: 'image/png', wrap: true, urlSafe: true }), 'data:image/png;base64,iVBORw==');
});

test('decoder accepts URL-safe, missing padding, whitespace, data URI and percent escapes', () => {
  const a = decodeBase64Detailed('SGk_Pg');
  assert.equal(a.ok, true);
  if (a.ok) {
    assert.equal(new TextDecoder().decode(a.bytes), 'Hi?>');
    assert.equal(a.meta.urlSafe, true);
    assert.equal(a.meta.addedPadding, true);
  }
  const b = decodeBase64Detailed('SGVs\nbG8g\t d29y bGQ=');
  assert.equal(b.ok, true);
  if (b.ok) {
    assert.equal(new TextDecoder().decode(b.bytes), 'Hello world');
    assert.equal(b.meta.removedWhitespace, true);
  }
  const c = decodeBase64Detailed('data:image/png;base64,iVBORw0KGgo=');
  assert.equal(c.ok, true);
  if (c.ok) {
    assert.equal(c.meta.hadDataUri, true);
    assert.equal(c.meta.mime, 'image/png');
  }
  const d = decodeBase64Detailed('SGVsbG8%3D');
  assert.equal(d.ok, true);
  if (d.ok) assert.equal(new TextDecoder().decode(d.bytes), 'Hello');
});

test('decoder reports precise, friendly errors', () => {
  const a = decodeBase64Detailed('SGVs#G8=');
  assert.equal(a.ok, false);
  if (!a.ok) {
    assert.equal(a.code, 'invalid-char');
    assert.equal(a.position, 5);
    assert.match(a.message, /unexpected character "#" at position 5/);
  }
  const b = decodeBase64Detailed('SG=VsbG8');
  assert.equal(b.ok, false);
  if (!b.ok) {
    assert.equal(b.code, 'padding-position');
    assert.equal(b.position, 3);
    assert.match(b.message, /"=" appears before the end at position 3/);
  }
  const c = decodeBase64Detailed('SGVsbG8==');
  assert.equal(c.ok, false);
  if (!c.ok) assert.equal(c.code, 'padding-count');
  const d = decodeBase64Detailed('A');
  assert.equal(d.ok, false);
  if (!d.ok) assert.equal(d.code, 'bad-length');
  const e = decodeBase64Detailed('');
  assert.equal(e.ok, false);
  if (!e.ok) assert.equal(e.code, 'empty');
});

test('detectBytes recognises common file signatures and plain text', () => {
  assert.deepEqual(
    { ...detectBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
    { kind: 'image', mime: 'image/png', ext: 'png', label: 'PNG image', isImage: true, text: null },
  );
  assert.equal(detectBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])).ext, 'pdf');
  assert.equal(detectBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04])).ext, 'zip');
  const text = detectBytes(new TextEncoder().encode('hello 世界'));
  assert.equal(text.kind, 'text');
  assert.equal(text.text, 'hello 世界');
  const bin = detectBytes(new Uint8Array([0, 1, 2, 3]), 'application/octet-stream');
  assert.equal(bin.kind, 'binary');
  assert.equal(bin.ext, 'bin');
});

test('hex preview and byte formatting', () => {
  assert.equal(hexPreview(new Uint8Array([0x89, 0x50, 0x4e])), '89 50 4E');
  assert.equal(hexPreview(new Uint8Array([0, 1, 2]), 2), '00 01 …');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(2 * 1024 * 1024), '2.00 MB');
});

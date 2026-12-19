import { test } from 'node:test';
import assert from 'node:assert/strict';
import { humanBytes, mimeToExt, outputFileName, parseDimension, parseImageDataUrl } from '../src/lib/image-tools.ts';

// 1x1 transparent PNG
const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('humanBytes formats B/KB/MB', () => {
  assert.equal(humanBytes(0), '0 B');
  assert.equal(humanBytes(512), '512 B');
  assert.equal(humanBytes(1024), '1 KB');
  assert.equal(humanBytes(1536), '1.5 KB');
  assert.equal(humanBytes(1048576), '1 MB');
  assert.equal(humanBytes(1048576 * 1.5), '1.5 MB');
  assert.equal(humanBytes(-1), '');
});

test('mimeToExt and outputFileName', () => {
  assert.equal(mimeToExt('image/jpeg'), 'jpg');
  assert.equal(mimeToExt('image/PNG'), 'png');
  assert.equal(mimeToExt('image/webp'), 'webp');
  assert.equal(mimeToExt('image/unknown'), 'png');
  assert.equal(outputFileName('photo.PNG', 'image/jpeg'), 'photo.jpg');
  assert.equal(outputFileName('my.photo.v2.webp', 'image/png'), 'my.photo.v2.png');
  assert.equal(outputFileName('', 'image/webp'), 'image.webp');
  assert.equal(outputFileName('noext', 'image/png'), 'noext.png');
});

test('parseDimension accepts empty, integers in range; rejects junk', () => {
  assert.deepEqual(parseDimension(''), { ok: true, value: null });
  assert.deepEqual(parseDimension(' 800 '), { ok: true, value: 800 });
  assert.equal(parseDimension('0').ok, false);
  assert.equal(parseDimension('10001').ok, false);
  assert.equal(parseDimension('12.5').ok, false);
  assert.equal(parseDimension('abc').ok, false);
});

test('parseImageDataUrl accepts full data URI', () => {
  const r = parseImageDataUrl('data:image/png;base64,' + PNG_B64);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.mime, 'image/png');
  assert.equal(r.bytes, 70);
  assert.equal(r.base64, PNG_B64);
});

test('parseImageDataUrl accepts raw base64 and sniffs type', () => {
  const r = parseImageDataUrl('  ' + PNG_B64 + '\n');
  assert.ok(r.ok && r.mime === 'image/png' && r.bytes === 70);
  const jpeg = parseImageDataUrl('/9j/4AAQ');
  assert.ok(jpeg.ok && jpeg.mime === 'image/jpeg');
  const gif = parseImageDataUrl('R0lGODlhAQABAAAAACw=');
  assert.ok(gif.ok && gif.mime === 'image/gif');
});

test('parseImageDataUrl rejects empty, invalid, non-base64 and non-image data', () => {
  assert.equal(parseImageDataUrl('').ok, false);
  assert.equal(parseImageDataUrl('hello world!').ok, false);
  assert.equal(parseImageDataUrl('data:image/svg+xml,<svg></svg>').ok, false);
  const txt = parseImageDataUrl('data:text/plain;base64,SGVsbG8=');
  assert.equal(txt.ok, false);
  if (!txt.ok) assert.match(txt.message, /Not an image/);
  const unknown = parseImageDataUrl('SGVsbG8=');
  assert.equal(unknown.ok, false);
});
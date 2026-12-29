import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitDimensions, parseTargetKb, searchQualityForTarget, compressedFileName } from '../src/lib/image-tools.ts';

test('fitDimensions keeps aspect ratio and bounds both sides', () => {
  assert.deepEqual(fitDimensions(4000, 3000, { maxWidth: 1280, maxHeight: null }), { width: 1280, height: 960 });
  assert.deepEqual(fitDimensions(4000, 3000, { maxWidth: null, maxHeight: 600 }), { width: 800, height: 600 });
  assert.deepEqual(fitDimensions(4000, 3000, { maxWidth: 1280, maxHeight: 600 }), { width: 800, height: 600 });
  assert.deepEqual(fitDimensions(800, 600, { maxWidth: 1280, maxHeight: 1280 }), { width: 800, height: 600 });
  assert.deepEqual(fitDimensions(0, 0, { maxWidth: 100, maxHeight: 100 }), { width: 1, height: 1 });
});

test('parseTargetKb parses KB numbers and rejects junk', () => {
  assert.deepEqual(parseTargetKb(''), { ok: true, value: null });
  assert.deepEqual(parseTargetKb('200'), { ok: true, value: 200 });
  assert.deepEqual(parseTargetKb(' 200 KB '), { ok: true, value: 200 });
  assert.deepEqual(parseTargetKb('12.5'), { ok: true, value: 12.5 });
  assert.equal(parseTargetKb('0').ok, false);
  assert.equal(parseTargetKb('-5').ok, false);
  assert.equal(parseTargetKb('abc').ok, false);
});

test('searchQualityForTarget finds highest quality that fits', async () => {
  const encode = (q: number) => Math.round(q * 1000);
  const r = await searchQualityForTarget(720, encode);
  assert.equal(r.reached, true);
  assert.equal(r.quality, 0.7);
  assert.equal(r.bytes, 700);
  const low = await searchQualityForTarget(1000, encode);
  assert.equal(low.quality, 0.95);
  const tiny = await searchQualityForTarget(10, encode);
  assert.equal(tiny.reached, false);
  assert.equal(tiny.quality, 0.05);
});

test('compressedFileName renames with target extension', () => {
  assert.equal(compressedFileName('photo.PNG', 'image/webp'), 'photo-compressed.webp');
  assert.equal(compressedFileName('my.photo.jpeg', 'image/jpeg'), 'my.photo-compressed.jpg');
  assert.equal(compressedFileName('', 'image/png'), 'image-compressed.png');
});

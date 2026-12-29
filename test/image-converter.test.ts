import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMatteColor, fitDimensions, outputFileName } from '../src/lib/image-tools.ts';

test('parseMatteColor accepts hex and rgb, rejects bad values', () => {
  assert.deepEqual(parseMatteColor(''), { ok: true, value: null });
  assert.deepEqual(parseMatteColor('#FFF'), { ok: true, value: '#fff' });
  assert.deepEqual(parseMatteColor('#112233'), { ok: true, value: '#112233' });
  assert.deepEqual(parseMatteColor('rgb(255, 255, 255)'), { ok: true, value: 'rgb(255, 255, 255)' });
  assert.equal(parseMatteColor('rgb(300, 0, 0)').ok, false);
  assert.equal(parseMatteColor('white').ok, false);
  assert.equal(parseMatteColor('#12345').ok, false);
});

test('converter resize uses bounding box', () => {
  assert.deepEqual(fitDimensions(3000, 2000, { maxWidth: 1200, maxHeight: null }), { width: 1200, height: 800 });
  assert.deepEqual(fitDimensions(3000, 2000, { maxWidth: 1200, maxHeight: 500 }), { width: 750, height: 500 });
});

test('converter output names follow target format', () => {
  assert.equal(outputFileName('photo.PNG', 'image/jpeg'), 'photo.jpg');
  assert.equal(outputFileName('photo.png', 'image/webp'), 'photo.webp');
  assert.equal(outputFileName('photo.jpg', 'image/png'), 'photo.png');
});

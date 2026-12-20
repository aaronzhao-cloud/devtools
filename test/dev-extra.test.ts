import test from 'node:test';
import assert from 'node:assert/strict';
import { randomNumbers, code128Encode, CODE128_PATTERNS } from '../src/lib/dev-extra.ts';

test('random: respects inclusive bounds and count', () => {
  const seq = [0, 1, 2, 3, 4];
  let i = 0;
  const rng = (max: number) => { assert.equal(max, 6); return seq[i++ % seq.length]; };
  const r = randomNumbers({ min: 1, max: 6, count: 5 }, rng);
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.value, [1, 2, 3, 4, 5]);
});

test('random: unique + sort, deterministic with fixed rng', () => {
  let k = 0;
  const rng = () => [3, 3, 0, 4, 0, 1][k++ % 6];
  const r = randomNumbers({ min: 10, max: 14, count: 5, unique: true, sort: 'asc' }, rng);
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.value, [10, 11, 12, 13, 14]);
  const d = randomNumbers({ min: 10, max: 14, count: 5, unique: true, sort: 'desc' }, rng);
  if (d.ok) assert.deepEqual(d.value, [14, 13, 12, 11, 10]);
});

test('random: real crypto source stays within range and unique stays unique', () => {
  const r = randomNumbers({ min: -5, max: 5, count: 11, unique: true });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value.length, 11);
  assert.equal(new Set(r.value).size, 11);
  assert.ok(r.value.every((n) => n >= -5 && n <= 5));
});

test('random: validates inputs', () => {
  const a = randomNumbers({ min: 5, max: 1 });
  assert.equal(a.ok, false);
  if (!a.ok) assert.match(a.message, /Min must be/);
  const b = randomNumbers({ min: 1, max: 3, count: 4, unique: true });
  assert.equal(b.ok, false);
  if (!b.ok) assert.match(b.message, /Cannot pick 4 unique numbers/);
  assert.equal(randomNumbers({ min: 1, max: 10, count: 0 }).ok, false);
  assert.equal(randomNumbers({ min: 1.5, max: 10 }).ok, false);
  assert.equal(randomNumbers({ min: 1, max: 10, count: 1000 }).ok, true);
});

test('code128: pattern table is complete and well-formed', () => {
  assert.equal(CODE128_PATTERNS.length, 107);
  for (let i = 0; i <= 105; i++) {
    assert.equal(CODE128_PATTERNS[i].length, 6, `symbol ${i} width count`);
    assert.equal([...CODE128_PATTERNS[i]].reduce((a, b) => a + Number(b), 0), 11, `symbol ${i} module sum`);
  }
  assert.equal(CODE128_PATTERNS[106], '2331112');
  assert.equal(CODE128_PATTERNS[104], '211214'); // Start B
});

test('code128: encodes HELLO with correct checksum, start/stop and module width', () => {
  const r = code128Encode('HELLO');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  // Start B (104) + H E L L O (40 37 44 44 47) + checksum 40 + Stop (106)
  assert.deepEqual(r.value.symbols, [104, 40, 37, 44, 44, 47, 40, 106]);
  assert.equal(r.value.modules, 11 * (5 + 2) + 13);
  assert.equal(r.value.widths.length, (5 + 2) * 6 + 7);
  assert.equal(r.value.widths.slice(-7).join(''), '2331112');
  assert.equal(r.value.widths.slice(0, 6).join(''), '211214');
});

test('code128: digits and symbols work; rejects non-ASCII, empty and too-long input', () => {
  const d = code128Encode('A-1 2026');
  assert.equal(d.ok, true);
  if (d.ok) assert.equal(d.value.symbols[0], 104);
  for (const bad of ['', 'héllo', 'tab\there']) {
    assert.equal(code128Encode(bad).ok, false);
  }
  assert.equal(code128Encode('x'.repeat(81)).ok, false);
  assert.equal(code128Encode('x'.repeat(80)).ok, true);
});

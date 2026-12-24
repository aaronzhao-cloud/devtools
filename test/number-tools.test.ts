import test from 'node:test';
import assert from 'node:assert/strict';
import { numberToRoman, romanToNumber, numberToWords, wordsToNumber } from '../src/lib/number-tools.ts';

test('numberToRoman converts classic values', () => {
  const cases: Array<[number, string]> = [
    [1, 'I'], [4, 'IV'], [9, 'IX'], [14, 'XIV'], [40, 'XL'], [90, 'XC'], [400, 'CD'], [900, 'CM'],
    [1987, 'MCMLXXXVII'], [1994, 'MCMXCIV'], [2024, 'MMXXIV'], [3999, 'MMMCMXCIX'],
  ];
  for (const [n, r] of cases) assert.deepEqual(numberToRoman(n), { ok: true, value: r });
});

test('numberToRoman rejects out-of-range and non-integers', () => {
  for (const bad of [0, -1, 4000, '12.5', 'abc', '']) {
    assert.equal(numberToRoman(bad as any).ok, false, `should reject ${bad}`);
  }
  assert.equal(numberToRoman('42').ok, true);
});

test('romanToNumber parses and enforces canonical form', () => {
  assert.deepEqual(romanToNumber('MCMXCIV'), { ok: true, value: 1994 });
  assert.deepEqual(romanToNumber('  xiv '), { ok: true, value: 14 });
  assert.equal(romanToNumber('IIII').ok, false);
  assert.equal(romanToNumber('VV').ok, false);
  assert.equal(romanToNumber('IC').ok, false);
  assert.equal(romanToNumber('ABC').ok, false);
  assert.equal(romanToNumber('').ok, false);
});

test('romanToNumber round-trips every number from 1 to 3999', () => {
  for (let n = 1; n <= 3999; n++) {
    const r = numberToRoman(n);
    assert.ok(r.ok);
    if (r.ok) assert.deepEqual(romanToNumber(r.value), { ok: true, value: n });
  }
});

test('numberToWords handles small numbers', () => {
  const cases: Array<[number | string, string]> = [
    [0, 'zero'], [7, 'seven'], [13, 'thirteen'], [20, 'twenty'], [42, 'forty-two'],
    [100, 'one hundred'], [101, 'one hundred one'], [999, 'nine hundred ninety-nine'],
  ];
  for (const [n, w] of cases) assert.deepEqual(numberToWords(n), { ok: true, value: w });
});

test('numberToWords handles scales', () => {
  assert.deepEqual(numberToWords(1000), { ok: true, value: 'one thousand' });
  assert.deepEqual(numberToWords(1234), { ok: true, value: 'one thousand two hundred thirty-four' });
  assert.deepEqual(numberToWords('1,234,567'), { ok: true, value: 'one million two hundred thirty-four thousand five hundred sixty-seven' });
  assert.deepEqual(numberToWords(1000000000), { ok: true, value: 'one billion' });
  assert.deepEqual(numberToWords(2_000_000_000_000), { ok: true, value: 'two trillion' });
  assert.deepEqual(numberToWords(1000001), { ok: true, value: 'one million one' });
});

test('numberToWords handles negatives, decimals and errors', () => {
  assert.deepEqual(numberToWords(-45), { ok: true, value: 'minus forty-five' });
  assert.deepEqual(numberToWords('3.14'), { ok: true, value: 'three point one four' });
  assert.deepEqual(numberToWords('0.5'), { ok: true, value: 'zero point five' });
  assert.deepEqual(numberToWords('007'), { ok: true, value: 'seven' });
  assert.equal(numberToWords('abc').ok, false);
  assert.equal(numberToWords('').ok, false);
  assert.equal(numberToWords('1'.repeat(16)).ok, false);
  assert.equal(numberToWords('1.12345678901').ok, false);
});

test('wordsToNumber parses common English number words', () => {
  assert.deepEqual(wordsToNumber('forty-two'), { ok: true, value: '42' });
  assert.deepEqual(wordsToNumber('one thousand one'), { ok: true, value: '1001' });
  assert.deepEqual(wordsToNumber('one hundred and five'), { ok: true, value: '105' });
  assert.deepEqual(wordsToNumber('One Million, Two Hundred Thirty-Four'), { ok: true, value: '1000234' });
  assert.deepEqual(wordsToNumber('one billion two hundred million'), { ok: true, value: '1200000000' });
  assert.deepEqual(wordsToNumber('nine hundred ninety-nine trillion'), { ok: true, value: '999000000000000' });
});

test('wordsToNumber handles decimals, negatives and GSC-style long queries', () => {
  assert.deepEqual(wordsToNumber('three point one four'), { ok: true, value: '3.14' });
  assert.deepEqual(wordsToNumber('zero point five'), { ok: true, value: '0.5' });
  assert.deepEqual(wordsToNumber('minus two hundred fifty'), { ok: true, value: '-250' });
  assert.deepEqual(wordsToNumber('minus zero point five'), { ok: true, value: '-0.5' });
  assert.deepEqual(
    wordsToNumber('one million two hundred thirty-four thousand five hundred sixty-seven point eight'),
    { ok: true, value: '1234567.8' },
  );
});

test('wordsToNumber rejects malformed input', () => {
  for (const bad of ['', 'hello', 'one point', 'point five', 'million', 'one thousand million', 'twenty point cat', 'one point two point three']) {
    assert.equal(wordsToNumber(bad).ok, false, bad);
  }
  assert.equal(wordsToNumber('one point one two three four five six seven eight nine zero one').ok, false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertUnits,
  pxToRem,
  remToPx,
  convertOne,
  explainConversion,
  formatConverted,
  commonConversionTable,
  COMMON_PX,
} from '../src/lib/px-to-rem.ts';

const CSS = `.card {
  padding: 24px 16px;
  margin: -8px 0 0 0px;
  font-size: 15px;
  border: 1px solid #e5e7eb;
  width: calc(100% - 32px);
  background: url(img/icon-16px.png);
  content: "16px";
  /* 12px comment */
  --gap-16px: 4px;
}`;

test('px-to-rem: converts every px value in a CSS block at the default 16px root', () => {
  const r = pxToRem(CSS);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.output.includes('  padding: 1.5rem 1rem;'));
  assert.ok(r.output.includes('  margin: -0.5rem 0 0 0;'));
  assert.ok(r.output.includes('  font-size: 0.9375rem;'));
  assert.ok(r.output.includes('  border: 0.0625rem solid #e5e7eb;'));
  assert.ok(r.output.includes('  width: calc(100% - 2rem);'));
  assert.ok(r.output.includes('  --gap-16px: 0.25rem;'));
  // 8 conversions: 24,16,-8,15,1,32,4 plus 0px skipped (zero counts once) → count is 7 or 8 depending on 0px
  assert.equal(r.count, 7);
  assert.equal(r.root, 16);
  assert.equal(r.precision, 4);
  assert.deepEqual(r.warnings, []);
});

test('px-to-rem: url(), quoted strings and comments are protected', () => {
  const r = pxToRem(CSS);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.output.includes('url(img/icon-16px.png)'));
  assert.ok(r.output.includes('content: "16px"'));
  assert.ok(r.output.includes('/* 12px comment */'));
});

test('rem-to-px: multiplies by the root and keeps calc, negatives and zeros sane', () => {
  const r = remToPx('.a { font-size: 1.5rem; margin: 0.625rem -0.5rem; width: 0rem; gap: calc(1rem + 2px); }');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.output, '.a { font-size: 24px; margin: 10px -8px; width: 0; gap: calc(16px + 2px); }');
  assert.equal(r.count, 4);
  assert.equal(r.direction, 'rem2px');
});

test('px-to-rem: custom root size (10px for the 62.5% trick) and precision', () => {
  const r10 = pxToRem('16px 24px 10px', { root: 10 });
  assert.equal(r10.ok, true);
  if (!r10.ok) return;
  assert.equal(r10.output, '1.6rem 2.4rem 1rem');
  const r2 = pxToRem('10px', { root: 16, precision: 2 });
  assert.equal(r2.ok, true);
  if (!r2.ok) return;
  assert.equal(r2.output, '0.63rem');
  const r6 = pxToRem('1px', { root: 16, precision: 2 });
  assert.equal(r6.ok, true);
  if (!r6.ok) return;
  assert.equal(r6.output, '0.06rem');
  const back = remToPx('1.6rem', { root: 10 });
  assert.equal(back.ok, true);
  if (!back.ok) return;
  assert.equal(back.output, '16px');
});

test('px-to-rem: whole-value output drops trailing zeros and handles leading decimals', () => {
  const r = pxToRem('8px 12px 20px 0.5px');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.output, '0.5rem 0.75rem 1.25rem 0.0313rem');
  assert.equal(formatConverted(1.5, 4), '1.5');
  assert.equal(formatConverted(1.00001, 4), '1');
  assert.equal(formatConverted(0.30000000000000004, 4), '0.3');
  assert.equal(formatConverted(-0.00001, 4), '0');
});

test('px-to-rem: a text with no matching unit returns the input unchanged with a warning', () => {
  const r = pxToRem('color: red; margin: 10%;');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.count, 0);
  assert.equal(r.output, 'color: red; margin: 10%;');
  assert.match(r.warnings[0], /No px values found/);
  const r2 = remToPx('font-size: 16px;');
  assert.equal(r2.ok, true);
  if (!r2.ok) return;
  assert.equal(r2.count, 0);
  assert.match(r2.warnings[0], /No rem values found/);
});

test('px-to-rem: validation errors for empty input and bad root sizes', () => {
  const empty = convertUnits('   ', 'px2rem');
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.match(empty.error, /Paste a value or CSS first/);
  for (const root of [0, -16, Number.NaN, 0.5, 200]) {
    const r = convertUnits('16px', 'px2rem', { root });
    assert.equal(r.ok, false, `root ${root} should be rejected`);
  }
  const okRoot = convertUnits('16px', 'px2rem', { root: 10 });
  assert.equal(okRoot.ok, true);
});

test('px-to-rem: single-value helpers, explanation and the common table', () => {
  assert.equal(convertOne(24, 'px2rem', 16), 1.5);
  assert.equal(convertOne(1.5, 'rem2px', 16), 24);
  assert.equal(convertOne(10, 'px2rem', 16, 2), 0.63);
  assert.equal(explainConversion(24, 'px2rem', 16), '24px ÷ 16 = 1.5rem');
  assert.equal(explainConversion(1.5, 'rem2px', 16), '1.5rem × 16 = 24px');
  const table = commonConversionTable(16, 4);
  assert.equal(table.length, COMMON_PX.length);
  assert.deepEqual(table[0], { px: 1, rem: '0.0625', remRaw: 0.0625 });
  const sixteen = table.find((row) => row.px === 16);
  assert.equal(sixteen?.rem, '1');
  const table10 = commonConversionTable(10, 4);
  assert.equal(table10.find((row) => row.px === 16)?.rem, '1.6');
  // invalid root falls back to 16 so the table is never empty or broken
  assert.equal(commonConversionTable(0, 4).find((row) => row.px === 16)?.rem, '1');
});
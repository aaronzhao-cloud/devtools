import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  autoDetectBase,
  baseDownloadName,
  baseErrorSnippet,
  buildBitView,
  convertBaseBatch,
  convertNumberBase,
  formatBaseInteger,
  formatBatchReport,
  formatConversionReport,
  parseBaseInteger,
} from '../src/lib/base-converter.ts';
import { tools } from '../src/data/tools.ts';

test('base converter: 255 converts to every standard base with exact values', () => {
  const r = convertNumberBase('255', 10, { uppercase: true, prefix: true });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value, 255n);
  assert.equal(r.fromBase, 10);
  const map = Object.fromEntries(r.results.map((x) => [x.base, x.value]));
  assert.equal(map[2], '0b11111111');
  assert.equal(map[8], '0o377');
  assert.equal(map[10], '255');
  assert.equal(map[16], '0xFF');
  assert.equal(map[36], '73');
  assert.equal(r.stats.bitLength, 8);
  assert.equal(r.stats.bytes, 1);
  assert.equal(r.stats.digits, 3);
  assert.equal(r.bits?.ok, true);
  assert.equal(r.bits?.width, 16);
  assert.equal(r.bits?.groupedBits, '0000 0000 1111 1111');
});

test('base converter: auto-detects 0x, 0b and 0o prefixes and rejects mismatches', () => {
  assert.equal(autoDetectBase('0xFF'), 16);
  assert.equal(autoDetectBase('-0b1010'), 2);
  assert.equal(autoDetectBase('0o755'), 8);
  assert.equal(autoDetectBase('42'), 10);
  const hex = convertNumberBase('-0xFF', 'auto', { uppercase: true, prefix: true });
  assert.equal(hex.ok, true);
  if (hex.ok) {
    assert.equal(hex.value, -255n);
    assert.equal(hex.fromBase, 16);
    assert.equal(hex.results.find((x) => x.base === 10)?.value, '-255');
    assert.equal(hex.results.find((x) => x.base === 16)?.value, '-0xFF');
  }
  const mismatch = parseBaseInteger('0xFF', 10, false);
  assert.equal(mismatch.ok, false);
  if (!mismatch.ok) {
    assert.match(mismatch.error.message, /0x prefix means base 16/);
    assert.equal(mismatch.error.index, 0);
  }
});

test('base converter: custom base, extra base, lowercase and grouping options work', () => {
  const r = convertNumberBase('ff', 16, { uppercase: false, prefix: false, extraBase: 12, group: true });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const bases = r.results.map((x) => x.base);
  assert.deepEqual(bases, [2, 8, 10, 12, 16, 36]);
  assert.equal(r.results.find((x) => x.base === 16)?.value, 'ff');
  assert.equal(r.results.find((x) => x.base === 12)?.value, '193');
  assert.equal(r.results.find((x) => x.base === 2)?.value, '1111 1111');
  const custom = parseBaseInteger('A5', 12, false);
  assert.equal(custom.ok, true);
  if (custom.ok) assert.equal(custom.value, 125n);
  assert.equal(formatBaseInteger(1234567n, 10, { group: true }), '1,234,567');
  assert.equal(formatBaseInteger(255n, 16, { group: true }), 'FF');
  assert.equal(formatBaseInteger(-255n, 16, { uppercase: true, prefix: true }), '-0xFF');
});

test('base converter: arbitrary precision keeps 128-bit and 100-digit values exact', () => {
  const max128 = '340282366920938463463374607431768211455';
  const r = convertNumberBase(max128, 10, { uppercase: true, prefix: true });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value, (1n << 128n) - 1n);
  assert.equal(r.results.find((x) => x.base === 16)?.value, '0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF');
  assert.equal(r.results.find((x) => x.base === 2)?.digits, 128);
  const huge = 'f'.repeat(100);
  const h = parseBaseInteger(huge, 16, false);
  assert.equal(h.ok, true);
  if (h.ok) {
    assert.equal(h.value.toString(16), huge);
    assert.equal(h.value, BigInt('0x' + huge));
    assert.equal(h.value.toString(10).length, 121);
  }
});

test('base converter: negatives and two\'s complement views at 8/16/32/64 bits', () => {
  const r = convertNumberBase('-42', 10, { bitWidth: 8, prefix: true });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.bits?.ok, true);
  assert.equal(r.bits?.width, 8);
  assert.equal(r.bits?.bits, '11010110');
  assert.equal(r.bits?.unsignedDecimal, '214');
  assert.equal(r.bits?.signedDecimal, '-42');
  assert.equal(r.bits?.hexBytes, 'D6');
  const v16 = buildBitView(255n, 16);
  assert.equal(v16.bits, '0000000011111111');
  assert.equal(v16.hexBytes, '00 FF');
  const negativeAuto = buildBitView(-1n, 'auto');
  assert.equal(negativeAuto.width, 8);
  assert.equal(negativeAuto.bits, '11111111');
  assert.equal(negativeAuto.signedDecimal, '-1');
});

test('base converter: fixed widths report overflow instead of silently wrapping', () => {
  const overflow = buildBitView(128n, 8);
  assert.equal(overflow.ok, false);
  assert.match(overflow.message || '', /does not fit in a 8-bit signed/);
  assert.match(overflow.message || '', /-128 to 127/);
  assert.equal(buildBitView(-129n, 8).ok, false);
  assert.equal(buildBitView(127n, 8).ok, true);
  assert.equal(buildBitView(-128n, 8).ok, true);
  const r = convertNumberBase('255', 10, { bitWidth: 8 });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.bits?.ok, false);
    assert.equal(r.results.find((x) => x.base === 16)?.value, 'FF');
  }
});

test('base converter: separators, signs and whitespace are accepted', () => {
  const a = parseBaseInteger('1_000,000', 10, false);
  assert.equal(a.ok, true);
  if (a.ok) assert.equal(a.value, 1000000n);
  const b = parseBaseInteger('  0b1010_1010  ', 'auto' as unknown as number, true);
  assert.equal(b.ok, true);
  if (b.ok) assert.equal(b.value, 170n);
  const c = parseBaseInteger('+ 42', 10, false);
  assert.equal(c.ok, true);
  if (c.ok) assert.equal(c.value, 42n);
  const d = parseBaseInteger('0x', 'auto' as unknown as number, true);
  assert.equal(d.ok, false);
});

test('base converter: invalid digits, empty input and bad bases report precise positions', () => {
  const bad = parseBaseInteger('0b102', 2, false);
  assert.equal(bad.ok, false);
  if (!bad.ok) {
    assert.match(bad.error.message, /Digit "2" is not valid in base 2/);
    assert.equal(bad.error.index, 4);
    assert.equal(bad.error.line, 1);
    assert.equal(bad.error.column, 5);
    assert.equal(bad.error.snippet, '0b102\n    ^');
  }
  const weird = parseBaseInteger('12$4', 10, false);
  assert.equal(weird.ok, false);
  if (!weird.ok) {
    assert.match(weird.error.message, /Invalid character "\$"/);
    assert.equal(weird.error.index, 2);
  }
  const empty = parseBaseInteger('   ', 10, false);
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.match(empty.error.message, /Enter a number/);
  const sign = parseBaseInteger('-', 10, false);
  assert.equal(sign.ok, false);
  const badBase = parseBaseInteger('10', 40, false);
  assert.equal(badBase.ok, false);
  if (!badBase.ok) assert.match(badBase.error.message, /between 2 and 36/);
  const multi = parseBaseInteger('10\n20', 10, false);
  assert.equal(multi.ok, false);
  if (!multi.ok) assert.match(multi.error.message, /one number per line/);
});

test('base converter: error snippets window long lines and point at the right character', () => {
  const long = '1'.repeat(120) + 'z';
  const snip = baseErrorSnippet(long, 120);
  const lines = snip.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].endsWith('z'));
  assert.ok(lines[0].length <= 96);
  assert.equal(lines[1].trimEnd().length - 1, lines[0].length - 1);
});

test('base converter: batch mode converts each line and reports per-line errors', () => {
  const text = '10\nxyz\n0xFF\n0b1010_1010\n\n-42';
  const batch = convertBaseBatch(text, 'auto', { uppercase: true, prefix: true });
  assert.equal(batch.total, 5);
  assert.equal(batch.okCount, 4);
  assert.equal(batch.errorCount, 1);
  assert.equal(batch.rows[0].line, 1);
  assert.equal(batch.rows[0].results.find((r) => r.base === 2)?.value, '0b1010');
  assert.equal(batch.rows[1].ok, false);
  assert.equal(batch.rows[1].line, 2);
  assert.equal(batch.rows[1].error?.line, 2);
  assert.equal(batch.rows[1].error?.column, 1);
  assert.equal(batch.rows[2].results.find((r) => r.base === 10)?.value, '255');
  assert.equal(batch.rows[3].value, 170n);
  assert.equal(batch.rows[4].line, 6);
  assert.equal(batch.rows[4].value, -42n);
  const report = formatBatchReport(batch);
  assert.match(report, /Converted 4 of 5 values/);
  assert.match(report, /Line 2: xyz -> ERROR:/);
  assert.match(report, /Line 4: Binary: 0b10101010 \| Octal: 0o252/);
});

test('base converter: report and download names are stable', () => {
  const r = convertNumberBase('255', 10, { uppercase: true, prefix: true });
  assert.equal(r.ok, true);
  if (r.ok) {
    const report = formatConversionReport(r);
    assert.match(report, /^Input: Parsed in base 10/);
    assert.match(report, /Binary \(2\): 0b11111111/);
    assert.match(report, /Two's complement: 0000 0000 1111 1111/);
  }
  assert.equal(baseDownloadName(), 'number-bases.txt');
  assert.equal(baseDownloadName('my values.csv'), 'my-values-bases.txt');
  assert.equal(baseDownloadName('out.txt'), 'out-bases.txt');
  assert.equal(formatConversionReport({ ok: false, results: [], stats: { digits: 0, bitLength: 0, bytes: 0, negative: false } }), '');
});

test('number-base-converter data: SEO copy, FAQ, troubleshooting and examples match real output', () => {
  const tool = tools.find((t) => t.slug === 'number-base-converter');
  assert.ok(tool);
  if (!tool) return;
  assert.ok(tool.title.length >= 55 && tool.title.length <= 60, `title length ${tool.title.length}`);
  assert.ok(tool.description.length >= 140 && tool.description.length <= 160, `desc length ${tool.description.length}`);
  assert.ok(tool.faq.length >= 5);
  assert.ok(tool.troubleshoot && tool.troubleshoot.length >= 3);
  assert.ok(tool.examples && tool.examples.length >= 2);
  assert.equal(tool.updated, '2026-12-30');
  assert.ok(tool.faq.some((f) => /upload|browser|device/i.test(f.a)));
  assert.ok(tool.faq.some((f) => /commercial/i.test(f.a)));
  const ex1 = convertNumberBase('255', 10, { uppercase: true, prefix: true, group: false, bitWidth: 'auto' });
  assert.ok(ex1.ok);
  assert.equal(tool.examples![0].output, formatConversionReport(ex1));
  const ex2 = convertNumberBase('0xFF', 'auto', { uppercase: true, prefix: true, group: false, extraBase: 12, bitWidth: 'auto' });
  assert.ok(ex2.ok);
  assert.equal(tool.examples![1].output, formatConversionReport(ex2));
  const text = JSON.stringify(tool);
  // Public page copy must be English only (no CJK).
  assert.equal(/[\u3000-\u9fff\uff00-\uffef]/.test(text), false);
});

test('number-base-converter component: rewritten UI contract is present and English only', () => {
  const file = path.resolve('src/components/tools/BaseConverterTool.astro');
  const src = fs.readFileSync(file, 'utf8');
  for (const marker of [
    'data-bcx',
    'bcx-from',
    'bcx-extra',
    'bcx-width',
    'bcx-batch',
    'bcx-uppercase',
    'bcx-prefix',
    'bcx-group',
    'bcx-copy-all',
    'bcx-dl',
    'bcx-jump',
    'bcx-bits-copy',
    "from '../../lib/base-converter'",
  ]) {
    const normalized = src.replace(/bcx-upper\b/g, 'bcx-uppercase');
    assert.ok(normalized.includes(marker), `missing marker ${marker}`);
  }
  assert.equal(/[\u4e00-\u9fff]/.test(src), false);
  assert.match(src, /@media \(max-width: 720px\)/);
});
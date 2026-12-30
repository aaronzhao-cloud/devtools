import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ROMAN_MAX,
  ROMAN_TABLE,
  toRoman,
  fromRoman,
  convertRoman,
  romanDateParts,
  formatRomanDate,
  romanChart,
  romanSubtractivePairs,
  convertRomanBatch,
  formatRomanBatchTsv,
  formatRomanReport,
  romanDownloadName,
  type RomanDateParts,
} from '../src/lib/roman-numeral.ts';
import { tools } from '../src/data/tools.ts';

test('roman: converts classic numbers with a step breakdown', () => {
  const cases: Array<[number, string]> = [
    [1, 'I'], [4, 'IV'], [9, 'IX'], [14, 'XIV'], [40, 'XL'], [42, 'XLII'],
    [49, 'XLIX'], [90, 'XC'], [99, 'XCIX'], [400, 'CD'], [444, 'CDXLIV'],
    [900, 'CM'], [1666, 'MDCLXVI'], [1987, 'MCMLXXXVII'], [1994, 'MCMXCIV'],
    [2026, 'MMXXVI'], [3888, 'MMMDCCCLXXXVIII'], [3999, 'MMMCMXCIX'],
  ];
  for (const [n, r] of cases) {
    const out = toRoman(n);
    assert.ok(out.ok, `toRoman(${n}) failed: ${out.ok ? '' : out.message}`);
    if (!out.ok) continue;
    assert.equal(out.value, r, `toRoman(${n})`);
  }
  const y = toRoman(2026);
  assert.ok(y.ok);
  if (!y.ok) return;
  assert.deepEqual(y.parts.map((p) => p.symbol), ['M', 'M', 'X', 'X', 'V', 'I']);
  assert.equal(y.expression, '1000 + 1000 + 10 + 10 + 5 + 1 = 2026');

  const x = toRoman('1,994');
  assert.ok(x.ok);
  if (x.ok) {
    assert.equal(x.value, 'MCMXCIV');
    assert.deepEqual(x.parts, [
      { symbol: 'M', value: 1000, subtractive: false },
      { symbol: 'CM', value: 900, subtractive: true },
      { symbol: 'XC', value: 90, subtractive: true },
      { symbol: 'IV', value: 4, subtractive: true },
    ]);
    assert.equal(x.expression, '1000 + 900 + 90 + 4 = 1994');
  }
  assert.equal(toRoman(' 42 ').ok, true);
  assert.equal(ROMAN_MAX, 3999);
});

test('roman: number input validation explains every rejection', () => {
  const zero = toRoman(0);
  assert.equal(zero.ok, false);
  if (!zero.ok) assert.match(zero.message, /no symbol for zero/i);

  const neg = toRoman('-5');
  assert.equal(neg.ok, false);
  if (!neg.ok) assert.match(neg.message, /negative/i);

  const big = toRoman(4000);
  assert.equal(big.ok, false);
  if (!big.ok) assert.match(big.message, /3,999|MMMCMXCIX/);

  const dec = toRoman('12.5');
  assert.equal(dec.ok, false);
  if (!dec.ok) assert.match(dec.message, /whole numbers/i);

  const text = toRoman('abc');
  assert.equal(text.ok, false);
  if (!text.ok) assert.match(text.message, /digits only/i);

  assert.equal(toRoman('').ok, false);
  assert.equal(toRoman('   ').ok, false);
  assert.equal(toRoman(NaN).ok, false);
  assert.equal(toRoman(Infinity).ok, false);
});

test('roman: parses numerals, accepts lowercase and explains rule violations', () => {
  const ok = fromRoman('  mcmxciv ');
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.equal(ok.value, 1994);
    assert.equal(ok.canonical, 'MCMXCIV');
    assert.equal(ok.expression, '1000 + 900 + 90 + 4 = 1994');
  }
  const xiv = fromRoman('XIV');
  assert.ok(xiv.ok);
  if (xiv.ok) assert.equal(xiv.value, 14);

  const four = fromRoman('IIII');
  assert.equal(four.ok, false);
  if (!four.ok) assert.match(four.message, /four times|three times/i);

  const vv = fromRoman('VV');
  assert.equal(vv.ok, false);
  if (!vv.ok) assert.match(vv.message, /V, L and D never repeat/i);

  const ic = fromRoman('IC');
  assert.equal(ic.ok, false);
  if (!ic.ok) {
    assert.match(ic.message, /pair "IC"/);
    assert.match(ic.message, /XCIX/);
  }

  const abc = fromRoman('ABC');
  assert.equal(abc.ok, false);
  if (!abc.ok) assert.match(abc.message, /contains "A"/);

  const mmmm = fromRoman('MMMM');
  assert.equal(mmmm.ok, false);

  const iix = fromRoman('IIX');
  assert.equal(iix.ok, false);
  if (!iix.ok) assert.match(iix.message, /standard form of 10.*X\.?$/);

  assert.equal(fromRoman('').ok, false);
  assert.equal(fromRoman('XI V').ok, false);
});

test('roman: every value from 1 to 3,999 round-trips and re-encodes canonically', () => {
  const seen = new Set<string>();
  for (let n = 1; n <= 3999; n++) {
    const r = toRoman(n);
    assert.ok(r.ok, `toRoman(${n})`);
    if (!r.ok) continue;
    assert.equal(seen.has(r.value), false, `duplicate numeral ${r.value}`);
    seen.add(r.value);
    const back = fromRoman(r.value);
    assert.ok(back.ok, `fromRoman(${r.value})`);
    if (back.ok) {
      assert.equal(back.value, n, `round-trip ${n}`);
      assert.equal(back.canonical, r.value);
    }
  }
  assert.equal(seen.size, 3999);
  // Every greedy table entry is canonical.
  for (const [value, symbol] of ROMAN_TABLE) {
    assert.equal(toRoman(value).ok, true);
    const r = toRoman(value);
    if (r.ok) assert.equal(r.value, symbol);
  }
});

test('roman: convertRoman auto-detects numbers and numerals', () => {
  const a = convertRoman('2026');
  assert.ok(a.ok);
  if (a.ok) {
    assert.equal(a.conversion.number, 2026);
    assert.equal(a.conversion.roman, 'MMXXVI');
  }
  const b = convertRoman('mmxxvi');
  assert.ok(b.ok);
  if (b.ok) {
    assert.equal(b.conversion.number, 2026);
    assert.equal(b.conversion.roman, 'MMXXVI');
  }
  assert.equal(convertRoman('').ok, false);
  assert.equal(convertRoman('IIII').ok, false);
  assert.equal(convertRoman('0').ok, false);
});

test('roman: date parts and formats in US, European and ISO order', () => {
  const d = romanDateParts('2026-12-30');
  assert.ok(d.ok);
  if (!d.ok) return;
  assert.equal(d.parts.yearRoman, 'MMXXVI');
  assert.equal(d.parts.monthRoman, 'XII');
  assert.equal(d.parts.dayRoman, 'XXX');
  assert.equal(d.parts.readable, 'December 30, 2026');

  assert.equal(formatRomanDate(d.parts, 'us', '.').ok, true);
  const us = formatRomanDate(d.parts, 'us', '.');
  const eu = formatRomanDate(d.parts, 'eu', '.');
  const iso = formatRomanDate(d.parts, 'iso', '-');
  assert.ok(us.ok && eu.ok && iso.ok);
  if (us.ok && eu.ok && iso.ok) {
    assert.equal(us.value, 'XII.XXX.MMXXVI');
    assert.equal(eu.value, 'XXX.XII.MMXXVI');
    assert.equal(iso.value, 'MMXXVI-XII-XXX');
  }
  const slash = formatRomanDate(d.parts, 'eu', '/');
  assert.ok(slash.ok);
  if (slash.ok) assert.equal(slash.value, 'XXX/XII/MMXXVI');
  const space = formatRomanDate(d.parts, 'us', ' ');
  assert.ok(space.ok);
  if (space.ok) assert.equal(space.value, 'XII XXX MMXXVI');

  const missingSep = formatRomanDate(d.parts, 'us', ':');
  assert.equal(missingSep.ok, false);
  const badOrder = formatRomanDate(d.parts, 'nope' as unknown as 'us', '.');
  assert.equal(badOrder.ok, false);

  // Leap-day and end-of-year checks.
  const leap = romanDateParts('2024-02-29');
  assert.ok(leap.ok);
  if (leap.ok) assert.equal(leap.parts.dayRoman, 'XXIX');
  assert.equal(romanDateParts('2025-02-29').ok, false);
  assert.equal(romanDateParts('2026-13-01').ok, false);
  assert.equal(romanDateParts('2026-04-31').ok, false);
  assert.equal(romanDateParts('0000-01-01').ok, false);
  assert.equal(romanDateParts('4000-01-01').ok, false);
  assert.equal(romanDateParts('30-12-2026').ok, false);
  assert.equal(romanDateParts('').ok, false);
  const parts: RomanDateParts = { year: 1, month: 1, day: 1, yearRoman: 'I', monthRoman: 'I', dayRoman: 'I', readable: 'January 1, 1' };
  const one = formatRomanDate(parts, 'eu', '.');
  assert.ok(one.ok);
  if (one.ok) assert.equal(one.value, 'I.I.I');
});

test('roman: chart and subtractive pair reference come from the converter', () => {
  const chart = romanChart();
  assert.equal(chart.length, 5);
  const nums = chart.flatMap((g) => g.rows.map((r) => r.n));
  for (const n of [1, 4, 9, 10, 14, 20, 40, 90, 100, 400, 900, 1000, 2000, 3000, 3999]) {
    assert.ok(nums.includes(n), `chart missing ${n}`);
  }
  for (const g of chart) {
    for (const row of g.rows) {
      const real = toRoman(row.n);
      assert.ok(real.ok);
      if (real.ok) assert.equal(row.roman, real.value);
    }
  }
  const pairs = romanSubtractivePairs();
  assert.deepEqual(pairs.map((p) => p.roman), ['IV', 'IX', 'XL', 'XC', 'CD', 'CM']);
  assert.deepEqual(pairs.map((p) => p.n), [4, 9, 40, 90, 400, 900]);
  for (const p of pairs) {
    const r = toRoman(p.n);
    assert.ok(r.ok);
    if (r.ok) assert.equal(r.value, p.roman);
  }
});

test('roman: batch conversion auto-detects direction per line and reports errors', () => {
  const res = convertRomanBatch('2026\nMCMXCIV\n\n42\nIX\nbad!\n0\n');
  assert.equal(res.rows.length, 6);
  assert.equal(res.okCount, 4);
  assert.equal(res.errorCount, 2);
  assert.deepEqual(res.rows[0], { line: 1, input: '2026', kind: 'number', ok: true, output: 'MMXXVI', message: '' });
  assert.equal(res.rows[1].kind, 'roman');
  assert.equal(res.rows[1].output, '1994');
  assert.equal(res.rows[2].line, 4);
  assert.equal(res.rows[2].output, 'XLII');
  assert.equal(res.rows[3].line, 5);
  assert.equal(res.rows[3].output, '9');
  assert.equal(res.rows[4].line, 6);
  assert.equal(res.rows[4].kind, 'invalid');
  assert.equal(res.rows[4].ok, false);
  assert.match(res.rows[4].message, /one per line/i);
  assert.equal(res.rows[5].line, 7);
  assert.equal(res.rows[5].ok, false);
  assert.match(res.rows[5].message, /zero/i);

  const tsv = formatRomanBatchTsv(res.rows);
  assert.match(tsv, /^Line\tInput\tDirection\tResult\tStatus/);
  assert.match(tsv, /1\t2026\tNumber → Roman\tMMXXVI\tOK/);
  assert.match(tsv, /2\tMCMXCIV\tRoman → Number\t1994\tOK/);
  assert.match(tsv, /6\tbad!\t—\t\t/);

  const empty = convertRomanBatch('   \n\n');
  assert.equal(empty.rows.length, 0);
  assert.equal(empty.okCount, 0);
});

test('roman: report text and download file name', () => {
  const c = convertRoman('2026');
  assert.ok(c.ok);
  if (!c.ok) return;
  const report = formatRomanReport(c.conversion);
  assert.match(report, /^Roman numeral conversion/);
  assert.match(report, /Number: 2026/);
  assert.match(report, /Roman numeral: MMXXVI/);
  assert.match(report, /Breakdown: M \(1000\) \+ M \(1000\) \+ X \(10\) \+ X \(10\) \+ V \(5\) \+ I \(1\)/);
  assert.match(report, /Sum: 1000 \+ 1000 \+ 10 \+ 10 \+ 5 \+ 1 = 2026/);
  assert.equal(romanDownloadName(c.conversion), '2026-mmxxvi.txt');
});

test('roman-numeral data: SEO copy, FAQ, troubleshooting and examples match real output', () => {
  const tool = tools.find((t) => t.slug === 'roman-numeral-converter');
  assert.ok(tool);
  if (!tool) return;
  assert.ok(tool.title.length >= 55 && tool.title.length <= 60, `title length ${tool.title.length}`);
  assert.ok(tool.description.length >= 140 && tool.description.length <= 160, `desc length ${tool.description.length}`);
  assert.ok(tool.faq.length >= 5);
  assert.ok(tool.troubleshoot && tool.troubleshoot.length >= 3);
  assert.ok(tool.examples && tool.examples.length >= 2);
  assert.equal(tool.updated, '2026-12-30');
  assert.ok(tool.faq.some((f) => /upload|server|browser/i.test(f.a)));
  assert.ok(tool.faq.some((f) => /commercial/i.test(f.a)));

  const ex = tool.examples!;
  const r1 = toRoman(2026);
  const r2 = fromRoman('MCMXCIV');
  const d = romanDateParts('2026-12-30');
  const r4 = toRoman(3999);
  assert.ok(r1.ok && r2.ok && d.ok && r4.ok);
  if (!r1.ok || !r2.ok || !d.ok || !r4.ok) return;
  const us = formatRomanDate(d.parts, 'us', '.');
  assert.ok(us.ok);
  if (!us.ok) return;
  assert.equal(ex[0].output, r1.value);
  assert.equal(ex[1].output, String(r2.value));
  assert.equal(ex[2].output, us.value);
  assert.equal(ex[3].output, r4.value);
  assert.equal(ex[0].output, 'MMXXVI');
  assert.equal(ex[1].output, '1994');
  assert.equal(ex[2].output, 'XII.XXX.MMXXVI');
  assert.equal(ex[3].output, 'MMMCMXCIX');

  const text = JSON.stringify(tool);
  assert.equal(/[\u3000-\u9fff\uff00-\uffef]/.test(text), false);
});

test('roman-numeral component: rewritten UI contract is present and English only', () => {
  const file = path.resolve('src/components/tools/RomanNumeralTool.astro');
  const src = fs.readFileSync(file, 'utf8');
  for (const marker of [
    'data-rmx',
    'rmx-num',
    'rmx-roman',
    'rmx-chip',
    'rmx-copy-res',
    'rmx-dl',
    'rmx-date',
    'rmx-date-order',
    'rmx-date-sep',
    'rmx-date-value',
    'rmx-date-copy',
    'rmx-batch-chk',
    'rmx-batch-in',
    'rmx-drop',
    'rmx-tbody',
    'rmx-copy-batch',
    'rmx-dl-batch',
    'rmx-chart-cell',
    'rmx-kpis',
    "from '../../lib/roman-numeral'",
  ]) {
    assert.ok(src.includes(marker), `missing marker ${marker}`);
  }
  assert.equal(/[\u4e00-\u9fff]/.test(src), false);
  assert.match(src, /@media \(max-width: 560px\)/);
  const page = fs.readFileSync(path.resolve('src/components/ToolPage.astro'), 'utf8');
  assert.match(page, /'roman-numeral-converter': RomanNumeralTool/);
});
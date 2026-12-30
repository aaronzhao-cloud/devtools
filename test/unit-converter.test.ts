import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  UC_CATEGORIES,
  UC_PRESETS,
  convertUc,
  convertUcAll,
  convertUcBatch,
  formatUcBatchTsv,
  formatUcNumber,
  formatUcReport,
  groupUcNumber,
  parseUcNumber,
  ucAbsoluteZeroWarning,
  ucCategory,
  ucDownloadName,
  ucFormula,
  ucUnit,
} from '../src/lib/unit-converter.ts';
import { tools } from '../src/data/tools.ts';

test('unit converter: categories and units are well formed', () => {
  assert.equal(UC_CATEGORIES.length, 16);
  const total = UC_CATEGORIES.reduce((n, c) => n + c.units.length, 0);
  assert.equal(total, 142);
  const catIds = new Set<string>();
  for (const c of UC_CATEGORIES) {
    assert.equal(catIds.has(c.id), false, `duplicate category ${c.id}`);
    catIds.add(c.id);
    const unitIds = new Set<string>();
    for (const u of c.units) {
      assert.equal(unitIds.has(u.id), false, `duplicate unit ${c.id}/${u.id}`);
      unitIds.add(u.id);
      assert.ok(u.label && u.symbol);
      if (c.kind === 'linear') assert.ok(u.factor > 0, `${c.id}/${u.id} factor`);
    }
    assert.ok(c.units.length >= 4, `${c.id} has too few units`);
  }
  for (const p of UC_PRESETS) {
    const cat = ucCategory(p.category);
    assert.ok(cat, `preset ${p.label} category`);
    assert.ok(ucUnit(p.category, p.from), `preset ${p.label} from`);
    assert.ok(ucUnit(p.category, p.to), `preset ${p.label} to`);
  }
  assert.equal(ucUnit('length', 'nope'), undefined);
});

test('unit converter: linear conversions across categories', () => {
  const conv = (v: number, c: string, f: string, t: string) => {
    const r = convertUc(v, c, f, t);
    assert.ok(r.ok, `${c} ${f}->${t}: ${r.ok ? '' : r.message}`);
    if (!r.ok) throw new Error('unreachable');
    return r.value;
  };
  assert.equal(conv(1, 'length', 'km', 'm'), 1000);
  assert.equal(conv(1, 'length', 'in', 'cm'), 2.54);
  assert.equal(conv(1, 'length', 'mi', 'km'), 1.609344);
  assert.equal(conv(1, 'length', 'nmi', 'm'), 1852);
  assert.equal(conv(1, 'weight', 'lb', 'kg'), 0.45359237);
  assert.equal(conv(1, 'weight', 't', 'kg'), 1000);
  assert.equal(conv(1, 'weight', 'st', 'lb'), 14);
  assert.equal(conv(1, 'area', 'ha', 'm2'), 10000);
  assert.equal(conv(1, 'area', 'acre', 'ft2'), 43560);
  assert.equal(conv(1, 'area', 'mi2', 'acre'), 640);
  assert.equal(conv(1, 'volume', 'gal', 'l'), 3.785411784);
  assert.equal(conv(1, 'volume', 'cup', 'ml'), 236.5882365);
  assert.equal(conv(1, 'volume', 'gal_uk', 'l'), 4.54609);
  assert.equal(conv(1, 'volume', 'tbsp', 'tsp'), 3);
  assert.equal(conv(36, 'speed', 'kmh', 'mps'), 10);
  assert.equal(conv(1, 'speed', 'mach', 'kmh'), 1225.044);
  assert.equal(conv(1, 'time', 'week', 'day'), 7);
  assert.equal(conv(1, 'time', 'day', 'h'), 24);
  assert.equal(conv(1, 'time', 'year', 'day'), 365.25);
  assert.equal(conv(1, 'data', 'gib', 'mib'), 1024);
  assert.equal(conv(1, 'data', 'gb', 'mb'), 1000);
  assert.equal(conv(1, 'data', 'b', 'bit'), 8);
  assert.equal(conv(1, 'datatransfer', 'mbs', 'mbps'), 8);
  assert.equal(conv(1, 'datatransfer', 'mibs', 'kibs'), 1024);
  assert.equal(conv(1, 'pressure', 'atm', 'pa'), 101325);
  assert.equal(conv(1, 'pressure', 'bar', 'mbar'), 1000);
  assert.ok(Math.abs(conv(1, 'pressure', 'psi', 'pa') - 6894.757293168) < 1e-6);
  assert.equal(conv(1, 'energy', 'kcal', 'cal'), 1000);
  assert.equal(conv(1, 'energy', 'kwh', 'wh'), 1000);
  assert.equal(conv(1, 'power', 'kw', 'w'), 1000);
  assert.equal(conv(180, 'angle', 'deg', 'rad'), Math.PI);
  assert.equal(conv(1, 'angle', 'turn', 'deg'), 360);
  assert.equal(conv(1, 'frequency', 'ghz', 'mhz'), 1000);
  assert.equal(conv(60, 'frequency', 'rpm', 'hz'), 1);
  assert.equal(conv(1, 'force', 'kn', 'n'), 1000);
  assert.equal(conv(1, 'force', 'kgf', 'n'), 9.80665);
});

test('unit converter: temperature uses offset formulas and warns below absolute zero', () => {
  const conv = (v: number, f: string, t: string) => {
    const r = convertUc(v, 'temperature', f, t);
    assert.ok(r.ok);
    if (!r.ok) throw new Error('unreachable');
    return Number(r.value.toFixed(4));
  };
  assert.equal(conv(0, 'c', 'f'), 32);
  assert.equal(conv(100, 'c', 'f'), 212);
  assert.equal(conv(0, 'c', 'k'), 273.15);
  assert.equal(conv(32, 'f', 'c'), 0);
  assert.equal(conv(0, 'k', 'c'), -273.15);
  assert.equal(conv(-40, 'c', 'f'), -40);
  assert.equal(conv(0, 'c', 'r'), 491.67);
  assert.equal(conv(491.67, 'r', 'c'), 0);
  assert.equal(conv(0, 'f', 'r'), 459.67);
  assert.equal(conv(273.15, 'k', 'r'), 491.67);
  assert.equal(conv(0, 'k', 'r'), 0);
  assert.equal(conv(0, 'r', 'k'), 0);
  assert.equal(conv(100, 'c', 'r'), 671.67);
  assert.equal(ucAbsoluteZeroWarning('temperature', 'c', -273.15), '');
  assert.match(ucAbsoluteZeroWarning('temperature', 'c', -273.16), /absolute zero/);
  assert.match(ucAbsoluteZeroWarning('temperature', 'f', -500), /absolute zero/);
  assert.match(ucAbsoluteZeroWarning('temperature', 'k', -1), /absolute zero/);
  assert.equal(ucAbsoluteZeroWarning('length', 'km', -5), '');
});

test('unit converter: fuel economy is an inverse conversion', () => {
  const fuel = (v: number, f: string, t: string) => {
    const r = convertUc(v, 'fuel', f, t);
    assert.ok(r.ok);
    if (!r.ok) throw new Error('unreachable');
    return r.value;
  };
  assert.ok(Math.abs(fuel(5, 'l100', 'mpgus') - 47.0429166) < 1e-6);
  assert.ok(Math.abs(fuel(40, 'mpgus', 'l100') - 5.880364575) < 1e-6);
  assert.ok(Math.abs(fuel(5, 'l100', 'kml') - 20) < 1e-9);
  assert.ok(Math.abs(fuel(40, 'mpgus', 'mpgus') - 40) < 1e-9);
  const zero = convertUc(0, 'fuel', 'l100', 'mpgus');
  assert.equal(zero.ok, false);
  if (!zero.ok) assert.match(zero.message, /greater than 0/i);
  const neg = convertUc(-3, 'fuel', 'l100', 'mpgus');
  assert.equal(neg.ok, false);
});

test('unit converter: rejects bad input', () => {
  assert.equal(convertUc(NaN, 'length', 'm', 'km').ok, false);
  assert.equal(convertUc(1, 'nope', 'm', 'km').ok, false);
  assert.equal(convertUc(1, 'length', 'm', 'zzz').ok, false);
  assert.equal(convertUc(1, 'length', 'zzz', 'm').ok, false);
});

test('unit converter: parseUcNumber handles formats and rejects text', () => {
  const ok = (s: string) => {
    const r = parseUcNumber(s);
    assert.ok(r.ok, `${s}: ${r.ok ? '' : r.message}`);
    if (!r.ok) throw new Error('unreachable');
    return r.value;
  };
  assert.equal(ok('12.5'), 12.5);
  assert.equal(ok('  1,234.5 '), 1234.5);
  assert.equal(ok('1 000'), 1000);
  assert.equal(ok('-42'), -42);
  assert.equal(ok('+3.5'), 3.5);
  assert.equal(ok('1e-3'), 0.001);
  assert.equal(ok('1_000_000'), 1000000);
  assert.equal(parseUcNumber('').ok, false);
  assert.equal(parseUcNumber('abc').ok, false);
  assert.equal(parseUcNumber('12 km').ok, false);
  assert.equal(parseUcNumber('12..3').ok, false);
  assert.equal(parseUcNumber('1e9999').ok, false);
});

test('unit converter: formatting avoids float noise, supports precision and separators', () => {
  assert.equal(formatUcNumber(2.5400000000000005), '2.54');
  assert.equal(formatUcNumber(0.1 + 0.2), '0.3');
  assert.equal(formatUcNumber(0.621371192237334), '0.6213711922');
  assert.equal(formatUcNumber(0.621371192237334, 4), '0.6214');
  assert.equal(formatUcNumber(1234567.891, 6, true), '1,234,570');
  assert.equal(formatUcNumber(1234.5, 6, true), '1,234.5');
  assert.equal(formatUcNumber(1234.5, 6, false), '1234.5');
  assert.equal(formatUcNumber(1e-7), '1e-7');
  assert.equal(formatUcNumber(-1234567, 10, true), '-1,234,567');
  assert.equal(formatUcNumber(0), '0');
  assert.equal(formatUcNumber(NaN), '');
  assert.equal(groupUcNumber('1e-7'), '1e-7');
  assert.equal(groupUcNumber('-1234567.89'), '-1,234,567.89');
  assert.equal(groupUcNumber('1234567.89'), '1,234,567.89');
});

test('unit converter: convertUcAll returns every unit and flags from / to', () => {
  const all = convertUcAll(1, 'length', 'km', 'mi', 10, false);
  assert.ok(all.ok);
  if (!all.ok) return;
  assert.equal(all.rows.length, 12);
  const byId = Object.fromEntries(all.rows.map((r) => [r.unit.id, r]));
  assert.equal(byId.km.isFrom, true);
  assert.equal(byId.mi.isTo, true);
  assert.equal(byId.m.formatted, '1000');
  assert.equal(byId.mi.formatted, '0.6213711922');
  assert.equal(byId.cm.formatted, '100000');
  const bad = convertUcAll(1, 'length', 'zzz', 'm');
  assert.equal(bad.ok, false);
});

test('unit converter: formulas explain each conversion type', () => {
  assert.equal(ucFormula('length', 'km', 'm'), '1 km = 1000 m · multiply by 1000');
  assert.equal(ucFormula('length', 'km', 'mi'), '1 km = 0.6213711922 mi · divide by 1.609344');
  assert.equal(ucFormula('temperature', 'c', 'f'), '°F = °C × 9/5 + 32');
  assert.equal(ucFormula('temperature', 'f', 'k'), 'K = (°F − 32) × 5/9 + 273.15');
  assert.equal(ucFormula('temperature', 'r', 'c'), '°C = (°R − 491.67) × 5/9');
  assert.equal(ucFormula('fuel', 'l100', 'mpgus'), 'mpg (US) = 235.214583 ÷ (L/100 km)');
  assert.equal(ucFormula('fuel', 'mpgus', 'l100'), 'L/100 km = 235.214583 ÷ (mpg (US))');
  assert.match(ucFormula('length', 'km', 'km'), /Same unit/);
  assert.equal(ucFormula('nope', 'a', 'b'), '');
});

test('unit converter: batch conversion, report text and download name', () => {
  const batch = convertUcBatch('1\n2.5\nabc\n\n100', 'length', 'km', 'mi');
  assert.equal(batch.okCount, 3);
  assert.equal(batch.errorCount, 1);
  assert.equal(batch.rows.length, 4);
  assert.equal(batch.rows[0].formatted, '0.6213711922');
  assert.equal(batch.rows[1].formatted, '1.553427981');
  assert.equal(batch.rows[2].ok, false);
  assert.equal(batch.rows[2].line, 3);
  assert.match(batch.rows[2].error || '', /valid number/);
  assert.equal(batch.rows[3].line, 5);
  assert.equal(batch.rows[3].formatted, '62.13711922');
  const tsv = formatUcBatchTsv(batch.rows, 'mi');
  assert.match(tsv, /^Line\tInput\tResult\tStatus/);
  assert.match(tsv, /1\t1\t0\.6213711922 mi\tOK/);
  assert.match(tsv, /3\tabc\t\tEnter a valid number/);
  const report = formatUcReport(1, 'length', 'km', 'mi');
  assert.match(report, /^Unit conversion — Length/);
  assert.match(report, /1 km converted to 12 units/);
  assert.match(report, /Kilometers \(km\) \(from\): 1 km/);
  assert.match(report, /Miles \(mi\) \(to\): 0\.6213711922 mi/);
  assert.match(report, /Formula: 1 km = 0\.6213711922 mi/);
  assert.equal(ucDownloadName('length', 'km', 'mi'), 'unit-conversion-length-km-to-mi.txt');
  assert.equal(formatUcReport(1, 'nope', 'a', 'b'), '');
});

test('unit-converter data: SEO copy, FAQ, troubleshooting and examples match real output', () => {
  const tool = tools.find((t) => t.slug === 'unit-converter');
  assert.ok(tool);
  if (!tool) return;
  assert.ok(tool.title.length >= 55 && tool.title.length <= 60, `title length ${tool.title.length}`);
  assert.ok(tool.description.length >= 140 && tool.description.length <= 160, `desc length ${tool.description.length}`);
  assert.ok(tool.faq.length >= 5);
  assert.ok(tool.troubleshoot && tool.troubleshoot.length >= 3);
  assert.ok(tool.examples && tool.examples.length >= 2);
  assert.equal(tool.updated, '2026-12-30');
  assert.ok(tool.faq.some((f) => /upload|browser/i.test(f.a)));
  assert.ok(tool.faq.some((f) => /commercial/i.test(f.a)));
  // Examples must be real outputs of the pure functions.
  const real = (v: number, c: string, f: string, t: string, sym: string) => {
    const r = convertUc(v, c, f, t);
    assert.ok(r.ok);
    if (!r.ok) throw new Error('unreachable');
    return `${formatUcNumber(r.value)} ${sym}`;
  };
  const expected = [
    real(1, 'length', 'km', 'mi', 'mi'),
    real(100, 'temperature', 'c', 'f', '°F'),
    real(1, 'data', 'gb', 'mib', 'MiB'),
    real(1, 'pressure', 'bar', 'psi', 'psi'),
  ];
  tool.examples!.forEach((ex, i) => {
    assert.equal(ex.output, expected[i], `example ${i} output`);
  });
  assert.equal(expected[0], '0.6213711922 mi');
  assert.equal(expected[1], '212 °F');
  assert.equal(expected[2], '953.6743164 MiB');
  assert.equal(expected[3], '14.50377377 psi');
  const text = JSON.stringify(tool);
  // Public page copy must be English only (no CJK).
  assert.equal(/[\u3000-\u9fff\uff00-\uffef]/.test(text), false);
});

test('unit-converter component: rewritten UI contract is present and English only', () => {
  const file = path.resolve('src/components/tools/UnitConverterTool.astro');
  const src = fs.readFileSync(file, 'utf8');
  for (const marker of [
    'data-ucx',
    'ucx-cat',
    'ucx-from',
    'ucx-to',
    'ucx-val',
    'ucx-sig',
    'ucx-group',
    'ucx-batch',
    'ucx-drop',
    'ucx-chip',
    'ucx-swap',
    'ucx-copy-res',
    'ucx-copy-all',
    'ucx-dl',
    'ucx-rows',
    'ucx-warn',
    "from '../../lib/unit-converter'",
  ]) {
    assert.ok(src.includes(marker), `missing marker ${marker}`);
  }
  assert.equal(/[\u4e00-\u9fff]/.test(src), false);
  assert.match(src, /@media \(max-width: 560px\)/);
  const page = fs.readFileSync(path.resolve('src/components/ToolPage.astro'), 'utf8');
  assert.match(page, /'unit-converter': UnitConverterTool/);
});
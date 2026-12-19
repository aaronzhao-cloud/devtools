import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hexToRgb, rgbToHex, rgbToHsl, hslToRgb, rgbToHsv, rgbToCmyk, describeColor, parseColor,
  UNIT_CATEGORIES, convertUnit, formatUnitNumber,
  splitWords, convertCase, CASE_STYLES,
} from '../src/lib/converters.ts';

test('hexToRgb: 3/6/8-digit and invalid input', () => {
  assert.deepEqual(hexToRgb('#336699'), { r: 51, g: 102, b: 153 });
  assert.deepEqual(hexToRgb('336699'), { r: 51, g: 102, b: 153 });
  assert.deepEqual(hexToRgb('#abc'), { r: 170, g: 187, b: 204 });
  assert.deepEqual(hexToRgb('#336699ff'), { r: 51, g: 102, b: 153 });
  assert.equal(hexToRgb('#12345'), null);
  assert.equal(hexToRgb('notacolour'), null);
  assert.equal(hexToRgb(''), null);
});

test('rgbToHex clamps and pads', () => {
  assert.equal(rgbToHex({ r: 0, g: 0, b: 0 }), '#000000');
  assert.equal(rgbToHex({ r: 255, g: 255, b: 255 }), '#ffffff');
  assert.equal(rgbToHex({ r: 51, g: 102, b: 153 }), '#336699');
  assert.equal(rgbToHex({ r: 300, g: -5, b: 15.6 }), '#ff0010');
});

test('rgbToHsl + hslToRgb round-trip known colours', () => {
  assert.deepEqual(rgbToHsl({ r: 255, g: 0, b: 0 }), { h: 0, s: 100, l: 50 });
  assert.deepEqual(rgbToHsl({ r: 51, g: 102, b: 153 }), { h: 210, s: 50, l: 40 });
  assert.deepEqual(rgbToHsl({ r: 255, g: 255, b: 255 }), { h: 0, s: 0, l: 100 });
  assert.deepEqual(hslToRgb(210, 50, 40), { r: 51, g: 102, b: 153 });
  assert.deepEqual(hslToRgb(0, 100, 50), { r: 255, g: 0, b: 0 });
  assert.deepEqual(hslToRgb(120, 100, 50), { r: 0, g: 255, b: 0 });
  assert.deepEqual(hslToRgb(240, 100, 50), { r: 0, g: 0, b: 255 });
  assert.deepEqual(hslToRgb(0, 0, 50), { r: 128, g: 128, b: 128 });
  // negative / >360 hue wrapped
  assert.deepEqual(hslToRgb(-120, 100, 50), { r: 0, g: 0, b: 255 });
  assert.deepEqual(hslToRgb(480, 100, 50), { r: 0, g: 255, b: 0 });
});

test('rgbToHsv and rgbToCmyk', () => {
  assert.deepEqual(rgbToHsv({ r: 51, g: 102, b: 153 }), { h: 210, s: 67, v: 60 });
  assert.deepEqual(rgbToHsv({ r: 0, g: 0, b: 0 }), { h: 0, s: 0, v: 0 });
  assert.deepEqual(rgbToCmyk({ r: 255, g: 0, b: 0 }), { c: 0, m: 100, y: 100, k: 0 });
  assert.deepEqual(rgbToCmyk({ r: 0, g: 0, b: 0 }), { c: 0, m: 0, y: 0, k: 100 });
  assert.deepEqual(rgbToCmyk({ r: 255, g: 255, b: 255 }), { c: 0, m: 0, y: 0, k: 0 });
  assert.deepEqual(rgbToCmyk({ r: 51, g: 102, b: 153 }), { c: 67, m: 33, y: 0, k: 40 });
});

test('describeColor builds css strings', () => {
  const c = describeColor({ r: 51, g: 102, b: 153 });
  assert.equal(c.hex, '#336699');
  assert.equal(c.rgbCss, 'rgb(51, 102, 153)');
  assert.equal(c.hslCss, 'hsl(210, 50%, 40%)');
  assert.equal(c.cmykCss, 'cmyk(67%, 33%, 0%, 40%)');
});

test('parseColor accepts hex, rgb(), rgba(), hsl(), named; rejects garbage', () => {
  const hex = parseColor('#336699');
  assert.ok(hex.ok && hex.value.hex === '#336699');
  const rgb = parseColor('rgb(51, 102, 153)');
  assert.ok(rgb.ok && rgb.value.hex === '#336699');
  const rgba = parseColor('rgba(51,102,153,0.5)');
  assert.ok(rgba.ok && rgba.value.hex === '#336699');
  const hsl = parseColor('hsl(210, 50%, 40%)');
  assert.ok(hsl.ok && hsl.value.hex === '#336699');
  const named = parseColor('ReD');
  assert.ok(named.ok && named.value.hex === '#ff0000');
  const bad = parseColor('rgb(999, 0, 0)');
  assert.equal(bad.ok, false);
  assert.equal(parseColor('').ok, false);
  assert.equal(parseColor('hello world').ok, false);
});

test('convertUnit: length, weight, data, time', () => {
  const conv = (v: number, c: string, f: string, t: string) => {
    const r = convertUnit(v, c, f, t);
    assert.ok(r.ok, `${c} ${f}->${t} failed: ${r.ok ? '' : r.message}`);
    return r.value;
  };
  assert.equal(conv(1, 'length', 'km', 'm'), 1000);
  assert.equal(conv(1, 'length', 'mi', 'm'), 1609.344);
  assert.equal(conv(1, 'length', 'in', 'cm'), 2.54);
  assert.equal(conv(1, 'weight', 'lb', 'kg'), 0.45359237);
  assert.equal(conv(1, 'weight', 't', 'kg'), 1000);
  assert.equal(conv(1, 'data', 'gb', 'mb'), 1000);
  assert.equal(conv(1, 'data', 'gib', 'mib'), 1024);
  assert.equal(conv(1, 'data', 'gib', 'b'), 1073741824);
  assert.equal(conv(1, 'time', 'h', 's'), 3600);
  assert.equal(conv(1, 'time', 'week', 'day'), 7);
  assert.equal(conv(1, 'area', 'ha', 'm2'), 10000);
  assert.equal(conv(1, 'volume', 'gal', 'l'), 3.785411784);
  assert.equal(conv(36, 'speed', 'kmh', 'mps'), 10);
  assert.ok(Math.abs(conv(1, 'speed', 'mph', 'kmh') - 1.609344) < 1e-9);
});

test('convertUnit: temperature special cases', () => {
  const t = (v: number, f: string, to: string) => {
    const r = convertUnit(v, 'temperature', f, to);
    assert.ok(r.ok);
    if (!r.ok) throw new Error('unreachable');
    return Number(r.value.toFixed(4));
  };
  assert.equal(t(0, 'c', 'f'), 32);
  assert.equal(t(100, 'c', 'f'), 212);
  assert.equal(t(0, 'c', 'k'), 273.15);
  assert.equal(t(212, 'f', 'c'), 100);
  assert.equal(t(32, 'f', 'c'), 0);
  assert.equal(t(0, 'k', 'c'), -273.15);
  assert.equal(t(-40, 'c', 'f'), -40);
});

test('convertUnit rejects bad input', () => {
  assert.equal(convertUnit(NaN, 'length', 'm', 'km').ok, false);
  assert.equal(convertUnit(1, 'nope', 'm', 'km').ok, false);
  assert.equal(convertUnit(1, 'length', 'm', 'zzz').ok, false);
});

test('unit categories have unique ids and positive factors', () => {
  const catIds = new Set<string>();
  for (const c of UNIT_CATEGORIES) {
    assert.ok(!catIds.has(c.id), 'dup category ' + c.id);
    catIds.add(c.id);
    const unitIds = new Set<string>();
    for (const u of c.units) {
      assert.ok(!unitIds.has(u.id), `dup unit ${c.id}.${u.id}`);
      unitIds.add(u.id);
      assert.ok(u.factor > 0, `non-positive factor ${c.id}.${u.id}`);
    }
    const r = convertUnit(1, c.id, c.units[0].id, c.units[0].id);
    assert.ok(r.ok && Math.abs(r.value - 1) < 1e-9, `identity failed for ${c.id}`);
  }
});

test('formatUnitNumber hides float noise', () => {
  assert.equal(formatUnitNumber(0), '0');
  assert.equal(formatUnitNumber(0.1 + 0.2), '0.3');
  assert.equal(formatUnitNumber(1000), '1000');
  assert.equal(formatUnitNumber(0.000000000123), '1.23e-10');
  assert.equal(formatUnitNumber(NaN), '');
});

test('splitWords splits camel, acronyms, separators', () => {
  assert.deepEqual(splitWords('hello world'), ['hello', 'world']);
  assert.deepEqual(splitWords('helloWorld'), ['hello', 'World']);
  assert.deepEqual(splitWords('userIDNumber'), ['user', 'ID', 'Number']);
  assert.deepEqual(splitWords('snake_case-name'), ['snake', 'case', 'name']);
  assert.deepEqual(splitWords('  spaced__out  '), ['spaced', 'out']);
  assert.deepEqual(splitWords(''), []);
});

test('convertCase handles all styles', () => {
  assert.equal(convertCase('hello world', 'camel'), 'helloWorld');
  assert.equal(convertCase('hello world', 'pascal'), 'HelloWorld');
  assert.equal(convertCase('hello world', 'snake'), 'hello_world');
  assert.equal(convertCase('hello world', 'kebab'), 'hello-world');
  assert.equal(convertCase('hello world', 'constant'), 'HELLO_WORLD');
  assert.equal(convertCase('hello world', 'title'), 'Hello World');
  assert.equal(convertCase('HELLO WORLD', 'sentence'), 'Hello world');
  assert.equal(convertCase('Hello World', 'lower'), 'hello world');
  assert.equal(convertCase('Hello World', 'upper'), 'HELLO WORLD');
  assert.equal(convertCase('hello world', 'dot'), 'hello.world');
  assert.equal(convertCase('hello world', 'path'), 'hello/world');
  assert.equal(convertCase('my-cool_Example String', 'camel'), 'myCoolExampleString');
  assert.equal(convertCase('', 'snake'), '');
  assert.equal(convertCase('   ', 'snake'), '');
  for (const s of CASE_STYLES) assert.equal(typeof convertCase('abc', s.id), 'string');
});
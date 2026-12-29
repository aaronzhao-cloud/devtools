// Pure helpers for converter tools: color formats, units and identifier naming/case styles.
// No DOM — unit-testable in Node.

/* ======================= Color conversions ======================= */

export type Rgb = { r: number; g: number; b: number };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function hexToRgb(hex: string): Rgb | null {
  let s = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(s)) s = s.split('').map((c) => c + c).join('');
  if (/^[0-9a-fA-F]{4}$/.test(s)) s = s.split('').slice(0, 3).map((c) => c + c).join('');
  if (/^[0-9a-fA-F]{8}$/.test(s)) s = s.slice(0, 6);
  if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
  return { r: parseInt(s.slice(0, 2), 16), g: parseInt(s.slice(2, 4), 16), b: parseInt(s.slice(4, 6), 16) };
}

export function rgbToHex(rgb: Rgb): string {
  const h = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return '#' + h(rgb.r) + h(rgb.g) + h(rgb.b);
}

export function rgbToHsl(rgb: Rgb): { h: number; s: number; l: number } {
  const r = clamp(rgb.r, 0, 255) / 255;
  const g = clamp(rgb.g, 0, 255) / 255;
  const b = clamp(rgb.b, 0, 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return { h: Math.round(h) % 360, s: Math.round(s * 100), l: Math.round(l * 100) };
}

export function hslToRgb(h: number, s: number, l: number): Rgb {
  const hh = ((h % 360) + 360) % 360 / 360;
  const ss = clamp(s, 0, 100) / 100;
  const ll = clamp(l, 0, 100) / 100;
  if (ss === 0) {
    const v = Math.round(ll * 255);
    return { r: v, g: v, b: v };
  }
  const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss;
  const p = 2 * ll - q;
  const hue = (t: number) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return { r: Math.round(hue(hh + 1 / 3) * 255), g: Math.round(hue(hh) * 255), b: Math.round(hue(hh - 1 / 3) * 255) };
}

export function rgbToHsv(rgb: Rgb): { h: number; s: number; v: number } {
  const r = clamp(rgb.r, 0, 255) / 255;
  const g = clamp(rgb.g, 0, 255) / 255;
  const b = clamp(rgb.b, 0, 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return { h: Math.round(h) % 360, s: Math.round((max === 0 ? 0 : d / max) * 100), v: Math.round(max * 100) };
}

export function rgbToCmyk(rgb: Rgb): { c: number; m: number; y: number; k: number } {
  const r = clamp(rgb.r, 0, 255) / 255;
  const g = clamp(rgb.g, 0, 255) / 255;
  const b = clamp(rgb.b, 0, 255) / 255;
  const k = 1 - Math.max(r, g, b);
  if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
  return {
    c: Math.round(((1 - r - k) / (1 - k)) * 100),
    m: Math.round(((1 - g - k) / (1 - k)) * 100),
    y: Math.round(((1 - b - k) / (1 - k)) * 100),
    k: Math.round(k * 100),
  };
}

export type ColorInfo = {
  hex: string;
  rgb: Rgb;
  rgbCss: string;
  hsl: { h: number; s: number; l: number };
  hslCss: string;
  hsv: { h: number; s: number; v: number };
  cmyk: { c: number; m: number; y: number; k: number };
  cmykCss: string;
};

export function describeColor(rgb: Rgb): ColorInfo {
  const hex = rgbToHex(rgb);
  const hsl = rgbToHsl(rgb);
  const hsv = rgbToHsv(rgb);
  const cmyk = rgbToCmyk(rgb);
  return {
    hex,
    rgb,
    rgbCss: `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`,
    hsl,
    hslCss: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`,
    hsv,
    cmyk,
    cmykCss: `cmyk(${cmyk.c}%, ${cmyk.m}%, ${cmyk.y}%, ${cmyk.k}%)`,
  };
}

/** Parse hex, rgb()/rgba(), hsl()/hsla() or a few CSS named colours. */
export function parseColor(input: string): { ok: true; value: ColorInfo } | { ok: false; message: string } {
  const raw = input.trim().toLowerCase();
  if (!raw) return { ok: false, message: 'Enter a colour first, like #336699 or rgb(51, 102, 153).' };
  const named: Record<string, string> = {
    black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff',
    yellow: '#ffff00', cyan: '#00ffff', magenta: '#ff00ff', orange: '#ffa500', purple: '#800080',
    gray: '#808080', grey: '#808080', silver: '#c0c0c0', navy: '#000080', teal: '#008080', lime: '#00ff00',
  };
  if (named[raw]) return { ok: true, value: describeColor(hexToRgb(named[raw])!) };
  const hex = hexToRgb(raw);
  if (hex) return { ok: true, value: describeColor(hex) };

  const rgbM = /^rgba?\(\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)(?:\s*[,/]\s*[0-9.]+%?)?\s*\)$/.exec(raw);
  if (rgbM) {
    const [r, g, b] = [Number(rgbM[1]), Number(rgbM[2]), Number(rgbM[3])];
    if ([r, g, b].some((n) => !Number.isFinite(n) || n < 0 || n > 255)) return { ok: false, message: 'RGB channels must be between 0 and 255.' };
    return { ok: true, value: describeColor({ r: Math.round(r), g: Math.round(g), b: Math.round(b) }) };
  }
  const hslM = /^hsla?\(\s*(-?[0-9.]+)(?:deg)?\s*[,\s]\s*([0-9.]+)%?\s*[,\s]\s*([0-9.]+)%?(?:\s*[,/]\s*[0-9.]+%?)?\s*\)$/.exec(raw);
  if (hslM) {
    const h = Number(hslM[1]);
    const s = Number(hslM[2]);
    const l = Number(hslM[3]);
    if (!Number.isFinite(h) || s < 0 || s > 100 || l < 0 || l > 100) return { ok: false, message: 'HSL needs a hue in degrees and saturation/lightness between 0 and 100%.' };
    return { ok: true, value: describeColor(hslToRgb(h, s, l)) };
  }
  return { ok: false, message: 'Unrecognised colour. Try #336699, rgb(51, 102, 153) or hsl(210, 50%, 40%).' };
}

/* ======================= Unit conversions ======================= */

export type Unit = { id: string; label: string; factor: number };
export type UnitCategory = { id: string; label: string; units: Unit[] };

export const UNIT_CATEGORIES: UnitCategory[] = [
  {
    id: 'length',
    label: 'Length',
    units: [
      { id: 'm', label: 'Meters (m)', factor: 1 },
      { id: 'km', label: 'Kilometers (km)', factor: 1000 },
      { id: 'cm', label: 'Centimeters (cm)', factor: 0.01 },
      { id: 'mm', label: 'Millimeters (mm)', factor: 0.001 },
      { id: 'mi', label: 'Miles (mi)', factor: 1609.344 },
      { id: 'yd', label: 'Yards (yd)', factor: 0.9144 },
      { id: 'ft', label: 'Feet (ft)', factor: 0.3048 },
      { id: 'in', label: 'Inches (in)', factor: 0.0254 },
      { id: 'nmi', label: 'Nautical miles (nmi)', factor: 1852 },
    ],
  },
  {
    id: 'weight',
    label: 'Weight',
    units: [
      { id: 'kg', label: 'Kilograms (kg)', factor: 1 },
      { id: 'g', label: 'Grams (g)', factor: 0.001 },
      { id: 'mg', label: 'Milligrams (mg)', factor: 0.000001 },
      { id: 't', label: 'Metric tons (t)', factor: 1000 },
      { id: 'lb', label: 'Pounds (lb)', factor: 0.45359237 },
      { id: 'oz', label: 'Ounces (oz)', factor: 0.028349523125 },
      { id: 'st', label: 'Stone (st)', factor: 6.35029318 },
    ],
  },
  {
    id: 'temperature',
    label: 'Temperature',
    units: [
      { id: 'c', label: 'Celsius (°C)', factor: 1 },
      { id: 'f', label: 'Fahrenheit (°F)', factor: 1 },
      { id: 'k', label: 'Kelvin (K)', factor: 1 },
    ],
  },
  {
    id: 'area',
    label: 'Area',
    units: [
      { id: 'm2', label: 'Square meters (m²)', factor: 1 },
      { id: 'km2', label: 'Square kilometers (km²)', factor: 1000000 },
      { id: 'cm2', label: 'Square centimeters (cm²)', factor: 0.0001 },
      { id: 'ha', label: 'Hectares (ha)', factor: 10000 },
      { id: 'acre', label: 'Acres', factor: 4046.8564224 },
      { id: 'ft2', label: 'Square feet (ft²)', factor: 0.09290304 },
      { id: 'in2', label: 'Square inches (in²)', factor: 0.00064516 },
      { id: 'mi2', label: 'Square miles (mi²)', factor: 2589988.110336 },
    ],
  },
  {
    id: 'volume',
    label: 'Volume',
    units: [
      { id: 'l', label: 'Liters (L)', factor: 1 },
      { id: 'ml', label: 'Milliliters (mL)', factor: 0.001 },
      { id: 'm3', label: 'Cubic meters (m³)', factor: 1000 },
      { id: 'gal', label: 'Gallons (US)', factor: 3.785411784 },
      { id: 'qt', label: 'Quarts (US)', factor: 0.946352946 },
      { id: 'pt', label: 'Pints (US)', factor: 0.473176473 },
      { id: 'cup', label: 'Cups (US)', factor: 0.2365882365 },
      { id: 'floz', label: 'Fluid ounces (US)', factor: 0.0295735295625 },
      { id: 'tbsp', label: 'Tablespoons (US)', factor: 0.01478676478125 },
      { id: 'tsp', label: 'Teaspoons (US)', factor: 0.00492892159375 },
    ],
  },
  {
    id: 'speed',
    label: 'Speed',
    units: [
      { id: 'mps', label: 'Meters per second (m/s)', factor: 1 },
      { id: 'kmh', label: 'Kilometers per hour (km/h)', factor: 1 / 3.6 },
      { id: 'mph', label: 'Miles per hour (mph)', factor: 0.44704 },
      { id: 'knot', label: 'Knots (kn)', factor: 0.5144444444444445 },
      { id: 'fps', label: 'Feet per second (ft/s)', factor: 0.3048 },
    ],
  },
  {
    id: 'time',
    label: 'Time',
    units: [
      { id: 's', label: 'Seconds (s)', factor: 1 },
      { id: 'ms', label: 'Milliseconds (ms)', factor: 0.001 },
      { id: 'min', label: 'Minutes (min)', factor: 60 },
      { id: 'h', label: 'Hours (h)', factor: 3600 },
      { id: 'day', label: 'Days', factor: 86400 },
      { id: 'week', label: 'Weeks', factor: 604800 },
    ],
  },
  {
    id: 'data',
    label: 'Digital storage',
    units: [
      { id: 'b', label: 'Bytes (B)', factor: 1 },
      { id: 'kb', label: 'Kilobytes (kB, 1000)', factor: 1000 },
      { id: 'mb', label: 'Megabytes (MB, 1000²)', factor: 1e6 },
      { id: 'gb', label: 'Gigabytes (GB, 1000³)', factor: 1e9 },
      { id: 'tb', label: 'Terabytes (TB, 1000⁴)', factor: 1e12 },
      { id: 'kib', label: 'Kibibytes (KiB, 1024)', factor: 1024 },
      { id: 'mib', label: 'Mebibytes (MiB, 1024²)', factor: 1024 ** 2 },
      { id: 'gib', label: 'Gibibytes (GiB, 1024³)', factor: 1024 ** 3 },
      { id: 'tib', label: 'Tebibytes (TiB, 1024⁴)', factor: 1024 ** 4 },
    ],
  },
];

function toCelsius(v: number, from: string): number {
  if (from === 'f') return (v - 32) * (5 / 9);
  if (from === 'k') return v - 273.15;
  return v;
}
function fromCelsius(v: number, to: string): number {
  if (to === 'f') return v * (9 / 5) + 32;
  if (to === 'k') return v + 273.15;
  return v;
}

export function convertUnit(value: number, categoryId: string, fromId: string, toId: string): { ok: true; value: number } | { ok: false; message: string } {
  if (!Number.isFinite(value)) return { ok: false, message: 'Enter a valid number.' };
  const cat = UNIT_CATEGORIES.find((c) => c.id === categoryId);
  if (!cat) return { ok: false, message: 'Unknown unit category.' };
  const from = cat.units.find((u) => u.id === fromId);
  const to = cat.units.find((u) => u.id === toId);
  if (!from || !to) return { ok: false, message: 'Unknown unit.' };
  if (categoryId === 'temperature') return { ok: true, value: fromCelsius(toCelsius(value, from.id), to.id) };
  const base = value * from.factor;
  return { ok: true, value: base / to.factor };
}

/** Render a conversion result without floating-point noise (e.g. 0.30000000000000004 → 0.3). */
export function formatUnitNumber(n: number): string {
  if (!Number.isFinite(n)) return '';
  if (n === 0) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e15 || abs < 1e-9) return n.toExponential(6).replace(/\.?0+e/, 'e');
  const rounded = Number(n.toPrecision(10));
  return String(rounded);
}

/* ======================= Case / naming styles ======================= */

export type CaseStyle = 'camel' | 'pascal' | 'snake' | 'kebab' | 'constant' | 'title' | 'sentence' | 'lower' | 'upper' | 'dot' | 'path' | 'train' | 'alternating' | 'inverse';

/** Split arbitrary identifiers or phrases into words: `userID-number` → ['user', 'ID', 'number']. */
export function splitWords(input: string): string[] {
  const parts = input
    .replace(/([\p{Ll}\d])([\p{Lu}])/gu, '$1 $2')
    .replace(/([\p{Lu}]+)([\p{Lu}][\p{Ll}])/gu, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return parts;
}

const cap = (w: string) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : '');
const low = (w: string) => w.toLowerCase();

export function convertCase(input: string, style: CaseStyle): string {
  if (style === 'lower') return input.toLowerCase();
  if (style === 'upper') return input.toUpperCase();
  const words = splitWords(input);
  if (!words.length) return '';
  switch (style) {
    case 'camel':
      return low(words[0]) + words.slice(1).map(cap).join('');
    case 'pascal':
      return words.map(cap).join('');
    case 'snake':
      return words.map(low).join('_');
    case 'kebab':
      return words.map(low).join('-');
    case 'constant':
      return words.map((w) => w.toUpperCase()).join('_');
    case 'title':
      return words.map(cap).join(' ');
    case 'sentence':
      return cap(words[0]) + (words.length > 1 ? ' ' + words.slice(1).map(low).join(' ') : '');
    case 'dot':
      return words.map(low).join('.');
    case 'path':
      return words.map(low).join('/');
    case 'train':
      return words.map(cap).join('-');
    case 'alternating':
      return Array.from(input).map((ch, i) => (i % 2 === 0 ? ch.toUpperCase() : ch.toLowerCase())).join('');
    case 'inverse':
      return Array.from(input).map((ch) => (ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase())).join('');
  }
}

/** Convert a multi-line text one line at a time, skipping empty lines. */
export function convertCaseLines(input: string, style: CaseStyle): string {
  return input.split(/\r?\n/).map((line) => (line.trim() ? convertCase(line, style) : '')).join('\n');
}

export const CASE_STYLES: Array<{ id: CaseStyle; label: string }> = [
  { id: 'camel', label: 'camelCase' },
  { id: 'pascal', label: 'PascalCase' },
  { id: 'snake', label: 'snake_case' },
  { id: 'kebab', label: 'kebab-case' },
  { id: 'constant', label: 'CONSTANT_CASE' },
  { id: 'title', label: 'Title Case' },
  { id: 'sentence', label: 'Sentence case' },
  { id: 'lower', label: 'lowercase' },
  { id: 'upper', label: 'UPPERCASE' },
  { id: 'dot', label: 'dot.case' },
  { id: 'path', label: 'path/case' },
  { id: 'train', label: 'Train-Case' },
  { id: 'alternating', label: 'aLtErNaTiNg' },
  { id: 'inverse', label: 'iNVERSE cASE' },
];
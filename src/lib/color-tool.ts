// Pure helpers for the color converter tool.
// No DOM — unit-testable in Node.

export type RGBA = { r: number; g: number; b: number; a: number };
export type RGB = { r: number; g: number; b: number };
export type HSL = { h: number; s: number; l: number };
export type HSV = { h: number; s: number; v: number };
export type HWB = { h: number; w: number; b: number };
export type CMYK = { c: number; m: number; y: number; k: number };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round = (n: number, digits = 0) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

/** All 148 CSS named colours (CSS Color Module Level 4). */
export const NAMED_COLORS: Record<string, string> = {
  aliceblue: '#f0f8ff', antiquewhite: '#faebd7', aqua: '#00ffff', aquamarine: '#7fffd4',
  azure: '#f0ffff', beige: '#f5f5dc', bisque: '#ffe4c4', black: '#000000',
  blanchedalmond: '#ffebcd', blue: '#0000ff', blueviolet: '#8a2be2', brown: '#a52a2a',
  burlywood: '#deb887', cadetblue: '#5f9ea0', chartreuse: '#7fff00', chocolate: '#d2691e',
  coral: '#ff7f50', cornflowerblue: '#6495ed', cornsilk: '#fff8dc', crimson: '#dc143c',
  cyan: '#00ffff', darkblue: '#00008b', darkcyan: '#008b8b', darkgoldenrod: '#b8860b',
  darkgray: '#a9a9a9', darkgreen: '#006400', darkgrey: '#a9a9a9', darkkhaki: '#bdb76b',
  darkmagenta: '#8b008b', darkolivegreen: '#556b2f', darkorange: '#ff8c00', darkorchid: '#9932cc',
  darkred: '#8b0000', darksalmon: '#e9967a', darkseagreen: '#8fbc8f', darkslateblue: '#483d8b',
  darkslategray: '#2f4f4f', darkslategrey: '#2f4f4f', darkturquoise: '#00ced1', darkviolet: '#9400d3',
  deeppink: '#ff1493', deepskyblue: '#00bfff', dimgray: '#696969', dimgrey: '#696969',
  dodgerblue: '#1e90ff', firebrick: '#b22222', floralwhite: '#fffaf0', forestgreen: '#228b22',
  fuchsia: '#ff00ff', gainsboro: '#dcdcdc', ghostwhite: '#f8f8ff', gold: '#ffd700',
  goldenrod: '#daa520', gray: '#808080', green: '#008000', greenyellow: '#adff2f',
  grey: '#808080', honeydew: '#f0fff0', hotpink: '#ff69b4', indianred: '#cd5c5c',
  indigo: '#4b0082', ivory: '#fffff0', khaki: '#f0e68c', lavender: '#e6e6fa',
  lavenderblush: '#fff0f5', lawngreen: '#7cfc00', lemonchiffon: '#fffacd', lightblue: '#add8e6',
  lightcoral: '#f08080', lightcyan: '#e0ffff', lightgoldenrodyellow: '#fafad2', lightgray: '#d3d3d3',
  lightgreen: '#90ee90', lightgrey: '#d3d3d3', lightpink: '#ffb6c1', lightsalmon: '#ffa07a',
  lightseagreen: '#20b2aa', lightskyblue: '#87cefa', lightslategray: '#778899', lightslategrey: '#778899',
  lightsteelblue: '#b0c4de', lightyellow: '#ffffe0', lime: '#00ff00', limegreen: '#32cd32',
  linen: '#faf0e6', magenta: '#ff00ff', maroon: '#800000', mediumaquamarine: '#66cdaa',
  mediumblue: '#0000cd', mediumorchid: '#ba55d3', mediumpurple: '#9370db', mediumseagreen: '#3cb371',
  mediumslateblue: '#7b68ee', mediumspringgreen: '#00fa9a', mediumturquoise: '#48d1cc', mediumvioletred: '#c71585',
  midnightblue: '#191970', mintcream: '#f5fffa', mistyrose: '#ffe4e1', moccasin: '#ffe4b5',
  navajowhite: '#ffdead', navy: '#000080', oldlace: '#fdf5e6', olive: '#808000',
  olivedrab: '#6b8e23', orange: '#ffa500', orangered: '#ff4500', orchid: '#da70d6',
  palegoldenrod: '#eee8aa', palegreen: '#98fb98', paleturquoise: '#afeeee', palevioletred: '#db7093',
  papayawhip: '#ffefd5', peachpuff: '#ffdab9', peru: '#cd853f', pink: '#ffc0cb',
  plum: '#dda0dd', powderblue: '#b0e0e6', purple: '#800080', rebeccapurple: '#663399',
  red: '#ff0000', rosybrown: '#bc8f8f', royalblue: '#4169e1', saddlebrown: '#8b4513',
  salmon: '#fa8072', sandybrown: '#f4a460', seagreen: '#2e8b57', seashell: '#fff5ee',
  sienna: '#a0522d', silver: '#c0c0c0', skyblue: '#87ceeb', slateblue: '#6a5acd',
  slategray: '#708090', slategrey: '#708090', snow: '#fffafa', springgreen: '#00ff7f',
  steelblue: '#4682b4', tan: '#d2b48c', teal: '#008080', thistle: '#d8bfd8',
  tomato: '#ff6347', turquoise: '#40e0d0', violet: '#ee82ee', wheat: '#f5deb3',
  white: '#ffffff', whitesmoke: '#f5f5f5', yellow: '#ffff00', yellowgreen: '#9acd32',
};

/* ---------- basic conversions ---------- */

export function hexToRgba(hex: string): RGBA | null {
  let s = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(s)) s = s.split('').map((c) => c + c).join('') + 'ff';
  else if (/^[0-9a-fA-F]{4}$/.test(s)) s = s.split('').map((c) => c + c).join('');
  else if (/^[0-9a-fA-F]{6}$/.test(s)) s += 'ff';
  if (!/^[0-9a-fA-F]{8}$/.test(s)) return null;
  return {
    r: parseInt(s.slice(0, 2), 16),
    g: parseInt(s.slice(2, 4), 16),
    b: parseInt(s.slice(4, 6), 16),
    a: round(parseInt(s.slice(6, 8), 16) / 255, 3),
  };
}

export function rgbToHex(rgb: RGB): string {
  const h = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return '#' + h(rgb.r) + h(rgb.g) + h(rgb.b);
}

export function rgbToHex8(rgba: RGBA): string {
  const h = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return '#' + h(rgba.r) + h(rgba.g) + h(rgba.b) + h(clamp(rgba.a, 0, 1) * 255);
}

export function rgbToHsl(rgb: RGB): HSL {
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

export function hslToRgb(h: number, s: number, l: number): RGB {
  const hh = (((h % 360) + 360) % 360) / 360;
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
  return {
    r: Math.round(hue(hh + 1 / 3) * 255),
    g: Math.round(hue(hh) * 255),
    b: Math.round(hue(hh - 1 / 3) * 255),
  };
}

export function rgbToHsv(rgb: RGB): HSV {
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
  return {
    h: Math.round(h) % 360,
    s: Math.round((max === 0 ? 0 : d / max) * 100),
    v: Math.round(max * 100),
  };
}

export function hsvToRgb(h: number, s: number, v: number): RGB {
  const hh = (((h % 360) + 360) % 360) / 60;
  const ss = clamp(s, 0, 100) / 100;
  const vv = clamp(v, 0, 100) / 100;
  const c = vv * ss;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  const m = vv - c;
  let rp = 0, gp = 0, bp = 0;
  if (hh < 1) [rp, gp, bp] = [c, x, 0];
  else if (hh < 2) [rp, gp, bp] = [x, c, 0];
  else if (hh < 3) [rp, gp, bp] = [0, c, x];
  else if (hh < 4) [rp, gp, bp] = [0, x, c];
  else if (hh < 5) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

export function rgbToHwb(rgb: RGB): HWB {
  const { h } = rgbToHsv(rgb);
  const max = Math.max(rgb.r, rgb.g, rgb.b) / 255;
  const min = Math.min(rgb.r, rgb.g, rgb.b) / 255;
  return { h, w: Math.round(min * 100), b: Math.round((1 - max) * 100) };
}

export function hwbToRgb(h: number, w: number, b: number): RGB {
  const ww = clamp(w, 0, 100) / 100;
  const bb = clamp(b, 0, 100) / 100;
  if (ww + bb >= 1) {
    const gray = Math.round((ww / (ww + bb)) * 255);
    return { r: gray, g: gray, b: gray };
  }
  const pure = hsvToRgb(h, 100, 100);
  const f = (v: number) => Math.round((v / 255) * (1 - ww - bb) * 255 + ww * 255);
  return { r: f(pure.r), g: f(pure.g), b: f(pure.b) };
}

export function rgbToCmyk(rgb: RGB): CMYK {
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

export function cmykToRgb(c: number, m: number, y: number, k: number): RGB {
  const cc = clamp(c, 0, 100) / 100;
  const mm = clamp(m, 0, 100) / 100;
  const yy = clamp(y, 0, 100) / 100;
  const kk = clamp(k, 0, 100) / 100;
  return {
    r: Math.round(255 * (1 - cc) * (1 - kk)),
    g: Math.round(255 * (1 - mm) * (1 - kk)),
    b: Math.round(255 * (1 - yy) * (1 - kk)),
  };
}

/* ---------- formatting ---------- */

export function formatAlpha(a: number): string {
  const v = round(clamp(a, 0, 1), 2);
  return Number.isInteger(v) ? String(v) : String(v);
}

export function formatRgb(rgb: RGB): string {
  return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
}

export function formatRgba(rgba: RGBA): string {
  return rgba.a < 1 ? `rgba(${rgba.r}, ${rgba.g}, ${rgba.b}, ${formatAlpha(rgba.a)})` : formatRgb(rgba);
}

export function formatHsl(hsl: HSL): string {
  return `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
}

export function formatHsla(hsl: HSL, a: number): string {
  return a < 1 ? `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, ${formatAlpha(a)})` : formatHsl(hsl);
}

export function formatHsv(hsv: HSV): string {
  return `hsv(${hsv.h}, ${hsv.s}%, ${hsv.v}%)`;
}

export function formatHwb(hwb: HWB): string {
  return `hwb(${hwb.h}, ${hwb.w}%, ${hwb.b}%)`;
}

export function formatCmyk(cmyk: CMYK): string {
  return `cmyk(${cmyk.c}%, ${cmyk.m}%, ${cmyk.y}%, ${cmyk.k}%)`;
}

/* ---------- parsing ---------- */

export type ParseOk = { ok: true; value: DetailedColor };
export type ParseErr = { ok: false; message: string };

export type DetailedColor = {
  rgba: RGBA;
  rgb: RGB;
  hex: string;
  hex8: string;
  rgbCss: string;
  rgbaCss: string;
  hsl: HSL;
  hslCss: string;
  hslaCss: string;
  hsv: HSV;
  hsvCss: string;
  hwb: HWB;
  hwbCss: string;
  cmyk: CMYK;
  cmykCss: string;
  exactName: string | null;
  nearestName: { name: string; hex: string; distance: number; exact: boolean };
  luminance: number;
  contrastWhite: number;
  contrastBlack: number;
  bestTextOn: 'white' | 'black' | '#111111' | '#ffffff';
};

function parseNumber(token: string, label: string): number | null {
  const t = token.trim();
  if (!/^[-+]?\d*\.?\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function parseAlphaToken(token: string | undefined): number | null {
  if (token === undefined || token.trim() === '') return 1;
  const t = token.trim();
  const pct = t.endsWith('%');
  const n = parseNumber(pct ? t.slice(0, -1) : t, 'alpha');
  if (n === null) return null;
  const v = pct ? n / 100 : n;
  if (v < 0 || v > 1) return null;
  return round(v, 3);
}

function parseHue(token: string): number | null {
  const t = token.trim().toLowerCase();
  if (t.endsWith('deg')) {
    const n = parseNumber(t.slice(0, -3), 'hue');
    return n === null ? null : ((n % 360) + 360) % 360;
  }
  if (t.endsWith('grad')) {
    const n = parseNumber(t.slice(0, -4), 'hue');
    return n === null ? null : (((n * 0.9) % 360) + 360) % 360;
  }
  if (t.endsWith('rad')) {
    const n = parseNumber(t.slice(0, -3), 'hue');
    return n === null ? null : (((n * 180 / Math.PI) % 360) + 360) % 360;
  }
  if (t.endsWith('turn')) {
    const n = parseNumber(t.slice(0, -4), 'hue');
    return n === null ? null : (((n * 360) % 360) + 360) % 360;
  }
  const n = parseNumber(t, 'hue');
  return n === null ? null : ((n % 360) + 360) % 360;
}

function splitArgs(body: string): { parts: string[]; alpha: string | undefined } | null {
  const slash = body.split('/');
  if (slash.length > 2) return null;
  const main = slash[0].trim();
  const alpha = slash.length === 2 ? slash[1].trim() : undefined;
  if (!main) return null;
  const parts = main.includes(',') ? main.split(',').map((p) => p.trim()) : main.split(/\s+/).filter(Boolean);
  if (parts.some((p) => p === '')) return null;
  return { parts, alpha };
}

export function buildColor(rgba: RGBA): DetailedColor {
  const rgb: RGB = { r: clamp(Math.round(rgba.r), 0, 255), g: clamp(Math.round(rgba.g), 0, 255), b: clamp(Math.round(rgba.b), 0, 255) };
  const a = round(clamp(rgba.a, 0, 1), 3);
  const full: RGBA = { ...rgb, a };
  const hex = rgbToHex(rgb);
  const hex8 = rgbToHex8(full);
  const hsl = rgbToHsl(rgb);
  const hsv = rgbToHsv(rgb);
  const hwb = rgbToHwb(rgb);
  const cmyk = rgbToCmyk(rgb);
  const exactEntry = Object.entries(NAMED_COLORS).find(([, v]) => v === hex);
  const nearest = nearestNamedColor(rgb);
  const lum = relativeLuminance(rgb);
  const contrastWhite = contrastOn(full, 'white');
  const contrastBlack = contrastOn(full, 'black');
  return {
    rgba: full,
    rgb,
    hex,
    hex8,
    rgbCss: formatRgb(rgb),
    rgbaCss: formatRgba(full),
    hsl,
    hslCss: formatHsl(hsl),
    hslaCss: formatHsla(hsl, a),
    hsv,
    hsvCss: formatHsv(hsv),
    hwb,
    hwbCss: formatHwb(hwb),
    cmyk,
    cmykCss: formatCmyk(cmyk),
    exactName: exactEntry ? exactEntry[0] : null,
    nearestName: nearest,
    luminance: lum,
    contrastWhite,
    contrastBlack,
    bestTextOn: contrastWhite >= contrastBlack ? 'white' : 'black',
  };
}

/** Parse HEX, RGB(A), HSL(A), HSV/HSB, HWB, CMYK or a CSS color name. */
export function parseColorAny(input: string): ParseOk | ParseErr {
  const raw = input.trim().toLowerCase();
  if (!raw) return { ok: false, message: 'Enter a color first, like #336699, rgb(51, 102, 153) or hsl(210, 50%, 40%).' };
  if (raw === 'transparent') return { ok: true, value: buildColor({ r: 0, g: 0, b: 0, a: 0 }) };
  if (NAMED_COLORS[raw]) {
    const c = hexToRgba(NAMED_COLORS[raw])!;
    return { ok: true, value: buildColor(c) };
  }
  if (/^#?[0-9a-f]{3,8}$/i.test(raw)) {
    const c = hexToRgba(raw);
    if (c) return { ok: true, value: buildColor(c) };
    return { ok: false, message: 'HEX colors need 3, 4, 6 or 8 hex digits, like #336699 or #336699cc.' };
  }

  const fn = /^(rgba?|hsla?|hsva?|hsba?|hwb|cmyk)\(([^)]*)\)$/.exec(raw);
  if (!fn) {
    return { ok: false, message: 'Unrecognised color. Try #336699, rgb(51, 102, 153), hsl(210, 50%, 40%), cmyk(67%, 33%, 0%, 40%) or a CSS name like tomato.' };
  }
  const name = fn[1];
  const args = splitArgs(fn[2]);
  if (!args) return { ok: false, message: `Could not read the arguments inside ${name}().` };
  const { parts: rawParts, alpha: splitAlpha } = args;
  let alpha = splitAlpha;
  let parts = rawParts;
  if ((name === 'rgba' || name === 'hsla' || name === 'hsva' || name === 'hsba') && parts.length === 4 && alpha === undefined) {
    alpha = parts[3];
    parts = parts.slice(0, 3);
  }

  if (name === 'rgb' || name === 'rgba') {
    if (parts.length !== 3) return { ok: false, message: 'RGB needs three channels: rgb(51, 102, 153).' };
    const vals: number[] = [];
    for (const p of parts) {
      const pct = p.endsWith('%');
      const n = parseNumber(pct ? p.slice(0, -1) : p, 'channel');
      if (n === null) return { ok: false, message: `RGB channel "${p}" is not a number.` };
      const v = pct ? (n / 100) * 255 : n;
      if (v < 0 || v > 255) return { ok: false, message: 'RGB channels must be between 0 and 255 (or 0%–100%).' };
      vals.push(Math.round(v));
    }
    const a = parseAlphaToken(alpha);
    if (a === null) return { ok: false, message: 'Alpha must be between 0 and 1, or 0%–100%.' };
    return { ok: true, value: buildColor({ r: vals[0], g: vals[1], b: vals[2], a }) };
  }

  if (name === 'hsl' || name === 'hsla') {
    if (parts.length !== 3) return { ok: false, message: 'HSL needs hue, saturation and lightness: hsl(210, 50%, 40%).' };
    const h = parseHue(parts[0]);
    if (h === null) return { ok: false, message: `Hue "${parts[0]}" is not a valid angle.` };
    const sP = parseNumber(parts[1].replace(/%$/, ''), 'saturation');
    const lP = parseNumber(parts[2].replace(/%$/, ''), 'lightness');
    if (sP === null || lP === null) return { ok: false, message: 'HSL saturation and lightness must be numbers.' };
    if (sP < 0 || sP > 100 || lP < 0 || lP > 100) return { ok: false, message: 'HSL saturation and lightness must be between 0% and 100%.' };
    const a = parseAlphaToken(alpha);
    if (a === null) return { ok: false, message: 'Alpha must be between 0 and 1, or 0%–100%.' };
    const rgb = hslToRgb(h, sP, lP);
    return { ok: true, value: buildColor({ ...rgb, a }) };
  }

  if (name === 'hsv' || name === 'hsva' || name === 'hsb' || name === 'hsba') {
    if (parts.length !== 3) return { ok: false, message: 'HSV needs hue, saturation and value: hsv(210, 67%, 60%).' };
    const h = parseHue(parts[0]);
    if (h === null) return { ok: false, message: `Hue "${parts[0]}" is not a valid angle.` };
    const sP = parseNumber(parts[1].replace(/%$/, ''), 'saturation');
    const vP = parseNumber(parts[2].replace(/%$/, ''), 'value');
    if (sP === null || vP === null) return { ok: false, message: 'HSV saturation and value must be numbers.' };
    if (sP < 0 || sP > 100 || vP < 0 || vP > 100) return { ok: false, message: 'HSV saturation and value must be between 0% and 100%.' };
    const a = parseAlphaToken(alpha);
    if (a === null) return { ok: false, message: 'Alpha must be between 0 and 1, or 0%–100%.' };
    const rgb = hsvToRgb(h, sP, vP);
    return { ok: true, value: buildColor({ ...rgb, a }) };
  }

  if (name === 'hwb') {
    if (parts.length !== 3) return { ok: false, message: 'HWB needs hue, whiteness and blackness: hwb(210, 20%, 40%).' };
    const h = parseHue(parts[0]);
    if (h === null) return { ok: false, message: `Hue "${parts[0]}" is not a valid angle.` };
    const wP = parseNumber(parts[1].replace(/%$/, ''), 'whiteness');
    const bP = parseNumber(parts[2].replace(/%$/, ''), 'blackness');
    if (wP === null || bP === null) return { ok: false, message: 'HWB whiteness and blackness must be numbers.' };
    if (wP < 0 || wP > 100 || bP < 0 || bP > 100) return { ok: false, message: 'HWB whiteness and blackness must be between 0% and 100%.' };
    const a = parseAlphaToken(alpha);
    if (a === null) return { ok: false, message: 'Alpha must be between 0 and 1, or 0%–100%.' };
    const rgb = hwbToRgb(h, wP, bP);
    return { ok: true, value: buildColor({ ...rgb, a }) };
  }

  // CMYK
  if (parts.length !== 4) return { ok: false, message: 'CMYK needs four values: cmyk(67%, 33%, 0%, 40%).' };
  const vals: number[] = [];
  for (const p of parts) {
    const n = parseNumber(p.replace(/%$/, ''), 'cmyk');
    if (n === null) return { ok: false, message: `CMYK value "${p}" is not a number.` };
    if (n < 0 || n > 100) return { ok: false, message: 'CMYK values must be between 0% and 100%.' };
    vals.push(n);
  }
  const rgb = cmykToRgb(vals[0], vals[1], vals[2], vals[3]);
  return { ok: true, value: buildColor({ ...rgb, a: 1 }) };
}

/* ---------- contrast & palette helpers ---------- */

export function relativeLuminance(rgb: RGB): number {
  const lin = (v: number) => {
    const s = clamp(v, 0, 255) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b);
}

export function contrastRatio(l1: number, l2: number): number {
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return round((hi + 0.05) / (lo + 0.05), 2);
}

export function wcagGrade(ratio: number): string {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA Large';
  return 'Fail';
}

/** Contrast of a (possibly translucent) color displayed on white or black. */
export function contrastOn(color: RGBA, bg: 'white' | 'black'): number {
  const bw = bg === 'white' ? 255 : 0;
  const mix = (c: number) => Math.round(c * color.a + bw * (1 - color.a));
  const composite: RGB = { r: mix(color.r), g: mix(color.g), b: mix(color.b) };
  return contrastRatio(relativeLuminance(composite), relativeLuminance({ r: bw, g: bw, b: bw }));
}

export function nearestNamedColor(rgb: RGB, names: Record<string, string> = NAMED_COLORS): { name: string; hex: string; distance: number; exact: boolean } {
  let best = { name: 'black', hex: '#000000', distance: Infinity, exact: false };
  for (const [name, hex] of Object.entries(names)) {
    const c = hexToRgba(hex)!;
    const dist = Math.sqrt((rgb.r - c.r) ** 2 + (rgb.g - c.g) ** 2 + (rgb.b - c.b) ** 2);
    if (dist < best.distance) best = { name, hex, distance: dist, exact: dist === 0 };
  }
  best.distance = round(best.distance, 1);
  return best;
}

export type Swatch = { label: string; hex: string; rgb: RGB };

/** Mix a color toward white (tint) or black (shade). */
export function mixColor(rgb: RGB, target: 'white' | 'black', amount: number): RGB {
  const t = clamp(amount, 0, 1);
  const base = target === 'white' ? 255 : 0;
  return {
    r: Math.round(rgb.r + (base - rgb.r) * t),
    g: Math.round(rgb.g + (base - rgb.g) * t),
    b: Math.round(rgb.b + (base - rgb.b) * t),
  };
}

export function tintsAndShades(rgb: RGB): Swatch[] {
  const out: Swatch[] = [];
  for (const pct of [80, 60, 40, 20]) {
    const c = mixColor(rgb, 'black', pct / 100);
    out.push({ label: `Shade ${pct}%`, hex: rgbToHex(c), rgb: c });
  }
  out.push({ label: 'Base', hex: rgbToHex(rgb), rgb });
  for (const pct of [20, 40, 60, 80]) {
    const c = mixColor(rgb, 'white', pct / 100);
    out.push({ label: `Tint ${pct}%`, hex: rgbToHex(c), rgb: c });
  }
  return out;
}

export type HarmonyGroup = { name: string; colors: Swatch[] };

export function colorHarmonies(rgb: RGB): HarmonyGroup[] {
  const base = rgbToHsl(rgb);
  const spin = (deg: number): Swatch => {
    const c = hslToRgb(base.h + deg, base.s, base.l);
    return { label: `H${deg >= 0 ? '+' : ''}${deg}°`, hex: rgbToHex(c), rgb: c };
  };
  const baseSwatch: Swatch = { label: 'Base', hex: rgbToHex(rgb), rgb };
  return [
    { name: 'Complementary', colors: [baseSwatch, spin(180)] },
    { name: 'Analogous', colors: [baseSwatch, spin(-30), spin(30)] },
    { name: 'Triadic', colors: [baseSwatch, spin(120), spin(240)] },
    { name: 'Split complementary', colors: [baseSwatch, spin(150), spin(210)] },
    { name: 'Tetradic', colors: [baseSwatch, spin(90), spin(180), spin(270)] },
  ];
}

/** Human-readable text block used by "Copy all" and by the guide examples. */
export function formatAllText(c: DetailedColor): string {
  return [
    `HEX   ${c.hex}`,
    `HEX8  ${c.hex8}`,
    `RGB   ${c.rgbCss}`,
    `RGBA  ${c.rgbaCss}`,
    `HSL   ${c.hslCss}`,
    `HSLA  ${c.hslaCss}`,
    `HSV   ${c.hsvCss}`,
    `HWB   ${c.hwbCss}`,
    `CMYK  ${c.cmykCss}`,
  ].join('\n');
}

export function buildCssSnippet(c: DetailedColor, prefix = 'color'): string {
  return `:root {\n  --${prefix}-hex: ${c.hex};\n  --${prefix}-rgb: ${c.rgb.r} ${c.rgb.g} ${c.rgb.b};\n  --${prefix}-rgba: ${c.rgbaCss};\n  --${prefix}-hsl: ${c.hslCss};\n  --${prefix}-hsv: ${c.hsvCss};\n  --${prefix}-cmyk: ${c.cmykCss};\n}\n`;
}

export function buildJsonSnippet(c: DetailedColor): string {
  return JSON.stringify(
    {
      hex: c.hex,
      hex8: c.hex8,
      rgb: c.rgbCss,
      rgba: c.rgbaCss,
      hsl: c.hslCss,
      hsla: c.hslaCss,
      hsv: c.hsvCss,
      hwb: c.hwbCss,
      cmyk: c.cmykCss,
      alpha: c.rgba.a,
      nearestCssName: c.nearestName.name,
    },
    null,
    2,
  ) + '\n';
}
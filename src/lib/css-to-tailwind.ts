// CSS → Tailwind CSS utility classes (pure functions, no DOM).
// Converts plain CSS rules (including :hover / ::before and responsive @media blocks) into a list of
// Tailwind utility classes per selector. Declarations that have no reliable utility equivalent are
// kept as-is and reported, so nothing is silently dropped.

export type CssToTailwindOptions = {
  /** How !important is written: "prefix" → !mt-4 (Tailwind v3), "suffix" → mt-4! (Tailwind v4). Default "prefix". */
  important?: 'prefix' | 'suffix';
};

export type CssDecl = { prop: string; value: string; important: boolean };
export type TailwindRule = {
  selector: string;
  variants: string[];
  classes: string[];
  leftover: CssDecl[];
  /** True when the selector itself cannot be mapped to a single utility list (e.g. descendant selectors). */
  unsupportedSelector: boolean;
  raw: string;
};
export type CssToTailwindResult = {
  ok: boolean;
  error?: string;
  rules: TailwindRule[];
  output: string;
  classCount: number;
  unmatchedCount: number;
  warnings: string[];
};

const SPACING_SCALE = new Set([
  '0', 'px', '0.5', '1', '1.5', '2', '2.5', '3', '3.5', '4', '5', '6', '7', '8', '9', '10', '11', '12', '14', '16',
  '20', '24', '28', '32', '36', '40', '44', '48', '52', '56', '60', '64', '72', '80', '96',
]);
const FRACTIONS: Record<string, string> = {
  '25%': '1/4', '50%': '1/2', '75%': '3/4', '33.333%': '1/3', '33.3333%': '1/3', '66.666%': '2/3', '66.6667%': '2/3',
  '20%': '1/5', '40%': '2/5', '60%': '3/5', '80%': '4/5', '16.666%': '1/6', '16.6667%': '1/6', '83.333%': '5/6',
  '83.3333%': '5/6', '10%': '1/10', '100%': 'full',
};
const FONT_SIZES: Record<string, string> = {
  '12px': 'text-xs', '0.75rem': 'text-xs', '14px': 'text-sm', '0.875rem': 'text-sm', '16px': 'text-base', '1rem': 'text-base',
  '18px': 'text-lg', '1.125rem': 'text-lg', '20px': 'text-xl', '1.25rem': 'text-xl', '24px': 'text-2xl', '1.5rem': 'text-2xl',
  '30px': 'text-3xl', '1.875rem': 'text-3xl', '36px': 'text-4xl', '2.25rem': 'text-4xl', '48px': 'text-5xl', '3rem': 'text-5xl',
  '60px': 'text-6xl', '3.75rem': 'text-6xl', '72px': 'text-7xl', '4.5rem': 'text-7xl', '96px': 'text-8xl', '6rem': 'text-8xl',
  '128px': 'text-9xl', '8rem': 'text-9xl',
};
const FONT_WEIGHTS: Record<string, string> = {
  '100': 'font-thin', '200': 'font-extralight', '300': 'font-light', '400': 'font-normal', '500': 'font-medium',
  '600': 'font-semibold', '700': 'font-bold', '800': 'font-extrabold', '900': 'font-black',
  thin: 'font-thin', extralight: 'font-extralight', light: 'font-light', normal: 'font-normal', medium: 'font-medium',
  semibold: 'font-semibold', bold: 'font-bold', extrabold: 'font-extrabold', black: 'font-black',
};
const RADII: Record<string, string> = {
  '0': 'rounded-none', '0px': 'rounded-none', '2px': 'rounded-sm', '0.125rem': 'rounded-sm', '4px': 'rounded', '0.25rem': 'rounded',
  '6px': 'rounded-md', '0.375rem': 'rounded-md', '8px': 'rounded-lg', '0.5rem': 'rounded-lg', '12px': 'rounded-xl', '0.75rem': 'rounded-xl',
  '16px': 'rounded-2xl', '1rem': 'rounded-2xl', '24px': 'rounded-3xl', '1.5rem': 'rounded-3xl', '9999px': 'rounded-full', '50%': 'rounded-full',
};
const RADIUS_SIDES: Record<string, string> = {
  'border-top-left-radius': 'rounded-tl', 'border-top-right-radius': 'rounded-tr', 'border-bottom-right-radius': 'rounded-br', 'border-bottom-left-radius': 'rounded-bl',
  'border-start-start-radius': 'rounded-ss', 'border-start-end-radius': 'rounded-se', 'border-end-start-radius': 'rounded-es', 'border-end-end-radius': 'rounded-ee',
};
const PSEUDO_MAP: Array<[RegExp, string]> = [
  [/^::?before$/, 'before'], [/^::?after$/, 'after'], [/^::placeholder$/, 'placeholder'], [/^::file-selector-button$/, 'file'],
  [/^::marker$/, 'marker'], [/^::selection$/, 'selection'], [/^::backdrop$/, 'backdrop'], [/^:first-letter$/, 'first-letter'], [/^::?first-line$/, 'first-line'],
  [/^:hover$/, 'hover'], [/^:focus$/, 'focus'], [/^:focus-visible$/, 'focus-visible'], [/^:focus-within$/, 'focus-within'],
  [/^:active$/, 'active'], [/^:visited$/, 'visited'], [/^:disabled$/, 'disabled'], [/^:enabled$/, 'enabled'], [/^:checked$/, 'checked'],
  [/^:required$/, 'required'], [/^:optional$/, 'optional'], [/^:invalid$/, 'invalid'], [/^:valid$/, 'valid'], [/^:read-only$/, 'read-only'],
  [/^:first-child$/, 'first'], [/^:last-child$/, 'last'], [/^:only-child$/, 'only'], [/^:first-of-type$/, 'first-of-type'], [/^:last-of-type$/, 'last-of-type'],
  [/^:nth-child\(odd\)$/, 'odd'], [/^:nth-child\(even\)$/, 'even'], [/^:empty$/, 'empty'], [/^:target$/, 'target'], [/^:open$/, 'open'],
];
const DISPLAY: Record<string, string> = {
  block: 'block', 'inline-block': 'inline-block', inline: 'inline', flex: 'flex', 'inline-flex': 'inline-flex', grid: 'grid', 'inline-grid': 'inline-grid',
  table: 'table', 'inline-table': 'inline-table', 'table-cell': 'table-cell', 'table-row': 'table-row', 'flow-root': 'flow-root', contents: 'contents',
  none: 'hidden', 'list-item': 'list-item',
};

function cleanValue(v: string): string {
  let out = '', q: string | null = null, depth = 0;
  for (let i = 0; i < v.length; i++) {
    const c = v[i];
    if (q) { out += c; if (c === '\\') { out += v[++i] ?? ''; continue; } if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; out += c; continue; }
    if (c === '(') { depth++; out += c; continue; }
    if (c === ')') { depth = Math.max(0, depth - 1); out += c; continue; }
    if (/\s/.test(c)) { if (depth === 0) { if (out && !out.endsWith(' ')) out += ' '; } else out += c; continue; }
    out += c;
  }
  return out.trim();
}

function stripComments(input: string): string {
  let out = '', q: string | null = null;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (q) { out += c; if (c === '\\') { out += input[++i] ?? ''; continue; } if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; out += c; continue; }
    if (c === '/' && input[i + 1] === '*') {
      const end = input.indexOf('*/', i + 2);
      i = end < 0 ? input.length : end + 1;
      out += ' ';
      continue;
    }
    out += c;
  }
  return out;
}

function findMatchingBrace(s: string, open: number): number {
  let depth = 0, q: string | null = null;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '\\') { i++; continue; } if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return i; }
  }
  return -1;
}

/** Split CSS declarations on semicolons outside quotes and parentheses. */
export function splitCssDeclarations(body: string): CssDecl[] {
  const parts: string[] = [];
  let cur = '', q: string | null = null, depth = 0;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (q) { cur += c; if (c === '\\') { cur += body[++i] ?? ''; continue; } if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === '(') { depth++; cur += c; continue; }
    if (c === ')') { depth = Math.max(0, depth - 1); cur += c; continue; }
    if (c === ';' && depth === 0) { parts.push(cur); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) parts.push(cur);
  const decls: CssDecl[] = [];
  for (const raw of parts) {
    const idx = raw.indexOf(':');
    if (idx < 0) continue;
    const prop = raw.slice(0, idx).trim().toLowerCase();
    let value = raw.slice(idx + 1).trim();
    let important = false;
    if (/!\s*important\s*$/i.test(value)) { important = true; value = value.replace(/!\s*important\s*$/i, '').trim(); }
    value = cleanValue(value);
    if (prop && value) decls.push({ prop, value, important });
  }
  return decls;
}

type ParsedRule = { selector: string; decls: CssDecl[]; media: string[] };

function parseRules(input: string, warnings: string[]): ParsedRule[] {
  const src = stripComments(input);
  const rules: ParsedRule[] = [];
  const parse = (text: string, media: string[]) => {
    let i = 0;
    while (i < text.length) {
      while (i < text.length && /\s/.test(text[i])) i++;
      if (i >= text.length) break;
      if (text[i] === '}') { i++; continue; }
      // read prelude up to { or ;
      let j = i, q: string | null = null;
      while (j < text.length) {
        const c = text[j];
        if (q) { if (c === '\\') { j++; } else if (c === q) q = null; }
        else if (c === '"' || c === "'") q = c;
        else if (c === '{' || c === ';') break;
        j++;
      }
      if (j >= text.length) break;
      const prelude = text.slice(i, j).trim();
      if (text[j] === ';') {
        if (prelude.startsWith('@')) warnings.push(`Skipped ${prelude.split(/\s/)[0]} statement (it does not style elements).`);
        i = j + 1;
        continue;
      }
      const close = findMatchingBrace(text, j);
      if (close < 0) { warnings.push(`Unclosed { after “${prelude.slice(0, 40)}” — the rest of the CSS was ignored.`); break; }
      const body = text.slice(j + 1, close);
      i = close + 1;
      if (!prelude) continue;
      if (prelude.startsWith('@')) {
        const at = prelude.split(/[\s(]/)[0].toLowerCase();
        if (at === '@media') {
          parse(body, [...media, prelude]);
        } else if (at === '@layer') {
          parse(body, media);
        } else if (at === '@supports') {
          // Keep @supports content but flag it: Tailwind supports arbitrary variants, not full @supports blocks.
          const before = rules.length;
          parse(body, [...media, prelude]);
          for (let k = before; k < rules.length; k++) rules[k].media = rules[k].media.map((m) => (m.startsWith('@supports') ? m : m));
          warnings.push('@supports blocks are converted inside-out and the condition is dropped — double-check those rules in / linters.');
        } else {
          warnings.push(`Skipped ${at} block — keyframes, font-face and page rules have no Tailwind utility equivalent.`);
        }
        continue;
      }
      // Nested rules (CSS nesting) are not supported: detect a { in body outside strings.
      let hasBrace = false, bq: string | null = null;
      for (let k = 0; k < body.length; k++) {
        const c = body[k];
        if (bq) { if (c === '\\') k++; else if (c === bq) bq = null; continue; }
        if (c === '"' || c === "'") bq = c;
        else if (c === '{') { hasBrace = true; break; }
      }
      if (hasBrace) { warnings.push(`Selector “${prelude.slice(0, 50)}” contains nested rules — CSS nesting is not converted and was skipped.`); continue; }
      const decls = splitCssDeclarations(body);
      if (!decls.length) continue;
      // split selector list on top-level commas
      const selectors: string[] = [];
      let cur = '', depth = 0;
      for (const c of prelude) {
        if (c === '(' || c === '[') depth++;
        else if (c === ')' || c === ']') depth = Math.max(0, depth - 1);
        if (c === ',' && depth === 0) { selectors.push(cur.trim()); cur = ''; } else cur += c;
      }
      if (cur.trim()) selectors.push(cur.trim());
      for (const sel of selectors) rules.push({ selector: sel, decls, media });
    }
  };
  parse(src, []);
  return rules;
}

/* ---------------- value helpers ---------------- */

function arbitrary(value: string): string {
  return '[' + value.trim().replace(/\s+/g, '_') + ']';
}
function spacingToken(value: string): string | null {
  const v = value.trim().toLowerCase();
  if (v === '0') return '0';
  if (v === '1px') return 'px';
  const m = /^(-?)(\d*\.?\d+)(px|rem)$/.exec(v);
  if (!m) return null;
  const neg = m[1] === '-';
  const num = parseFloat(m[2]);
  const n = m[3] === 'px' ? num / 4 : num * 4;
  const s = Number(n.toFixed(4));
  if (neg && s === 0) return null;
  if (!SPACING_SCALE.has(String(s))) return null;
  return (neg ? '-' : '') + String(s);
}
function spacingValue(value: string, opts: { allowAuto?: boolean; allowNegative?: boolean } = {}): string | null {
  const v = value.trim();
  const lv = v.toLowerCase();
  if (lv === 'auto') return opts.allowAuto ? 'auto' : null;
  const tok = spacingToken(v);
  if (tok) {
    if (tok.startsWith('-') && opts.allowNegative === false) return null;
    return tok;
  }
  if (opts.allowNegative === false && v.startsWith('-')) return null;
  if (/^-?(\d*\.?\d+)(px|rem|em|%|vh|vw|dvh|svh|ch|pt)$/.test(v) || /^(calc|clamp|min|max|var)\(/.test(v)) return arbitrary(v);
  return null;
}
function spacingClass(prefix: string, value: string, opts: { allowAuto?: boolean; allowNegative?: boolean } = {}): string | null {
  const tok = spacingValue(value, opts);
  if (tok === null) return null;
  if (tok.startsWith('[')) return `${prefix}-${tok}`;
  if (tok.startsWith('-')) return `-${prefix}-${tok.slice(1)}`;
  return `${prefix}-${tok}`;
}
const NAMED_COLOR_SCALE: Record<string, string> = {
  red: 'red-500', orange: 'orange-500', amber: 'amber-500', yellow: 'yellow-400', lime: 'lime-500', green: 'green-500',
  emerald: 'emerald-500', teal: 'teal-500', cyan: 'cyan-500', sky: 'sky-500', blue: 'blue-500', indigo: 'indigo-500',
  violet: 'violet-500', purple: 'purple-500', fuchsia: 'fuchsia-500', pink: 'pink-500', rose: 'rose-500', slate: 'slate-500',
  gray: 'gray-500', grey: 'gray-500', zinc: 'zinc-500', neutral: 'neutral-500', stone: 'stone-500',
};
function colorToken(value: string): string | null {
  const v = value.trim();
  const lv = v.toLowerCase();
  if (lv === 'transparent') return 'transparent';
  if (lv === 'currentcolor') return 'current';
  if (lv === 'inherit') return 'inherit';
  if (lv === 'white' || lv === 'black') return lv;
  if (/^#[0-9a-f]{3,8}$/i.test(v)) return arbitrary(lv);
  if (/^(rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|color)\(/i.test(v)) return arbitrary(v);
  if (/^var\(--[\w-]+\)$/.test(v)) return arbitrary(v);
  if (NAMED_COLOR_SCALE[lv]) return NAMED_COLOR_SCALE[lv];
  if (/^[a-z]+$/i.test(v)) return `[color:${lv}]`;
  return null;
}
function splitTopLevel(value: string, sep = ' '): string[] {
  const out: string[] = [];
  let cur = '', depth = 0, q: string | null = null;
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (q) { cur += c; if (c === '\\') { cur += value[++i] ?? ''; continue; } if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === '(' || c === '[') { depth++; cur += c; continue; }
    if (c === ')' || c === ']') { depth = Math.max(0, depth - 1); cur += c; continue; }
    if (c === sep && depth === 0) { if (cur.trim()) out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function splitCommaTopLevel(value: string): string[] {
  const out: string[] = [];
  let cur = '', depth = 0, q: string | null = null;
  for (const c of value) {
    if (q) { cur += c; if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === '(') depth++;
    if (c === ')') depth = Math.max(0, depth - 1);
    if (c === ',' && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function durationToken(value: string): string | null {
  const v = value.trim().toLowerCase();
  const m = /^(\d*\.?\d+)(ms|s)$/.exec(v);
  if (!m) return null;
  const ms = m[2] === 's' ? parseFloat(m[1]) * 1000 : parseFloat(m[1]);
  const std = [0, 75, 100, 150, 200, 300, 500, 700, 1000];
  if (std.includes(ms)) return String(ms);
  return arbitrary(ms + 'ms');
}
function widthToken(kind: 'w' | 'h' | 'min-w' | 'min-h' | 'max-w' | 'max-h' | 'basis', value: string): string | null {
  const v = value.trim().toLowerCase();
  if (v === 'auto') return kind === 'basis' || kind === 'w' || kind === 'h' ? `${kind}-auto` : null;
  if (v === '100%' || v === 'full') return `${kind}-full`;
  if (v === '100vw' && (kind === 'w' || kind === 'max-w')) return kind === 'max-w' ? null : `${kind}-screen`;
  if (v === '100vh' && (kind === 'h' || kind === 'min-h' || kind === 'max-h')) return `${kind}-screen`;
  if (v === '100dvh' && (kind === 'h' || kind === 'min-h' || kind === 'max-h')) return `${kind}-dvh`;
  if ((v === 'fit-content' || v === 'min-content' || v === 'max-content') && (kind === 'w' || kind === 'h')) return `${kind}-${v === 'fit-content' ? 'fit' : v === 'min-content' ? 'min' : 'max'}`;
  if (v === 'none' && kind.startsWith('max-')) return `${kind}-none`;
  if (v === '0' && kind.startsWith('min-')) return `${kind}-0`;
  const frac = FRACTIONS[v];
  if (frac && (kind === 'w' || kind === 'h' || kind === 'basis')) return `${kind}-${frac}`;
  const tok = spacingToken(v);
  if (tok && !tok.startsWith('-')) return `${kind}-${tok}`;
  if (/^(\d*\.?\d+)(px|rem|em|%|vh|vw|dvh|ch|pt)$/.test(v) || /^(calc|clamp|min|max|var)\(/.test(v)) return `${kind}-${arbitrary(v)}`;
  return null;
}

/* ---------------- declaration → classes ---------------- */

function fmtSpacing(prefix: string, tok: string): string {
  if (tok.startsWith('[')) return `${prefix}-${tok}`;
  if (tok.startsWith('-')) return `-${prefix}-${tok.slice(1)}`;
  return `${prefix}-${tok}`;
}
function edgeClasses(value: string, kind: 'm' | 'p'): string[] | null {
  const allowAuto = kind === 'm';
  const allowNeg = kind === 'm';
  const vals = splitTopLevel(value);
  if (!vals.length || vals.length > 4) return null;
  let t = '', r = '', b = '', l = '';
  if (vals.length === 1) t = r = b = l = vals[0];
  else if (vals.length === 2) { t = b = vals[0]; r = l = vals[1]; }
  else if (vals.length === 3) { t = vals[0]; r = l = vals[1]; b = vals[2]; }
  else { [t, r, b, l] = vals; }
  const tk = (v: string) => spacingValue(v, { allowAuto, allowNegative: allowNeg });
  const T = tk(t), R = tk(r), B = tk(b), L = tk(l);
  if (T === null || R === null || B === null || L === null) return null;
  if (T === R && R === B && B === L) return [fmtSpacing(kind, T)];
  if (T === B && R === L) return [fmtSpacing(`${kind}y`, T), fmtSpacing(`${kind}x`, R)];
  return [fmtSpacing(`${kind}t`, T), fmtSpacing(`${kind}r`, R), fmtSpacing(`${kind}b`, B), fmtSpacing(`${kind}l`, L)];
}

function parseBorderShorthand(value: string): { width: string | null; style: string | null; color: string | null } {
  const tokens = splitTopLevel(value);
  let width: string | null = null, style: string | null = null, color: string | null = null;
  for (const t of tokens) {
    const lt = t.toLowerCase();
    if (['solid', 'dashed', 'dotted', 'double', 'none', 'hidden', 'groove', 'ridge', 'inset', 'outset'].includes(lt)) { style = lt; continue; }
    if (/^(\d*\.?\d+)(px|rem|em)$/.test(lt) || ['thin', 'medium', 'thick'].includes(lt)) {
      const map: Record<string, string> = { thin: '1px', medium: '3px', thick: '5px' };
      width = map[lt] ?? lt; continue;
    }
    if (!color) color = t;
  }
  return { width, style, color };
}
function borderWidthClass(width: string, side = ''): string | null {
  const w = width.toLowerCase();
  if (w === '0' || w === '0px') return `border${side}-0`;
  if (w === '1px') return side ? `border${side}` : 'border';
  const px = /^(\d*\.?\d+)px$/.exec(w);
  if (px && [0, 2, 4, 8].includes(parseFloat(px[1]))) return `border${side}-${parseFloat(px[1])}`;
  if (/^(thin|medium|thick)$/.test(w)) return borderWidthClass(w === 'thin' ? '1px' : w === 'medium' ? '3px' : '5px', side);
  return `border${side}-${arbitrary(width)}`;
}

function declClasses(prop: string, value: string): string[] | null {
  const v = value.trim();
  const lv = v.toLowerCase();
  switch (prop) {
    case 'display': return DISPLAY[lv] ? [DISPLAY[lv]] : null;
    case 'position': return ['static', 'relative', 'absolute', 'fixed', 'sticky'].includes(lv) ? [lv] : null;
    case 'top': case 'right': case 'bottom': case 'left': {
      const c = spacingClass(prop, v, { allowAuto: true, allowNegative: true });
      if (c) return [c];
      if (lv === '50%') return [`${prop}-1/2`];
      if (lv === '100%') return [`${prop}-full`];
      return null;
    }
    case 'inset': {
      const parts = splitTopLevel(v);
      if (parts.length === 1) {
        if (lv === '50%') return ['inset-1/2'];
        if (lv === '100%') return ['inset-full'];
        const c = spacingClass('inset', v, { allowAuto: true, allowNegative: true });
        return c ? [c] : null;
      }
      if (parts.length === 2) {
        const y = spacingClass('inset-y', parts[0], { allowAuto: true, allowNegative: true });
        const x = spacingClass('inset-x', parts[1], { allowAuto: true, allowNegative: true });
        return y && x ? [y, x] : null;
      }
      return null;
    }
    case 'inset-inline': { const c = spacingClass('inset-x', v, { allowAuto: true, allowNegative: true }); return c ? [c] : null; }
    case 'inset-block': { const c = spacingClass('inset-y', v, { allowAuto: true, allowNegative: true }); return c ? [c] : null; }
    case 'z-index': {
      if (lv === 'auto') return ['z-auto'];
      if (/^-?\d+$/.test(lv)) return ['0', '10', '20', '30', '40', '50'].includes(lv) || lv.startsWith('-') && ['10', '20', '30', '40', '50'].includes(lv.slice(1))
        ? [lv.startsWith('-') ? `-z-${lv.slice(1)}` : `z-${lv}`] : [`z-${arbitrary(lv)}`];
      return null;
    }
    case 'float': return ['left', 'right', 'none'].includes(lv) ? [lv === 'none' ? 'float-none' : `float-${lv}`] : null;
    case 'clear': return ['left', 'right', 'both', 'none'].includes(lv) ? [`clear-${lv}`] : null;
    case 'box-sizing': return lv === 'border-box' ? ['box-border'] : lv === 'content-box' ? ['box-content'] : null;
    case 'visibility': return lv === 'hidden' ? ['invisible'] : lv === 'visible' ? ['visible'] : lv === 'collapse' ? ['collapse'] : null;
    case 'overflow': return ['auto', 'hidden', 'clip', 'visible', 'scroll'].includes(lv) ? [`overflow-${lv}`] : null;
    case 'overflow-x': return ['auto', 'hidden', 'clip', 'visible', 'scroll'].includes(lv) ? [`overflow-x-${lv}`] : null;
    case 'overflow-y': return ['auto', 'hidden', 'clip', 'visible', 'scroll'].includes(lv) ? [`overflow-y-${lv}`] : null;
    case 'object-fit': return ['contain', 'cover', 'fill', 'none', 'scale-down'].includes(lv) ? [`object-${lv}`] : null;
    case 'object-position': return lv === 'center' ? ['object-center'] : ['top', 'bottom', 'left', 'right', 'top left', 'top right', 'bottom left', 'bottom right'].includes(lv) ? [`object-${lv.replace(' ', '-')}`] : null;
    case 'aspect-ratio': {
      const m = /^(\d*\.?\d+)\s*\/\s*(\d*\.?\d+)$/.exec(v);
      if (m) {
        if (m[1] === '16' && m[2] === '9') return ['aspect-video'];
        if (m[1] === m[2]) return ['aspect-square'];
        return [`aspect-${arbitrary(`${m[1]}/${m[2]}`)}`];
      }
      return lv === 'auto' ? ['aspect-auto'] : [`aspect-${arbitrary(v)}`];
    }
    // ---------- flex / grid ----------
    case 'flex-direction': return ({ row: 'flex-row', 'row-reverse': 'flex-row-reverse', column: 'flex-col', 'column-reverse': 'flex-col-reverse' } as Record<string, string>)[lv] ? [({ row: 'flex-row', 'row-reverse': 'flex-row-reverse', column: 'flex-col', 'column-reverse': 'flex-col-reverse' } as Record<string, string>)[lv]] : null;
    case 'flex-wrap': return ({ wrap: 'flex-wrap', 'wrap-reverse': 'flex-wrap-reverse', nowrap: 'flex-nowrap' } as Record<string, string>)[lv] ? [({ wrap: 'flex-wrap', 'wrap-reverse': 'flex-wrap-reverse', nowrap: 'flex-nowrap' } as Record<string, string>)[lv]] : null;
    case 'flex': {
      const n = lv.replace(/\s+/g, ' ');
      if (n === '1' || n === '1 1 0%' || n === '1 1 0px' || n === '1 1 0') return ['flex-1'];
      if (n === '1 1 auto' || n === 'auto') return ['flex-auto'];
      if (n === '0 1 auto' || n === 'initial') return ['flex-initial'];
      if (n === 'none' || n === '0 0 auto') return ['flex-none'];
      return [`flex-${arbitrary(v)}`];
    }
    case 'flex-grow': return lv === '1' ? ['grow'] : lv === '0' ? ['grow-0'] : /^\d+$/.test(lv) ? [`grow-${arbitrary(lv)}`] : null;
    case 'flex-shrink': return lv === '1' ? ['shrink'] : lv === '0' ? ['shrink-0'] : /^\d+$/.test(lv) ? [`shrink-${arbitrary(lv)}`] : null;
    case 'flex-basis': return widthToken('basis', v) ? [widthToken('basis', v)!] : null;
    case 'order': {
      if (lv === '0') return ['order-none'];
      if (lv === '-9999') return ['order-first'];
      if (lv === '9999') return ['order-last'];
      if (/^-?\d+$/.test(lv)) {
        const n = Math.abs(Number(lv));
        if (n >= 1 && n <= 12) return [lv.startsWith('-') ? `-order-${n}` : `order-${n}`];
        return [`order-${arbitrary(lv)}`];
      }
      return null;
    }
    case 'justify-content': return ({
      'flex-start': 'justify-start', start: 'justify-start', 'flex-end': 'justify-end', end: 'justify-end', center: 'justify-center',
      'space-between': 'justify-between', 'space-around': 'justify-around', 'space-evenly': 'justify-evenly', stretch: 'justify-stretch', normal: 'justify-normal',
    } as Record<string, string>)[lv] ? [({ 'flex-start': 'justify-start', start: 'justify-start', 'flex-end': 'justify-end', end: 'justify-end', center: 'justify-center', 'space-between': 'justify-between', 'space-around': 'justify-around', 'space-evenly': 'justify-evenly', stretch: 'justify-stretch', normal: 'justify-normal' } as Record<string, string>)[lv]] : null;
    case 'justify-items': return ['start', 'end', 'center', 'stretch', 'normal'].includes(lv) ? [`justify-items-${lv}`] : null;
    case 'justify-self': return ['auto', 'start', 'end', 'center', 'stretch'].includes(lv) ? [`justify-self-${lv}`] : null;
    case 'align-items': return ({
      'flex-start': 'items-start', start: 'items-start', 'flex-end': 'items-end', end: 'items-end', center: 'items-center', baseline: 'items-baseline', stretch: 'items-stretch', normal: 'items-normal',
    } as Record<string, string>)[lv] ? [({ 'flex-start': 'items-start', start: 'items-start', 'flex-end': 'items-end', end: 'items-end', center: 'items-center', baseline: 'items-baseline', stretch: 'items-stretch', normal: 'items-normal' } as Record<string, string>)[lv]] : null;
    case 'align-self': return ['auto', 'start', 'end', 'center', 'stretch', 'baseline'].includes(lv) ? [`self-${lv}`] : null;
    case 'align-content': return ({
      'flex-start': 'content-start', start: 'content-start', 'flex-end': 'content-end', end: 'content-end', center: 'content-center', 'space-between': 'content-between', 'space-around': 'content-around', 'space-evenly': 'content-evenly', stretch: 'content-stretch', baseline: 'content-baseline', normal: 'content-normal',
    } as Record<string, string>)[lv] ? [({ 'flex-start': 'content-start', start: 'content-start', 'flex-end': 'content-end', end: 'content-end', center: 'content-center', 'space-between': 'content-between', 'space-around': 'content-around', 'space-evenly': 'content-evenly', stretch: 'content-stretch', baseline: 'content-baseline', normal: 'content-normal' } as Record<string, string>)[lv]] : null;
    case 'place-items': return ['start', 'end', 'center', 'stretch', 'baseline'].includes(lv) ? [`place-items-${lv}`] : null;
    case 'place-content': {
      const map: Record<string, string> = { start: 'start', end: 'end', center: 'center', 'space-between': 'between', 'space-around': 'around', 'space-evenly': 'evenly', stretch: 'stretch', baseline: 'baseline' };
      return map[lv] ? [`place-content-${map[lv]}`] : null;
    }
    case 'place-self': return ['auto', 'start', 'end', 'center', 'stretch'].includes(lv) ? [`place-self-${lv}`] : null;
    case 'gap': {
      const parts = splitTopLevel(v);
      if (parts.length === 1) { const c = spacingClass('gap', parts[0]); return c ? [c] : null; }
      if (parts.length === 2) {
        const y = spacingClass('gap-y', parts[0]); const x = spacingClass('gap-x', parts[1]);
        return y && x ? [y, x] : null;
      }
      return null;
    }
    case 'row-gap': case 'grid-row-gap': { const c = spacingClass('gap-y', v); return c ? [c] : null; }
    case 'column-gap': case 'grid-column-gap': { const c = spacingClass('gap-x', v); return c ? [c] : null; }
    case 'grid-template-columns': return gridTemplate('grid-cols', v);
    case 'grid-template-rows': return gridTemplate('grid-rows', v);
    case 'grid-auto-flow': return ({ row: 'grid-flow-row', column: 'grid-flow-col', col: 'grid-flow-col', dense: 'grid-flow-dense', 'row dense': 'grid-flow-row-dense', 'column dense': 'grid-flow-col-dense', 'col dense': 'grid-flow-col-dense' } as Record<string, string>)[lv] ? [({ row: 'grid-flow-row', column: 'grid-flow-col', col: 'grid-flow-col', dense: 'grid-flow-dense', 'row dense': 'grid-flow-row-dense', 'column dense': 'grid-flow-col-dense', 'col dense': 'grid-flow-col-dense' } as Record<string, string>)[lv]] : null;
    case 'grid-column': return gridLine('col', v);
    case 'grid-row': return gridLine('row', v);
    case 'grid-column-start': return gridStart('col', v, 'start');
    case 'grid-column-end': return gridStart('col', v, 'end');
    case 'grid-row-start': return gridStart('row', v, 'start');
    case 'grid-row-end': return gridStart('row', v, 'end');
    // ---------- spacing ----------
    case 'margin': return edgeClasses(v, 'm');
    case 'padding': return edgeClasses(v, 'p');
    case 'margin-top': case 'margin-block-start': { const c = spacingClass('mt', v, { allowAuto: true, allowNegative: true }); return c ? [c] : null; }
    case 'margin-right': case 'margin-inline-end': { const c = spacingClass('mr', v, { allowAuto: true, allowNegative: true }); return c ? [c] : null; }
    case 'margin-bottom': case 'margin-block-end': { const c = spacingClass('mb', v, { allowAuto: true, allowNegative: true }); return c ? [c] : null; }
    case 'margin-left': case 'margin-inline-start': { const c = spacingClass('ml', v, { allowAuto: true, allowNegative: true }); return c ? [c] : null; }
    case 'margin-inline': { const c = spacingClass('mx', v, { allowAuto: true, allowNegative: true }); return c ? [c] : null; }
    case 'margin-block': { const c = spacingClass('my', v, { allowAuto: true, allowNegative: true }); return c ? [c] : null; }
    case 'padding-top': case 'padding-block-start': { const c = spacingClass('pt', v); return c ? [c] : null; }
    case 'padding-right': case 'padding-inline-end': { const c = spacingClass('pr', v); return c ? [c] : null; }
    case 'padding-bottom': case 'padding-block-end': { const c = spacingClass('pb', v); return c ? [c] : null; }
    case 'padding-left': case 'padding-inline-start': { const c = spacingClass('pl', v); return c ? [c] : null; }
    case 'padding-inline': { const c = spacingClass('px', v); return c ? [c] : null; }
    case 'padding-block': { const c = spacingClass('py', v); return c ? [c] : null; }
    // ---------- sizing ----------
    case 'width': case 'inline-size': { const t = widthToken('w', v); return t ? [t] : null; }
    case 'height': case 'block-size': { const t = widthToken('h', v); return t ? [t] : null; }
    case 'min-width': { const t = widthToken('min-w', v); return t ? [t] : null; }
    case 'min-height': { const t = widthToken('min-h', v); return t ? [t] : null; }
    case 'max-width': { const t = widthToken('max-w', v); return t ? [t] : null; }
    case 'max-height': { const t = widthToken('max-h', v); return t ? [t] : null; }
    // ---------- typography ----------
    case 'color': { const c = colorToken(v); return c ? [`text-${c}`] : null; }
    case 'font-size': {
      const key = lv.replace(/\s+/g, '');
      if (FONT_SIZES[key]) return [FONT_SIZES[key]];
      if (/^(\d*\.?\d+)(px|rem|em|%)$/.test(v)) return [`text-${arbitrary(v)}`];
      if (/^(clamp|calc|var)\(/.test(v)) return [`text-${arbitrary(v)}`];
      return null;
    }
    case 'font-weight': return FONT_WEIGHTS[lv] ? [FONT_WEIGHTS[lv]] : /^\d{3}$/.test(lv) ? [`font-${arbitrary(lv)}`] : null;
    case 'font-style': return lv === 'italic' || lv === 'oblique' ? ['italic'] : lv === 'normal' ? ['not-italic'] : null;
    case 'font-family': {
      if (/mono|courier|consolas|menlo|monaco|fira code|source code/i.test(lv)) return ['font-mono'];
      if (/serif/i.test(lv) && !/sans-serif/.test(lv)) return ['font-serif'];
      if (/sans|inter|roboto|arial|helvetica|system-ui|segoe|open sans|lato|poppins|noto sans/i.test(lv)) return ['font-sans'];
      return null;
    }
    case 'line-height': {
      if (lv === 'normal') return ['leading-normal'];
      if (lv === '1') return ['leading-none'];
      if (lv === '1.25') return ['leading-tight'];
      if (lv === '1.375') return ['leading-snug'];
      if (lv === '1.5') return ['leading-normal'];
      if (lv === '1.625') return ['leading-relaxed'];
      if (lv === '2') return ['leading-loose'];
      if (/^\d*\.?\d+$/.test(lv)) return [`leading-${arbitrary(lv)}`];
      if (/^(\d*\.?\d+)(px|rem|em)$/.test(v)) return [`leading-${arbitrary(v)}`];
      return null;
    }
    case 'letter-spacing': {
      if (lv === 'normal' || lv === '0') return ['tracking-normal'];
      const m = /^(-?\d*\.?\d+)(em|rem|px)$/.exec(lv);
      if (m) {
        if (m[2] === 'em') {
          const n = parseFloat(m[1]);
          if (n === -0.05) return ['tracking-tighter'];
          if (n === -0.025) return ['tracking-tight'];
          if (n === 0.025) return ['tracking-wide'];
          if (n === 0.05) return ['tracking-wider'];
          if (n === 0.1) return ['tracking-widest'];
        }
        return [`tracking-${arbitrary(v)}`];
      }
      return null;
    }
    case 'text-align': return ['left', 'center', 'right', 'justify', 'start', 'end'].includes(lv) ? [`text-${lv}`] : null;
    case 'text-decoration': case 'text-decoration-line': case 'text-decoration-style': {
      if (lv === 'underline') return ['underline'];
      if (lv === 'overline') return ['overline'];
      if (lv === 'line-through') return ['line-through'];
      if (lv === 'none') return ['no-underline'];
      return null;
    }
    case 'text-transform': return ({ uppercase: 'uppercase', lowercase: 'lowercase', capitalize: 'capitalize', none: 'normal-case' } as Record<string, string>)[lv] ? [({ uppercase: 'uppercase', lowercase: 'lowercase', capitalize: 'capitalize', none: 'normal-case' } as Record<string, string>)[lv]] : null;
    case 'text-overflow': return lv === 'ellipsis' ? ['text-ellipsis'] : lv === 'clip' ? ['text-clip'] : null;
    case 'white-space': return ({ normal: 'whitespace-normal', nowrap: 'whitespace-nowrap', pre: 'whitespace-pre', 'pre-wrap': 'whitespace-pre-wrap', 'pre-line': 'whitespace-pre-line', 'break-spaces': 'whitespace-break-spaces' } as Record<string, string>)[lv] ? [({ normal: 'whitespace-normal', nowrap: 'whitespace-nowrap', pre: 'whitespace-pre', 'pre-wrap': 'whitespace-pre-wrap', 'pre-line': 'whitespace-pre-line', 'break-spaces': 'whitespace-break-spaces' } as Record<string, string>)[lv]] : null;
    case 'word-break': case 'overflow-wrap': case 'word-wrap': {
      if (lv === 'break-all') return ['break-all'];
      if (lv === 'keep-all') return ['break-keep'];
      if (lv === 'break-word' || lv === 'anywhere') return ['break-words'];
      if (lv === 'normal') return ['break-normal'];
      return null;
    }
    case 'vertical-align': return lv === 'middle' ? ['align-middle'] : lv === 'top' ? ['align-top'] : lv === 'bottom' ? ['align-bottom'] : lv === 'baseline' ? ['align-baseline'] : lv === 'text-top' ? ['align-text-top'] : lv === 'text-bottom' ? ['align-text-bottom'] : null;
    case 'list-style': case 'list-style-type': {
      const parts = splitTopLevel(v);
      const out: string[] = [];
      for (const p of parts) {
        const lp = p.toLowerCase();
        if (lp === 'none') out.push('list-none');
        else if (lp === 'disc') out.push('list-disc');
        else if (lp === 'decimal') out.push('list-decimal');
        else if (lp === 'inside') out.push('list-inside');
        else if (lp === 'outside') out.push('list-outside');
        else return null;
      }
      return out.length ? out : null;
    }
    case 'text-indent': { const c = spacingClass('indent', v); return c ? [c] : null; }
    // ---------- backgrounds ----------
    case 'background-color': { const c = colorToken(v); return c ? [`bg-${c}`] : null; }
    case 'background-image': return lv === 'none' ? ['bg-none'] : /gradient|url\(/.test(lv) ? [`bg-${arbitrary(v)}`] : null;
    case 'background': {
      if (/gradient|url\(/.test(lv)) return [`bg-${arbitrary(v)}`];
      const c = colorToken(v);
      return c ? [`bg-${c}`] : null;
    }
    case 'background-size': return lv === 'cover' ? ['bg-cover'] : lv === 'contain' ? ['bg-contain'] : lv === 'auto' ? ['bg-auto'] : null;
    case 'background-position': {
      const map: Record<string, string> = {
        center: 'center', top: 'top', bottom: 'bottom', left: 'left', right: 'right',
        'top left': 'left-top', 'left top': 'left-top', 'top right': 'right-top', 'right top': 'right-top',
        'bottom left': 'left-bottom', 'left bottom': 'left-bottom', 'bottom right': 'right-bottom', 'right bottom': 'right-bottom',
        'left center': 'left', 'center left': 'left', 'right center': 'right', 'center right': 'right',
        'top center': 'top', 'center top': 'top', 'bottom center': 'bottom', 'center bottom': 'bottom',
      };
      const mapped = map[lv.replace(/\s+/g, ' ')];
      return mapped ? [`bg-${mapped}`] : [`bg-${arbitrary(v)}`];
    }
    case 'background-repeat': return lv === 'no-repeat' ? ['bg-no-repeat'] : ['repeat', 'repeat-x', 'repeat-y', 'round', 'space'].includes(lv) ? [`bg-${lv}`] : null;
    case 'background-attachment': return ['fixed', 'local', 'scroll'].includes(lv) ? [`bg-${lv}`] : null;
    // ---------- borders ----------
    case 'border': {
      if (lv === 'none' || lv === '0' || lv === '0px') return ['border-0'];
      const { width, style, color } = parseBorderShorthand(v);
      const out: string[] = [];
      if (width) out.push(borderWidthClass(width) || `border-${arbitrary(width)}`);
      if (style) out.push(`border-${style}`);
      if (color) { const c = colorToken(color); if (!c) return null; out.push(`border-${c}`); }
      return out.length ? out : null;
    }
    case 'border-width': return [borderWidthClass(v)].filter(Boolean) as string[];
    case 'border-top': case 'border-right': case 'border-bottom': case 'border-left': {
      const side = prop.split('-')[1][0];
      if (lv === 'none' || lv === '0' || lv === '0px') return [`border-${side}-0`];
      const { width, style, color } = parseBorderShorthand(v);
      const out: string[] = [];
      if (width) out.push(borderWidthClass(width, side) || `border-${side}-${arbitrary(width)}`);
      if (style) out.push(`border-${style}`);
      if (color) { const c = colorToken(color); if (!c) return null; out.push(`border-${side}-${c}`); }
      return out.length ? out : null;
    }
    case 'border-top-width': case 'border-right-width': case 'border-bottom-width': case 'border-left-width': {
      const side = prop.split('-')[1][0];
      return [borderWidthClass(v, side) || `border-${side}-${arbitrary(v)}`];
    }
    case 'border-style': return ['solid', 'dashed', 'dotted', 'double', 'none', 'hidden'].includes(lv) ? [`border-${lv === 'none' ? 'none' : lv}`] : null;
    case 'border-color': { const c = colorToken(v); return c ? [`border-${c}`] : null; }
    case 'border-top-color': case 'border-right-color': case 'border-bottom-color': case 'border-left-color': {
      const side = prop.split('-')[1][0]; const c = colorToken(v); return c ? [`border-${side}-${c}`] : null;
    }
    case 'border-radius': {
      const vals = splitTopLevel(v);
      if (vals.length === 1) {
        const key = lv.replace(/\s+/g, '');
        if (RADII[key]) return [RADII[key]];
        return [`rounded-${arbitrary(v)}`];
      }
      return [`rounded-${arbitrary(v)}`];
    }
    case 'border-top-left-radius': case 'border-top-right-radius': case 'border-bottom-right-radius': case 'border-bottom-left-radius': {
      const base = RADIUS_SIDES[prop];
      const mapped = RADII[lv.replace(/\s+/g, '')];
      const suffix = mapped === 'rounded' ? '' : mapped && mapped.startsWith('rounded-') ? '-' + mapped.slice('rounded-'.length) : '-' + arbitrary(v);
      return [`${base}${suffix}`];
    }
    case 'box-shadow': return lv === 'none' ? ['shadow-none'] : [`shadow-${arbitrary(v)}`];
    case 'opacity': {
      if (/^0?\.\d+$/.test(lv)) { const pct = Math.round(parseFloat(lv) * 100); return pct >= 0 && pct <= 100 ? [`opacity-${pct}`] : [`opacity-${arbitrary(v)}`]; }
      if (/^\d+%$/.test(lv)) { const n = parseInt(lv, 10); return n >= 0 && n <= 100 ? [`opacity-${n}`] : null; }
      return null;
    }
    case 'outline': {
      if (lv === 'none' || lv === '0' || lv === '0px') return ['outline-none'];
      const { width, style, color } = parseBorderShorthand(v);
      const out: string[] = [];
      if (width) { const w = width.toLowerCase(); out.push(w === '1px' ? 'outline' : [0, 2, 4, 8].includes(parseFloat(w)) ? `outline-${parseFloat(w)}` : `outline-${arbitrary(width)}`); }
      if (style) out.push(style === 'solid' ? 'outline' : `outline-${style}`);
      if (color) { const c = colorToken(color); if (c) out.push(`outline-${c}`); }
      return [...new Set(out)].length ? [...new Set(out)] : null;
    }
    case 'outline-style': return lv === 'none' ? ['outline-none'] : lv === 'solid' ? ['outline'] : ['dashed', 'dotted', 'double'].includes(lv) ? [`outline-${lv}`] : null;
    case 'outline-width': return lv === '0' || lv === '0px' ? ['outline-0'] : /^(\d+)(px)$/.test(lv) && [1, 2, 4, 8].includes(parseFloat(lv)) ? [`outline-${parseFloat(lv)}`] : null;
    case 'outline-color': { const c = colorToken(v); return c ? [`outline-${c}`] : null; }
    case 'outline-offset': { const c = spacingClass('outline-offset', v, { allowNegative: true }); return c ? [c] : null; }
    // ---------- effects / interactivity ----------
    case 'cursor': return ['auto', 'default', 'pointer', 'wait', 'text', 'move', 'help', 'not-allowed', 'none', 'grab', 'grabbing', 'zoom-in', 'zoom-out', 'progress', 'crosshair', 'copy', 'cell', 'vertical-text', 'alias', 'context-menu', 'no-drop', 'all-scroll', 'col-resize', 'row-resize', 'ew-resize', 'ns-resize', 'nwse-resize', 'nesw-resize'].includes(lv) ? [`cursor-${lv}`] : null;
    case 'user-select': case '-webkit-user-select': return ['none', 'text', 'all', 'auto'].includes(lv) ? [`select-${lv}`] : null;
    case 'pointer-events': return lv === 'none' ? ['pointer-events-none'] : lv === 'auto' ? ['pointer-events-auto'] : null;
    case 'resize': return lv === 'none' ? ['resize-none'] : lv === 'both' ? ['resize'] : ['vertical', 'horizontal', 'block', 'inline'].includes(lv) ? [`resize-${lv === 'block' ? 'y' : lv === 'inline' ? 'x' : lv}`] : null;
    case 'appearance': case '-webkit-appearance': return lv === 'none' ? ['appearance-none'] : lv === 'auto' ? ['appearance-auto'] : null;
    case 'scroll-behavior': return lv === 'smooth' ? ['scroll-smooth'] : lv === 'auto' ? ['scroll-auto'] : null;
    case 'scroll-snap-type': return lv.startsWith('x') ? ['snap-x'] : lv.startsWith('y') ? ['snap-y'] : lv === 'none' ? ['snap-none'] : lv.includes('mandatory') ? ['snap-mandatory'] : lv.includes('proximity') ? ['snap-proximity'] : null;
    case 'content': {
      if (lv === 'none' || lv === 'normal') return ['content-none'];
      const m = /^(['"])([\s\S]*)\1$/.exec(v);
      if (m) return [`content-['${m[2].replace(/\\/g, '\\\\').replace(/'/g, "\\'")}']`];
      return null;
    }
    case 'transition': return transitionClasses(v);
    case 'transition-property': return transitionPropertyClass(v);
    case 'transition-duration': { const d = durationToken(v); return d ? [`duration-${d}`] : null; }
    case 'transition-delay': { const d = durationToken(v); return d ? [`delay-${d}`] : null; }
    case 'transition-timing-function': return timingClass(v);
    case 'transform': return transformClasses(v);
    case 'translate': {
      const parts = splitTopLevel(v);
      const out: string[] = [];
      for (let i = 0; i < Math.min(parts.length, 2); i++) {
        const axis = i === 0 ? 'translate-x' : 'translate-y';
        const p = parts[i];
        if (p === '0') { out.push(`${axis}-0`); continue; }
        if (/%$/.test(p)) {
          const pct = parseFloat(p);
          if (pct === 50) out.push(p.startsWith('-') ? `-${axis}-1/2` : `${axis}-1/2`);
          else if (pct === 100) out.push(p.startsWith('-') ? `-${axis}-full` : `${axis}-full`);
          else out.push(`${axis}-${arbitrary(p)}`);
          continue;
        }
        const c = spacingClass(axis, p, { allowNegative: true });
        if (c) out.push(c); else out.push(`${axis}-${arbitrary(p)}`);
      }
      return out.length ? out : null;
    }
    case 'rotate': {
      const m = /^(-?\d*\.?\d+)deg$/.exec(lv);
      if (m) {
        const n = parseFloat(m[1]);
        if (n === 0) return ['rotate-0'];
        if ([1, 2, 3, 6, 12, 45, 90, 180].includes(Math.abs(n))) return [n < 0 ? `-rotate-${Math.abs(n)}` : `rotate-${n}`];
        return [`rotate-${arbitrary(v)}`];
      }
      return [`rotate-${arbitrary(v)}`];
    }
    case 'scale': {
      return splitTopLevel(v).map((p) => {
        const n = parseFloat(p);
        if (Number.isFinite(n)) return `scale-${Math.round(n * 100)}`;
        return `scale-${arbitrary(p)}`;
      });
    }
    default:
      return null;
  }
}

function gridTemplate(prefix: 'grid-cols' | 'grid-rows', value: string): string[] | null {
  const lv = value.trim().toLowerCase();
  if (lv === 'none') return [`${prefix}-none`];
  const rep = /^repeat\(\s*(\d+)\s*,\s*(?:minmax\(\s*0(?:px|rem)?\s*,\s*1fr\s*\)|1fr)\s*\)$/.exec(lv);
  if (rep) {
    const n = parseInt(rep[1], 10);
    return n >= 1 && n <= 12 ? [`${prefix}-${n}`] : [`${prefix}-${arbitrary(value)}`];
  }
  const equalFr = /^((?:minmax\(\s*0(?:px|rem)?\s*,\s*1fr\s*\)|1fr)(?:\s+(?:minmax\(\s*0(?:px|rem)?\s*,\s*1fr\s*\)|1fr)){1,11})$/.exec(lv);
  if (equalFr) {
    const n = lv.includes('minmax') ? (lv.match(/minmax/g) || []).length : lv.split(/\s+/).length;
    if (n >= 1 && n <= 12) return [`${prefix}-${n}`];
  }
  return [`${prefix}-${arbitrary(value)}`];
}

function gridLine(axis: 'col' | 'row', value: string): string[] | null {
  const v = value.trim().toLowerCase();
  if (v === 'auto') return [`${axis}-auto`];
  const m = /^span\s+(\d+)(?:\s*\/\s*span\s+\d+)?$/.exec(v);
  if (m) {
    const n = Number(m[1]);
    if (n === 1) return [`${axis}-span-1`];
    return n >= 1 && n <= 12 ? [`${axis}-span-${n}`] : [`${axis}-${arbitrary(value)}`];
  }
  if (v === '1 / -1') return [`${axis}-span-full`];
  const spanFull = /^span\s+1\s*\/\s*-1$/.exec(v);
  if (spanFull) return [`${axis}-span-full`];
  const parts = v.split('/').map((s) => s.trim()).filter(Boolean);
  if (parts.length === 1 && /^\d+$/.test(parts[0])) return [`${axis}-start-${parts[0]}`];
  if (parts.length === 2) {
    const out: string[] = [];
    if (/^\d+$/.test(parts[0])) out.push(`${axis}-start-${parts[0]}`);
    if (/^-?\d+$/.test(parts[1])) out.push(`${axis}-end-${parts[1]}`);
    if (out.length === 2) return out;
  }
  return [`${axis}-${arbitrary(value)}`];
}
function gridStart(axis: 'col' | 'row', value: string, kind: 'start' | 'end'): string[] | null {
  const v = value.trim().toLowerCase();
  if (v === 'auto') return [`${axis}-auto`];
  if (/^-?\d+$/.test(v)) return [`${axis}-${kind}-${v}`];
  return [`${axis}-${kind}-${arbitrary(value)}`];
}

function transitionPropertyClass(value: string): string[] | null {
  const lv = value.trim().toLowerCase();
  if (lv === 'none') return ['transition-none'];
  if (lv === 'all') return ['transition-all'];
  if (lv === 'opacity') return ['transition-opacity'];
  if (lv === 'box-shadow' || lv === 'shadow') return ['transition-shadow'];
  if (lv === 'transform' || lv === 'translate' || lv === 'scale' || lv === 'rotate') return ['transition-transform'];
  if (lv.split(',').every((p) => ['color', 'background-color', 'border-color', 'text-decoration-color', 'fill', 'stroke', 'outline-color', 'box-shadow'].includes(p.trim()) || ['color', 'background-color', 'border-color', 'text-decoration-color'].includes(p.trim()))) {
    const parts = lv.split(',').map((p) => p.trim());
    if (parts.every((p) => ['color', 'background-color', 'border-color', 'text-decoration-color', 'fill', 'stroke'].includes(p))) return ['transition-colors'];
  }
  return [`transition-${arbitrary(value)}`];
}
function timingClass(value: string): string[] | null {
  const lv = value.trim().toLowerCase();
  if (lv === 'linear') return ['ease-linear'];
  if (lv === 'ease-in') return ['ease-in'];
  if (lv === 'ease-out') return ['ease-out'];
  if (lv === 'ease-in-out') return ['ease-in-out'];
  if (lv === 'ease') return [`ease-${arbitrary(value)}`];
  if (/^cubic-bezier\(/.test(lv)) return [`ease-${arbitrary(value)}`];
  if (/^steps\(/.test(lv)) return [`ease-${arbitrary(value)}`];
  return null;
}
function transitionClasses(value: string): string[] | null {
  const parts = splitTopLevel(value);
  const out: string[] = [];
  let hasProperty = false;
  for (const p of parts) {
    const lp = p.toLowerCase();
    if (/^\d*\.?\d+(ms|s)$/.test(lp)) { const d = durationToken(lp); if (!d) return null; out.push(out.some((c) => c.startsWith('delay-')) ? `delay-${d}` : `duration-${d}`); continue; }
    if (/^(linear|ease|ease-in|ease-out|ease-in-out|cubic-bezier\(|steps\()/.test(lp)) { const t = timingClass(p); if (!t) return null; out.push(...t); continue; }
    if (['none', 'all', 'opacity', 'box-shadow', 'transform', 'color', 'background-color', 'border-color', 'transform'].includes(lp) || lp.includes('opacity') || lp.includes('transform')) { const t = transitionPropertyClass(p); if (!t) return null; out.push(...t); hasProperty = true; continue; }
    return null;
  }
  if (!hasProperty) out.unshift('transition');
  return out.length ? out : null;
}
function transformClasses(value: string): string[] | null {
  const fns = [...value.matchAll(/([a-zA-Z]+)\(([^)]*)\)/g)];
  if (!fns.length) return value.trim() === 'none' ? ['transform-none'] : null;
  const out: string[] = [];
  for (const [, nameRaw, argsRaw] of fns) {
    const name = nameRaw.toLowerCase();
    const args = splitCommaTopLevel(argsRaw.trim());
    if (name === 'translatex' || name === 'translatey' || name === 'translate') {
      let x = args[0] ?? '0', y = args[1] ?? '0';
      if (name === 'translatex') y = '0';
      if (name === 'translatey') { x = '0'; y = args[0] ?? '0'; }
      for (const [axis, val] of [['translate-x', x], ['translate-y', y]] as Array<[string, string]>) {
        const v = val.trim();
        if (v === '0' || v === '0px') continue;
        if (/%$/.test(v)) {
          const pct = parseFloat(v);
          if (pct === 50) { out.push(v.startsWith('-') ? `-${axis}-1/2` : `${axis}-1/2`); continue; }
          if (pct === 100) { out.push(v.startsWith('-') ? `-${axis}-full` : `${axis}-full`); continue; }
          out.push(`${axis}-${arbitrary(v)}`); continue;
        }
        const c = spacingClass(axis, v, { allowNegative: true });
        out.push(c ?? `${axis}-${arbitrary(v)}`);
      }
      continue;
    }
    if (name === 'scale' || name === 'scalex' || name === 'scaley') {
      if (name === 'scale') {
        const sx = parseFloat(args[0] ?? '1');
        const sy = args[1] !== undefined ? parseFloat(args[1]) : sx;
        if (sx === sy) out.push(`scale-${Math.round(sx * 100)}`);
        else { out.push(`scale-x-${Math.round(sx * 100)}`, `scale-y-${Math.round(sy * 100)}`); }
        continue;
      }
      const n = parseFloat(args[0] ?? '1');
      const axis = name === 'scalex' ? 'scale-x' : 'scale-y';
      out.push(`${axis}-${Math.round(n * 100)}`);
      continue;
    }
    if (name === 'rotate') {
      const v = (args[0] ?? '0').trim();
      const m = /^(-?\d*\.?\d+)deg$/.exec(v);
      if (m) {
        const n = parseFloat(m[1]);
        if (n === 0) { out.push('rotate-0'); continue; }
        if ([1, 2, 3, 6, 12, 45, 90, 180].includes(Math.abs(n))) { out.push(n < 0 ? `-rotate-${Math.abs(n)}` : `rotate-${n}`); continue; }
      }
      out.push(`rotate-${arbitrary(v)}`);
      continue;
    }
    if (name === 'skewx' || name === 'skewy') {
      const v = (args[0] ?? '0').trim();
      const m = /^(-?\d*\.?\d+)deg$/.exec(v);
      const axis = name === 'skewx' ? 'skew-x' : 'skew-y';
      if (m && [0, 1, 2, 3, 6, 12].includes(Math.abs(parseFloat(m[1])))) {
        const n = parseFloat(m[1]);
        out.push(n === 0 ? `${axis}-0` : n < 0 ? `-${axis}-${Math.abs(n)}` : `${axis}-${n}`);
        continue;
      }
      out.push(`${axis}-${arbitrary(v)}`);
      continue;
    }
    return null;
  }
  return out.length ? out : null;
}

/* ---------------- selector + media variants ---------------- */

function parseVariants(selector: string): { base: string; pseudo: string[]; unsupported: boolean } | null {
  let s = selector.trim();
  if (!s || s.includes('&')) return null;
  const pseudo: string[] = [];
  // Peel trailing pseudo-classes / pseudo-elements, right to left.
  for (let guard = 0; guard < 6; guard++) {
    const m = /(:{1,2}[a-zA-Z-]+(?:\([^)]*\))?)\s*$/.exec(s);
    if (!m) break;
    const token = m[1].toLowerCase().replace(/\s+/g, '');
    const mapped = PSEUDO_MAP.find(([re]) => re.test(token));
    if (!mapped) return { base: s, pseudo, unsupported: true };
    pseudo.unshift(mapped[1]);
    s = s.slice(0, s.length - m[1].length).trim();
  }
  // Only a single simple selector is safe: no combinators, no lists, no attribute selectors.
  if (!s || /[\s>+~]/.test(s) || s.includes('[') || s.includes(':')) return { base: s || selector, pseudo, unsupported: true };
  return { base: s, pseudo, unsupported: false };
}

function mediaVariants(mediaList: string[], warnings: string[]): string[] {
  const out: string[] = [];
  for (const raw of mediaList) {
    const q = raw.replace(/^@media\s*/i, '').trim().toLowerCase();
    if (q.includes(',')) { warnings.push('A comma-separated @media query list is not converted to variants — its rules were kept as-is.'); return []; }
    const min = /\(\s*min-width\s*:\s*(\d*\.?\d+)px\s*\)/.exec(q);
    const max = /\(\s*max-width\s*:\s*(\d*\.?\d+)px\s*\)/.exec(q);
    if (min && !max) {
      const w = parseFloat(min[1]);
      const map: Record<number, string> = { 640: 'sm', 768: 'md', 1024: 'lg', 1280: 'xl', 1536: '2xl' };
      out.push(map[w] ?? `min-[${w}px]`);
    } else if (max && !min) {
      const w = parseFloat(max[1]);
      if (w === 639) out.push('max-sm'); else if (w === 767) out.push('max-md'); else if (w === 1023) out.push('max-lg'); else if (w === 1279) out.push('max-xl'); else if (w === 1535) out.push('max-2xl');
      else out.push(`max-[${w}px]`);
    } else if (/prefers-color-scheme\s*:\s*dark/.test(q)) out.push('dark');
    else if (/prefers-color-scheme\s*:\s*light/.test(q)) out.push('light');
    else if (/prefers-reduced-motion\s*:\s*reduce/.test(q)) out.push('motion-reduce');
    else if (/prefers-reduced-motion\s*:\s*no-preference/.test(q)) out.push('motion-safe');
    else if (q === 'print') out.push('print');
    else if (/hover\s*:\s*hover/.test(q)) out.push('hover-hover');
    else if (/pointer\s*:\s*coarse/.test(q)) out.push('pointer-coarse');
    else if (/pointer\s*:\s*fine/.test(q)) out.push('pointer-fine');
    else if (/orientation\s*:\s*portrait/.test(q)) out.push('portrait');
    else if (/orientation\s*:\s*landscape/.test(q)) out.push('landscape');
    else { warnings.push(`@media query “${raw}” has no built-in Tailwind variant — its rules were kept as-is.`); return []; }
  }
  return out;
}

function formatClass(cls: string, important: boolean, opts: CssToTailwindOptions): string {
  if (!important) return cls;
  return opts.important === 'suffix' ? `${cls}!` : `!${cls}`;
}

export function cssToTailwind(input: string, options: CssToTailwindOptions = {}): CssToTailwindResult {
  const src = String(input ?? '');
  if (!src.trim()) return { ok: false, error: 'Paste some CSS first — for example .btn { display: flex; padding: 12px 16px; border-radius: 8px; }', rules: [], output: '', classCount: 0, unmatchedCount: 0, warnings: [] };
  if (!/[{}]/.test(src)) return { ok: false, error: 'This does not look like CSS rules. Wrap declarations in a selector block: .card { padding: 16px; }.', rules: [], output: '', classCount: 0, unmatchedCount: 0, warnings: [] };
  const warnings: string[] = [];
  const parsed = parseRules(src, warnings);
  if (!parsed.length) {
    return { ok: false, error: 'No CSS rules were found. Each rule needs a selector and a { … } block.', rules: [], output: '', classCount: 0, unmatchedCount: 0, warnings: [...new Set(warnings)] };
  }
  const rules: TailwindRule[] = [];
  const blocks: string[] = [];
  let classCount = 0, unmatchedCount = 0;

  for (const pr of parsed) {
    const media = pr.media.length ? mediaVariants(pr.media, warnings) : [];
    if (pr.media.length && media.length === 0) {
      // Unsupported media: keep whole rule raw.
      unmatchedCount += pr.decls.length;
      const raw = `${pr.selector} { ${pr.decls.map((d) => `${d.prop}: ${d.value}${d.important ? ' !important' : ''};`).join(' ')} }`;
      rules.push({ selector: pr.selector, variants: [], classes: [], leftover: pr.decls, unsupportedSelector: true, raw });
      blocks.push(`/* ${pr.selector}${pr.media.length ? ' — ' + pr.media.join(' ') : ''} (kept as-is) */\n${raw}`);
      continue;
    }
    const pv = parseVariants(pr.selector);
    if (!pv || pv.unsupported) {
      unmatchedCount += pr.decls.length;
      const raw = `${pr.selector} { ${pr.decls.map((d) => `${d.prop}: ${d.value}${d.important ? ' !important' : ''};`).join(' ')} }`;
      rules.push({ selector: pr.selector, variants: media, classes: [], leftover: pr.decls, unsupportedSelector: true, raw });
      warnings.push(`Selector “${pr.selector}” is not a single simple selector (for example it has descendant/child parts or an unsupported pseudo) — kept as-is.`);
      blocks.push(`/* ${pr.selector}${pr.media.length ? ' — ' + pr.media.join(' ') : ''} (kept as-is) */\n${raw}`);
      continue;
    }
    const variants = [...media, ...pv.pseudo];
    const classes: string[] = [];
    const leftover: CssDecl[] = [];
    for (const d of pr.decls) {
      const mapped = declClasses(d.prop, d.value);
      if (!mapped || !mapped.length) { leftover.push(d); continue; }
      for (const m of mapped) {
        const cls = formatClass(m, d.important, options);
        if (!classes.includes(cls)) classes.push(cls);
      }
    }
    unmatchedCount += leftover.length;
    classCount += classes.length;
    const sortedUnique = classes; // keep CSS declaration order — deterministic and easy to compare with source
    if ((pv.pseudo.includes('before') || pv.pseudo.includes('after')) && !pr.decls.some((d) => d.prop === 'content')) {
      warnings.push(`${pr.selector} styles ::${pv.pseudo.includes('before') ? 'before' : 'after'} without a content property — Tailwind needs a content utility such as content-[''] for the pseudo-element to render.`);
    }
    rules.push({ selector: pr.selector, variants, classes: sortedUnique, leftover, unsupportedSelector: false, raw: `${pr.selector} { ${pr.decls.map((d) => `${d.prop}: ${d.value}${d.important ? ' !important' : ''};`).join(' ')} }` });
    const title = `${pr.selector}${pr.media.length ? ' — ' + pr.media.join(' ') : ''}`;
    const lines: string[] = [];
    if (sortedUnique.length) lines.push(sortedUnique.map((c) => (variants.length ? variants.map((v) => v + ':').join('') + c : c)).join(' '));
    if (leftover.length) {
      const mediaWrap = pr.media.length ? `${pr.media.join(' ')} ` : '';
      lines.push(`/* kept as-is (no direct Tailwind equivalent): ${leftover.map((d) => `${d.prop}: ${d.value}${d.important ? ' !important' : ''};`).join(' ')}${mediaWrap ? ' — under ' + mediaWrap.trim() : ''} */`);
    }
    blocks.push(`/* ${title} */\n${lines.join('\n')}`);
  }

  const header = `/* Generated by codetiny.org — CSS to Tailwind utilities. Apply each line to the element matching the selector above. */\n`;
  const output = header + '\n' + blocks.join('\n\n') + '\n';
  if (classCount === 0 && unmatchedCount > 0) {
    warnings.push('None of the declarations had a direct Tailwind class mapping; the CSS was kept as-is below. Check for typos or properties Tailwind does not cover.');
  }
  return { ok: true, rules, output, classCount, unmatchedCount, warnings: [...new Set(warnings)] };
}

export { declClasses as declarationToTailwindClasses };
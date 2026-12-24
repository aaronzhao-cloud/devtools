// PX ↔ REM conversion: single values, whole CSS blocks, and a common-values table.
// Pure functions, no DOM.

export type PxRemDirection = 'px2rem' | 'rem2px';

export type PxRemOptions = {
  /** Root font size in px (html { font-size: … }). Default 16. */
  root?: number;
  /** Max decimal places for the converted number. Default 4. */
  precision?: number;
};

export type PxRemResult =
  | { ok: true; output: string; count: number; direction: PxRemDirection; root: number; precision: number; warnings: string[] }
  | { ok: false; error: string };

export const COMMON_PX = [1, 2, 4, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 96, 128];

function checkRoot(root: unknown): { ok: true; root: number } | { ok: false; error: string } {
  const n = Number(root);
  if (!Number.isFinite(n) || n <= 0) {
    return { ok: false, error: 'Root font size must be a positive number, for example 16 (the browser default) or 10 for the 62.5% trick.' };
  }
  if (n < 1 || n > 100) {
    return { ok: false, error: `Root font size ${n}px is outside the usual range of 1–100px — check the value (the browser default is 16px).` };
  }
  return { ok: true, root: n };
}

function checkPrecision(precision: unknown): number {
  const n = Math.round(Number(precision));
  if (!Number.isFinite(n)) return 4;
  return Math.min(6, Math.max(0, n));
}

/** Format a converted number: rounded to `precision` decimals with trailing zeros trimmed. */
export function formatConverted(n: number, precision = 4): string {
  if (!Number.isFinite(n)) return '0';
  const p = checkPrecision(precision);
  const rounded = Number(n.toFixed(p));
  if (Object.is(rounded, -0) || rounded === 0) return '0';
  return String(rounded);
}

/** Convert a single value. `px2rem` divides by root; `rem2px` multiplies by root. */
export function convertOne(value: number, direction: PxRemDirection, root = 16, precision = 4): number {
  const p = checkPrecision(precision);
  const raw = direction === 'px2rem' ? value / root : value * root;
  return Number(raw.toFixed(p));
}

/** One-line explanation of the maths, e.g. "24px ÷ 16 = 1.5rem". */
export function explainConversion(value: number, direction: PxRemDirection, root = 16, precision = 4): string {
  const p = checkPrecision(precision);
  const out = formatConverted(convertOne(value, direction, root, p), p);
  const v = formatConverted(value, 6);
  return direction === 'px2rem' ? `${v}px ÷ ${root} = ${out}rem` : `${v}rem × ${root} = ${out}px`;
}

type Segment = { text: string; protected: boolean };

/** Split CSS into convertible text and protected chunks (url(...), quoted strings, comments). */
function splitProtected(input: string): Segment[] {
  const out: Segment[] = [];
  const re = /url\([^)]*\)|"[^"\n]*"|'[^'\n]*'|\/\*[\s\S]*?\*\//gi;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) {
    if (m.index > last) out.push({ text: input.slice(last, m.index), protected: false });
    out.push({ text: m[0], protected: true });
    last = m.index + m[0].length;
  }
  if (last < input.length) out.push({ text: input.slice(last), protected: false });
  return out;
}

/**
 * Convert every px value in the text to rem (or every rem value to px).
 * Works on single values ("24px") and on whole CSS blocks ("padding: 16px 24px;").
 */
export function convertUnits(input: string, direction: PxRemDirection, options: PxRemOptions = {}): PxRemResult {
  const text = String(input ?? '');
  if (!text.trim()) return { ok: false, error: 'Paste a value or CSS first — for example "24px" or "padding: 16px 24px;".' };
  const rootCheck = checkRoot(options.root ?? 16);
  if (!rootCheck.ok) return rootCheck;
  const root = rootCheck.root;
  const precision = checkPrecision(options.precision ?? 4);
  const warnings: string[] = [];
  let count = 0;

  const isPx2Rem = direction !== 'rem2px';
  const re = isPx2Rem
    ? /(?<![A-Za-z0-9_.-])(-?(?:\d+(?:\.\d+)?|\.\d+))px\b/gi
    : /(?<![A-Za-z0-9_.-])(-?(?:\d+(?:\.\d+)?|\.\d+))rem\b/gi;
  const targetUnit = isPx2Rem ? 'rem' : 'px';
  const sourceUnit = isPx2Rem ? 'px' : 'rem';

  const convertText = (chunk: string): string =>
    chunk.replace(re, (_full, numStr: string) => {
      const value = Number(numStr);
      if (!Number.isFinite(value)) return _full;
      if (value === 0) return '0';
      count++;
      const converted = convertOne(value, direction, root, precision);
      return `${formatConverted(converted, precision)}${targetUnit}`;
    });

  const segments = splitProtected(text);
  const output = segments.map((s) => (s.protected ? s.text : convertText(s.text))).join('');

  if (count === 0) {
    warnings.push(`No ${sourceUnit} values found to convert — numbers inside url(...), quoted strings and comments are left alone.`);
  }

  return { ok: true, output, count, direction, root, precision, warnings };
}

export function pxToRem(input: string, options: PxRemOptions = {}): PxRemResult {
  return convertUnits(input, 'px2rem', options);
}

export function remToPx(input: string, options: PxRemOptions = {}): PxRemResult {
  return convertUnits(input, 'rem2px', options);
}

/** Quick-reference rows for the common px scale at a given root size. */
export function commonConversionTable(root = 16, precision = 4): { px: number; rem: string; remRaw: number }[] {
  const r = Number.isFinite(root) && root > 0 ? root : 16;
  const p = checkPrecision(precision);
  return COMMON_PX.map((px) => {
    const remRaw = px / r;
    return { px, rem: formatConverted(remRaw, p), remRaw };
  });
}
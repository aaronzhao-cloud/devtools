// Random number generator + Code 128 barcode encoding. Pure functions, no DOM.
import { secureRandomInt } from './security-tools.ts';

/* ======================= Random numbers ======================= */

export type RandomNumbersOptions = {
  min?: number;
  max?: number;
  count?: number;
  unique?: boolean;
  sort?: 'none' | 'asc' | 'desc';
};

export function randomNumbers(
  o: RandomNumbersOptions = {},
  rng: (maxExclusive: number) => number = secureRandomInt,
): { ok: true; value: number[] } | { ok: false; message: string } {
  const min = o.min ?? 1;
  const max = o.max ?? 100;
  const count = o.count ?? 1;
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) {
    return { ok: false, message: 'Min and max must be whole numbers.' };
  }
  if (min > max) return { ok: false, message: 'Min must be less than or equal to max.' };
  if (!Number.isInteger(count) || count < 1 || count > 1000) {
    return { ok: false, message: 'How many must be a whole number from 1 to 1000.' };
  }
  const span = max - min + 1;
  if (!Number.isFinite(span) || span > 2 ** 48) return { ok: false, message: 'That range is too large — keep max − min under 2^48.' };
  if (o.unique && count > span) {
    return { ok: false, message: `Cannot pick ${count} unique numbers from a range of only ${span} value${span === 1 ? '' : 's'} (${min}–${max}).` };
  }
  const out: number[] = [];
  if (o.unique) {
    const seen = new Set<number>();
    while (out.length < count) {
      let n = min + rng(span);
      // Expected collisions stay tiny for practical ranges; nudge linearly if the rng repeats.
      while (seen.has(n)) n = n < max ? n + 1 : min;
      seen.add(n);
      out.push(n);
    }
  } else {
    for (let i = 0; i < count; i++) out.push(min + rng(span));
  }
  if (o.sort === 'asc') out.sort((a, b) => a - b);
  else if (o.sort === 'desc') out.sort((a, b) => b - a);
  return { ok: true, value: out };
}

/* ======================= Code 128 barcode ======================= */

// Standard Code 128 symbol patterns: bar/space widths alternating, starting with a bar.
// Index = symbol value (0–102 data, 103–105 start A/B/C, 106 stop).
export const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

export const CODE128_START_B = 104;
export const CODE128_STOP = 106;

export type Code128Result = { ok: true; value: { text: string; symbols: number[]; widths: number[]; modules: number } } | { ok: false; message: string };

/** Encode text with Code 128 subset B (printable ASCII 32–126). */
export function code128Encode(text: string): Code128Result {
  if (!text) return { ok: false, message: 'Enter some text to encode.' };
  if (text.length > 80) return { ok: false, message: 'Keep the text under 80 characters so the barcode stays scannable.' };
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c < 32 || c > 126) {
      return { ok: false, message: `Code 128B only supports printable ASCII (space to ~). "${ch}" is not supported.` };
    }
  }
  const values = [...text].map((ch) => ch.charCodeAt(0) - 32);
  let sum = CODE128_START_B;
  values.forEach((v, i) => (sum += v * (i + 1)));
  const check = sum % 103;
  const symbols = [CODE128_START_B, ...values, check, CODE128_STOP];
  const widths: number[] = [];
  for (const s of symbols) {
    for (const d of CODE128_PATTERNS[s]) widths.push(Number(d));
  }
  const modules = widths.reduce((a, b) => a + b, 0);
  return { ok: true, value: { text, symbols, widths, modules } };
}

// Roman numeral converter core: strict 1–3,999 number ↔ numeral conversion,
// step breakdown, date formatting, reference chart and batch conversion. No DOM.

export const ROMAN_MAX = 3999;

/** Greedy table in descending value order. Two-letter entries are subtractive pairs. */
export const ROMAN_TABLE: ReadonlyArray<readonly [number, string]> = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

const LETTER_VALUES: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
const ALLOWED_PAIRS = new Set(['IV', 'IX', 'XL', 'XC', 'CD', 'CM']);
const REPEATABLE = new Set(['I', 'X', 'C', 'M']);

export type RomanPart = {
  /** Token as written: a single letter like M or a subtractive pair like CM. */
  symbol: string;
  /** Value this token contributes to the total. */
  value: number;
  /** True when the token is one of IV, IX, XL, XC, CD or CM. */
  subtractive: boolean;
};

export type RomanFromNumber =
  | { ok: true; value: string; parts: RomanPart[]; expression: string }
  | { ok: false; message: string };

export type RomanFromNumeral =
  | { ok: true; value: number; canonical: string; parts: RomanPart[]; expression: string }
  | { ok: false; message: string };

export type RomanConversion = {
  number: number;
  roman: string;
  parts: RomanPart[];
  expression: string;
};

/** Convert a whole number from 1 to 3,999 to its standard Roman numeral, with a step breakdown. */
export function toRoman(input: number | string): RomanFromNumber {
  const raw = typeof input === 'number' ? String(input) : input.trim().replace(/[,_\s]/g, '');
  if (!raw) return { ok: false, message: 'Enter a whole number from 1 to 3,999.' };
  if (!/^[+-]?\d+(\.\d+)?$/.test(raw)) {
    return { ok: false, message: 'Enter a whole number from 1 to 3,999 — digits only, no letters.' };
  }
  const n = Number(raw);
  if (!Number.isFinite(n)) return { ok: false, message: 'Enter a whole number from 1 to 3,999.' };
  if (!Number.isInteger(n)) return { ok: false, message: 'Roman numerals only express whole numbers — round to a whole number from 1 to 3,999.' };
  if (n === 0) return { ok: false, message: 'Roman numerals have no symbol for zero — enter a number from 1 to 3,999.' };
  if (n < 0) return { ok: false, message: 'Roman numerals have no negative sign — enter a number from 1 to 3,999.' };
  if (n > ROMAN_MAX) {
    return { ok: false, message: 'Classic Roman numerals stop at 3,999 (MMMCMXCIX) — larger numbers need a bar over a letter, which is not supported here.' };
  }
  let left = n;
  let out = '';
  const parts: RomanPart[] = [];
  for (const [value, symbol] of ROMAN_TABLE) {
    while (left >= value) {
      out += symbol;
      parts.push({ symbol, value, subtractive: symbol.length > 1 });
      left -= value;
    }
  }
  const expression = parts.map((p) => String(p.value)).join(' + ') + ' = ' + n;
  return { ok: true, value: out, parts, expression };
}

/** Read the raw value of a numeral by adding/subtracting letter by letter (no validation). */
function rawValue(s: string): number {
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const cur = LETTER_VALUES[s[i]];
    const next = i + 1 < s.length ? LETTER_VALUES[s[i + 1]] : 0;
    total += cur < next ? -cur : cur;
  }
  return total;
}

/** Validate a Roman numeral and convert it back to a number, explaining rule violations. */
export function fromRoman(input: string): RomanFromNumeral {
  const s = input.trim().toUpperCase();
  if (!s) return { ok: false, message: 'Enter a Roman numeral such as XIV or MCMXCIV.' };
  if (/\s/.test(s)) {
    return { ok: false, message: 'Remove spaces or line breaks — a Roman numeral is written as one run of letters such as MCMXCIV.' };
  }
  const bad = /[^IVXLCDM]/.exec(s);
  if (bad) {
    return { ok: false, message: `"${s}" contains "${bad[0]}" — Roman numerals only use the letters I, V, X, L, C, D and M.` };
  }

  // 1. A letter may only repeat as I, X, C or M, and at most three times in a row.
  let run = 1;
  for (let i = 1; i < s.length; i++) {
    if (s[i] === s[i - 1]) {
      run++;
      if (run > 3) {
        return { ok: false, message: `"${s}" repeats ${s[i]} more than three times in a row — I, X, C and M may repeat at most three times (4 is IV, not IIII).` };
      }
      if (!REPEATABLE.has(s[i])) {
        return { ok: false, message: `"${s}" repeats ${s[i]} — V, L and D never repeat (VV is X, LL is C, DD is M).` };
      }
    } else {
      run = 1;
    }
  }

  // 2. A smaller letter before a larger one must be one of the six subtractive pairs.
  for (let i = 0; i + 1 < s.length; i++) {
    const a = LETTER_VALUES[s[i]];
    const b = LETTER_VALUES[s[i + 1]];
    if (a < b) {
      const pair = s.slice(i, i + 2);
      if (!ALLOWED_PAIRS.has(pair)) {
        const hint = totalHint(s);
        return {
          ok: false,
          message: `"${s}" uses the pair "${pair}", which is not a standard Roman numeral${hint ? ' — ' + hint : ''}. I may only go before V or X, X before L or C, and C before D or M; V, L and D never subtract.`,
        };
      }
    }
  }

  // 3. Only the canonical spelling is accepted.
  const total = rawValue(s);
  const canonical = toRoman(total);
  if (!canonical.ok) {
    return { ok: false, message: `"${s}" is not a standard Roman numeral — standard forms cover 1 to 3,999 only.` };
  }
  if (canonical.value !== s) {
    return {
      ok: false,
      message: `"${s}" is not the standard form of ${total} — the canonical Roman numeral is ${canonical.value}.`,
    };
  }

  // 4. Tokenize the valid numeral into additive letters and subtractive pairs.
  const parts: RomanPart[] = [];
  for (let i = 0; i < s.length; ) {
    const cur = LETTER_VALUES[s[i]];
    const next = i + 1 < s.length ? LETTER_VALUES[s[i + 1]] : 0;
    if (i + 1 < s.length && cur < next) {
      parts.push({ symbol: s.slice(i, i + 2), value: next - cur, subtractive: true });
      i += 2;
    } else {
      parts.push({ symbol: s[i], value: cur, subtractive: false });
      i += 1;
    }
  }
  const expression = parts.map((p) => String(p.value)).join(' + ') + ' = ' + total;
  return { ok: true, value: total, canonical: s, parts, expression };
}

/** Short hint for the value a questionable numeral probably meant. */
function totalHint(s: string): string {
  const total = rawValue(s);
  if (total < 1 || total > ROMAN_MAX) return '';
  const canonical = toRoman(total);
  if (!canonical.ok) return '';
  return `it reads as ${total}, which is written ${canonical.value}`;
}

/** Accept either a number or a numeral and return a complete conversion record. */
export function convertRoman(input: string): { ok: true; conversion: RomanConversion } | { ok: false; message: string } {
  const raw = input.trim();
  if (!raw) return { ok: false, message: 'Enter a whole number from 1 to 3,999 or a Roman numeral such as MCMXCIV.' };
  if (/^[+-]?[\d,_\s]+(\.\d+)?$/.test(raw)) {
    const r = toRoman(raw);
    if (!r.ok) return r;
    return { ok: true, conversion: { number: Number(raw.replace(/[,_\s]/g, '')), roman: r.value, parts: r.parts, expression: r.expression } };
  }
  const r = fromRoman(raw);
  if (!r.ok) return r;
  return { ok: true, conversion: { number: r.value, roman: r.canonical, parts: r.parts, expression: r.expression } };
}

/** Uppercase English words for a date part label. */
export const ROMAN_DATE_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export type RomanDateParts = {
  year: number;
  month: number;
  day: number;
  yearRoman: string;
  monthRoman: string;
  dayRoman: string;
  readable: string;
};

export type RomanDateOrder = 'us' | 'eu' | 'iso';

export const ROMAN_DATE_SEPARATORS = ['.', '/', '-', ' '] as const;

/** Parse a YYYY-MM-DD date into day, month and year Roman numerals. */
export function romanDateParts(iso: string): { ok: true; parts: RomanDateParts } | { ok: false; message: string } {
  const raw = iso.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return { ok: false, message: 'Pick a valid date first, for example 2026-12-30.' };
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1 || year > ROMAN_MAX) {
    return { ok: false, message: 'Dates must have a year from 1 to 3,999 — Roman numerals stop at MMMCMXCIX (3,999).' };
  }
  if (month < 1 || month > 12) return { ok: false, message: 'That date has an invalid month.' };
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return { ok: false, message: `That date does not exist — check the day for ${ROMAN_DATE_MONTHS[month - 1]} ${year}.` };
  }
  const y = toRoman(year);
  const mo = toRoman(month);
  const d = toRoman(day);
  if (!y.ok || !mo.ok || !d.ok) return { ok: false, message: 'Could not convert that date to Roman numerals.' };
  return {
    ok: true,
    parts: {
      year,
      month,
      day,
      yearRoman: y.value,
      monthRoman: mo.value,
      dayRoman: d.value,
      readable: `${ROMAN_DATE_MONTHS[month - 1]} ${day}, ${year}`,
    },
  };
}

/** Join the converted day, month and year in US, European or ISO order. */
export function formatRomanDate(parts: RomanDateParts, order: RomanDateOrder = 'us', sep: string = '.'): { ok: true; value: string } | { ok: false; message: string } {
  if (!ROMAN_DATE_SEPARATORS.includes(sep as (typeof ROMAN_DATE_SEPARATORS)[number])) {
    return { ok: false, message: 'Pick one of the supported separators: dot, slash, dash or space.' };
  }
  const glue = sep === ' ' ? ' ' : sep;
  if (order === 'us') return { ok: true, value: [parts.monthRoman, parts.dayRoman, parts.yearRoman].join(glue) };
  if (order === 'eu') return { ok: true, value: [parts.dayRoman, parts.monthRoman, parts.yearRoman].join(glue) };
  if (order === 'iso') return { ok: true, value: [parts.yearRoman, parts.monthRoman, parts.dayRoman].join(glue) };
  return { ok: false, message: 'Pick US (month-day-year), European (day-month-year) or ISO (year-month-day) order.' };
}

export type RomanChartRow = { n: number; roman: string };
export type RomanChartGroup = { title: string; rows: RomanChartRow[] };

/** Reference chart rows, every value computed by the converter itself. */
export function romanChart(): RomanChartGroup[] {
  const group = (title: string, nums: number[]): RomanChartGroup => ({
    title,
    rows: nums.map((n) => {
      const r = toRoman(n);
      return { n, roman: r.ok ? r.value : '' };
    }),
  });
  return [
    group('1–10', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
    group('11–20', [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]),
    group('Tens', [30, 40, 50, 60, 70, 80, 90, 100]),
    group('Hundreds', [200, 300, 400, 500, 600, 700, 800, 900, 1000]),
    group('Thousands', [2000, 3000, 3999]),
  ];
}

/** Standard numerals for the six subtractive pairs, shown as a quick reference. */
export function romanSubtractivePairs(): RomanChartRow[] {
  return [
    { n: 4, roman: 'IV' },
    { n: 9, roman: 'IX' },
    { n: 40, roman: 'XL' },
    { n: 90, roman: 'XC' },
    { n: 400, roman: 'CD' },
    { n: 900, roman: 'CM' },
  ];
}

export type RomanBatchRow = {
  line: number;
  input: string;
  kind: 'number' | 'roman' | 'invalid';
  ok: boolean;
  output: string;
  message: string;
};

export type RomanBatchResult = {
  rows: RomanBatchRow[];
  okCount: number;
  errorCount: number;
};

/** Convert a list of numbers and/or numerals, one per line, auto-detecting the direction. */
export function convertRomanBatch(text: string): RomanBatchResult {
  const lines = text.split(/\r?\n/);
  const rows: RomanBatchRow[] = [];
  let okCount = 0;
  let errorCount = 0;
  lines.forEach((lineText, i) => {
    const raw = lineText.trim();
    if (!raw) return;
    const line = i + 1;
    if (/^[+-]?[\d][\d,_\s]*$/.test(raw)) {
      const r = toRoman(raw);
      if (r.ok) {
        okCount++;
        rows.push({ line, input: raw, kind: 'number', ok: true, output: r.value, message: '' });
      } else {
        errorCount++;
        rows.push({ line, input: raw, kind: 'number', ok: false, output: '', message: r.message });
      }
      return;
    }
    if (/^[A-Za-z]+$/.test(raw)) {
      const r = fromRoman(raw);
      if (r.ok) {
        okCount++;
        rows.push({ line, input: raw.toUpperCase(), kind: 'roman', ok: true, output: String(r.value), message: '' });
      } else {
        errorCount++;
        rows.push({ line, input: raw, kind: 'roman', ok: false, output: '', message: r.message });
      }
      return;
    }
    errorCount++;
    rows.push({
      line,
      input: raw,
      kind: 'invalid',
      ok: false,
      output: '',
      message: 'Use either a whole number (1–3999) or Roman letters (I, V, X, L, C, D, M), one per line.',
    });
  });
  return { rows, okCount, errorCount };
}

/** Tab-separated batch results for Copy all. */
export function formatRomanBatchTsv(rows: RomanBatchRow[]): string {
  const out = ['Line\tInput\tDirection\tResult\tStatus'];
  for (const r of rows) {
    const dir = r.kind === 'number' ? 'Number → Roman' : r.kind === 'roman' ? 'Roman → Number' : '—';
    out.push([r.line, r.input, dir, r.ok ? r.output : '', r.ok ? 'OK' : r.message].join('\t'));
  }
  return out.join('\n');
}

/** Plain-text report for Download .txt. */
export function formatRomanReport(conv: RomanConversion): string {
  const tokens = conv.parts.map((p) => `${p.symbol} (${p.value})`).join(' + ');
  return [
    'Roman numeral conversion',
    `Number: ${conv.number}`,
    `Roman numeral: ${conv.roman}`,
    `Breakdown: ${tokens}`,
    `Sum: ${conv.expression}`,
    'Notation: standard classic Roman numerals, 1 to 3,999',
    'Source: codetiny.org/roman-numeral-converter/',
  ].join('\n');
}

/** File name for Download .txt. */
export function romanDownloadName(conv: RomanConversion): string {
  return `${conv.number}-${conv.roman.toLowerCase()}.txt`;
}
// Roman numerals + English number words. No DOM.

/* ======================= Roman numerals ======================= */

const ROMAN_TABLE: Array<[number, string]> = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
  [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

export function numberToRoman(input: number | string): { ok: true; value: string } | { ok: false; message: string } {
  const raw = typeof input === 'number' ? String(input) : input.trim();
  if (!/^-?\d+$/.test(raw)) return { ok: false, message: 'Enter a whole number between 1 and 3,999.' };
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1 || n > 3999) return { ok: false, message: 'Roman numerals here cover whole numbers from 1 to 3,999.' };
  let left = n;
  let out = '';
  for (const [v, sym] of ROMAN_TABLE) {
    while (left >= v) {
      out += sym;
      left -= v;
    }
  }
  return { ok: true, value: out };
}

const ROMAN_VALUES: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

export function romanToNumber(input: string): { ok: true; value: number } | { ok: false; message: string } {
  const s = input.trim().toUpperCase();
  if (!s) return { ok: false, message: 'Enter a Roman numeral such as XIV or MCMXCIV.' };
  if (!/^[IVXLCDM]+$/.test(s)) return { ok: false, message: 'Roman numerals only use the letters I, V, X, L, C, D and M.' };
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const cur = ROMAN_VALUES[s[i]];
    const next = i + 1 < s.length ? ROMAN_VALUES[s[i + 1]] : 0;
    total += cur < next ? -cur : cur;
  }
  const canonical = numberToRoman(total);
  if (!canonical.ok || canonical.value !== s) {
    return { ok: false, message: `"${s}" is not a standard Roman numeral${canonical.ok ? ' — the standard form of ' + total + ' is ' + canonical.value : ''}.` };
  }
  return { ok: true, value: total };
}

/* ======================= Number to English words ======================= */

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALES = ['', 'thousand', 'million', 'billion', 'trillion'];
const DIGIT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

function underHundred(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return TENS[t] + (o ? '-' + ONES[o] : '');
}

function underThousand(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (h) parts.push(ONES[h] + ' hundred');
  if (rest) parts.push(underHundred(rest));
  return parts.join(' ');
}

/** Convert a number (up to 999,999,999,999,999.99) into English words. */
export function numberToWords(input: string | number): { ok: true; value: string } | { ok: false; message: string } {
  let raw = typeof input === 'number' ? String(input) : input.trim();
  if (!raw) return { ok: false, message: 'Enter a number such as 1234 or 99.5.' };
  raw = raw.replace(/[,_\s]/g, '');
  const m = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(raw);
  if (!m) return { ok: false, message: 'Use digits only — for example 1234, -50 or 3.14.' };
  const negative = m[1] === '-';
  const intPart = m[2].replace(/^0+(?=\d)/, '');
  const frac = m[3] ?? '';
  if (intPart.length > 15) return { ok: false, message: 'Too large — this tool handles numbers up to 999 trillion.' };
  if (frac.length > 10) return { ok: false, message: 'Too many decimal places (max 10).' };

  let words = '';
  if (intPart === '0') {
    words = 'zero';
  } else {
    const groups: number[] = [];
    for (let i = intPart.length; i > 0; i -= 3) groups.push(Number(intPart.slice(Math.max(0, i - 3), i)));
    const chunks: string[] = [];
    for (let g = groups.length - 1; g >= 0; g--) {
      if (groups[g] === 0) continue;
      chunks.push(underThousand(groups[g]) + (SCALES[g] ? ' ' + SCALES[g] : ''));
    }
    words = chunks.join(' ');
  }
  if (frac) {
    words += ' point ' + [...frac].map((d) => DIGIT_WORDS[Number(d)]).join(' ');
  }
  if (negative && words !== 'zero') words = 'minus ' + words;
  return { ok: true, value: words };
}
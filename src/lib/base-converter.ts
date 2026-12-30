// Pure logic for the number base converter. No DOM, no network.

export type BitWidth = 'auto' | 8 | 16 | 32 | 64;

export interface BaseOptions {
  uppercase?: boolean;
  prefix?: boolean;
  group?: boolean;
  extraBase?: number | null;
  bitWidth?: BitWidth;
}

export interface ParseError {
  message: string;
  index: number;
  line: number;
  column: number;
  snippet: string;
}

export type ParseResult =
  | { ok: true; value: bigint; base: number; detected: string }
  | { ok: false; error: ParseError };

export interface BaseResult {
  base: number;
  label: string;
  value: string;
  plain: string;
  digits: number;
}

export interface BitView {
  ok: boolean;
  width: number;
  bits: string;
  groupedBits: string;
  unsignedDecimal: string;
  signedDecimal: string;
  hexBytes: string;
  bytes: number;
  bitLength: number;
  message?: string;
}

export interface ConversionResult {
  ok: boolean;
  value?: bigint;
  fromBase?: number;
  detected?: string;
  results: BaseResult[];
  stats: {
    digits: number;
    bitLength: number;
    bytes: number;
    negative: boolean;
  };
  bits?: BitView;
  error?: ParseError;
}

export interface BatchRow {
  line: number;
  input: string;
  ok: boolean;
  value?: bigint;
  base?: number;
  results: BaseResult[];
  error?: ParseError;
}

export interface BatchResult {
  rows: BatchRow[];
  total: number;
  okCount: number;
  errorCount: number;
}

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

export const STANDARD_BASES: Array<{ base: number; label: string }> = [
  { base: 2, label: 'Binary (2)' },
  { base: 8, label: 'Octal (8)' },
  { base: 10, label: 'Decimal (10)' },
  { base: 16, label: 'Hexadecimal (16)' },
  { base: 36, label: 'Base 36' },
];

function lineColumnAt(text: string, index: number): { line: number; column: number } {
  let line = 1;
  let column = 1;
  const end = Math.max(0, Math.min(index, text.length));
  for (let i = 0; i < end; i++) {
    if (text[i] === '\n') {
      line++;
      column = 1;
    } else {
      column++;
    }
  }
  return { line, column };
}

export function baseErrorSnippet(text: string, index: number): string {
  const safe = text || '';
  const idx = Math.max(0, Math.min(index, safe.length));
  const start = safe.lastIndexOf('\n', Math.max(0, idx - 1)) + 1;
  let end = safe.indexOf('\n', idx);
  if (end < 0) end = safe.length;
  const rawLine = safe.slice(start, end);
  const lineText = rawLine.replace(/\r$/, '');
  const caretAt = Math.max(0, Math.min(idx - start, lineText.length));
  // Keep long lines readable by windowing around the error.
  const maxWidth = 96;
  let from = 0;
  if (lineText.length > maxWidth) {
    from = Math.max(0, caretAt - Math.floor(maxWidth / 2));
    if (from + maxWidth > lineText.length) from = Math.max(0, lineText.length - maxWidth);
  }
  const visible = lineText.slice(from, from + maxWidth);
  const caret = ' '.repeat(Math.max(0, caretAt - from)) + '^';
  return `${visible}\n${caret}`;
}

function makeError(text: string, index: number, message: string): ParseError {
  const lc = lineColumnAt(text, index);
  return { message, index, line: lc.line, column: lc.column, snippet: baseErrorSnippet(text, index) };
}

export function autoDetectBase(raw: string): number {
  const t = raw.trim().replace(/^[+-]/, '').toLowerCase();
  if (/^0x/.test(t)) return 16;
  if (/^0b/.test(t)) return 2;
  if (/^0o/.test(t)) return 8;
  return 10;
}

/**
 * Parse one integer in a given base (1–36, normally 2–36). Supports a sign,
 * matching 0x/0b/0o prefixes when base is auto or matches, and `_` / `,`
 * separators. Uses BigInt so very large values stay exact.
 */
export function parseBaseInteger(raw: string, base: number, auto = false): ParseResult {
  const text = raw;
  const trimmedStart = text.search(/\S/);
  if (trimmedStart < 0) {
    return { ok: false, error: makeError(text, 0, 'Enter a number to convert.') };
  }
  const trimmedEnd = text.trimEnd().length;
  const input = text.slice(trimmedStart, trimmedEnd);
  // A single value must not contain a second line.
  if (/[\r\n]/.test(input)) {
    const nl = input.search(/[\r\n]/);
    return { ok: false, error: makeError(text, trimmedStart + nl, 'Expected one number per line. Enable batch mode or remove the extra line.') };
  }
  if (input.length > 4096) {
    return { ok: false, error: makeError(text, trimmedStart + 4096, 'Input is longer than 4096 characters. Split it into smaller values.') };
  }

  const effectiveBase = auto ? autoDetectBase(input) : base;
  if (!Number.isInteger(effectiveBase) || effectiveBase < 2 || effectiveBase > 36) {
    return { ok: false, error: makeError(text, trimmedStart, `Base must be a whole number between 2 and 36 (got ${base}).`) };
  }

  let i = 0;
  let sign = 1n;
  let negative = false;
  if (input[0] === '+' || input[0] === '-') {
    negative = input[0] === '-';
    if (negative) sign = -1n;
    i = 1;
    if (input.length === 1) {
      return { ok: false, error: makeError(text, trimmedStart, 'Add digits after the sign.') };
    }
  }

  let prefix = '';
  const two = input.slice(i, i + 2).toLowerCase();
  if (two === '0x' || two === '0b' || two === '0o') {
    const prefixBase = two === '0x' ? 16 : two === '0b' ? 2 : 8;
    if (!auto && prefixBase !== effectiveBase) {
      return {
        ok: false,
        error: makeError(
          text,
          trimmedStart + i,
          `The ${two} prefix means base ${prefixBase}, but the input base is ${effectiveBase}. Switch From base to Auto (or ${prefixBase}).`,
        ),
      };
    }
    prefix = two;
    i += 2;
    if (i >= input.length) {
      return { ok: false, error: makeError(text, trimmedStart + i - 2, `The ${two} prefix needs digits after it.`) };
    }
  }

  const digitsStart = i;
  let value = 0n;
  let digitCount = 0;
  const bigBase = BigInt(effectiveBase);
  for (; i < input.length; i++) {
    const ch = input[i];
    if (ch === '_' || ch === ',' || ch === ' ') {
      // Separators are allowed between digits, not as the only content.
      continue;
    }
    const lower = ch.toLowerCase();
    const d = DIGITS.indexOf(lower);
    if (d < 0) {
      return {
        ok: false,
        error: makeError(text, trimmedStart + i, `Invalid character "${ch}" — base ${effectiveBase} allows digits ${DIGITS.slice(0, Math.min(effectiveBase, 10))}${effectiveBase > 10 ? DIGITS.slice(10, effectiveBase) : ''}.`),
      };
    }
    if (d >= effectiveBase) {
      const allowed = effectiveBase <= 10 ? `0–${effectiveBase - 1}` : `0–9 and a–${DIGITS[effectiveBase - 1]} (case-insensitive)`;
      return {
        ok: false,
        error: makeError(text, trimmedStart + i, `Digit "${ch}" is not valid in base ${effectiveBase}; allowed digits are ${allowed}.`),
      };
    }
    value = value * bigBase + BigInt(d);
    digitCount++;
  }

  if (digitCount === 0) {
    return { ok: false, error: makeError(text, trimmedStart + digitsStart, 'Add at least one digit between 0 and the base minus one.') };
  }

  const noun = auto ? `base ${effectiveBase}` : `base ${effectiveBase}`;
  return { ok: true, value: sign * value, base: effectiveBase, detected: `Parsed in ${noun}${prefix ? ` (${prefix} prefix)` : ''}` };
}

export function formatBaseInteger(value: bigint, base: number, options: BaseOptions = {}): string {
  if (!Number.isInteger(base) || base < 2 || base > 36) throw new Error(`Unsupported base: ${base}`);
  const upper = options.uppercase !== false && base > 10;
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const bigBase = BigInt(base);
  let n = abs;
  let out = '';
  if (n === 0n) out = '0';
  while (n > 0n) {
    const rem = Number(n % bigBase);
    out = DIGITS[rem] + out;
    n = n / bigBase;
  }
  if (upper) out = out.toUpperCase();

  if (options.group) {
    if (base === 2) {
      out = out.replace(/\B(?=(.{4})+$)/g, ' ');
    } else if (base === 16) {
      out = out.replace(/\B(?=(.{2})+$)/g, ' ');
    } else if (base === 10) {
      out = out.replace(/\B(?=(.{3})+$)/g, ',');
    }
  }

  let pref = '';
  if (options.prefix) {
    if (base === 2) pref = '0b';
    else if (base === 8) pref = '0o';
    else if (base === 16) pref = '0x';
  }
  if (pref) {
    // Keep bit width grouping readable: "0b1111 0000".
    return (negative ? '-' : '') + pref + out;
  }
  return (negative ? '-' : '') + out;
}

export function formatConversionReport(result: ConversionResult): string {
  if (!result.ok) return '';
  const lines = [result.detected ? `Input: ${result.detected}` : 'Input'];
  for (const r of result.results) lines.push(`${r.label}: ${r.value}`);
  if (result.bits && result.bits.ok) {
    lines.push('', `Bit width: ${result.bits.width}-bit signed`);
    lines.push(`Two's complement: ${result.bits.groupedBits}`);
    lines.push(`Unsigned decimal: ${result.bits.unsignedDecimal}`);
    lines.push(`Signed decimal: ${result.bits.signedDecimal}`);
  }
  return lines.join('\n');
}

export function formatBatchReport(batch: BatchResult): string {
  const lines = [`Converted ${batch.okCount} of ${batch.total} values`];
  for (const row of batch.rows) {
    if (!row.ok) {
      lines.push(`Line ${row.line}: ${row.input} -> ERROR: ${row.error?.message || 'invalid input'}`);
      continue;
    }
    const parts = row.results.map((r) => `${r.label.split(' ')[0]}: ${r.value}`);
    lines.push(`Line ${row.line}: ${parts.join(' | ')}`);
  }
  return lines.join('\n');
}

function bitLengthOf(abs: bigint): number {
  return abs === 0n ? 1 : abs.toString(2).length;
}

export function buildBitView(value: bigint, widthOption: BitWidth = 'auto'): BitView {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const minimal = negative ? bitLengthOf(abs - 1n) + 1 : abs === 0n ? 1 : bitLengthOf(abs) + 1;
  let width: number;
  if (widthOption === 'auto') {
    width = Math.max(8, Math.ceil(minimal / 8) * 8);
  } else {
    width = widthOption;
  }

  const limit = 1n << BigInt(width);
  const half = limit >> 1n;
  const minSigned = -half;
  const maxSigned = half - 1n;
  if (widthOption !== 'auto' && (value > maxSigned || value < minSigned)) {
    const bits = negative ? bitLengthOf(abs - 1n) + 1 : abs === 0n ? 1 : bitLengthOf(abs) + 1;
    return {
      ok: false,
      width,
      bits: '',
      groupedBits: '',
      unsignedDecimal: '',
      signedDecimal: '',
      hexBytes: '',
      bytes: Math.ceil(minimal / 8),
      bitLength: minimal,
      message: `Value needs at least ${bits} bits and does not fit in a ${width}-bit signed integer (range ${minSigned.toString()} to ${maxSigned.toString()}). Choose a wider width or Auto.`,
    };
  }

  const unsigned = negative ? limit + value : value;
  const bits = unsigned.toString(2).padStart(width, '0');
  const grouped = bits.replace(/\B(?=(.{4})+$)/g, ' ');
  const byteCount = Math.ceil(width / 8);
  const hex = unsigned.toString(16).toUpperCase().padStart(byteCount * 2, '0');
  const hexBytes = hex.replace(/\B(?=(.{2})+$)/g, ' ').trim();
  return {
    ok: true,
    width,
    bits,
    groupedBits: grouped,
    unsignedDecimal: unsigned.toString(),
    signedDecimal: value.toString(),
    hexBytes,
    bytes: byteCount,
    bitLength: minimal,
  };
}

export function convertNumberBase(raw: string, fromBase: number | 'auto', options: BaseOptions = {}): ConversionResult {
  const auto = fromBase === 'auto';
  const parsed = parseBaseInteger(raw, auto ? 10 : Number(fromBase), auto);
  if (!parsed.ok) {
    return {
      ok: false,
      results: [],
      stats: { digits: 0, bitLength: 0, bytes: 0, negative: false },
      error: parsed.error,
    };
  }
  const { value, base } = parsed;
  const baseNumbers = [2, 8, 10, 16, 36];
  const extra = options.extraBase;
  if (extra && Number.isInteger(extra) && extra >= 2 && extra <= 36 && !baseNumbers.includes(extra)) {
    baseNumbers.push(extra);
  }
  const results: BaseResult[] = baseNumbers
    .slice()
    .sort((a, b) => a - b)
    .map((b) => {
      const meta = STANDARD_BASES.find((s) => s.base === b);
      const label = meta ? meta.label : `Base ${b}`;
      const plain = formatBaseInteger(value, b, { uppercase: false, prefix: false, group: false });
      const text = formatBaseInteger(value, b, options);
      return { base: b, label, value: text, plain, digits: plain.replace('-', '').length };
    });

  const binary = formatBaseInteger(value, 2, { uppercase: false, prefix: false, group: false }).replace('-', '');
  const bitLength = binary.length;
  const bits = buildBitView(value, options.bitWidth || 'auto');
  const decimalResult = results.find((r) => r.base === 10);
  return {
    ok: true,
    value,
    fromBase: base,
    detected: parsed.detected,
    results,
    stats: {
      digits: decimalResult ? decimalResult.digits : String(value).replace('-', '').length,
      bitLength,
      bytes: Math.ceil(bitLength / 8),
      negative: value < 0n,
    },
    bits,
  };
}

export function convertBaseBatch(text: string, fromBase: number | 'auto', options: BaseOptions = {}): BatchResult {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const rows: BatchRow[] = [];
  let index = 0;
  for (const raw of lines) {
    index++;
    if (!raw.trim()) continue;
    const single = convertNumberBase(raw, fromBase, options);
    if (single.ok) {
      rows.push({ line: index, input: raw.trim(), ok: true, value: single.value, base: single.fromBase, results: single.results });
    } else {
      const err = single.error!;
      // Make line numbers relative to the full batch text.
      const absIndex = lineOffset(lines, index) + Math.max(0, err.index);
      const lc = lineColumnAt(text.replace(/\r\n?/g, '\n'), absIndex);
      rows.push({
        line: index,
        input: raw.trim(),
        ok: false,
        results: [],
        error: { ...err, line: lc.line, column: lc.column },
      });
    }
  }
  const okCount = rows.filter((r) => r.ok).length;
  return { rows, total: rows.length, okCount, errorCount: rows.length - okCount };
}

function lineOffset(lines: string[], oneBasedLine: number): number {
  let offset = 0;
  for (let i = 0; i < oneBasedLine - 1; i++) offset += lines[i].length + 1;
  return offset;
}

export function baseDownloadName(sourceName?: string): string {
  const stem = (sourceName || '').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return `${stem || 'number'}-bases.txt`;
}
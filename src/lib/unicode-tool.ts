/* Unicode converter core — pure functions, no DOM.
 * Escape text into common Unicode notations, decode mixed escapes back to text,
 * and inspect every code point (UTF-8 / UTF-16 bytes, HTML, JS, CSS, Python forms).
 */

export type UnicodeOutputFormat = 'js' | 'es6' | 'html' | 'htmlDec' | 'uplus' | 'python' | 'css' | 'url';
export type EscapeScope = 'nonAscii' | 'nonPrint' | 'all';
export type NormalizationForm = 'none' | 'NFC' | 'NFD' | 'NFKC' | 'NFKD';
export type UnicodeMode = 'encode' | 'decode';

export interface EscapeOptions {
  format?: UnicodeOutputFormat;
  scope?: EscapeScope;
  uppercase?: boolean;
  normalize?: NormalizationForm;
}

export interface UnicodeCharRow {
  index: number;
  char: string;
  display: string;
  codePoint: number;
  hex: string;
  uplus: string;
  decimal: number;
  utf8: string;
  utf16: string;
  js: string;
  es6: string;
  htmlHex: string;
  htmlDec: string;
  python: string;
  css: string;
  range: string;
  invisible: boolean;
}

export interface EscapeStats {
  inputChars: number;
  inputBytes: number;
  outputBytes: number;
  codePoints: number;
  escapedCount: number;
  asciiCount: number;
  nonAsciiCount: number;
  astralCount: number;
  surrogatePairs: number;
  invisibleCount: number;
  normalized: boolean;
}

export interface EscapeResult {
  output: string;
  stats: EscapeStats;
  rows: UnicodeCharRow[];
  rowsTotal: number;
  truncated: boolean;
}

export interface DecodeProblem {
  message: string;
  position: number;
  line: number;
  column: number;
}

export interface DecodeOptions {
  decodePercent?: boolean;
}

export type DecodeResult =
  | {
      ok: true;
      output: string;
      replacements: number;
      byType: Record<string, number>;
      warnings: string[];
    }
  | {
      ok: false;
      message: string;
      position: number;
      line: number;
      column: number;
      snippet: string;
      problems: DecodeProblem[];
    };

const MAX_INSPECT_ROWS = 2000;

export function formatUnicodeBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function utf8Hex(cp: number): string {
  const bytes = new TextEncoder().encode(String.fromCodePoint(cp));
  return Array.from(bytes, (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
}

export function utf16Units(cp: number): string {
  if (cp > 0xffff) {
    const v = cp - 0x10000;
    const hi = 0xd800 + (v >> 10);
    const lo = 0xdc00 + (v & 0x3ff);
    return `${hi.toString(16).toUpperCase().padStart(4, '0')} ${lo.toString(16).toUpperCase().padStart(4, '0')}`;
  }
  return cp.toString(16).toUpperCase().padStart(4, '0');
}

function hexOf(cp: number, upper?: boolean): string {
  const s = cp.toString(16).padStart(cp > 0xffff ? 5 : 4, '0');
  return upper === false ? s.toLowerCase() : s.toUpperCase();
}

function caseHex(hex: string, upper: boolean): string {
  return upper ? hex.toUpperCase() : hex.toLowerCase();
}

function jsEscape(cp: number, upper = true): string {
  const h = (n: number) => caseHex(n.toString(16).padStart(4, '0'), upper);
  if (cp > 0xffff) {
    const v = cp - 0x10000;
    return `\\u${h(0xd800 + (v >> 10))}\\u${h(0xdc00 + (v & 0x3ff))}`;
  }
  return `\\u${h(cp)}`;
}

function es6Escape(cp: number, upper = true): string {
  const hex = caseHex(cp.toString(16).padStart(cp > 0xffff ? 5 : 4, '0'), upper);
  return `\\u{${hex}}`;
}

function pythonEscape(cp: number, upper = true): string {
  const hex = caseHex(cp.toString(16).padStart(cp > 0xffff ? 8 : 4, '0'), upper);
  return cp > 0xffff ? `\\U${hex}` : `\\u${hex}`;
}

function cssEscape(cp: number, upper = true): string {
  const hex = caseHex(cp.toString(16).padStart(cp > 0xffff ? 6 : 4, '0'), upper);
  return `\\${hex} `;
}

function htmlHexEscape(cp: number, upper = true): string {
  const hex = cp.toString(16);
  const s = `&#x${hex};`;
  return upper ? `&#x${hex.toUpperCase()};` : s.toLowerCase();
}

function htmlDecEscape(cp: number): string {
  return `&#${cp};`;
}

function uplusEscape(cp: number): string {
  return `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
}

function urlEscape(text: string): string {
  return Array.from(new TextEncoder().encode(text), (b) => {
    const ch = String.fromCharCode(b);
    if (/[A-Za-z0-9\-_.!~*'()]/.test(ch)) return ch;
    return '%' + b.toString(16).toUpperCase().padStart(2, '0');
  }).join('');
}

export function isInvisibleCodePoint(cp: number): boolean {
  return (
    cp <= 0x1f ||
    cp === 0x7f ||
    cp === 0xad ||
    cp === 0x00a0 ||
    (cp >= 0x200b && cp <= 0x200f) ||
    (cp >= 0x2028 && cp <= 0x202e) ||
    (cp >= 0x2060 && cp <= 0x2069) ||
    cp === 0xfeff
  );
}

export function displayCodePoint(ch: string, cp: number): string {
  if (cp === 0x20) return 'SP';
  if (cp === 0x09) return 'TAB';
  if (cp === 0x0a) return 'LF';
  if (cp === 0x0d) return 'CR';
  if (cp === 0x00a0) return 'NBSP';
  if (cp === 0x00ad) return 'SHY';
  if (cp === 0x200b) return 'ZWSP';
  if (cp === 0x200c) return 'ZWNJ';
  if (cp === 0x200d) return 'ZWJ';
  if (cp === 0x200e) return 'LRM';
  if (cp === 0x200f) return 'RLM';
  if (cp === 0x2028) return 'LSEP';
  if (cp === 0x2029) return 'PSEP';
  if (cp === 0xfeff) return 'BOM';
  if (cp <= 0x1f || cp === 0x7f || (cp >= 0x200b && cp <= 0x2069)) return `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
  return ch;
}

export function codePointRange(cp: number): string {
  if (cp <= 0x1f || cp === 0x7f) return 'Control';
  if (cp <= 0x7e) return 'ASCII';
  if (cp <= 0xff) return 'Latin-1';
  if (cp <= 0x24f) return 'Latin Extended';
  if (cp >= 0x370 && cp <= 0x3ff) return 'Greek';
  if (cp >= 0x400 && cp <= 0x4ff) return 'Cyrillic';
  if (cp >= 0x590 && cp <= 0x5ff) return 'Hebrew';
  if (cp >= 0x600 && cp <= 0x6ff) return 'Arabic';
  if (cp >= 0x900 && cp <= 0x97f) return 'Devanagari';
  if (cp >= 0x2000 && cp <= 0x206f) return 'General Punctuation';
  if (cp >= 0x2190 && cp <= 0x21ff) return 'Arrows';
  if (cp >= 0x2600 && cp <= 0x27bf) return 'Symbols / Dingbats';
  if (cp >= 0x1f300 && cp <= 0x1faff) return 'Emoji';
  if (cp >= 0x4e00 && cp <= 0x9fff) return 'CJK';
  if (cp >= 0x3040 && cp <= 0x30ff) return 'Kana';
  if (cp >= 0xac00 && cp <= 0xd7af) return 'Hangul';
  if (cp >= 0xe000 && cp <= 0xf8ff) return 'Private Use';
  return 'Unicode';
}

export function unicodeCharRow(ch: string, index: number): UnicodeCharRow {
  const cp = ch.codePointAt(0)!;
  return {
    index,
    char: ch,
    display: displayCodePoint(ch, cp),
    codePoint: cp,
    hex: hexOf(cp),
    uplus: uplusEscape(cp),
    decimal: cp,
    utf8: utf8Hex(cp),
    utf16: utf16Units(cp),
    js: jsEscape(cp),
    es6: es6Escape(cp),
    htmlHex: htmlHexEscape(cp),
    htmlDec: htmlDecEscape(cp),
    python: pythonEscape(cp),
    css: cssEscape(cp),
    range: codePointRange(cp),
    invisible: isInvisibleCodePoint(cp),
  };
}

export function inspectUnicodeText(text: string): {
  rows: UnicodeCharRow[];
  total: number;
  truncated: boolean;
  invisibleCount: number;
  astralCount: number;
  utf8Bytes: number;
} {
  const chars = Array.from(text);
  let invisibleCount = 0;
  let astralCount = 0;
  let totalBytes = 0;
  for (const ch of chars) {
    const cp = ch.codePointAt(0)!;
    if (isInvisibleCodePoint(cp)) invisibleCount++;
    if (cp > 0xffff) astralCount++;
    totalBytes += new TextEncoder().encode(ch).length;
  }
  const shown = chars.slice(0, MAX_INSPECT_ROWS);
  const rows = shown.map((ch, i) => unicodeCharRow(ch, i + 1));
  return {
    rows,
    total: chars.length,
    truncated: chars.length > shown.length,
    invisibleCount,
    astralCount,
    utf8Bytes: totalBytes,
  };
}

export function normalizeUnicodeText(text: string, form: NormalizationForm = 'none'): string {
  if (!form || form === 'none') return text;
  try {
    return text.normalize(form);
  } catch {
    return text;
  }
}

export function escapeToUnicode(text: string, opts: EscapeOptions = {}): EscapeResult {
  const format = opts.format ?? 'js';
  const scope = opts.scope ?? 'nonAscii';
  const upper = opts.uppercase !== false;
  const normalize = opts.normalize ?? 'none';
  const normalizedText = normalizeUnicodeText(text, normalize);
  const inputBytes = utf8Bytes(text);
  const rows: UnicodeCharRow[] = [];
  const charsAll = Array.from(normalizedText);
  let escapedCount = 0;
  let asciiCount = 0;
  let nonAsciiCount = 0;
  let astralCount = 0;
  let surrogatePairs = 0;
  let invisibleCount = 0;

  const outParts: string[] = [];

  if (format === 'uplus' || format === 'url') {
    for (const ch of charsAll) {
      const cp = ch.codePointAt(0)!;
      if (cp <= 0x7f) asciiCount++; else nonAsciiCount++;
      if (cp > 0xffff) { astralCount++; surrogatePairs++; }
      if (isInvisibleCodePoint(cp)) invisibleCount++;
      escapedCount++;
      if (rows.length < MAX_INSPECT_ROWS) rows.push(unicodeCharRow(ch, rows.length + 1));
    }
    const output = format === 'uplus'
      ? charsAll.map((ch) => uplusEscape(ch.codePointAt(0)!)).join(' ')
      : urlEscape(normalizedText);
    return {
      output,
      stats: {
        inputChars: text.length,
        inputBytes,
        outputBytes: utf8Bytes(output),
        codePoints: charsAll.length,
        escapedCount,
        asciiCount,
        nonAsciiCount,
        astralCount,
        surrogatePairs,
        invisibleCount,
        normalized: normalizedText !== text,
      },
      rows,
      rowsTotal: charsAll.length,
      truncated: charsAll.length > MAX_INSPECT_ROWS,
    };
  }

  for (let idx = 0; idx < charsAll.length; idx++) {
    const ch = charsAll[idx];
    const cp = ch.codePointAt(0)!;
    const isAscii = cp <= 0x7f;
    if (isAscii) asciiCount++; else nonAsciiCount++;
    if (cp > 0xffff) { astralCount++; surrogatePairs++; }
    if (isInvisibleCodePoint(cp)) invisibleCount++;
    if (rows.length < MAX_INSPECT_ROWS) rows.push(unicodeCharRow(ch, rows.length + 1));

    let shouldEscape = false;
    if (scope === 'all') shouldEscape = true;
    else if (scope === 'nonPrint') shouldEscape = !isAscii || cp < 0x20 || cp === 0x7f;
    else shouldEscape = !isAscii;

    if (!shouldEscape) {
      outParts.push(ch);
      continue;
    }
    escapedCount++;
    if (format === 'es6') outParts.push(es6Escape(cp, upper));
    else if (format === 'html') outParts.push(htmlHexEscape(cp, upper));
    else if (format === 'htmlDec') outParts.push(htmlDecEscape(cp));
    else if (format === 'python') outParts.push(pythonEscape(cp, upper));
    else if (format === 'css') {
      const next = charsAll[idx + 1];
      const needsSpace = !!next && /[0-9a-fA-F\s]/.test(next);
      outParts.push(cssEscape(cp, upper).trimEnd() + (needsSpace ? ' ' : ''));
    }
    else outParts.push(jsEscape(cp, upper));
  }

  const output = outParts.join('');
  return {
    output,
    stats: {
      inputChars: text.length,
      inputBytes,
      outputBytes: utf8Bytes(output),
      codePoints: charsAll.length,
      escapedCount,
      asciiCount,
      nonAsciiCount,
      astralCount,
      surrogatePairs,
      invisibleCount,
      normalized: normalizedText !== text,
    },
    rows,
    rowsTotal: charsAll.length,
    truncated: charsAll.length > MAX_INSPECT_ROWS,
  };
}

export function unicodeLineColumnAt(text: string, pos: number): { line: number; column: number } {
  const clamped = Math.max(0, Math.min(pos, text.length));
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < clamped; i++) {
    if (text[i] === '\n') { line++; lineStart = i + 1; }
  }
  return { line, column: clamped - lineStart + 1 };
}

export function unicodeErrorSnippet(text: string, pos: number): string {
  const clamped = Math.max(0, Math.min(pos, text.length));
  const { line, column } = unicodeLineColumnAt(text, clamped);
  const lines = text.split('\n');
  const start = Math.max(0, line - 2);
  const end = Math.min(lines.length - 1, line + 1);
  const width = String(end + 1).length;
  const out: string[] = [];
  for (let i = start; i <= end; i++) {
    const raw = lines[i] ?? '';
    const clipped = raw.length > 160 ? raw.slice(0, 160) + '…' : raw;
    out.push(`${i === line - 1 ? '>' : ' '} ${String(i + 1).padStart(width, ' ')} | ${clipped}`);
    if (i === line - 1) {
      const caretAt = Math.max(1, Math.min(column, clipped.length + 1));
      out.push(`  ${' '.repeat(width)} | ${' '.repeat(caretAt - 1)}^`);
    }
  }
  return out.join('\n');
}

function isHex(ch: string | undefined): boolean {
  return !!ch && /[0-9a-fA-F]/.test(ch);
}

function isHexDigitString(s: string): boolean {
  return /^[0-9a-fA-F]+$/.test(s);
}

function isScalar(cp: number): boolean {
  return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff);
}

export function decodeUnicodeText(input: string, opts: DecodeOptions = {}): DecodeResult {
  const decodePercent = opts.decodePercent !== false;
  const problems: DecodeProblem[] = [];
  const byType: Record<string, number> = {};
  const warnings: string[] = [];
  let replacements = 0;
  let out = '';
  let i = 0;
  const n = input.length;

  const addProblem = (message: string, position: number) => {
    const { line, column } = unicodeLineColumnAt(input, position);
    problems.push({ message, position, line, column });
  };
  const countType = (type: string) => {
    replacements++;
    byType[type] = (byType[type] || 0) + 1;
  };

  while (i < n) {
    const ch = input[i];

    if (ch === '\\') {
      const next = input[i + 1];
      if (next === '\\') {
        out += '\\';
        i += 2;
        continue;
      }
      if (next === 'u') {
        if (input[i + 2] === '{') {
          const close = input.indexOf('}', i + 3);
          if (close === -1) {
            addProblem('Unclosed \\u{…} escape — expected a closing } after the hex digits.', i);
            i += 2;
            continue;
          }
          const hex = input.slice(i + 3, close);
          if (!hex || hex.length > 6 || !isHexDigitString(hex)) {
            addProblem(`Invalid \\u{${hex}} escape — use 1 to 6 hex digits inside the braces.`, i);
          } else {
            const cp = parseInt(hex, 16);
            if (!isScalar(cp)) {
              addProblem(`Code point ${uplusEscape(cp)} is outside the Unicode scalar range U+0000–U+10FFFF.`, i);
            } else {
              out += String.fromCodePoint(cp);
              countType('es6');
            }
          }
          i = close + 1;
          continue;
        }
        const hex = input.slice(i + 2, i + 6);
        if (hex.length < 4 || !isHexDigitString(hex)) {
          addProblem('Incomplete or invalid \\uXXXX escape — expected 4 hex digits after \\u.', i);
          i += 2;
          continue;
        }
        const cp = parseInt(hex, 16);
        if (cp >= 0xd800 && cp <= 0xdbff) {
          const nextSeq = input.slice(i + 6, i + 12);
          if (/^\\u[dD][cC-fF][0-9a-fA-F]{2}$/.test(nextSeq)) {
            const lo = parseInt(nextSeq.slice(2), 16);
            const full = 0x10000 + ((cp - 0xd800) << 10) + (lo - 0xdc00);
            out += String.fromCodePoint(full);
            countType('jsPair');
            i += 12;
            continue;
          }
          addProblem(`Lone high surrogate ${'\\u' + hex.toUpperCase()} — a low surrogate (\\uDC00–\\uDFFF) must follow it.`, i);
          out += '\uFFFD';
          i += 6;
          continue;
        }
        if (cp >= 0xdc00 && cp <= 0xdfff) {
          addProblem(`Lone low surrogate ${'\\u' + hex.toUpperCase()} — it must follow a high surrogate (\\uD800–\\uDBFF).`, i);
          out += '\uFFFD';
          i += 6;
          continue;
        }
        out += String.fromCharCode(cp);
        countType('js');
        i += 6;
        continue;
      }
      if (next === 'U') {
        const hex = input.slice(i + 2, i + 10);
        if (hex.length < 8 || !isHexDigitString(hex)) {
          addProblem('Incomplete or invalid \\UXXXXXXXX escape — expected 8 hex digits after \\U.', i);
          i += 2;
          continue;
        }
        const cp = parseInt(hex, 16);
        if (!isScalar(cp)) {
          addProblem(`Code point ${uplusEscape(cp)} is outside the Unicode scalar range U+0000–U+10FFFF.`, i);
        } else {
          out += String.fromCodePoint(cp);
          countType('python');
        }
        i += 10;
        continue;
      }
      if (next === 'x') {
        const hex = input.slice(i + 2, i + 4);
        if (hex.length < 2 || !isHexDigitString(hex)) {
          addProblem('Incomplete or invalid \\xXX escape — expected 2 hex digits after \\x.', i);
          i += 2;
          continue;
        }
        out += String.fromCharCode(parseInt(hex, 16));
        countType('hex');
        i += 4;
        continue;
      }
      if (isHex(next)) {
        let j = i + 1;
        while (j < n && j < i + 7 && isHex(input[j])) j++;
        const hex = input.slice(i + 1, j);
        const cp = parseInt(hex, 16);
        if (!isScalar(cp)) {
          addProblem(`CSS escape ${input.slice(i, j)} is outside the Unicode scalar range U+0000–U+10FFFF.`, i);
        } else {
          out += String.fromCodePoint(cp);
          countType('css');
        }
        if (input[j] === ' ' || input[j] === '\t') j++;
        i = j;
        continue;
      }
      // Not a Unicode escape we recognise (e.g. \n, \t, C:\Users): keep it as written.
      out += ch;
      i++;
      continue;
    }

    if (ch === 'U' && input[i + 1] === '+') {
      let j = i + 2;
      while (j < n && j < i + 8 && isHex(input[j])) j++;
      const hex = input.slice(i + 2, j);
      if (!hex) {
        out += ch;
        i++;
        continue;
      }
      if (isHex(input[j])) {
        addProblem('U+ code point has more than 6 hex digits.', i);
        i = j;
        continue;
      }
      const cp = parseInt(hex, 16);
      if (!isScalar(cp)) {
        addProblem(`Code point ${uplusEscape(cp)} is outside the Unicode scalar range U+0000–U+10FFFF.`, i);
      } else {
        out += String.fromCodePoint(cp);
        countType('uplus');
      }
      i = j;
      continue;
    }

    if (ch === '&' && input[i + 1] === '#') {
      const isHexForm = input[i + 2] === 'x' || input[i + 2] === 'X';
      const startDigits = i + (isHexForm ? 3 : 2);
      let j = startDigits;
      while (j < n && (isHexForm ? isHex(input[j]) : /[0-9]/.test(input[j]))) j++;
      const digits = input.slice(startDigits, j);
      if (!digits) {
        addProblem(`HTML numeric entity is missing ${isHexForm ? 'hex' : 'decimal'} digits after ${isHexForm ? '&#x' : '&#'}.`, i);
        i += 2;
        continue;
      }
      if (input[j] !== ';') {
        addProblem(`HTML entity ${input.slice(i, j)} is missing a closing semicolon.`, i);
        i = j;
        continue;
      }
      const cp = parseInt(digits, isHexForm ? 16 : 10);
      if (!isScalar(cp)) {
        addProblem(`HTML entity ${input.slice(i, j + 1)} is outside the Unicode scalar range U+0000–U+10FFFF.`, i);
      } else {
        out += String.fromCodePoint(cp);
        countType(isHexForm ? 'htmlHex' : 'htmlDec');
      }
      i = j + 1;
      continue;
    }

    if (ch === '%' && decodePercent) {
      if ((input[i + 1] === 'u' || input[i + 1] === 'U') && isHexDigitString(input.slice(i + 2, i + 6)) && input.slice(i + 2, i + 6).length === 4) {
        out += String.fromCharCode(parseInt(input.slice(i + 2, i + 6), 16));
        countType('percentU');
        i += 6;
        continue;
      }
      if (isHex(input[i + 1]) && isHex(input[i + 2])) {
        let j = i;
        const bytes: number[] = [];
        while (input[j] === '%' && isHex(input[j + 1]) && isHex(input[j + 2])) {
          bytes.push(parseInt(input.slice(j + 1, j + 3), 16));
          j += 3;
        }
        try {
          const decoded = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
          out += decoded;
          countType('percent');
          i = j;
          continue;
        } catch {
          addProblem(`Percent-encoded bytes "${input.slice(i, j)}" are not valid UTF-8.`, i);
          i = j;
          continue;
        }
      }
    }

    out += ch;
    i++;
  }

  if (problems.length > 0) {
    const first = problems[0];
    return {
      ok: false,
      message: first.message,
      position: first.position,
      line: first.line,
      column: first.column,
      snippet: unicodeErrorSnippet(input, first.position),
      problems,
    };
  }

  if (replacements === 0) warnings.push('No escape sequences were found — the input is shown unchanged.');
  return { ok: true, output: out, replacements, byType, warnings };
}

export function unicodeDownloadName(fileName: string, mode: UnicodeMode): string {
  const suffix = mode === 'encode' ? 'escaped' : 'decoded';
  const fallback = `text.${suffix}.txt`;
  if (!fileName) return fallback;
  let base = fileName.trim();
  base = base.replace(/\.(escaped|decoded)\.txt$/i, '').replace(/\.txt$/i, '');
  base = base.replace(/\.[A-Za-z0-9]{1,10}$/, '');
  if (!base) base = 'text';
  return `${base}.${suffix}.txt`;
}

export function unicodeInspectorTsv(rows: UnicodeCharRow[]): string {
  const header = ['#', 'Char', 'Display', 'Code point', 'Decimal', 'UTF-8', 'UTF-16', 'JS escape', 'HTML hex', 'HTML decimal', 'CSS', 'Python', 'Range'].join('\t');
  const lines = rows.map((r) => [
    r.index,
    r.display,
    r.invisible ? 'invisible/control' : '',
    r.uplus,
    r.decimal,
    r.utf8,
    r.utf16,
    r.js,
    r.htmlHex,
    r.htmlDec,
    r.css.trim(),
    r.python,
    r.range,
  ].join('\t'));
  return [header, ...lines].join('\n') + '\n';
}
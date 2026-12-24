// JSON repair — best-effort recovery of broken JSON pasted from logs, API
// responses, chat messages, JS object literals or truncated streams.
// Pure string logic, no DOM: runs the same in the browser and in node tests.

export type JsonFixKind =
  | 'comments'
  | 'quotes'
  | 'strings'
  | 'literals'
  | 'keys'
  | 'commas'
  | 'missing-commas'
  | 'brackets'
  | 'truncated'
  | 'trailing'
  | 'wrapper'
  | 'control-chars';

export type JsonFix = { kind: JsonFixKind; label: string; count: number };

export type JsonRepairSuccess = {
  ok: true;
  value: unknown;
  output: string;
  fixes: JsonFix[];
  warnings: string[];
  changed: boolean;
};

export type JsonRepairFailure = {
  ok: false;
  error: string;
  fixes: JsonFix[];
  warnings: string[];
};

export type JsonRepairResult = JsonRepairSuccess | JsonRepairFailure;

type Counter = Map<JsonFixKind, number>;

const LABELS: Record<JsonFixKind, string> = {
  comments: 'Removed JavaScript comments',
  quotes: 'Converted smart quotes and single-quoted strings',
  strings: 'Escaped raw control characters inside strings',
  literals: 'Replaced Python / JavaScript literals (True, False, None, NaN…)',
  keys: 'Quoted unquoted object keys',
  commas: 'Removed trailing commas',
  'missing-commas': 'Inserted missing commas',
  brackets: 'Closed missing brackets and braces',
  truncated: 'Completed truncated input',
  trailing: 'Removed text after the JSON value',
  wrapper: 'Wrapped multiple JSON values in an array',
  'control-chars': 'Normalised invisible characters',
};

const bump = (c: Counter, k: JsonFixKind, n = 1) => c.set(k, (c.get(k) ?? 0) + n);
const toFixes = (c: Counter): JsonFix[] =>
  [...c.entries()].map(([kind, count]) => ({ kind, label: LABELS[kind], count }));

function stripBomAndInvisible(input: string, c: Counter): string {
  let out = input;
  if (out.charCodeAt(0) === 0xfeff) out = out.slice(1);
  // Zero-width characters and non-breaking spaces sneak in when copying from
  // web pages and chat apps; they look like whitespace but break JSON.parse.
  const cleaned = out.replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '').replace(/\u00a0/g, ' ');
  if (cleaned !== out) bump(c, 'control-chars');
  return cleaned;
}

function normaliseSmartQuotes(input: string, c: Counter): string {
  const map: Record<string, string> = {
    '\u2018': "'", '\u2019': "'", '\u201a': "'", '\u201b': "'", '\u2032': "'",
    '\u201c': '"', '\u201d': '"', '\u201e': '"', '\u201f': '"', '\u2033': '"',
  };
  let out = '';
  let hits = 0;
  for (const ch of input) {
    const r = map[ch];
    if (r) { out += r; hits++; } else out += ch;
  }
  if (hits) bump(c, 'quotes', hits);
  return out;
}

const LITERALS: Record<string, string> = {
  True: 'true', False: 'false', None: 'null', NULL: 'null',
  undefined: 'null', NaN: 'null', Infinity: 'null',
  YES: 'true', NO: 'false',
};

/**
 * One pass over the source:
 *  - strips // and /* *\/ comments outside strings
 *  - converts single-quoted strings to double-quoted JSON strings
 *  - escapes raw newlines / tabs / control chars inside double-quoted strings
 *  - replaces Python literals (True, False, None) and JS-only values (NaN, Infinity)
 */
function normalisePass(input: string, c: Counter, warnings: string[]): string {
  let out = '';
  let i = 0;
  const n = input.length;
  while (i < n) {
    const ch = input[i];

    // Comments outside strings
    if (ch === '/' && input[i + 1] === '/') {
      while (i < n && input[i] !== '\n') i++;
      bump(c, 'comments');
      out += '\n';
      continue;
    }
    if (ch === '/' && input[i + 1] === '*') {
      i += 2;
      while (i < n && !(input[i] === '*' && input[i + 1] === '/')) i++;
      i = Math.min(n, i + 2);
      bump(c, 'comments');
      out += ' ';
      continue;
    }

    if (ch === '"') {
      out += '"';
      i++;
      let escapedCtrl = 0;
      while (i < n) {
        const d = input[i];
        if (d === '\\') {
          // keep escape sequence as-is, except line continuation
          if (input[i + 1] === '\n') { i += 2; continue; }
          if (input[i + 1] === '\r') { i += input[i + 2] === '\n' ? 3 : 2; continue; }
          out += d + (input[i + 1] ?? '');
          i += 2;
          continue;
        }
        if (d === '"') { out += '"'; i++; break; }
        if (d === '\n') { out += '\\n'; escapedCtrl++; i++; continue; }
        if (d === '\r') { out += input[i + 1] === '\n' ? '' : '\\r'; i += input[i + 1] === '\n' ? 2 : 1; continue; }
        if (d === '\t') { out += '\\t'; escapedCtrl++; i++; continue; }
        const code = d.charCodeAt(0);
        if (code < 0x20) { out += '\\u' + code.toString(16).padStart(4, '0'); escapedCtrl++; i++; continue; }
        out += d;
        i++;
      }
      if (escapedCtrl) bump(c, 'strings', escapedCtrl);
      continue;
    }

    if (ch === "'") {
      // single-quoted string → double-quoted JSON string
      i++;
      let body = '';
      let closed = false;
      while (i < n) {
        const d = input[i];
        if (d === '\\') {
          const e = input[i + 1] ?? '';
          if (e === "'") { body += "'"; i += 2; continue; }
          if (e === '"') { body += '\\"'; i += 2; continue; }
          if (e === '\n') { i += 2; continue; }
          if (e === '\r') { i += input[i + 2] === '\n' ? 3 : 2; continue; }
          if (e === '`') { body += '`'; i += 2; continue; }
          body += '\\' + e; // keep \n, \t, \uXXXX, \\, etc.
          i += 2;
          continue;
        }
        if (d === "'") { closed = true; i++; break; }
        if (d === '"') { body += '\\"'; i++; continue; }
        if (d === '\n') { body += '\\n'; i++; continue; }
        if (d === '\r') { body += input[i + 1] === '\n' ? '' : '\\r'; i += input[i + 1] === '\n' ? 2 : 1; continue; }
        if (d === '\t') { body += '\\t'; i++; continue; }
        const code = d.charCodeAt(0);
        if (code < 0x20) { body += '\\u' + code.toString(16).padStart(4, '0'); i++; continue; }
        body += d;
        i++;
      }
      // An unclosed single quote could be an apostrophe in a bare word like `it's`
      // or a truncated string. We still convert it; the truncation step closes it.
      if (!closed) bump(c, 'truncated');
      out += '"' + body + '"';
      bump(c, 'quotes');
      continue;
    }

    // Identifiers / literals
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(input[j])) j++;
      const word = input.slice(i, j);
      if (word in LITERALS) {
        if (word === 'NaN' || word === 'Infinity' || word === 'undefined') {
          warnings.push(`Replaced ${word} with null — JSON has no ${word} value.`);
        }
        out += LITERALS[word];
        bump(c, 'literals');
      } else {
        out += word;
      }
      i = j;
      continue;
    }

    out += ch;
    i++;
  }
  return out;
}

/** Quote unquoted object keys: { key: 1, 'a-b': 2 } or { foo_bar: 3 }. */
function quoteKeys(input: string, c: Counter): string {
  let out = '';
  let i = 0;
  const n = input.length;
  let lastSignificant = '';
  while (i < n) {
    const ch = input[i];
    if (ch === '"') {
      // copy whole string
      let j = i + 1;
      while (j < n) {
        if (input[j] === '\\') { j += 2; continue; }
        if (input[j] === '"') { j++; break; }
        j++;
      }
      out += input.slice(i, j);
      i = j;
      lastSignificant = '"';
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(input[j])) j++;
      const word = input.slice(i, j);
      let k = j;
      while (k < n && /\s/.test(input[k])) k++;
      const isKey = input[k] === ':' && (lastSignificant === '{' || lastSignificant === ',');
      const isLiteral = word === 'true' || word === 'false' || word === 'null';
      if (isKey && !isLiteral) {
        out += '"' + word + '"';
        bump(c, 'keys');
      } else {
        out += word;
      }
      lastSignificant = 'a';
      i = j;
      continue;
    }
    if (!/\s/.test(ch)) lastSignificant = ch;
    out += ch;
    i++;
  }
  return out;
}

/** Remove commas directly before } or ], and insert obviously missing commas between values/keys. */
function fixCommas(input: string, c: Counter): string {
  // pass 1: trailing commas (outside strings)
  let out = '';
  let i = 0;
  const n = input.length;
  while (i < n) {
    const ch = input[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < n) {
        if (input[j] === '\\') { j += 2; continue; }
        if (input[j] === '"') { j++; break; }
        j++;
      }
      out += input.slice(i, j);
      i = j;
      continue;
    }
    if (ch === ',') {
      let j = i + 1;
      while (j < n && /\s/.test(input[j])) j++;
      if (input[j] === '}' || input[j] === ']') {
        bump(c, 'commas');
        i++;
        continue;
      }
    }
    out += ch;
    i++;
  }

  // pass 2: missing comma between a finished value and the next key/value.
  // Examples: {"a": 1 "b": 2}  |  {"a": "x"\n"b": 2}  |  [1 2 3]
  const stringRe = '"(?:[^"\\\\]|\\\\.)*"';
  const re1 = new RegExp(`((?:${stringRe}|\\btrue\\b|\\bfalse\\b|\\bnull\\b|-?\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?|[}\\]]))(\\s+)(?=${stringRe}\\s*:)`, 'g');
  let next = out.replace(re1, (_m, val: string, ws: string) => {
    bump(c, 'missing-commas');
    return val + ',' + ws;
  });
  // [1 2 3] or ["a" "b"]
  const re2 = new RegExp(`(\\btrue\\b|\\bfalse\\b|\\bnull\\b|-?\\d+(?:\\.\\d+)?|${stringRe})(\\s+)(?=(?:${stringRe}|-?\\d|\\{|\\[|\\btrue\\b|\\bfalse\\b|\\bnull\\b))`, 'g');
  next = replaceOutsideStrings(next, re2, (_m, a: string, ws: string) => {
    bump(c, 'missing-commas');
    return a + ',' + ws;
  });
  return next;
}

/** Apply a regex only to text segments outside double-quoted strings. */
function replaceOutsideStrings(text: string, re: RegExp, fn: (...args: string[]) => string): string {
  let out = '';
  let i = 0;
  const n = text.length;
  let plainStart = 0;
  const flush = (end: number) => {
    if (end <= plainStart) return;
    out += text.slice(plainStart, end).replace(re, fn as any);
  };
  while (i < n) {
    if (text[i] === '"') {
      flush(i);
      let j = i + 1;
      while (j < n) {
        if (text[j] === '\\') { j += 2; continue; }
        if (text[j] === '"') { j++; break; }
        j++;
      }
      out += text.slice(i, j);
      i = j;
      plainStart = j;
      continue;
    }
    i++;
  }
  flush(n);
  return out;
}

type StackItem = { ch: '{' | '['; index: number };

/** Find where the first top-level value ends (balanced), ignoring strings. */
function balancedEnd(text: string): number {
  let depth = 0;
  let inStr = false;
  let started = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (ch === '\\') { i++; continue; }
      if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; started = true; continue; }
    if (ch === '{' || ch === '[') { depth++; started = true; continue; }
    if (ch === '}' || ch === ']') {
      depth--;
      if (depth === 0) return i + 1;
      continue;
    }
    if (!/\s/.test(ch)) started = true;
  }
  return -1;
}

/** Close strings and brackets left open by a truncated payload. */
function closeTruncated(input: string, c: Counter): string {
  let text = input.replace(/\s+$/, '');
  if (!text) return text;

  const stack: StackItem[] = [];
  let inStr = false;
  let escaped = false;
  let lastSig = '';
  let lastStringStart = -1;
  let lastStringEnd = -1;
  let lastStringWasKey = false;
  let lastSignificantIndex = -1;

  // First scan to find unclosed state
  let openStringAtEnd = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (escaped) { escaped = false; continue; }
      if (ch === '\\') { escaped = true; continue; }
      if (ch === '"') {
        inStr = false;
        lastStringEnd = i;
        lastSignificantIndex = i;
        lastSig = '"';
        let k = i + 1;
        while (k < text.length && /\s/.test(text[k])) k++;
        lastStringWasKey = text[k] === ':';
      }
      continue;
    }
    if (ch === '"') {
      inStr = true;
      lastStringStart = i;
      continue;
    }
    if (ch === '{' || ch === '[') {
      stack.push({ ch, index: i });
      lastSig = ch;
      lastSignificantIndex = i;
      continue;
    }
    if (ch === '}' || ch === ']') {
      stack.pop();
      lastSig = ch;
      lastSignificantIndex = i;
      continue;
    }
    if (!/\s/.test(ch)) {
      lastSig = ch;
      lastSignificantIndex = i;
    }
  }
  openStringAtEnd = inStr;

  let added = 0;
  if (openStringAtEnd) {
    text += '"';
    added++;
    lastSig = '"';
    // Was this string a key (object context, not followed by colon)? We treat
    // a freshly opened string at EOF as a value unless it directly follows { or ,
    const before = text.slice(0, lastStringStart).replace(/\s+$/, '');
    const prev = before[before.length - 1];
    if (prev === '{' || prev === ',') {
      text += ':null';
      added++;
    }
  }

  // Strip dangling commas / colons / keys at the very end before closing.
  let guard = 0;
  while (guard++ < 20) {
    const trimmed = text.replace(/\s+$/, '');
    const last = trimmed[trimmed.length - 1];
    if (last === ',') { text = trimmed.slice(0, -1); added++; continue; }
    if (last === ':') { text = trimmed + ' null'; added++; continue; }
    // dangling key inside an object: {"a":1,"b" → {"a":1,"b":null
    if (stack[stack.length - 1]?.ch === '{' && /([,{])\s*"(?:[^"\\]|\\.)*"$/.test(trimmed)) {
      text = trimmed + ':null'; added++; continue;
    }
    break;
  }

  if (stack.length) {
    for (let k = stack.length - 1; k >= 0; k--) {
      text += stack[k].ch === '{' ? '}' : ']';
      added++;
      bump(c, 'brackets');
    }
  } else if (added > 0) {
    bump(c, 'truncated');
  }
  return text;
}

function tryParse(text: string): { ok: true; value: unknown } | { ok: false; error: string } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'Invalid JSON' };
  }
}

function friendlyError(input: string, message: string): string {
  let pos: number | undefined;
  let m = /position (\d+)/i.exec(message);
  if (m) pos = Number(m[1]);
  m = /line (\d+) column (\d+)/i.exec(message);
  if (m && pos === undefined) {
    const line = Number(m[1]);
    const col = Number(m[2]);
    const lines = input.split('\n');
    pos = 0;
    for (let i = 0; i < line - 1 && i < lines.length; i++) pos += lines[i].length + 1;
    pos += col - 1;
  }
  if (pos !== undefined && pos >= 0) {
    const before = input.slice(0, pos);
    const line = before.split('\n').length;
    const col = pos - before.lastIndexOf('\n');
    return `${message.replace(/\s*\(line \d+ column \d+\)/i, '').replace(/\s*in JSON at position \d+/i, '')} (line ${line}, column ${col})`;
  }
  return message;
}

/**
 * Repair broken JSON. Never throws.
 * Options: `indent` for the formatted output (default 2), `sortKeys` unused.
 */
export function repairJson(input: string, opts: { indent?: number } = {}): JsonRepairResult {
  if (typeof input !== 'string' || !input.trim()) {
    return { ok: false, error: 'Paste some JSON first.', fixes: [], warnings: [] };
  }
  const indent = opts.indent ?? 2;
  const c: Counter = new Map();
  const warnings: string[] = [];
  const fixes = () => toFixes(c);

  const original = input;
  let text = stripBomAndInvisible(input.trim(), c);
  text = normaliseSmartQuotes(text, c);
  text = normalisePass(text, c, warnings);
  text = quoteKeys(text, c);
  text = fixCommas(text, c);

  // Happy path — the input was already valid (after normalisation).
  let parsed = tryParse(text);
  if (parsed.ok) {
    return finish(parsed.value, fixes(), warnings, original);
  }

  // Trailing junk after a complete value: { "a": 1 } trailing text
  const end = balancedEnd(text);
  const tail = end > 0 ? text.slice(end).trim() : '';
  // Multiple concatenated JSON values (NDJSON / pretty-printed objects one after another)
  if (end > 0 && (tail.startsWith('{') || tail.startsWith('['))) {
    const joined = text.replace(/([}\]])(\s*)(?=[{\[])/g, '$1,$2');
    const again = tryParse(`[${joined}]`);
    if (again.ok) {
      bump(c, 'wrapper');
      return finish(again.value, fixes(), warnings, original);
    }
  }
  // Trailing junk after a complete value: { "a": 1 } trailing text
  if (end > 0 && end < text.replace(/\s+$/, '').length && tail && !/^[\s}\]),;]*$/.test(tail)) {
    const trimmed = text.slice(0, end);
    const already = tryParse(trimmed);
    if (already.ok) {
      bump(c, 'trailing');
      return finish(already.value, fixes(), warnings, original);
    }
  }

  // Truncated input — close strings and brackets.
  const closed = closeTruncated(text, c);
  parsed = tryParse(closed);
  if (parsed.ok) {
    bump(c, 'truncated');
    return finish(parsed.value, fixes(), warnings, original);
  }

  // Wrapped in parentheses or followed by a semicolon: ({ "a": 1 }) or { "a": 1 };
  let cand = closed.trim().replace(/;+$/, '').trim();
  if (cand.startsWith('(') && cand.endsWith(')')) cand = cand.slice(1, -1).trim();
  if (cand !== closed.trim()) {
    const again = tryParse(cand);
    if (again.ok) {
      bump(c, 'trailing');
      return finish(again.value, fixes(), warnings, original);
    }
  }

  // Concatenated values that only appear after closing a truncated tail
  if (/[}\]]\s*[{\[]/.test(closed)) {
    const joined = closed.replace(/([}\]])(\s*)(?=[{\[])/g, '$1,$2');
    const again = tryParse(`[${joined}]`);
    if (again.ok) {
      bump(c, 'wrapper');
      return finish(again.value, fixes(), warnings, original);
    }
  }

  // Single-quoted strings may have failed because of unescaped inner quotes; last
  // resort: give the clearest error we can locate.
  return {
    ok: false,
    error: friendlyError(text, parsed.error),
    fixes: fixes(),
    warnings,
  };
}

function finish(value: unknown, fixes: JsonFix[], warnings: string[], _original: string): JsonRepairSuccess {
  const output = JSON.stringify(value, null, 2);
  return { ok: true, value, output, fixes, warnings, changed: fixes.length > 0 };
}

/** Compact one-line variant for quick copy. */
export function minifyJsonText(input: string, indent?: number): string | null {
  const r = repairJson(input, { indent });
  return r.ok ? JSON.stringify(r.value) : null;
}

/** Walk the parsed value and list the paths that were recovered — used for the UI summary. */
export function jsonShapeSummary(value: unknown): { type: string; keys?: number; items?: number } {
  if (value === null) return { type: 'null' };
  if (Array.isArray(value)) return { type: 'array', items: value.length };
  const t = typeof value;
  if (t === 'object') return { type: 'object', keys: Object.keys(value as object).length };
  return { type: t };
}
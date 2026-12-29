// JSON escape / unescape helpers — pure functions, no DOM.
// Used by JsonEscapeTool.astro (json-escape-unescape).

import { parseJson } from './json-format.ts';

export type EscapeAction = 'escape' | 'unescape' | 'minify' | 'format' | 'auto';
export type ResolvedAction = 'escape' | 'unescape' | 'minify' | 'format';

export interface EscapeOptions {
  /** Surround the result with double quotes so it is a complete JSON string literal. */
  wrap?: boolean;
  /** Encode characters above U+007E as \uXXXX (surrogate pairs for emoji). */
  escapeNonAscii?: boolean;
  /** Encode forward slashes as \/ (useful for embedding JSON in script tags). */
  escapeSlash?: boolean;
  /** Encode HTML-sensitive < > & as \u003c \u003e \u0026. */
  escapeHtml?: boolean;
  /** Indentation for the format action. */
  indent?: 2 | 4;
}

export interface EscapeSummary {
  quotes: number;
  backslashes: number;
  newlines: number;
  tabs: number;
  control: number;
  unicode: number;
  html: number;
  slashes: number;
  total: number;
}

export type EscapeOk = {
  ok: true;
  action: ResolvedAction;
  output: string;
  summary?: EscapeSummary;
  decoded?: number;
  unicodeDecoded?: number;
  chars: number;
  lines: number;
};

export type EscapeFail = {
  ok: false;
  message: string;
  line?: number;
  column?: number;
  snippet?: string;
};

export type EscapeResult = EscapeOk | EscapeFail;

/** Return the line of text plus one line of context and a caret under the column. */
export function escapeErrorSnippet(raw: string, line?: number, column?: number): string {
  if (!line || line < 1) return '';
  const rows = raw.replace(/\r\n?/g, '\n').split('\n');
  if (line > rows.length) return '';
  const from = Math.max(1, line - 1);
  const to = Math.min(rows.length, line + 1);
  const width = String(to).length;
  const out: string[] = [];
  for (let n = from; n <= to; n++) {
    out.push(`${String(n).padStart(width)} | ${rows[n - 1]}`);
    if (n === line && column && column > 0) out.push(`${' '.repeat(width)} | ${' '.repeat(column - 1)}^`);
  }
  return out.join('\n');
}

export function lineColumnAt(raw: string, index: number): { line: number; column: number } {
  const before = raw.slice(0, Math.max(0, Math.min(index, raw.length)));
  const rows = before.split('\n');
  return { line: rows.length, column: rows[rows.length - 1].length + 1 };
}

function failAt(raw: string, index: number, message: string): EscapeFail {
  const { line, column } = lineColumnAt(raw, index);
  return { ok: false, message, line, column, snippet: escapeErrorSnippet(raw, line, column) };
}

function hex4(code: number): string {
  return '\\u' + code.toString(16).padStart(4, '0');
}

/** Escape arbitrary text into the body of a JSON string literal, with counts of what changed. */
export function escapeJsonDetailed(input: string, opts: EscapeOptions = {}): { output: string; summary: EscapeSummary } {
  let output = '';
  const summary: EscapeSummary = { quotes: 0, backslashes: 0, newlines: 0, tabs: 0, control: 0, unicode: 0, html: 0, slashes: 0, total: 0 };
  for (const ch of input) {
    const code = ch.codePointAt(0)!;
    if (ch === '"') { output += '\\"'; summary.quotes++; summary.total++; }
    else if (ch === '\\') { output += '\\\\'; summary.backslashes++; summary.total++; }
    else if (ch === '\n') { output += '\\n'; summary.newlines++; summary.total++; }
    else if (ch === '\r') { output += '\\r'; summary.newlines++; summary.total++; }
    else if (ch === '\t') { output += '\\t'; summary.tabs++; summary.total++; }
    else if (ch === '\b') { output += '\\b'; summary.control++; summary.total++; }
    else if (ch === '\f') { output += '\\f'; summary.control++; summary.total++; }
    else if (code < 0x20) { output += hex4(code); summary.control++; summary.total++; }
    else if (ch === '/' && opts.escapeSlash) { output += '\\/'; summary.slashes++; summary.total++; }
    else if (opts.escapeHtml && (ch === '<' || ch === '>' || ch === '&')) { output += hex4(code); summary.html++; summary.total++; }
    else if (opts.escapeNonAscii && code > 0x7e) {
      if (code <= 0xffff) output += hex4(code);
      else {
        const cp = code - 0x10000;
        output += hex4(0xd800 + (cp >> 10)) + hex4(0xdc00 + (cp & 0x3ff));
      }
      summary.unicode++; summary.total++;
    } else output += ch;
  }
  if (opts.wrap) output = '"' + output + '"';
  return { output, summary };
}

/** Escape text into a JSON string body (or a quoted JSON string literal when wrap is true). */
export function escapeJsonString(input: string, opts: EscapeOptions = {}): string {
  return escapeJsonDetailed(input, opts).output;
}

/** Unescape a JSON string body or a full quoted JSON string literal. */
export function unescapeJsonString(raw: string): EscapeResult {
  const text = raw.trim();
  if (!text) return { ok: false, message: 'Paste an escaped JSON string first.' };
  const quoted = text.startsWith('"');
  if (quoted && (text.length < 2 || !text.endsWith('"'))) {
    return failAt(raw, raw.length, 'Missing closing double quote for the JSON string literal.');
  }
  const body = quoted ? text.slice(1, -1) : text;
  const offset = quoted ? Math.max(0, raw.indexOf('"')) + 1 : Math.max(0, raw.indexOf(text));
  let output = '';
  let decoded = 0;
  let unicodeDecoded = 0;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '"' && quoted) {
      return failAt(raw, offset + i, 'Unescaped double quote inside the string — write \\" instead.');
    }
    if (ch !== '\\') { output += ch; continue; }
    if (i + 1 >= body.length) return failAt(raw, offset + i, 'Trailing backslash — a JSON escape needs a character after \\.');
    const next = body[i + 1];
    switch (next) {
      case '"': output += '"'; break;
      case '\\': output += '\\'; break;
      case '/': output += '/'; break;
      case 'b': output += '\b'; break;
      case 'f': output += '\f'; break;
      case 'n': output += '\n'; break;
      case 'r': output += '\r'; break;
      case 't': output += '\t'; break;
      case 'u': {
        const hx = body.slice(i + 2, i + 6);
        if (!/^[0-9a-fA-F]{4}$/.test(hx)) return failAt(raw, offset + i, 'Invalid \\u escape — expected exactly four hex digits (for example \\u00e9).');
        output += String.fromCharCode(parseInt(hx, 16));
        unicodeDecoded++;
        decoded++;
        i += 4;
        break;
      }
      default:
        return failAt(raw, offset + i, 'Invalid escape sequence \\' + next + ' — JSON strings only allow \\" \\\\ \\/ \\b \\f \\n \\r \\t and \\uXXXX.');
    }
    if (next !== 'u') decoded++;
    i++;
  }
  return {
    ok: true,
    action: 'unescape',
    output,
    decoded,
    unicodeDecoded,
    chars: output.length,
    lines: output ? output.split('\n').length : 0,
  };
}

function resolveAction(raw: string, action: EscapeAction): ResolvedAction {
  if (action !== 'auto') return action;
  const t = raw.trim();
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) return 'unescape';
  let validJson = false;
  try { JSON.parse(t); validJson = true; } catch { /* not complete JSON */ }
  if (validJson) return 'escape';
  if (/\\["\\/bfnrtu]/.test(t)) return 'unescape';
  return 'escape';
}

/** Run one of the escape / unescape / minify / format actions with consistent errors. */
export function convertJsonEscape(raw: string, action: EscapeAction = 'escape', opts: EscapeOptions = {}): EscapeResult {
  if (!raw.trim()) return { ok: false, message: 'Paste some text or JSON first.' };
  const resolved = resolveAction(raw, action);
  if (resolved === 'escape') {
    const r = escapeJsonDetailed(raw, opts);
    return { ok: true, action: 'escape', output: r.output, summary: r.summary, chars: r.output.length, lines: r.output ? r.output.split('\n').length : 0 };
  }
  if (resolved === 'unescape') {
    const r = unescapeJsonString(raw);
    if (r.ok) return r;
    return r;
  }
  const parsed = parseJson(raw);
  if (!parsed.ok) {
    const line = parsed.line;
    const column = parsed.column;
    return {
      ok: false,
      message: parsed.message,
      line,
      column,
      snippet: escapeErrorSnippet(raw, line, column),
    };
  }
  const output = resolved === 'minify'
    ? JSON.stringify(parsed.value)
    : JSON.stringify(parsed.value, null, opts.indent === 4 ? 4 : 2);
  return {
    ok: true,
    action: resolved,
    output,
    chars: output.length,
    lines: output ? output.split('\n').length : 0,
  };
}

/** Suggested download filename for an action. */
export function escapeFileName(action: ResolvedAction): string {
  if (action === 'escape') return 'json-escaped.txt';
  if (action === 'unescape') return 'json-unescaped.txt';
  if (action === 'minify') return 'json-minified.json';
  return 'json-formatted.json';
}

/** Human-readable summary of what an escape pass changed. */
export function summaryText(s: EscapeSummary): string {
  const parts: string[] = [];
  if (s.quotes) parts.push(`${s.quotes} quote${s.quotes === 1 ? '' : 's'}`);
  if (s.backslashes) parts.push(`${s.backslashes} backslash${s.backslashes === 1 ? '' : 'es'}`);
  if (s.newlines) parts.push(`${s.newlines} line break${s.newlines === 1 ? '' : 's'}`);
  if (s.tabs) parts.push(`${s.tabs} tab${s.tabs === 1 ? '' : 's'}`);
  if (s.control) parts.push(`${s.control} control char${s.control === 1 ? '' : 's'}`);
  if (s.unicode) parts.push(`${s.unicode} non-ASCII char${s.unicode === 1 ? '' : 's'}`);
  if (s.html) parts.push(`${s.html} HTML char${s.html === 1 ? '' : 's'}`);
  if (s.slashes) parts.push(`${s.slashes} slash${s.slashes === 1 ? '' : 'es'}`);
  if (!parts.length) return 'Nothing needed escaping — the text is already safe inside a JSON string.';
  return 'Escaped ' + parts.join(', ') + '.';
}
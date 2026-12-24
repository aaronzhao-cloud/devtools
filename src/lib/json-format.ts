// JSON format / validate / minify helpers — pure functions, no DOM.
// Used by the JSON Formatter page and covered by a quick node test script.

export type Indent = 2 | 4 | 'tab';

export type ParseResult =
  | { ok: true; value: unknown }
  | { ok: false; message: string; line?: number; column?: number };

/** Parse JSON and, on failure, point at the line/column when the engine reports a position. */
/** Last-resort scanner: find the line/column of the first JSON syntax error
 *  when the engine's message carries no position (short inputs in V8). */
function locateJsonError(s: string): { line: number; column: number } | null {
  let i = 0;
  const fail = (): never => { throw 0; };
  const ws = () => { while (i < s.length && (s[i] === ' ' || s[i] === '\n' || s[i] === '\r' || s[i] === '\t')) i++; };
  const str = (): void => {
    if (s[i] !== '"') fail();
    i++;
    while (i < s.length) {
      const ch = s[i];
      if (ch === '\\') { i += 2; if (i > s.length) fail(); continue; }
      if (ch === '"') { i++; return; }
      if (ch < ' ') fail();
      i++;
    }
    fail();
  };
  const num = (): void => {
    const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(s.slice(i));
    if (!m || !m[0]) fail();
    i += m![0].length;
  };
  const val = (): void => {
    ws();
    const c = s[i];
    if (c === undefined) fail();
    if (c === '{') {
      i++; ws();
      if (s[i] === '}') { i++; return; }
      for (;;) {
        ws(); str(); ws();
        if (s[i] !== ':') fail();
        i++; val(); ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === '}') { i++; return; }
        fail();
      }
    }
    if (c === '[') {
      i++; ws();
      if (s[i] === ']') { i++; return; }
      for (;;) {
        val(); ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === ']') { i++; return; }
        fail();
      }
    }
    if (c === '"') { str(); return; }
    if (c === '-' || (c! >= '0' && c! <= '9')) { num(); return; }
    for (const lit of ['true', 'false', 'null']) {
      if (s.startsWith(lit, i)) { i += lit.length; return; }
    }
    fail();
  };
  const at = (idx: number) => {
    const before = s.slice(0, Math.min(idx, s.length));
    const lines = before.split('\n');
    return { line: lines.length, column: lines[lines.length - 1].length + 1 };
  };
  try {
    val();
    ws();
    if (i < s.length) return at(i);
    return null;
  } catch {
    return at(i);
  }
}

/** Parse JSON and, on failure, point at the line/column when the engine reports a position. */
export function parseJson(raw: string): ParseResult {
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const lc = /\(line (\d+) column (\d+)\)/i.exec(message);
    if (lc) return { ok: false, message, line: Number(lc[1]), column: Number(lc[2]) };
    const m = /position (\d+)/i.exec(message);
    if (m) {
      const idx = Math.min(Number(m[1]), raw.length);
      const before = raw.slice(0, idx);
      const lines = before.split('\n');
      return {
        ok: false,
        message,
        line: lines.length,
        column: lines[lines.length - 1].length + 1,
      };
    }
    const loc = locateJsonError(raw);
    if (loc) return { ok: false, message, line: loc.line, column: loc.column };
    return { ok: false, message };
  }
}

/** Recursively sort object keys (arrays keep their order). */
export function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort((a, b) => a.localeCompare(b))) {
      out[key] = sortKeysDeep(obj[key]);
    }
    return out;
  }
  return value;
}

const spaceOf = (indent: Indent) => (indent === 'tab' ? '\t' : indent);

/** Human-friendly formatting with indentation, optional key sorting. */
export function stringifyPretty(value: unknown, indent: Indent = 2, sortKeys = false): string {
  const v = sortKeys ? sortKeysDeep(value) : value;
  return JSON.stringify(v, null, spaceOf(indent));
}

export function stringifyMin(value: unknown, sortKeys = false): string {
  const v = sortKeys ? sortKeysDeep(value) : value;
  return JSON.stringify(v);
}

/** Byte length of a string in UTF-8 (for the "size" hint in the UI). */
export function byteLength(s: string): number {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
  return s.length;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}
/** Short, human-friendly parse error: drops V8's "in JSON at position … (line …)" tail. */
export function shortJsonError(message: string): string {
  const m = message
    .replace(/^JSON\.parse:\s*/i, '')
    .replace(/,\s*\.\.\.[\s\S]*$/i, '')
    .replace(/\s+is not valid JSON$/i, '')
    .replace(/^Unexpected token '(.)'/i, 'Unexpected token $1')
    .replace(/\s+in JSON at position \d+.*$/i, '')
    .replace(/\s+at position \d+.*$/i, '')
    .replace(/\s+at line \d+ column \d+.*$/i, '')
    .trim();
  return m || message;
}

export interface JsonStats {
  /** Number of key/value pairs inside objects. */
  keys: number;
  objects: number;
  arrays: number;
  /** Deepest container nesting; a flat object is depth 1, a scalar is 0. */
  maxDepth: number;
  /** Total number of scalar values (strings, numbers, booleans, null). */
  values: number;
}

export function analyzeJson(value: unknown): JsonStats {
  const stats: JsonStats = { keys: 0, objects: 0, arrays: 0, maxDepth: 0, values: 0 };
  const walk = (v: unknown, depth: number): void => {
    if (Array.isArray(v)) {
      stats.arrays++;
      const d = depth + 1;
      if (d > stats.maxDepth) stats.maxDepth = d;
      for (const item of v) walk(item, d);
      return;
    }
    if (v && typeof v === 'object') {
      stats.objects++;
      const d = depth + 1;
      if (d > stats.maxDepth) stats.maxDepth = d;
      const obj = v as Record<string, unknown>;
      for (const k of Object.keys(obj)) {
        stats.keys++;
        walk(obj[k], d);
      }
      return;
    }
    stats.values++;
  };
  walk(value, 0);
  return stats;
}

export type JsonNodeType = 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';

export interface JsonTreeNode {
  /** Key or index label; "$" for the root. */
  label: string;
  /** JavaScript-style path, e.g. $.orders[0].total */
  path: string;
  type: JsonNodeType;
  /** Compact scalar preview or container summary. */
  preview: string;
  /** Scalar value for search/copy; containers omit it. */
  value?: string;
  children?: JsonTreeNode[];
  /** Number of direct children (keys or items). */
  count: number;
}

export interface JsonTreeResult {
  root: JsonTreeNode;
  /** True when the document exceeded maxNodes and was cut off. */
  truncated: boolean;
  total: number;
}

const isIdent = (key: string) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key);

function joinPath(base: string, key: string | number): string {
  if (typeof key === 'number') return `${base}[${key}]`;
  return isIdent(key) ? `${base}.${key}` : `${base}[${JSON.stringify(key)}]`;
}

function previewScalar(v: unknown): string {
  if (v === null) return 'null';
  if (typeof v === 'string') {
    const s = JSON.stringify(v);
    return s.length > 64 ? `${s.slice(0, 61)}…"` : s;
  }
  return String(v);
}

/** Build a collapsible tree representation of a parsed JSON value. */
export function buildJsonTree(value: unknown, maxNodes = 6000): JsonTreeResult {
  let total = 0;
  let truncated = false;
  const build = (v: unknown, label: string, path: string): JsonTreeNode => {
    total++;
    if (total > maxNodes) {
      truncated = true;
      return { label, path, type: 'null', preview: '…', count: 0 };
    }
    if (Array.isArray(v)) {
      const children: JsonTreeNode[] = [];
      for (let i = 0; i < v.length; i++) {
        if (total > maxNodes) {
          truncated = true;
          break;
        }
        children.push(build(v[i], `[${i}]`, joinPath(path, i)));
      }
      return {
        label,
        path,
        type: 'array',
        preview: `${v.length} item${v.length === 1 ? '' : 's'}`,
        count: v.length,
        children,
      };
    }
    if (v && typeof v === 'object') {
      const obj = v as Record<string, unknown>;
      const keys = Object.keys(obj);
      const children: JsonTreeNode[] = [];
      for (const k of keys) {
        if (total > maxNodes) {
          truncated = true;
          break;
        }
        children.push(build(obj[k], k, joinPath(path, k)));
      }
      return {
        label,
        path,
        type: 'object',
        preview: `${keys.length} key${keys.length === 1 ? '' : 's'}`,
        count: keys.length,
        children,
      };
    }
    const type: JsonNodeType =
      v === null ? 'null' : typeof v === 'string' ? 'string' : typeof v === 'number' ? 'number' : 'boolean';
    return { label, path, type, preview: previewScalar(v), value: previewScalar(v), count: 0 };
  };
  const root = build(value, '$', '$');
  return { root, truncated, total: Math.min(total, maxNodes) };
}

export interface ErrorSnippet {
  line: number;
  column: number;
  /** Up to 2 lines before, the bad line, and 2 lines after. Tabs are expanded for display. */
  lines: { no: number; text: string; bad: boolean }[];
  /** Display column (1-based) after expanding tabs to 2 spaces. */
  displayColumn: number;
}

export function buildErrorSnippet(raw: string, line: number, column: number, context = 2): ErrorSnippet {
  const all = raw.split(/\r?\n/);
  const badIndex = Math.max(0, Math.min(all.length - 1, line - 1));
  const badRaw = all[badIndex] ?? '';
  const before = badRaw.slice(0, Math.max(0, column - 1));
  const displayColumn = before.replace(/\t/g, '  ').length + 1;
  const start = Math.max(0, badIndex - context);
  const end = Math.min(all.length, badIndex + context + 1);
  const lines: ErrorSnippet['lines'] = [];
  for (let i = start; i < end; i++) {
    const text = (all[i] ?? '').replace(/\t/g, '  ');
    lines.push({ no: i + 1, text: text.length > 240 ? `${text.slice(0, 237)}…` : text, bad: i === badIndex });
  }
  return { line, column, lines, displayColumn: Math.min(displayColumn, 241) };
}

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
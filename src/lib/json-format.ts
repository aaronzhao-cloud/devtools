// JSON format / validate / minify helpers — pure functions, no DOM.
// Used by the JSON Formatter page and covered by a quick node test script.

export type Indent = 2 | 4 | 'tab';

export type ParseResult =
  | { ok: true; value: unknown }
  | { ok: false; message: string; line?: number; column?: number };

/** Parse JSON and, on failure, point at the line/column when the engine reports a position. */
export function parseJson(raw: string): ParseResult {
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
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
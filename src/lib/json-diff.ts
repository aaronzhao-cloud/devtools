// Structural JSON diff — pure functions, no DOM.
// Produces a flat list of added / removed / changed entries (with JSONPath and JSON Pointer)
// plus a readable text form, an RFC 6902 JSON Patch, and helpers for a visual side-by-side diff.

export type DiffKind = 'added' | 'removed' | 'changed';

export interface DiffEntry {
  /** Human-readable path, e.g. $.user.name or $.items[2].id */
  path: string;
  /** RFC 6901 JSON Pointer, e.g. /user/name or /items/2/id */
  pointer: string;
  kind: DiffKind;
  before?: unknown;
  after?: unknown;
}

export interface PatchOperation {
  op: 'add' | 'remove' | 'replace';
  path: string;
  value?: unknown;
}

export interface DiffOptions {
  /**
   * Keys to ignore everywhere in the document, e.g. ['updatedAt', 'timestamp'].
   * Ignored keys are skipped whether they were added, removed or changed.
   */
  ignoreKeys?: string[];
  /** Match objects inside arrays by this key instead of by index (e.g. 'id'). */
  arrayKey?: string;
  /**
   * Auto-detect a shared identity key for arrays of objects (id, orderId, _id,
   * key, uuid, sku, slug, name). Reordered items then produce no false changes.
   */
  autoArrayKey?: boolean;
}

export type JsonTokenType = 'key' | 'string' | 'number' | 'boolean' | 'null' | 'punct' | 'plain';

export interface JsonToken {
  type: JsonTokenType;
  text: string;
}

export interface InlineSegment {
  type: 'same' | 'del' | 'add';
  text: string;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const escapePointer = (key: string) => key.replace(/~/g, '~0').replace(/\//g, '~1');

const isIdentifier = (key: string) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key);

function childPath(base: string, key: string): string {
  return isIdentifier(key) ? `${base}.${key}` : `${base}[${JSON.stringify(key)}]`;
}

const childPointer = (base: string, key: string | number) =>
  typeof key === 'number' ? `${base}/${key}` : `${base}/${escapePointer(key)}`;

const IDENTITY_PRIORITY = ['id', 'orderId', 'order_id', '_id', 'key', 'uuid', 'sku', 'slug', 'name'];

function scalarIdentity(value: unknown): string | null {
  if (typeof value === 'string') return `s:${value}`;
  if (typeof value === 'number') return `n:${value}`;
  if (typeof value === 'boolean') return `b:${value}`;
  if (value === null) return 'null';
  return null;
}

/** Collect a unique scalar key for every item, or null when the key is missing or duplicated. */
function collectUniqueKey(items: unknown[], key: string): Map<string, { item: Record<string, unknown>; index: number }> | null {
  if (!items.length) return null;
  const out = new Map<string, { item: Record<string, unknown>; index: number }>();
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!isPlainObject(item) || !Object.prototype.hasOwnProperty.call(item, key)) return null;
    const id = scalarIdentity(item[key]);
    if (id === null || out.has(id)) return null;
    out.set(id, { item, index: i });
  }
  return out;
}

/**
 * Pick a shared identity key for two arrays of objects. Only well-known keys
 * (id, orderId, _id, key, uuid, sku, slug, name) are auto-detected; anything
 * else must be entered explicitly so arbitrary values never hide real changes.
 */
export function detectArrayKey(a: unknown[], b: unknown[]): string | null {
  if (!a.length || !b.length) return null;
  if (!a.every(isPlainObject) || !b.every(isPlainObject)) return null;
  const bKeys = new Set(Object.keys(b[0]));
  for (const key of IDENTITY_PRIORITY) {
    if (!bKeys.has(key)) continue;
    if (!a.every((v) => Object.prototype.hasOwnProperty.call(v, key)) || !b.every((v) => Object.prototype.hasOwnProperty.call(v, key))) continue;
    if (collectUniqueKey(a, key) && collectUniqueKey(b, key)) return key;
  }
  return null;
}

/** Work out which array identity key to use for a pair of arrays. */
export function resolveArrayKey(a: unknown[], b: unknown[], opts: DiffOptions): string | null {
  if (opts.arrayKey && opts.arrayKey.trim()) {
    const key = opts.arrayKey.trim();
    return collectUniqueKey(a, key) && collectUniqueKey(b, key) ? key : null;
  }
  if (opts.autoArrayKey) return detectArrayKey(a, b);
  return null;
}

interface WalkOptions {
  ignore: Set<string>;
  arrayKey: string;
  autoArrayKey: boolean;
}

function walk(a: unknown, b: unknown, path: string, pointer: string, out: DiffEntry[], opts: WalkOptions): void {
  if (a === b) return;

  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) {
      if (opts.ignore.has(key)) continue;
      const inA = Object.prototype.hasOwnProperty.call(a, key);
      const inB = Object.prototype.hasOwnProperty.call(b, key);
      const cp = childPath(path, key);
      const cptr = childPointer(pointer, key);
      if (inA && inB) walk(a[key], b[key], cp, cptr, out, opts);
      else if (inB) out.push({ path: cp, pointer: cptr, kind: 'added', after: b[key] });
      else out.push({ path: cp, pointer: cptr, kind: 'removed', before: a[key] });
    }
    return;
  }

  if (Array.isArray(a) && Array.isArray(b)) {
    const identity = resolveArrayKey(a, b, opts);
    if (identity) {
      const aMap = collectUniqueKey(a, identity)!;
      const bMap = collectUniqueKey(b, identity)!;
      // Walk in the modified document's order; unmatched items in the
      // original become removals, unmatched items in the modified become adds.
      for (let j = 0; j < b.length; j++) {
        const bItem = b[j] as Record<string, unknown>;
        const id = scalarIdentity(bItem[identity])!;
        const pair = aMap.get(id);
        if (!pair) {
          out.push({
            path: `${path}[${j}]`,
            pointer: `${pointer}/${j}`,
            kind: 'added',
            after: bItem,
          });
        } else if (pair.item !== bItem) {
          walk(pair.item, bItem, `${path}[${j}]`, `${pointer}/${j}`, out, opts);
        }
      }
      for (let i = a.length - 1; i >= 0; i--) {
        const aItem = a[i] as Record<string, unknown>;
        const id = scalarIdentity(aItem[identity])!;
        if (!bMap.has(id)) {
          out.push({
            path: `${path}[${i}]`,
            pointer: `${pointer}/${i}`,
            kind: 'removed',
            before: aItem,
          });
        }
      }
      return;
    }

    const common = Math.min(a.length, b.length);
    for (let i = 0; i < common; i++) {
      walk(a[i], b[i], `${path}[${i}]`, `${pointer}/${i}`, out, opts);
    }
    // Added items are emitted left to right; removed items right to left so the
    // resulting RFC 6902 patch can be applied in order without index shifts.
    for (let i = common; i < b.length; i++) {
      out.push({
        path: `${path}[${i}]`,
        pointer: `${pointer}/${i}`,
        kind: 'added',
        after: b[i],
      });
    }
    for (let i = a.length - 1; i >= common; i--) {
      out.push({
        path: `${path}[${i}]`,
        pointer: `${pointer}/${i}`,
        kind: 'removed',
        before: a[i],
      });
    }
    return;
  }

  out.push({ path, pointer, kind: 'changed', before: a, after: b });
}

/** Compare two parsed JSON values. */
export function diffJson(a: unknown, b: unknown, opts: DiffOptions = {}): DiffEntry[] {
  const out: DiffEntry[] = [];
  const walkOpts: WalkOptions = {
    ignore: new Set((opts.ignoreKeys ?? []).map((k) => k.trim()).filter(Boolean)),
    arrayKey: (opts.arrayKey ?? '').trim(),
    autoArrayKey: !!opts.autoArrayKey,
  };
  walk(a, b, '$', '', out, walkOpts);
  return out;
}

export function countByKind(entries: DiffEntry[]): Record<DiffKind, number> {
  const counts: Record<DiffKind, number> = { added: 0, removed: 0, changed: 0 };
  for (const e of entries) counts[e.kind]++;
  return counts;
}

/** Compact single-line preview of any JSON value for display. */
export function previewValue(value: unknown, max = 72): string {
  let s: string;
  if (value === undefined) s = 'undefined';
  else {
    try {
      s = JSON.stringify(value);
    } catch {
      s = String(value);
    }
    if (s === undefined) s = String(value);
  }
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

/** Readable multi-line summary, one change per line. */
export function diffToText(entries: DiffEntry[]): string {
  if (entries.length === 0) return 'No differences. The two JSON documents are identical.';
  return entries
    .map((e) => {
      const sign = e.kind === 'added' ? '+' : e.kind === 'removed' ? '-' : '~';
      const label = e.kind.padEnd(7);
      if (e.kind === 'added') return `${sign} ${label} ${e.path} = ${previewValue(e.after)}`;
      if (e.kind === 'removed') return `${sign} ${label} ${e.path} = ${previewValue(e.before)}`;
      return `${sign} ${label} ${e.path}: ${previewValue(e.before)} → ${previewValue(e.after)}`;
    })
    .join('\n');
}

/** RFC 6902 JSON Patch operations for the diff. */
export function diffToPatch(entries: DiffEntry[]): PatchOperation[] {
  return entries.map((e) => {
    if (e.kind === 'added') return { op: 'add', path: e.pointer, value: e.after };
    if (e.kind === 'removed') return { op: 'remove', path: e.pointer };
    return { op: 'replace', path: e.pointer, value: e.after };
  });
}

/** Recursively sort object keys (arrays keep their order) for clean display/diffing. */
export function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (isPlainObject(value)) {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort((a, b) => a.localeCompare(b))) {
      sorted[key] = sortKeysDeep(value[key]);
    }
    return sorted;
  }
  return value;
}

/** Pretty-print a parsed JSON value with optional sorted keys. */
export function formatJsonValue(value: unknown, indent = 2, sortKeys = false): string {
  const target = sortKeys ? sortKeysDeep(value) : value;
  const out = JSON.stringify(target, null, indent);
  return out === undefined ? 'null' : out;
}

const JSON_TOKEN_RE = /("(?:\\.|[^"\\])*")|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false)\b|\b(null)\b|([{}\[\],:])/g;

/** Split one pretty-printed JSON line into syntax-highlight tokens. */
export function tokenizeJsonLine(line: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  JSON_TOKEN_RE.lastIndex = 0;
  while ((match = JSON_TOKEN_RE.exec(line))) {
    if (match.index > last) tokens.push({ type: 'plain', text: line.slice(last, match.index) });
    if (match[1]) {
      let i = JSON_TOKEN_RE.lastIndex;
      while (i < line.length && /\s/.test(line[i])) i++;
      tokens.push({ type: line[i] === ':' ? 'key' : 'string', text: match[1] });
    } else if (match[2]) {
      tokens.push({ type: 'number', text: match[2] });
    } else if (match[3]) {
      tokens.push({ type: 'boolean', text: match[3] });
    } else if (match[4]) {
      tokens.push({ type: 'null', text: match[4] });
    } else {
      tokens.push({ type: 'punct', text: match[0] });
    }
    last = JSON_TOKEN_RE.lastIndex;
  }
  if (last < line.length) tokens.push({ type: 'plain', text: line.slice(last) });
  return tokens;
}

/**
 * Character-level inline diff for one changed line pair, built from the common
 * prefix and suffix so both sides can highlight exactly what differs.
 */
export function inlineDiff(before: string, after: string): InlineSegment[] {
  if (before === after) return before ? [{ type: 'same', text: before }] : [];
  const a = Array.from(before);
  const b = Array.from(after);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const out: InlineSegment[] = [];
  const prefix = a.slice(0, start).join('');
  if (prefix) out.push({ type: 'same', text: prefix });
  const del = a.slice(start, endA).join('');
  if (del) out.push({ type: 'del', text: del });
  const add = b.slice(start, endB).join('');
  if (add) out.push({ type: 'add', text: add });
  const suffix = a.slice(endA).join('');
  if (suffix) out.push({ type: 'same', text: suffix });
  return out;
}
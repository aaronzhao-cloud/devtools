// Structural JSON diff — pure functions, no DOM.
// Produces a flat list of added / removed / changed entries (with JSONPath and JSON Pointer)
// plus a readable text form and an RFC 6902 JSON Patch.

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

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const escapePointer = (key: string) => key.replace(/~/g, '~0').replace(/\//g, '~1');

const isIdentifier = (key: string) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key);

function childPath(base: string, key: string): string {
  return isIdentifier(key) ? `${base}.${key}` : `${base}[${JSON.stringify(key)}]`;
}

const childPointer = (base: string, key: string | number) =>
  typeof key === 'number' ? `${base}/${key}` : `${base}/${escapePointer(key)}`;

function walk(a: unknown, b: unknown, path: string, pointer: string, out: DiffEntry[]): void {
  if (a === b) return;

  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) {
      const inA = Object.prototype.hasOwnProperty.call(a, key);
      const inB = Object.prototype.hasOwnProperty.call(b, key);
      const cp = childPath(path, key);
      const cptr = childPointer(pointer, key);
      if (inA && inB) walk(a[key], b[key], cp, cptr, out);
      else if (inB) out.push({ path: cp, pointer: cptr, kind: 'added', after: b[key] });
      else out.push({ path: cp, pointer: cptr, kind: 'removed', before: a[key] });
    }
    return;
  }

  if (Array.isArray(a) && Array.isArray(b)) {
    const common = Math.min(a.length, b.length);
    for (let i = 0; i < common; i++) {
      walk(a[i], b[i], `${path}[${i}]`, `${pointer}/${i}`, out);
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
export function diffJson(a: unknown, b: unknown): DiffEntry[] {
  const out: DiffEntry[] = [];
  walk(a, b, '$', '', out);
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
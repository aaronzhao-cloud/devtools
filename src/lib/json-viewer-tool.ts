// Pure helpers for the JSON Viewer: flat tree model, syntax tokens, path lookup,
// array-of-objects table detection and CSV export. No DOM access here.

import { analyzeJson } from './json-format.ts';

export type ViewerNodeType = 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';

export interface ViewerNode {
  id: number;
  parent: number | null;
  depth: number;
  /** Raw key for object children, null for root and array items. */
  key: string | null;
  /** True when this node is an array item. */
  isIndex: boolean;
  /** Display label: key text, [i] for array items, or $ for root. */
  label: string;
  path: string;
  type: ViewerNodeType;
  /** Raw value for scalars; containers keep undefined to stay light. */
  value?: unknown;
  /** Short display preview for scalars (quoted string, number literal, true/false/null). */
  preview: string;
  /** Full raw string for scalar search (strings unquoted). */
  searchText: string;
  /** Direct child count for objects/arrays. */
  childCount: number;
  children: number[];
}

export interface ViewerTree {
  nodes: ViewerNode[];
  rootId: number;
  truncated: boolean;
  /** Nodes actually built into the tree (capped by maxNodes). */
  built: number;
}

export interface ViewerTreeOptions {
  sortKeys?: boolean;
  /** Maximum tree nodes kept. Default 6000. */
  maxNodes?: number;
}

export function nodeTypeOf(v: unknown): ViewerNodeType {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'object') return 'object';
  if (typeof v === 'string') return 'string';
  if (typeof v === 'number') return 'number';
  return 'boolean';
}

const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

export function joinViewerPath(base: string, key: string | number): string {
  if (typeof key === 'number') return `${base}[${key}]`;
  return IDENT.test(key) ? `${base}.${key}` : `${base}[${JSON.stringify(key)}]`;
}

export function formatViewerLabel(key: string, max = 500): string {
  return key.length > max ? `${key.slice(0, max - 1)}…` : key;
}

export function formatViewerScalar(v: unknown, max = 160): string {
  if (v === null) return 'null';
  if (typeof v === 'string') {
    const s = JSON.stringify(v);
    return s.length > max ? `${s.slice(0, Math.max(0, max - 2))}…"` : s;
  }
  if (typeof v === 'number') {
    const s = String(v);
    return s.length > max ? `${s.slice(0, max - 1)}…` : s;
  }
  return String(v);
}

function scalarSearchText(v: unknown): string {
  if (v === null) return 'null';
  if (typeof v === 'string') return v;
  return String(v);
}

/** Build a flat, depth-annotated tree (depth-first order) for fast rendering and filtering. */
export function buildViewerTree(value: unknown, options: ViewerTreeOptions = {}): ViewerTree {
  const maxNodes = Math.max(1, options.maxNodes ?? 6000);
  const sortKeys = !!options.sortKeys;
  const nodes: ViewerNode[] = [];
  let truncated = false;

  const add = (v: unknown, parent: number | null, depth: number, key: string | null, isIndex: boolean, path: string): number => {
    if (nodes.length >= maxNodes) {
      truncated = true;
      return -1;
    }
    const id = nodes.length;
    const type = nodeTypeOf(v);
    const node: ViewerNode = {
      id,
      parent,
      depth,
      key,
      isIndex,
      label: key === null ? '$' : isIndex ? `[${key}]` : formatViewerLabel(key),
      path,
      type,
      preview: '',
      searchText: '',
      childCount: 0,
      children: [],
    };
    nodes.push(node);

    if (type === 'object' || type === 'array') {
      let entries: Array<[string | number, unknown]>;
      if (type === 'array') {
        const arr = v as unknown[];
        node.childCount = arr.length;
        entries = arr.map((item, i) => [i, item] as [number, unknown]);
      } else {
        const obj = v as Record<string, unknown>;
        let keys = Object.keys(obj);
        if (sortKeys) keys = keys.slice().sort((a, b) => a.localeCompare(b));
        node.childCount = keys.length;
        entries = keys.map((k) => [k, obj[k]] as [string, unknown]);
      }
      for (const [k, childVal] of entries) {
        if (nodes.length >= maxNodes) {
          truncated = true;
          break;
        }
        const isIdx = typeof k === 'number';
        const childPath = joinViewerPath(path, k);
        const childId = add(childVal, id, depth + 1, isIdx ? String(k) : k, isIdx, childPath);
        if (childId >= 0) node.children.push(childId);
      }
      node.preview = type === 'array'
        ? `${node.childCount} item${node.childCount === 1 ? '' : 's'}`
        : `${node.childCount} key${node.childCount === 1 ? '' : 's'}`;
    } else {
      node.value = v;
      node.preview = formatViewerScalar(v);
      node.searchText = scalarSearchText(v);
    }
    return id;
  };

  add(value, null, 0, null, false, '$');
  return { nodes, rootId: 0, truncated, built: nodes.length };
}

export interface ViewerStats {
  keys: number;
  objects: number;
  arrays: number;
  maxDepth: number;
  values: number;
  nodes: number;
  strings: number;
  numbers: number;
  booleans: number;
  nulls: number;
}

/** Full-document stats, including a breakdown of scalar types for the overview card. */
export function viewerStats(value: unknown): ViewerStats {
  const base = analyzeJson(value);
  const counts = { strings: 0, numbers: 0, booleans: 0, nulls: 0 };
  let cap = 200000;
  const walk = (v: unknown): void => {
    if (cap-- <= 0) return;
    if (v === null) { counts.nulls++; return; }
    if (Array.isArray(v)) { for (const x of v) walk(x); return; }
    if (typeof v === 'object') { for (const k of Object.keys(v as Record<string, unknown>)) walk((v as Record<string, unknown>)[k]); return; }
    if (typeof v === 'string') counts.strings++;
    else if (typeof v === 'number') counts.numbers++;
    else if (typeof v === 'boolean') counts.booleans++;
  };
  walk(value);
  return { ...base, ...counts, nodes: base.objects + base.arrays + base.values };
}

// ---------- Syntax highlighting tokens ----------

export type JsonTokenType = 'key' | 'string' | 'number' | 'boolean' | 'null' | 'punct' | 'plain';

export interface JsonToken {
  t: JsonTokenType;
  s: string;
}

/** Tokenize JSON text into lines so the raw view can colour tokens without innerHTML. */
export function tokenizeJsonLines(text: string): JsonToken[][] {
  const lines: JsonToken[][] = [[]];
  const push = (t: JsonTokenType, s: string): void => {
    if (!s) return;
    const parts = s.split('\n');
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) lines.push([]);
      if (parts[i]) lines[lines.length - 1].push({ t, s: parts[i] });
    }
  };
  const pushPlainChar = (ch: string): void => {
    if (ch === '\n') { lines.push([]); return; }
    const cur = lines[lines.length - 1];
    const last = cur[cur.length - 1];
    if (last && last.t === 'plain' && !last.s.includes('\n')) last.s += ch;
    else cur.push({ t: 'plain', s: ch });
  };

  let i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (ch === '\n') { lines.push([]); i++; continue; }
    if (ch === ' ' || ch === '\t' || ch === '\r') { pushPlainChar(ch); i++; continue; }

    if (ch === '"') {
      let j = i + 1;
      while (j < n) {
        if (text[j] === '\\') { j += 2; continue; }
        if (text[j] === '"') { j++; break; }
        if (text[j] === '\n') break;
        j++;
      }
      const raw = text.slice(i, j);
      // Look ahead for a colon (same or next line whitespace) to classify object keys.
      let k = j;
      while (k < n && (text[k] === ' ' || text[k] === '\t' || text[k] === '\r' || text[k] === '\n')) k++;
      push(text[k] === ':' ? 'key' : 'string', raw);
      i = j;
      continue;
    }

    if (ch === '-' || (ch >= '0' && ch <= '9')) {
      const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(i));
      if (m) {
        push('number', m[0]);
        i += m[0].length;
        continue;
      }
    }

    if (text.startsWith('true', i) || text.startsWith('false', i)) {
      const lit = text.startsWith('true', i) ? 'true' : 'false';
      push('boolean', lit);
      i += lit.length;
      continue;
    }
    if (text.startsWith('null', i)) {
      push('null', 'null');
      i += 4;
      continue;
    }

    if ('{}[],:'.includes(ch)) {
      push('punct', ch);
      i++;
      continue;
    }

    pushPlainChar(ch);
    i++;
  }
  return lines;
}

// ---------- Path parsing / lookup ----------

export type PathResult =
  | { ok: true; value: unknown; path: string }
  | { ok: false; error: string };

type PathSegment = { kind: 'key'; key: string } | { kind: 'index'; index: number };

function parsePathSegments(input: string): { ok: true; segs: PathSegment[] } | { ok: false; error: string } {
  let s = input.trim();
  if (!s) return { ok: false, error: 'Enter a path like $.orders[0].total' };
  if (s[0] === '$') s = s.slice(1);
  else if (s[0] === '.') s = s;
  else if (s[0] === '[') s = s;
  else s = `.${s}`;

  const segs: PathSegment[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === '.') {
      i++;
      const start = i;
      while (i < s.length && s[i] !== '.' && s[i] !== '[') i++;
      const key = s.slice(start, i);
      if (!key) return { ok: false, error: `Empty key after "." at position ${start + 1}` };
      segs.push({ kind: 'key', key });
      continue;
    }
    if (ch === '[') {
      i++;
      while (i < s.length && (s[i] === ' ' || s[i] === '\t')) i++;
      if (i >= s.length) return { ok: false, error: 'Missing closing "]" in path' };
      const q = s[i];
      if (q === '"' || q === "'") {
        i++;
        let key = '';
        let closed = false;
        while (i < s.length) {
          const c = s[i];
          if (c === '\\' && i + 1 < s.length) {
            const next = s[i + 1];
            if (q === '"') {
              try {
                const decoded = JSON.parse(`"\\${next}"`);
                key += decoded;
              } catch {
                key += next;
              }
            } else {
              key += next === "'" ? "'" : next === 'n' ? '\n' : next === 't' ? '\t' : next;
            }
            i += 2;
            continue;
          }
          if (c === q) { i++; closed = true; break; }
          key += c;
          i++;
        }
        if (!closed) return { ok: false, error: 'Unclosed quoted key in path' };
        while (i < s.length && (s[i] === ' ' || s[i] === '\t')) i++;
        if (s[i] !== ']') return { ok: false, error: 'Missing closing "]" after quoted key' };
        i++;
        segs.push({ kind: 'key', key });
        continue;
      }
      const start = i;
      while (i < s.length && s[i] !== ']') i++;
      if (i >= s.length) return { ok: false, error: 'Missing closing "]" in path' };
      const inner = s.slice(start, i).trim();
      i++;
      if (!/^\d+$/.test(inner)) return { ok: false, error: `Array index must be a non-negative integer — got "${inner}"` };
      segs.push({ kind: 'index', index: Number(inner) });
      continue;
    }
    return { ok: false, error: `Unexpected character "${ch}" in path` };
  }
  return { ok: true, segs };
}

/** Resolve a JS-style path ($.orders[0].total, orders[0], $["first-name"]) against a parsed value. */
export function resolveJsonPath(root: unknown, input: string): PathResult {
  const parsed = parsePathSegments(input);
  if (!parsed.ok) return parsed;
  let cur: unknown = root;
  let norm = '$';
  for (const seg of parsed.segs) {
    if (seg.kind === 'key') {
      if (cur === null || typeof cur !== 'object' || Array.isArray(cur)) {
        const at = nodeTypeOf(cur);
        return { ok: false, error: `Cannot read key "${seg.key}" on ${at} at ${norm}` };
      }
      const obj = cur as Record<string, unknown>;
      if (!Object.prototype.hasOwnProperty.call(obj, seg.key)) {
        const keys = Object.keys(obj);
        const avail = keys.slice(0, 6).map((k) => JSON.stringify(k)).join(', ');
        return { ok: false, error: `Key "${seg.key}" not found in ${norm}${keys.length ? ` (has ${avail}${keys.length > 6 ? ', …' : ''})` : ' (empty object)'}` };
      }
      cur = obj[seg.key];
      norm = joinViewerPath(norm, seg.key);
    } else {
      if (!Array.isArray(cur)) {
        return { ok: false, error: `Cannot use index [${seg.index}] on ${nodeTypeOf(cur)} at ${norm}` };
      }
      if (seg.index < 0 || seg.index >= cur.length) {
        return { ok: false, error: `Index [${seg.index}] is out of range at ${norm} (length ${cur.length})` };
      }
      cur = cur[seg.index];
      norm = joinViewerPath(norm, seg.index);
    }
  }
  return { ok: true, value: cur, path: norm };
}

// ---------- Table detection (arrays of objects) ----------

export interface TableCandidate {
  path: string;
  rows: Record<string, unknown>[];
  columns: string[];
  /** Total rows in the source array (may exceed rows.length when capped). */
  rowCount: number;
  truncatedRows: boolean;
}

export interface TableOptions {
  maxCandidates?: number;
  maxRows?: number;
  maxCols?: number;
  maxScanNodes?: number;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** Find arrays of objects that can be displayed as a table, largest/broadest first. */
export function findTableCandidates(value: unknown, options: TableOptions = {}): TableCandidate[] {
  const maxCandidates = options.maxCandidates ?? 20;
  const maxRows = options.maxRows ?? 500;
  const maxCols = options.maxCols ?? 60;
  const maxScanNodes = options.maxScanNodes ?? 50000;
  const found: TableCandidate[] = [];
  let scanned = 0;

  const addCandidate = (arr: unknown[], path: string): void => {
    if (arr.length === 0) return;
    if (!arr.every((item) => isPlainObject(item))) return;
    const columns: string[] = [];
    const seen = new Set<string>();
    let truncatedCols = false;
    for (const row of arr as Record<string, unknown>[]) {
      for (const k of Object.keys(row)) {
        if (seen.has(k)) continue;
        if (columns.length >= maxCols) { truncatedCols = true; continue; }
        seen.add(k);
        columns.push(k);
      }
      if (truncatedCols && columns.length >= maxCols) break;
    }
    found.push({
      path,
      rows: (arr as Record<string, unknown>[]).slice(0, maxRows),
      columns,
      rowCount: arr.length,
      truncatedRows: arr.length > maxRows,
    });
  };

  const walk = (v: unknown, path: string, depth: number): void => {
    if (scanned++ > maxScanNodes || depth > 40) return;
    if (Array.isArray(v)) {
      addCandidate(v, path);
      for (let i = 0; i < v.length; i++) walk(v[i], `${path}[${i}]`, depth + 1);
    } else if (v && typeof v === 'object') {
      const obj = v as Record<string, unknown>;
      for (const k of Object.keys(obj)) walk(obj[k], joinViewerPath(path, k), depth + 1);
    }
  };
  walk(value, '$', 0);

  found.sort((a, b) => {
    if (a.path === '$' && b.path !== '$') return -1;
    if (b.path === '$' && a.path !== '$') return 1;
    if (a.path.length !== b.path.length) return a.path.length - b.path.length;
    return a.path.localeCompare(b.path);
  });
  return found.slice(0, maxCandidates);
}

/** Display text for a table cell. Containers are compact JSON; null stays "null". */
export function formatTableCell(v: unknown): string {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

/** RFC 4180-style CSV built from the current table. */
export function tableToCsv(columns: string[], rows: Record<string, unknown>[]): string {
  const cell = (s: string): string => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const out = [columns.map((c) => cell(c)).join(',')];
  for (const row of rows) {
    out.push(columns.map((c) => cell(formatTableCell(row[c]))).join(','));
  }
  return out.join('\r\n');
}

/** Text for the inspector's value preview / copy: strings raw, other values formatted. */
export function nodeCopyValue(v: unknown): string {
  if (typeof v === 'string') return v;
  if (v === null) return 'null';
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return JSON.stringify(v, null, 2);
}

/** JSON for "Copy JSON" on any node. */
export function nodeCopyJson(v: unknown): string {
  return JSON.stringify(v, null, 2) ?? 'null';
}

/** One-line description used in the inspector meta row. */
export function describeNode(v: unknown): string {
  const t = nodeTypeOf(v);
  if (t === 'array') {
    const n = (v as unknown[]).length;
    return `array · ${n} item${n === 1 ? '' : 's'}`;
  }
  if (t === 'object') {
    const n = Object.keys(v as Record<string, unknown>).length;
    return `object · ${n} key${n === 1 ? '' : 's'}`;
  }
  if (t === 'string') {
    const s = v as string;
    const lines = s.split('\n').length;
    return `string · ${s.length} char${s.length === 1 ? '' : 's'}${lines > 1 ? ` · ${lines} lines` : ''}`;
  }
  if (t === 'number') return Number.isInteger(v) ? `number · integer` : `number · decimal`;
  return t;
}

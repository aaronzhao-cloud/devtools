// Pure helpers for the Online JSON Editor: path operations, typed value parsing,
// formatting, error snippets and a flat tree-row model for the editable tree.
// No DOM access here, so everything can be unit tested in Node.

import {
  analyzeJson,
  formatBytes,
  parseJson,
  shortJsonError,
  sortKeysDeep,
  type Indent,
} from './json-format.ts';
import { escapeErrorSnippet } from './json-escape.ts';

export type JsonPath = Array<string | number>;
export type EditorNodeType = 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';
export type NewValueType = EditorNodeType | 'auto';

export type EditorParseOk = { ok: true; value: unknown };
export type EditorParseFail = {
  ok: false;
  message: string;
  line?: number;
  column?: number;
  snippet?: string;
};
export type EditorParseResult = EditorParseOk | EditorParseFail;

export type PathFail = { ok: false; message: string };
export type ValueResult = { ok: true; value: unknown } | PathFail;
export type ChildResult = { ok: true; value: unknown; path: JsonPath } | PathFail;
export type RenameResult = { ok: true; value: unknown; newPath: JsonPath } | PathFail;

export function nodeType(value: unknown): EditorNodeType {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'object') return 'object';
  if (typeof value === 'string') return 'string';
  if (typeof value === 'number') return 'number';
  return 'boolean';
}

export function isContainer(value: unknown): value is Record<string, unknown> | unknown[] {
  return value !== null && typeof value === 'object';
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function cloneJson<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** Human-readable path such as $.config.theme, $.todos[0].title or $["a b"]. */
export function formatJsonPath(path: JsonPath): string {
  let out = '$';
  for (const part of path) {
    if (typeof part === 'number') {
      out += `[${part}]`;
    } else if (IDENT.test(part)) {
      out += `.${part}`;
    } else {
      out += `[${JSON.stringify(part)}]`;
    }
  }
  return out;
}

function parsePathText(pathText: string): JsonPath | null {
  try {
    const v = JSON.parse(pathText);
    if (!Array.isArray(v)) return null;
    if (!v.every((p) => typeof p === 'string' || typeof p === 'number')) return null;
    return v as JsonPath;
  } catch {
    return null;
  }
}

/** Parse a data-path attribute written by the component. */
export function decodeJsonPath(pathText: string): JsonPath | null {
  return parsePathText(pathText);
}

export function parseEditorJson(raw: string): EditorParseResult {
  if (!raw.trim()) {
    return { ok: false, message: 'Empty document — paste JSON or load the sample.' };
  }
  const res = parseJson(raw);
  if (res.ok) return { ok: true, value: res.value };
  const snippet = res.line && res.column ? escapeErrorSnippet(raw, res.line, res.column) : '';
  return {
    ok: false,
    message: shortJsonError(res.message),
    line: res.line,
    column: res.column,
    snippet,
  };
}

export function getAtPath(root: unknown, path: JsonPath): EditorParseResult {
  let cur: unknown = root;
  for (let i = 0; i < path.length; i++) {
    const part = path[i];
    if (Array.isArray(cur)) {
      if (typeof part !== 'number' || !Number.isInteger(part) || part < 0 || part >= cur.length) {
        return { ok: false, message: `Path ${formatJsonPath(path)} was not found in the document.` };
      }
      cur = cur[part];
    } else if (isPlainObject(cur)) {
      if (typeof part !== 'string' || !Object.prototype.hasOwnProperty.call(cur, part)) {
        return { ok: false, message: `Path ${formatJsonPath(path)} was not found in the document.` };
      }
      cur = cur[part];
    } else {
      return { ok: false, message: `Path ${formatJsonPath(path)} was not found in the document.` };
    }
  }
  return { ok: true, value: cur };
}

function walkToParent(root: unknown, path: JsonPath): { ok: true; parent: unknown; last: string | number } | PathFail {
  if (!path.length) return { ok: false, message: 'The root value has no parent.' };
  const parentRes = getAtPath(root, path.slice(0, -1));
  if (!parentRes.ok) return parentRes;
  return { ok: true, parent: parentRes.value, last: path[path.length - 1] };
}

/** Replace the value at a path (or the whole root when path is $). Returns a fresh copy. */
export function setAtPath(root: unknown, path: JsonPath, next: unknown): ValueResult {
  if (!path.length) {
    return { ok: true, value: cloneJson(next) };
  }
  const res = walkToParent(root, path);
  if (!res.ok) return res;
  const { parent, last } = res;
  if (Array.isArray(parent)) {
    if (typeof last !== 'number' || !Number.isInteger(last) || last < 0 || last >= parent.length) {
      return { ok: false, message: `Array index ${String(last)} does not exist — valid indexes are 0 to ${Math.max(0, parent.length - 1)}.` };
    }
  } else if (isPlainObject(parent)) {
    if (typeof last !== 'string' || !Object.prototype.hasOwnProperty.call(parent, last)) {
      return { ok: false, message: `Key ${JSON.stringify(String(last))} does not exist in this object.` };
    }
  } else {
    return { ok: false, message: 'Only objects and arrays can contain child values.' };
  }
  const copy = cloneJson(root);
  const parentCopy = getAtPath(copy, path.slice(0, -1));
  if (!parentCopy.ok) return parentCopy;
  if (Array.isArray(parentCopy.value)) {
    parentCopy.value[last as number] = cloneJson(next);
  } else {
    (parentCopy.value as Record<string, unknown>)[last as string] = cloneJson(next);
  }
  return { ok: true, value: copy };
}

/** Delete an object key or array item. The root cannot be deleted. */
export function deleteAtPath(root: unknown, path: JsonPath): ValueResult {
  if (!path.length) {
    return { ok: false, message: 'The root value cannot be deleted — clear the document or undo instead.' };
  }
  const res = walkToParent(root, path);
  if (!res.ok) return res;
  const { parent, last } = res;
  if (Array.isArray(parent)) {
    if (typeof last !== 'number' || !Number.isInteger(last) || last < 0 || last >= parent.length) {
      return { ok: false, message: `Array index ${String(last)} does not exist.` };
    }
  } else if (isPlainObject(parent)) {
    if (typeof last !== 'string' || !Object.prototype.hasOwnProperty.call(parent, last)) {
      return { ok: false, message: `Key ${JSON.stringify(String(last))} does not exist in this object.` };
    }
  } else {
    return { ok: false, message: 'This value has no children to delete.' };
  }
  const copy = cloneJson(root);
  const parentCopy = getAtPath(copy, path.slice(0, -1));
  if (!parentCopy.ok) return parentCopy;
  if (Array.isArray(parentCopy.value)) {
    parentCopy.value.splice(last as number, 1);
  } else {
    delete (parentCopy.value as Record<string, unknown>)[last as string];
  }
  return { ok: true, value: copy };
}

/** Add a child to an object (requires a unique key) or append to an array. */
export function addChildAtPath(root: unknown, path: JsonPath, key: string, childValue: unknown): ChildResult {
  const targetRes = getAtPath(root, path);
  if (!targetRes.ok) return targetRes;
  const target = targetRes.value;
  if (Array.isArray(target)) {
    const copy = cloneJson(root);
    const targetCopy = getAtPath(copy, path);
    if (!targetCopy.ok || !Array.isArray(targetCopy.value)) return { ok: false, message: 'Could not update this array.' };
    targetCopy.value.push(cloneJson(childValue));
    return { ok: true, value: copy, path: path.concat(targetCopy.value.length - 1) };
  }
  if (isPlainObject(target)) {
    const k = String(key ?? '').trim();
    if (!k) return { ok: false, message: 'Enter a key name for the new field.' };
    if (Object.prototype.hasOwnProperty.call(target, k)) {
      return { ok: false, message: `A key named ${JSON.stringify(k)} already exists in this object.` };
    }
    const copy = cloneJson(root);
    const targetCopy = getAtPath(copy, path);
    if (!targetCopy.ok || !isPlainObject(targetCopy.value)) return { ok: false, message: 'Could not update this object.' };
    targetCopy.value[k] = cloneJson(childValue);
    return { ok: true, value: copy, path: path.concat(k) };
  }
  return { ok: false, message: 'Only objects and arrays can have children. Select an object or array node first.' };
}

/** Rename an object key while keeping its position in the key order. */
export function renameKeyAtPath(root: unknown, path: JsonPath, newKey: string): RenameResult {
  if (!path.length) return { ok: false, message: 'The root value has no key to rename.' };
  const last = path[path.length - 1];
  if (typeof last !== 'string') return { ok: false, message: 'Array items do not have keys to rename.' };
  const parentRes = getAtPath(root, path.slice(0, -1));
  if (!parentRes.ok) return parentRes;
  const parent = parentRes.value;
  if (!isPlainObject(parent)) return { ok: false, message: 'Only object keys can be renamed.' };
  if (!Object.prototype.hasOwnProperty.call(parent, last)) {
    return { ok: false, message: `Key ${JSON.stringify(last)} does not exist in this object.` };
  }
  const k = String(newKey ?? '').trim();
  if (!k) return { ok: false, message: 'Enter a new key name.' };
  if (k === last) return { ok: true, value: cloneJson(root), newPath: path };
  if (Object.prototype.hasOwnProperty.call(parent, k)) {
    return { ok: false, message: `A key named ${JSON.stringify(k)} already exists in this object.` };
  }
  const copy = cloneJson(root);
  const parentCopy = getAtPath(copy, path.slice(0, -1));
  if (!parentCopy.ok || !isPlainObject(parentCopy.value)) return { ok: false, message: 'Could not rename this key.' };
  const rebuilt: Record<string, unknown> = {};
  for (const key of Object.keys(parentCopy.value)) {
    if (key === last) rebuilt[k] = parentCopy.value[key];
    else rebuilt[key] = parentCopy.value[key];
  }
  const newParentPath = path.slice(0, -1);
  if (!newParentPath.length) {
    return { ok: true, value: rebuilt, newPath: [k] };
  }
  const container = getAtPath(copy, newParentPath.slice(0, -1));
  if (!container.ok) return { ok: false, message: 'Could not rename this key.' };
  if (Array.isArray(container.value)) {
    const idx = newParentPath[newParentPath.length - 1] as number;
    container.value[idx] = rebuilt;
  } else if (isPlainObject(container.value)) {
    const idx = newParentPath[newParentPath.length - 1] as string;
    container.value[idx] = rebuilt;
  }
  return { ok: true, value: copy, newPath: path.slice(0, -1).concat(k) };
}

function nextCopyKey(obj: Record<string, unknown>, key: string): string {
  const base = `${key}_copy`;
  if (!Object.prototype.hasOwnProperty.call(obj, base)) return base;
  let n = 2;
  for (;;) {
    const candidate = `${base}_${n}`;
    if (!Object.prototype.hasOwnProperty.call(obj, candidate)) return candidate;
    n++;
  }
}

/** Duplicate an object member (key_copy) or insert an array item right after the original. */
export function duplicateAtPath(root: unknown, path: JsonPath): RenameResult {
  if (!path.length) return { ok: false, message: 'The root value cannot be duplicated.' };
  const last = path[path.length - 1];
  const targetRes = getAtPath(root, path);
  if (!targetRes.ok) return targetRes;
  const parentRes = getAtPath(root, path.slice(0, -1));
  if (!parentRes.ok) return parentRes;
  const parent = parentRes.value;
  if (Array.isArray(parent)) {
    if (typeof last !== 'number' || last < 0 || last >= parent.length) {
      return { ok: false, message: 'Array item was not found.' };
    }
    const copy = cloneJson(root);
    const parentCopy = getAtPath(copy, path.slice(0, -1));
    if (!parentCopy.ok || !Array.isArray(parentCopy.value)) return { ok: false, message: 'Could not duplicate this item.' };
    parentCopy.value.splice(last + 1, 0, cloneJson(targetRes.value));
    return { ok: true, value: copy, newPath: path.slice(0, -1).concat(last + 1) };
  }
  if (isPlainObject(parent)) {
    if (typeof last !== 'string') return { ok: false, message: 'Object key was not found.' };
    const newKey = nextCopyKey(parent, last);
    const copy = cloneJson(root);
    const parentCopy = getAtPath(copy, path.slice(0, -1));
    if (!parentCopy.ok || !isPlainObject(parentCopy.value)) return { ok: false, message: 'Could not duplicate this field.' };
    parentCopy.value[newKey] = cloneJson(targetRes.value);
    return { ok: true, value: copy, newPath: path.slice(0, -1).concat(newKey) };
  }
  return { ok: false, message: 'Only object fields and array items can be duplicated.' };
}

function parseObjectOrArray(raw: string, kind: 'object' | 'array'): EditorParseResult {
  const text = raw.trim() || (kind === 'object' ? '{}' : '[]');
  try {
    const value = JSON.parse(text) as unknown;
    if (kind === 'array' && !Array.isArray(value)) {
      return { ok: false, message: 'That JSON is not an array — an array value must start with [ and end with ].' };
    }
    if (kind === 'object' && !isPlainObject(value)) {
      return { ok: false, message: 'That JSON is not an object — an object value must start with { and end with }.' };
    }
    return { ok: true, value };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, message: `Enter valid JSON for the ${kind} value: ${shortJsonError(message)}` };
  }
}

/** Turn text from an editor field into a JSON value of the requested type. */
export function parseTypedValue(raw: string, type: NewValueType): EditorParseResult {
  if (type === 'string') return { ok: true, value: raw };
  if (type === 'null') return { ok: true, value: null };
  if (type === 'number') {
    const t = raw.trim();
    if (!t) return { ok: false, message: 'Enter a number such as 42, -1 or 3.14.' };
    const n = Number(t);
    if (!Number.isFinite(n)) return { ok: false, message: `${JSON.stringify(raw)} is not a valid number.` };
    return { ok: true, value: n };
  }
  if (type === 'boolean') {
    const t = raw.trim().toLowerCase();
    if (t === 'true') return { ok: true, value: true };
    if (t === 'false') return { ok: true, value: false };
    return { ok: false, message: 'Enter true or false for a boolean value.' };
  }
  if (type === 'object' || type === 'array') return parseObjectOrArray(raw, type);
  // Auto: parse JSON scalars and containers, otherwise keep as a string.
  const t = raw.trim();
  if (t === '') return { ok: true, value: '' };
  if (t === 'true') return { ok: true, value: true };
  if (t === 'false') return { ok: true, value: false };
  if (t === 'null') return { ok: true, value: null };
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(t)) {
    const n = Number(t);
    if (Number.isFinite(n)) return { ok: true, value: n };
  }
  if (/^["[{]/.test(t)) {
    try {
      return { ok: true, value: JSON.parse(t) };
    } catch {
      // fall through to plain string
    }
  }
  return { ok: true, value: raw };
}

export interface FormatEditorOptions {
  indent?: Indent;
  sortKeys?: boolean;
  minify?: boolean;
}

export type EditorFormatResult =
  | { ok: true; output: string; value: unknown }
  | EditorParseFail;

export function formatEditorJson(raw: string, opts: FormatEditorOptions = {}): EditorFormatResult {
  const parsed = parseEditorJson(raw);
  if (!parsed.ok) return parsed;
  const value = opts.sortKeys ? sortKeysDeep(parsed.value) : parsed.value;
  const space = opts.indent === 'tab' ? '\t' : (opts.indent ?? 2);
  const output = opts.minify ? JSON.stringify(value) : JSON.stringify(value, null, space);
  return { ok: true, output, value: parsed.value };
}

export interface EditorStats {
  nodes: number;
  keys: number;
  objects: number;
  arrays: number;
  values: number;
  maxDepth: number;
}

export function editorStats(value: unknown): EditorStats {
  const s = analyzeJson(value);
  return {
    nodes: s.objects + s.arrays + s.values,
    keys: s.keys,
    objects: s.objects,
    arrays: s.arrays,
    values: s.values,
    maxDepth: s.maxDepth,
  };
}

export function editorSize(bytes: number): string {
  return formatBytes(Math.max(0, bytes));
}

/** Collect branch path keys up to a depth, for default expansion or Expand all. */
export function collectExpandablePaths(value: unknown, maxDepth = 1, maxNodes = 4000): Set<string> {
  const out = new Set<string>();
  let visited = 0;
  const walk = (v: unknown, path: JsonPath, depth: number): void => {
    if (visited >= maxNodes) return;
    visited++;
    if (!isContainer(v)) return;
    if (depth <= maxDepth) out.add(formatJsonPath(path));
    if (depth >= maxDepth) return;
    if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) walk(v[i], path.concat(i), depth + 1);
    } else {
      for (const k of Object.keys(v)) walk(v[k], path.concat(k), depth + 1);
    }
  };
  walk(value, [], 0);
  return out;
}

export interface EditorRow {
  path: JsonPath;
  pathKey: string;
  keyLabel: string;
  depth: number;
  type: EditorNodeType;
  preview: string;
  childCount: number;
  isBranch: boolean;
  expanded: boolean;
  matched: boolean;
}

export interface BuildRowsOptions {
  expanded?: Set<string> | string[];
  filter?: string;
  maxNodes?: number;
}

export interface BuildRowsResult {
  rows: EditorRow[];
  truncated: boolean;
  matches: number;
  total: number;
}

interface FlatNode {
  path: JsonPath;
  pathKey: string;
  keyLabel: string;
  depth: number;
  parent: number;
  type: EditorNodeType;
  preview: string;
  childCount: number;
  isBranch: boolean;
  searchText: string;
  children: number[];
  selfMatch: boolean;
}

function scalarPreview(value: unknown, max = 140): string {
  let text: string;
  if (value === null) text = 'null';
  else if (typeof value === 'string') text = JSON.stringify(value);
  else text = String(value);
  return text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text;
}

/** Build flat, depth-first tree rows with optional collapse state and key/value filter. */
export function buildEditorRows(value: unknown, options: BuildRowsOptions = {}): BuildRowsResult {
  const maxNodes = Math.max(1, options.maxNodes ?? 4000);
  const expandedSet = options.expanded instanceof Set ? options.expanded : new Set(options.expanded ?? []);
  const query = (options.filter ?? '').trim().toLowerCase();
  const nodes: FlatNode[] = [];
  let truncated = false;

  const add = (v: unknown, parent: number, depth: number, key: string | number | null, path: JsonPath): number => {
    if (nodes.length >= maxNodes) {
      truncated = true;
      return -1;
    }
    const idx = nodes.length;
    const type = nodeType(v);
    const isBranch = type === 'object' || type === 'array';
    const keyLabel = key === null ? '$' : typeof key === 'number' ? `[${key}]` : key;
    let preview = '';
    let childCount = 0;
    if (isBranch) {
      childCount = Array.isArray(v) ? v.length : Object.keys(v as Record<string, unknown>).length;
      preview = Array.isArray(v)
        ? childCount === 0 ? '[]' : `[${childCount} ${childCount === 1 ? 'item' : 'items'}]`
        : childCount === 0 ? '{}' : `{${childCount} ${childCount === 1 ? 'key' : 'keys'}}`;
    } else {
      preview = scalarPreview(v);
    }
    const searchText = `${keyLabel === '$' ? '' : keyLabel} ${typeof v === 'string' ? v : isBranch ? '' : String(v ?? '')} ${preview}`.toLowerCase();
    const pathKey = formatJsonPath(path);
    const node: FlatNode = {
      path,
      pathKey,
      keyLabel,
      depth,
      parent,
      type,
      preview,
      childCount,
      isBranch,
      searchText,
      children: [],
      selfMatch: !query || searchText.includes(query),
    };
    nodes.push(node);
    if (parent >= 0) nodes[parent].children.push(idx);

    if (isBranch && nodes.length < maxNodes) {
      if (Array.isArray(v)) {
        for (let i = 0; i < v.length; i++) {
          const child = add(v[i], idx, depth + 1, i, path.concat(i));
          if (child < 0) break;
        }
      } else {
        for (const k of Object.keys(v as Record<string, unknown>)) {
          const child = add((v as Record<string, unknown>)[k], idx, depth + 1, k, path.concat(k));
          if (child < 0) break;
        }
      }
    } else if (isBranch && (Array.isArray(v) ? v.length : Object.keys(v as Record<string, unknown>).length) > 0) {
      truncated = true;
    }
    return idx;
  };

  if (nodes.length < maxNodes) add(value, -1, 0, null, []);

  const visible = new Array<boolean>(nodes.length).fill(!query);
  let matches = 0;
  if (query) {
    for (const n of nodes) {
      if (!n.selfMatch) continue;
      matches++;
      let cur = nodes.indexOf(n);
      while (cur >= 0 && !visible[cur]) {
        visible[cur] = true;
        cur = nodes[cur].parent;
      }
    }
  } else {
    matches = nodes.length;
  }

  const hasVisibleChild = (idx: number): boolean => nodes[idx].children.some((c) => visible[c]);
  const rows: EditorRow[] = [];
  const emit = (idx: number): void => {
    if (!visible[idx]) return;
    const n = nodes[idx];
    const forced = !!query && hasVisibleChild(idx);
    const isExpanded = n.isBranch && (expandedSet.has(n.pathKey) || forced);
    rows.push({
      path: n.path,
      pathKey: n.pathKey,
      keyLabel: n.keyLabel,
      depth: n.depth,
      type: n.type,
      preview: n.preview,
      childCount: n.childCount,
      isBranch: n.isBranch,
      expanded: isExpanded,
      matched: !!query && n.selfMatch,
    });
    if (n.isBranch && isExpanded) {
      for (const c of n.children) emit(c);
    }
  };
  if (nodes.length) emit(0);

  return { rows, truncated, matches: query ? matches : 0, total: nodes.length };
}
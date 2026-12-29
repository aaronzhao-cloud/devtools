// Flatten JSON into rows/columns for the JSON → Excel / CSV tool.

export type TableResult = { columns: string[]; rows: Array<Record<string, string>>; rowCount: number; truncated: boolean };
export type ArrayMode = 'index' | 'join' | 'json';
export type CsvTableOptions = {
  delimiter?: string;
  lineEnding?: '\r\n' | '\n';
  bom?: boolean;
  header?: boolean;
};

function flattenInto(
  prefix: string,
  value: unknown,
  out: Record<string, string>,
  maxCols: number,
  maxDepth: number,
  depth: number,
  arrayMode: ArrayMode,
) {
  if (value === null || value === undefined) {
    if (prefix) out[prefix] = '';
    return;
  }
  if (typeof value !== 'object') {
    if (prefix) out[prefix] = typeof value === 'string' ? value : String(value);
    return;
  }
  if (Array.isArray(value)) {
    if (!prefix) {
      if (value.length === 0) out.value = '';
      else out.value = JSON.stringify(value);
      return;
    }
    if (arrayMode === 'json') {
      out[prefix] = JSON.stringify(value);
      return;
    }
    if (arrayMode === 'join') {
      out[prefix] = value
        .map((v) => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)))
        .join(', ');
      return;
    }
    const allPrim = value.every((v) => v === null || typeof v !== 'object');
    if (allPrim) {
      out[prefix] = value.map((v) => (v === null || v === undefined ? '' : String(v))).join(', ');
      return;
    }
    if (depth >= maxDepth) {
      out[prefix] = JSON.stringify(value);
      return;
    }
    value.forEach((item, i) => {
      if (Object.keys(out).length >= maxCols) return;
      flattenInto(`${prefix}.${i}`, item, out, maxCols, maxDepth, depth + 1, arrayMode);
    });
    return;
  }
  // object
  if (depth >= maxDepth) {
    if (prefix) out[prefix] = JSON.stringify(value);
    return;
  }
  const keys = Object.keys(value as Record<string, unknown>);
  if (!keys.length) {
    if (prefix) out[prefix] = '{}';
    return;
  }
  for (const k of keys) {
    if (Object.keys(out).length >= maxCols) break;
    flattenInto(prefix ? `${prefix}.${k}` : k, (value as Record<string, unknown>)[k], out, maxCols, maxDepth, depth + 1, arrayMode);
  }
}

function flattenRow(
  row: unknown,
  flatten: boolean,
  opts: { maxDepth: number; maxCols: number; arrayMode: ArrayMode },
): Record<string, string> {
  if (row === null || row === undefined || typeof row !== 'object') {
    return { value: row === null || row === undefined ? '' : String(row) };
  }
  if (!flatten) {
    const out: Record<string, string> = {};
    if (row && typeof row === 'object' && !Array.isArray(row)) {
      for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
        out[k] = v !== null && typeof v === 'object' ? JSON.stringify(v) : v === null || v === undefined ? '' : String(v);
      }
    } else {
      out.value = row !== null && typeof row === 'object' ? JSON.stringify(row) : String(row ?? '');
    }
    return out;
  }
  const out: Record<string, string> = {};
  flattenInto('', row, out, opts.maxCols, opts.maxDepth, 0, opts.arrayMode);
  if (!Object.keys(out).length) out.value = '';
  return out;
}

export function jsonToTable(
  value: unknown,
  opts: { flatten?: boolean; maxRows?: number; maxDepth?: number; maxCols?: number; arrayMode?: ArrayMode } = {},
): TableResult {
  const flatten = opts.flatten !== false;
  const maxRows = opts.maxRows ?? 5000;
  const maxDepth = opts.maxDepth ?? 5;
  const maxCols = opts.maxCols ?? 200;
  const arrayMode = opts.arrayMode ?? 'index';
  let data: unknown[] = [];
  if (Array.isArray(value)) data = value;
  else if (value && typeof value === 'object') {
    // If the object wraps a single/first big array (e.g. { data: [...] }), use it.
    const arrProp = Object.entries(value as Record<string, unknown>).find(([, v]) => Array.isArray(v));
    if (arrProp && Object.keys(value as Record<string, unknown>).length === 1) data = arrProp[1] as unknown[];
    else data = [value];
  } else data = [value];

  const truncated = data.length > maxRows;
  const slice = truncated ? data.slice(0, maxRows) : data;
  const rows = slice.map((r) => flattenRow(r, flatten, { maxDepth, maxCols, arrayMode }));
  const columns: string[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    for (const k of Object.keys(r)) {
      if (!seen.has(k)) {
        seen.add(k);
        columns.push(k);
      }
    }
  }
  return { columns, rows, rowCount: data.length, truncated };
}

function csvCell(v: string, delimiter: string): string {
  if (v.includes('"') || v.includes(delimiter) || /[\n\r]/.test(v)) return '"' + v.replace(/"/g, '""') + '"';
  return v;
}

export function tableToCsv(
  columns: string[],
  rows: Array<Record<string, string>>,
  opts: CsvTableOptions = {},
): string {
  const delimiter = opts.delimiter ?? ',';
  const lineEnding = opts.lineEnding ?? '\r\n';
  const bom = opts.bom !== false;
  const includeHeader = opts.header !== false;
  const lines: string[] = [];
  if (includeHeader) lines.push(columns.map((c) => csvCell(c, delimiter)).join(delimiter));
  for (const r of rows) lines.push(columns.map((c) => csvCell(r[c] ?? '', delimiter)).join(delimiter));
  return (bom ? '\uFEFF' : '') + lines.join(lineEnding) + lineEnding;
}
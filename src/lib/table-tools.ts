// Shared pure helpers for the CSV ↔ JSON and JSON → Excel tools.

import { parseCsv, csvToJson, detectDelimiter } from './diff.ts';
import { parseJson } from './json-format.ts';
import { jsonToTable, tableToCsv, type ArrayMode } from './json-table.ts';

/** Return a 3-line code snippet with a caret under the reported line/column. */
export function lineSnippet(raw: string, line?: number, column?: number): string {
  if (!line || line < 1) return '';
  const lines = raw.split('\n');
  const from = Math.max(0, line - 2);
  const to = Math.min(lines.length, line + 1);
  const width = String(to).length;
  const out: string[] = [];
  for (let i = from; i < to; i++) {
    const marker = i === line - 1 ? '>' : ' ';
    out.push(`${marker} ${String(i + 1).padStart(width)} | ${lines[i] ?? ''}`);
    if (i === line - 1) out.push(`  ${' '.repeat(width)} | ${' '.repeat(Math.max(0, (column || 1) - 1))}^`);
  }
  return out.join('\n');
}

export function jsonArrayToNdjson(value: unknown[]): string {
  return value.map((item) => JSON.stringify(item)).join('\n');
}

export type CsvToJsonOptions = {
  delimiter?: string; // undefined = auto-detect
  inferTypes?: boolean;
  trim?: boolean;
  headerRow?: boolean;
  output?: 'array' | 'ndjson';
  indent?: number;
};

export type CsvToJsonTextResult =
  | { ok: true; text: string; rows: number; columns: number; delimiter: string }
  | { ok: false; message: string; line?: number; column?: number; snippet?: string };

export function csvToJsonText(raw: string, opts: CsvToJsonOptions = {}): CsvToJsonTextResult {
  const src = raw.replace(/^\uFEFF/, '');
  if (!src.trim()) return { ok: false, message: 'Paste some CSV first.', line: 1, column: 1, snippet: lineSnippet(src, 1, 1) };
  const delimiter = opts.delimiter ?? detectDelimiter(src);
  const parsed = parseCsv(src, delimiter, { headerRow: opts.headerRow, trim: opts.trim });
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      line: parsed.line,
      column: parsed.column,
      snippet: lineSnippet(src, parsed.line, parsed.column),
    };
  }
  const res = csvToJson(src, {
    delimiter,
    inferTypes: opts.inferTypes,
    trim: opts.trim,
    headerRow: opts.headerRow,
  });
  if (!res.ok) return { ok: false, message: res.message };
  const indent = opts.indent === 4 ? 4 : 2;
  const text = opts.output === 'ndjson' ? jsonArrayToNdjson(res.value) : JSON.stringify(res.value, null, indent);
  return { ok: true, text, rows: res.value.length, columns: parsed.headers.length, delimiter };
}

export type JsonToCsvOptions = {
  delimiter?: string;
  flatten?: boolean;
  arrayMode?: ArrayMode;
  bom?: boolean;
  lineEnding?: '\r\n' | '\n';
  header?: boolean;
  maxRows?: number;
};

export type JsonToCsvTextResult =
  | { ok: true; csv: string; rows: number; columns: number; rowCount: number; truncated: boolean }
  | { ok: false; message: string; line?: number; column?: number; snippet?: string };

export function jsonToCsvText(input: unknown, opts: JsonToCsvOptions = {}): JsonToCsvTextResult {
  let data: unknown = input;
  if (typeof input === 'string') {
    const parsed = parseJson(input);
    if (!parsed.ok) {
      return {
        ok: false,
        message: parsed.message,
        line: parsed.line,
        column: parsed.column,
        snippet: lineSnippet(input, parsed.line, parsed.column),
      };
    }
    data = parsed.value;
  }
  if (data === null || data === undefined) return { ok: false, message: 'Nothing to convert.' };
  const table = jsonToTable(data, {
    flatten: opts.flatten !== false,
    arrayMode: opts.arrayMode ?? 'index',
    maxRows: opts.maxRows ?? 5000,
  });
  if (!table.columns.length) return { ok: false, message: 'No rows or columns found in that JSON.' };
  const csv = tableToCsv(table.columns, table.rows, {
    delimiter: opts.delimiter ?? ',',
    lineEnding: opts.lineEnding ?? '\r\n',
    bom: opts.bom !== false,
    header: opts.header !== false,
  });
  return {
    ok: true,
    csv,
    rows: table.rows.length,
    columns: table.columns.length,
    rowCount: table.rowCount,
    truncated: table.truncated,
  };
}

export function csvJsonDownloadMeta(mode: 'csv2json' | 'json2csv', output?: 'array' | 'ndjson'): { fileName: string; mime: string } {
  if (mode === 'csv2json') {
    return output === 'ndjson'
      ? { fileName: 'data.ndjson', mime: 'application/x-ndjson' }
      : { fileName: 'data.json', mime: 'application/json' };
  }
  return { fileName: 'data.csv', mime: 'text/csv' };
}
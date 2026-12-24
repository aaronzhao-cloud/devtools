// CSV → SQL generator (pure functions). Parses CSV/TSV with quotes and embedded newlines, infers
// column types, then reuses the JSON→SQL generator for PostgreSQL / MySQL / SQLite output.
import { convertJsonToSql, type SqlDialect, type InsertMode } from './json-sql.ts';

export type CsvSqlOptions = {
  delimiter?: 'auto' | ',' | ';' | '\t' | '|';
  headerRow?: boolean;
  dialect?: SqlDialect;
  tableName?: string;
  inferTypes?: boolean;
  insertMode?: InsertMode;
};

export type CsvSqlResult = {
  ok: boolean;
  error?: string;
  sql: string;
  rowCount: number;
  columns: { name: string; type: string; nullable: boolean }[];
  delimiter: string;
  warnings: string[];
};

export function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 8);
  if (!sample.length) return ',';
  const cands = [',', ';', '\t', '|'];
  let best = ',', bestScore = -1;
  for (const d of cands) {
    let total = 0, linesWith = 0;
    for (const line of sample) {
      // count candidate outside double quotes (rough)
      let inQ = false, count = 0;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') { if (inQ && line[i + 1] === '"') i++; else inQ = !inQ; }
        else if (!inQ && ch === d) count++;
      }
      if (count > 0) { total += count; linesWith++; }
    }
    const score = linesWith ? total + linesWith * 10 : 0;
    if (score > bestScore) { bestScore = score; best = d; }
  }
  return best;
}

export type CsvParseResult = { ok: boolean; error?: string; rows: string[][]; warnings: string[] };

/** RFC-4180 style CSV parser: quoted fields, doubled quotes, embedded delimiters and newlines. */
export function parseCsv(text: string, delimiter: string = ','): CsvParseResult {
  const src = (text || '').replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  const warnings: string[] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let fieldQuoted = false;
  let quoteStartLine = 1;
  let line = 1;
  let i = 0;
  const pushField = () => {
    row.push(fieldQuoted ? field : field.trim());
    field = ''; fieldQuoted = false;
  };
  const pushRow = () => {
    pushField();
    // skip completely empty rows
    if (row.length === 1 && row[0] === '') { row = []; return; }
    rows.push(row);
    row = [];
  };
  while (i < src.length) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      if (ch === '\n') line++;
      field += ch; i++; continue;
    }
    if (ch === '"' && field === '') { inQuotes = true; fieldQuoted = true; quoteStartLine = line; i++; continue; }
    if (ch === delimiter) { pushField(); i++; continue; }
    if (ch === '\r') { if (src[i + 1] === '\n') { i++; continue; } pushRow(); line++; i++; continue; }
    if (ch === '\n') { pushRow(); line++; i++; continue; }
    field += ch; i++;
  }
  if (inQuotes) return { ok: false, error: `Unclosed quote starting on line ${quoteStartLine} — add the closing " before the end of the file.`, rows: [], warnings };
  if (field !== '' || row.length > 0) pushRow();
  if (!rows.length) return { ok: false, error: 'No CSV rows found — paste or upload a file with at least one row.', rows: [], warnings };
  const widths = new Set(rows.map((r) => r.length));
  if (widths.size > 1) {
    const max = Math.max(...widths);
    const bad = rows.findIndex((r) => r.length > max);
    if (bad >= 0) warnings.push(`Line ${bad + 1} has more fields than other rows — check for an unquoted ${delimiter === '\t' ? 'tab' : `"${delimiter}"`}.`);
    else warnings.push('Some rows have fewer fields than others; missing cells were treated as empty.');
  }
  return { ok: true, rows, warnings };
}

function inferCsvValue(raw: string, inferTypes: boolean): unknown {
  if (raw === '' || raw === null || raw === undefined) return null;
  if (!inferTypes) return raw;
  const s = raw.trim();
  if (s === '') return raw === '' ? null : raw;
  if (/^(true|false)$/i.test(s)) return s.toLowerCase() === 'true';
  if (/^-?(0|[1-9]\d*)$/.test(s) && s.length <= 15) {
    const n = Number(s);
    if (Number.isSafeInteger(n)) return n;
  }
  if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(s) && s.length <= 24) {
    const n = Number(s);
    if (Number.isFinite(n)) return n;
  }
  return raw;
}

function uniqueCols(names: string[], width: number): string[] {
  const used = new Set<string>();
  const out: string[] = [];
  for (let i = 0; i < width; i++) {
    let base = (names[i] ?? '').trim();
    if (!base) base = `column_${i + 1}`;
    let c = base, n = 2;
    while (used.has(c)) c = `${base}_${n++}`;
    used.add(c);
    out.push(c);
  }
  return out;
}

export function convertCsvToSql(text: string, opts: CsvSqlOptions = {}): CsvSqlResult {
  const warnings: string[] = [];
  const fail = (error: string): CsvSqlResult => ({ ok: false, error, sql: '', rowCount: 0, columns: [], delimiter: ',', warnings });
  if (!text || !text.trim()) return fail('Paste CSV or upload a .csv file first.');
  const delimiter = opts.delimiter && opts.delimiter !== 'auto' ? opts.delimiter : detectDelimiter(text);
  const parsed = parseCsv(text, delimiter);
  if (!parsed.ok) return fail(parsed.error || 'Could not parse the CSV.');
  warnings.push(...parsed.warnings);
  const headerRow = opts.headerRow !== false;
  const inferTypes = opts.inferTypes !== false;
  const rows = parsed.rows;
  const width = rows.reduce((m, r) => Math.max(m, r.length), 0);
  if (!width) return fail('The CSV has no columns.');
  let columns: string[];
  let dataRows: string[][];
  if (headerRow) {
    columns = uniqueCols(rows[0], width);
    dataRows = rows.slice(1);
  } else {
    columns = Array.from({ length: width }, (_, i) => `column_${i + 1}`);
    dataRows = rows;
  }
  if (!dataRows.length) return fail('The CSV only has a header row — add at least one data row.');
  if (dataRows.length > 50000) warnings.push(`${dataRows.length} rows — the generated SQL will be large.`);
  const objects: Record<string, unknown>[] = dataRows.map((r) => {
    const o: Record<string, unknown> = {};
    for (let i = 0; i < columns.length; i++) {
      const raw = r[i];
      o[columns[i]] = raw === undefined || raw === '' ? null : inferCsvValue(raw, inferTypes);
    }
    return o;
  });
  const json = JSON.stringify(objects);
  const r = convertJsonToSql(json, {
    dialect: opts.dialect || 'postgres',
    tableName: opts.tableName || 'items',
    nested: 'json',
    insertMode: opts.insertMode || 'batch',
  });
  if (!r.ok) return fail(r.error || 'Could not generate SQL.');
  warnings.push(...r.warnings);
  return {
    ok: true,
    sql: r.sql,
    rowCount: r.rowCount,
    columns: r.columns.map((c) => ({ name: c.name, type: c.type, nullable: c.nullable })),
    delimiter: delimiter === '\t' ? '\\t' : delimiter,
    warnings,
  };
}

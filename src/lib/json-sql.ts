// JSON → SQL converter (pure functions). Infers column types from a JSON array of objects and
// emits CREATE TABLE + INSERT statements for PostgreSQL, MySQL or SQLite.

export type SqlDialect = 'postgres' | 'mysql' | 'sqlite';
export type NestedMode = 'json' | 'flatten' | 'split';
export type InsertMode = 'batch' | 'single' | 'schema-only';

export type JsonSqlOptions = {
  dialect?: SqlDialect;
  tableName?: string;
  nested?: NestedMode;
  insertMode?: InsertMode;
};

export type SqlColumn = { name: string; type: string; nullable: boolean; json?: boolean };
export type JsonSqlResult = {
  ok: boolean;
  error?: string;
  sql: string;
  columns: SqlColumn[];
  rowCount: number;
  tables: string[];
  warnings: string[];
};

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type SqlType = 'integer' | 'bigint' | 'float' | 'boolean' | 'json' | 'text';

function quoteId(name: string, dialect: SqlDialect): string {
  if (dialect === 'mysql') return '`' + name.replace(/`/g, '``') + '`';
  return '"' + name.replace(/"/g, '""') + '"';
}

function cleanTableName(raw: string): string {
  const t = (raw || '').trim();
  if (!t) return 'items';
  return t.replace(/[^A-Za-z0-9_$]+/g, '_').replace(/^(\d)/, '_$1').slice(0, 60) || 'items';
}

function isPlainObject(v: unknown): v is { [k: string]: Json } {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function jsonTypeOf(v: Json): 'null' | 'boolean' | 'integer' | 'float' | 'string' | 'object' | 'array' {
  if (v === null) return 'null';
  if (typeof v === 'boolean') return 'boolean';
  if (typeof v === 'number') return Number.isInteger(v) && Math.abs(v) <= Number.MAX_SAFE_INTEGER ? 'integer' : 'float';
  if (typeof v === 'string') return 'string';
  if (Array.isArray(v)) return 'array';
  return 'object';
}

function mergeTypes(types: Set<string>): SqlType {
  const t = new Set(types);
  t.delete('null');
  if (!t.size) return 'text';
  if (t.size === 1) {
    const only = [...t][0];
    if (only === 'integer') return 'integer';
    if (only === 'float') return 'float';
    if (only === 'boolean') return 'boolean';
    if (only === 'string') return 'text';
    if (only === 'object' || only === 'array') return 'json';
  }
  if (t.size === 2 && t.has('integer') && t.has('float')) return 'float';
  if (t.has('object') || t.has('array')) return 'json';
  return 'text';
}

function sqlType(type: SqlType, dialect: SqlDialect, big = false): string {
  if (dialect === 'sqlite') {
    switch (type) {
      case 'integer': return 'INTEGER';
      case 'bigint': return 'INTEGER';
      case 'float': return 'REAL';
      case 'boolean': return 'INTEGER';
      case 'json': return 'TEXT';
      default: return 'TEXT';
    }
  }
  if (dialect === 'mysql') {
    switch (type) {
      case 'integer': return big ? 'BIGINT' : 'INT';
      case 'bigint': return 'BIGINT';
      case 'float': return 'DOUBLE';
      case 'boolean': return 'TINYINT(1)';
      case 'json': return 'JSON';
      default: return 'TEXT';
    }
  }
  switch (type) {
    case 'integer': return big ? 'bigint' : 'integer';
    case 'bigint': return 'bigint';
    case 'float': return 'double precision';
    case 'boolean': return 'boolean';
    case 'json': return 'jsonb';
    default: return 'text';
  }
}

function escapeStr(s: string): string {
  return "'" + s.replace(/'/g, "''") + "'";
}

function literalSql(v: Json, dialect: SqlDialect, isJsonCol = false): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'boolean') return dialect === 'postgres' ? (v ? 'TRUE' : 'FALSE') : v ? '1' : '0';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  if (typeof v === 'string') return escapeStr(v);
  return escapeStr(JSON.stringify(v));
}

/** Flatten nested objects into underscore-joined column names; arrays stay as JSON values. */
function flattenRow(row: { [k: string]: Json }, prefix = '', depth = 0): { [k: string]: Json } {
  const out: { [k: string]: Json } = {};
  for (const [k, v] of Object.entries(row)) {
    const name = prefix ? `${prefix}_${k}` : k;
    if (isPlainObject(v) && depth < 3 && Object.keys(v).length > 0) {
      Object.assign(out, flattenRow(v, name, depth + 1));
    } else {
      out[name] = v;
    }
  }
  return out;
}

type ColumnPlan = { name: string; type: SqlType; nullable: boolean; big: boolean; hasJson: boolean };

function inferColumns(rows: { [k: string]: Json }[]): ColumnPlan[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  const typeSets = new Map<string, Set<string>>();
  const nullCounts = new Map<string, number>();
  const bigFlags = new Map<string, boolean>();
  const hasJson = new Set<string>();
  for (const row of rows) {
    for (const [k, v] of Object.entries(row)) {
      if (!seen.has(k)) { seen.add(k); keys.push(k); typeSets.set(k, new Set()); nullCounts.set(k, 0); bigFlags.set(k, false); }
      const jt = jsonTypeOf(v);
      typeSets.get(k)!.add(jt);
      if (v === null) nullCounts.set(k, nullCounts.get(k)! + 1);
      if (jt === 'integer' && typeof v === 'number' && (v > 2147483647 || v < -2147483648)) bigFlags.set(k, true);
      if (jt === 'object' || jt === 'array') hasJson.add(k);
    }
  }
  return keys.map((k) => {
    const type = mergeTypes(typeSets.get(k)!);
    const nullable = (nullCounts.get(k) || 0) > 0 || rows.some((r) => !(k in r));
    return { name: k, type, nullable, big: bigFlags.get(k) || false, hasJson: hasJson.has(k) };
  });
}

function buildCreate(quotedTable: string, cols: { name: string; ddlType: string; nullable: boolean; extra?: string }[], dialect: SqlDialect, ddlCols: string[]): string {
  const lines = cols.map((c) => `  ${quoteId(c.name, dialect)} ${c.ddlType}${c.nullable ? '' : ' NOT NULL'}${c.extra ? ' ' + c.extra : ''}`);
  if (ddlCols.length) lines.push(...ddlCols.map((c) => '  ' + c));
  return `CREATE TABLE ${quotedTable} (\n${lines.join(',\n')}\n);`;
}

function insertStatements(quotedTable: string, columns: string[], rows: Json[][], dialect: SqlDialect, mode: InsertMode): string[] {
  if (mode === 'schema-only' || !rows.length) return [];
  const colList = columns.map((c) => quoteId(c, dialect)).join(', ');
  const rowSql = (vals: Json[]) => `(${vals.map((v) => literalSql(v, dialect)).join(', ')})`;
  if (mode === 'single') return rows.map((vals) => `INSERT INTO ${quotedTable} (${colList}) VALUES ${rowSql(vals)};`);
  const out: string[] = [];
  const CHUNK = 200;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const slice = rows.slice(i, i + CHUNK);
    out.push(`INSERT INTO ${quotedTable} (${colList}) VALUES\n  ${slice.map(rowSql).join(',\n  ')};`);
  }
  return out;
}

function valueForColumn(row: { [k: string]: Json }, col: ColumnPlan, mode: NestedMode, dialect: SqlDialect): Json {
  if (col.hasJson && (col.type === 'json')) {
    const v = row[col.name];
    if (v === undefined) return null;
    return typeof v === 'string' ? v : JSON.stringify(v);
  }
  return row[col.name] === undefined ? null : row[col.name];
}

function emitSimpleTable(tableName: string, rows: { [k: string]: Json }[], dialect: SqlDialect, nested: 'json' | 'flatten', mode: InsertMode): { sql: string; columns: SqlColumn[]; warnings: string[] } {
  const warnings: string[] = [];
  const sourceRows = nested === 'flatten' ? rows.map((r) => flattenRow(r)) : rows;
  const plans = inferColumns(sourceRows);
  if (!plans.length) { return { sql: '', columns: [], warnings }; }
  const quoted = quoteId(tableName, dialect);
  const cols = plans.map((p) => ({
    name: p.name,
    ddlType: sqlType(p.type, dialect, p.big),
    nullable: p.nullable,
  }));
  const ddl = buildCreate(quoted, cols, dialect, []);
  const names = plans.map((p) => p.name);
  const valueRows = sourceRows.map((r) => plans.map((p) => {
    const v = r[p.name];
    if (v === undefined || v === null) return null;
    if (p.type === 'json') return JSON.stringify(v);
    if (p.type === 'text' && typeof v !== 'string') return typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (p.type === 'integer' || p.type === 'bigint' || p.type === 'float') {
      if (typeof v === 'number') return v;
      const n = Number(v);
      return Number.isFinite(n) ? n : String(v);
    }
    return v;
  }));
  const sql = [ddl, ...insertStatements(quoted, names, valueRows, dialect, mode)].join('\n\n');
  return {
    sql,
    columns: plans.map((p) => ({ name: p.name, type: sqlType(p.type, dialect, p.big), nullable: p.nullable, json: p.type === 'json' })),
    warnings,
  };
}

export function convertJsonToSql(input: string, opts: JsonSqlOptions = {}): JsonSqlResult {
  const dialect: SqlDialect = opts.dialect === 'mysql' || opts.dialect === 'sqlite' ? opts.dialect : 'postgres';
  const nested: NestedMode = opts.nested === 'flatten' || opts.nested === 'split' ? opts.nested : 'json';
  const insertMode: InsertMode = opts.insertMode === 'single' || opts.insertMode === 'schema-only' ? opts.insertMode : 'batch';
  const table = cleanTableName(opts.tableName || 'items');
  const warnings: string[] = [];
  const text = (input || '').trim();
  const fail = (error: string): JsonSqlResult => ({ ok: false, error, sql: '', columns: [], rowCount: 0, tables: [], warnings });
  if (!text) return fail('Paste a JSON array of objects (or a single object) first.');
  let parsed: unknown;
  try { parsed = JSON.parse(text); }
  catch (e: any) { return fail('Invalid JSON: ' + (e?.message || 'parse error')); }

  let rows: { [k: string]: Json }[];
  if (Array.isArray(parsed)) {
    if (!parsed.length) return fail('The JSON array is empty — add at least one object so column types can be inferred.');
    if (!parsed.every((x) => isPlainObject(x))) return fail('Every item in the array must be a JSON object (key/value). Arrays of strings or numbers are not tabular.');
    rows = parsed as { [k: string]: Json }[];
  } else if (isPlainObject(parsed)) {
    rows = [parsed as { [k: string]: Json }];
  } else {
    return fail('Top-level JSON must be an array of objects or a single object.');
  }
  if (!rows.length) return fail('No JSON objects found.');
  if (rows.length > 50000) warnings.push(`Large input (${rows.length} rows) — the SQL will be big and may be slow to paste into a database client.`);

  // Split mode: pull out arrays of objects into child tables.
  if (nested === 'split') {
    const childKeys: string[] = [];
    const seen = new Set<string>();
    for (const row of rows) {
      for (const [k, v] of Object.entries(row)) {
        if (Array.isArray(v) && v.length > 0 && v.every((x) => isPlainObject(x)) && !seen.has(k)) { seen.add(k); childKeys.push(k); }
      }
    }
    if (!childKeys.length) {
      warnings.push('No top-level arrays of objects were found — fell back to flattening nested objects.');
      return runSimple(rows, table, dialect, 'flatten', insertMode, warnings);
    }
    const parentQuoted = quoteId(table, dialect);
    const hasId = rows.every((r) => r.id !== undefined && r.id !== null && (typeof r.id === 'number' || typeof r.id === 'string'));
    const parentSource = rows.map((r, idx) => {
      const copy: { [k: string]: Json } = {};
      for (const [k, v] of Object.entries(r)) {
        if (childKeys.includes(k)) continue;
        copy[k] = v;
      }
      const flat = flattenRow(copy);
      if (!hasId) flat.id = idx + 1;
      return flat;
    });
    if (!hasId) warnings.push(`Added a synthetic "id" column (1..${rows.length}) so child tables can reference parent rows.`);
    const parentPlans = inferColumns(parentSource);
    // make sure id exists as a column plan
    if (!parentPlans.some((p) => p.name === 'id')) {
      parentPlans.unshift({ name: 'id', type: 'integer', nullable: false, big: false, hasJson: false });
    }
    const idPlan = parentPlans.find((p) => p.name === 'id')!;
    idPlan.nullable = false;
    const idSqlType = sqlType(idPlan.type, dialect, idPlan.big);
    const parentCols = parentPlans.map((p) => ({ name: p.name, ddlType: sqlType(p.type, dialect, p.big), nullable: p.nullable }));
    const sqlParts: string[] = [];
    sqlParts.push(buildCreate(parentQuoted, parentCols, dialect, [`PRIMARY KEY (${quoteId('id', dialect)})`]));
    const parentNames = parentPlans.map((p) => p.name);
    const parentRows = parentSource.map((r) => parentPlans.map((p) => {
      const v = r[p.name];
      if (v === undefined || v === null) return null;
      if (p.type === 'json') return JSON.stringify(v);
      return v;
    }));
    sqlParts.push(...insertStatements(parentQuoted, parentNames, parentRows, dialect, insertMode));

    const tables = [table];
    for (const key of childKeys) {
      const childTable = `${table}_${cleanTableName(key)}`;
      tables.push(childTable);
      const items: { [k: string]: Json }[] = [];
      const childRows: { [parentId: Json]: { [k: string]: Json }[] } = {};
      rows.forEach((r, idx) => {
        const parentId = hasId ? r.id : idx + 1;
        const arr = Array.isArray(r[key]) ? (r[key] as Json[]) : [];
        for (const it of arr) {
          if (isPlainObject(it)) items.push(it);
          (childRows[parentId] = childRows[parentId] || []).push({ ...(it as any), _parent_id: parentId });
        }
      });
      const flatItems = items.map((it) => flattenRow(it));
      const childPlansAll = inferColumns(flatItems);
      // build rows with parent FK
      const fkName = `${table}_id`;
      const childCols: string[] = [fkName, ...childPlansAll.map((p) => p.name)];
      const childDdlCols = [
        { name: fkName, ddlType: idSqlType, nullable: false },
        ...childPlansAll.map((p) => ({ name: p.name, ddlType: sqlType(p.type, dialect, p.big), nullable: p.nullable })),
      ];
      const childQuoted = quoteId(childTable, dialect);
      const fkClause = `FOREIGN KEY (${quoteId(fkName, dialect)}) REFERENCES ${parentQuoted} (${quoteId('id', dialect)})`;
      sqlParts.push(buildCreate(childQuoted, childDdlCols, dialect, [fkClause]));
      const allChildRows: Json[][] = [];
      rows.forEach((r, idx) => {
        const parentId = hasId ? r.id : idx + 1;
        const arr = Array.isArray(r[key]) ? (r[key] as Json[]) : [];
        for (const it of arr) {
          if (!isPlainObject(it)) continue;
          const flat = flattenRow(it);
          const vals: Json[] = [parentId as Json, ...childPlansAll.map((p) => {
            const v = flat[p.name];
            if (v === undefined || v === null) return null;
            if (p.type === 'json') return JSON.stringify(v);
            return v;
          })];
          allChildRows.push(vals);
        }
      });
      sqlParts.push(...insertStatements(childQuoted, childCols, allChildRows, dialect, insertMode));
    }
    return {
      ok: true,
      sql: sqlParts.filter(Boolean).join('\n\n'),
      columns: parentPlans.map((p) => ({ name: p.name, type: sqlType(p.type, dialect, p.big), nullable: p.nullable, json: p.type === 'json' })),
      rowCount: rows.length,
      tables,
      warnings,
    };
  }

  return runSimple(rows, table, dialect, nested, insertMode, warnings);
}

function runSimple(rows: { [k: string]: Json }[], table: string, dialect: SqlDialect, nested: 'json' | 'flatten', insertMode: InsertMode, warnings: string[]): JsonSqlResult {
  const emitted = emitSimpleTable(table, rows, dialect, nested, insertMode);
  if (!emitted.sql) {
    warnings.push('No columns found — rows are empty objects.');
    return { ok: false, error: 'JSON objects have no keys, so there is nothing to put in a table.', sql: '', columns: [], rowCount: rows.length, tables: [], warnings };
  }
  const plans = inferColumns(nested === 'flatten' ? rows.map((r) => flattenRow(r)) : rows);
  const columnNames = plans.map((p) => p.name);
  // Detect inconsistent value types so users are not surprised by TEXT columns.
  for (const p of plans) {
    const types = new Set<string>();
    for (const r of rows) {
      const v = (nested === 'flatten' ? flattenRow(r) : r)[p.name];
      if (v !== undefined) types.add(jsonTypeOf(v));
    }
    types.delete('null');
    const mapped = p.type;
    if (types.size > 1 && !(types.size === 2 && types.has('integer') && types.has('float'))) {
      warnings.push(`Column "${p.name}" has mixed JSON types (${[...types].join(', ')}) — stored as ${p.type === 'json' ? 'JSON' : 'TEXT'}.`);
    }
    if (mapped === 'json' && dialect === 'sqlite') warnings.push(`Column "${p.name}" is JSON — SQLite stores it as TEXT; use json_extract() to query inside it.`);
  }
  warnings.push(...emitted.warnings);
  return {
    ok: true,
    sql: emitted.sql,
    columns: emitted.columns,
    rowCount: rows.length,
    tables: [table],
    warnings,
  };
}

export { cleanTableName };

// SQL (CREATE TABLE + INSERT) → JSON rows. Pure string parsing, no DOM.
// Handles MySQL/PostgreSQL/SQLite style quoting, multi-row INSERTs, comments, escaped strings and
// column lists taken from either the INSERT column list or the CREATE TABLE definition.

export type SqlToJsonOptions = {
  pretty?: boolean;
  indent?: number;
  /** 'records' → array of row objects (default); 'values' → array of value arrays. */
  mode?: 'records' | 'values';
};

export type SqlTableResult = {
  name: string;
  columns: string[];
  rows: Array<Record<string, unknown> | unknown[]>;
  rowCount: number;
};

export type SqlToJsonResult =
  | { ok: true; json: string; tables: SqlTableResult[]; warnings: string[]; stats: { statements: number; inserts: number; rows: number; tables: number } }
  | { ok: false; error: string };

function unquoteIdent(raw: string): string {
  let s = raw.trim();
  const lastDot = s.lastIndexOf('.');
  if (lastDot >= 0 && !/^[`"[]/.test(s.slice(lastDot + 1))) s = s.slice(lastDot + 1);
  else if (lastDot >= 0) s = s.slice(lastDot + 1);
  if ((s.startsWith('`') && s.endsWith('`')) || (s.startsWith('"') && s.endsWith('"')) || (s.startsWith('[') && s.endsWith(']'))) {
    s = s.slice(1, -1).replace(/``/g, '`').replace(/""/g, '"');
  }
  return s;
}

/** Split SQL text into statements on top-level semicolons, skipping strings and comments. */
export function splitSqlStatements(input: string): { ok: true; statements: string[] } | { ok: false; error: string } {
  const s = String(input ?? '');
  const out: string[] = [];
  let cur = '';
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "'" || c === '"' || c === '`') {
      const q = c;
      let j = i + 1;
      let closed = false;
      while (j < s.length) {
        if (s[j] === '\\' && q !== '`') { j += 2; continue; }
        if (s[j] === q) {
          if (s[j + 1] === q) { j += 2; continue; }
          closed = true; j++; break;
        }
        j++;
      }
      if (!closed) return { ok: false, error: `Unterminated ${q === "'" ? 'string literal' : 'quoted identifier'} — add the closing ${q}.` };
      cur += s.slice(i, j);
      i = j;
      continue;
    }
    if (c === '-' && s[i + 1] === '-') {
      let j = s.indexOf('\n', i);
      if (j < 0) j = s.length;
      cur += s.slice(i, j);
      i = j;
      continue;
    }
    if (c === '/' && s[i + 1] === '*') {
      const end = s.indexOf('*/', i + 2);
      if (end < 0) return { ok: false, error: 'Unterminated /* comment — add the closing */.' };
      cur += s.slice(i, end + 2);
      i = end + 2;
      continue;
    }
    if (c === '#' && (i === 0 || /\s/.test(s[i - 1]))) {
      let j = s.indexOf('\n', i);
      if (j < 0) j = s.length;
      cur += s.slice(i, j);
      i = j;
      continue;
    }
    if (c === ';') {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
      i++;
      continue;
    }
    cur += c;
    i++;
  }
  if (cur.trim()) out.push(cur.trim());
  return { ok: true, statements: out };
}

function stripSqlComments(stmt: string): string {
  let out = '';
  let i = 0;
  while (i < stmt.length) {
    const c = stmt[i];
    if (c === "'" || c === '"' || c === '`') {
      const q = c;
      let j = i + 1;
      while (j < stmt.length) {
        if (stmt[j] === '\\' && q !== '`') { j += 2; continue; }
        if (stmt[j] === q) { if (stmt[j + 1] === q) { j += 2; continue; } j++; break; }
        j++;
      }
      out += stmt.slice(i, j);
      i = j;
      continue;
    }
    if (c === '-' && stmt[i + 1] === '-') { const n = stmt.indexOf('\n', i); i = n < 0 ? stmt.length : n; continue; }
    if (c === '#' && (i === 0 || /\s/.test(stmt[i - 1]))) { const n = stmt.indexOf('\n', i); i = n < 0 ? stmt.length : n; continue; }
    if (c === '/' && stmt[i + 1] === '*') { const n = stmt.indexOf('*/', i + 2); i = n < 0 ? stmt.length : n + 2; out += ' '; continue; }
    out += c;
    i++;
  }
  return out;
}

function splitTopLevel(body: string, sep = ','): string[] {
  const out: string[] = [];
  let cur = '', depth = 0, i = 0;
  while (i < body.length) {
    const c = body[i];
    if (c === "'" || c === '"' || c === '`') {
      const q = c;
      let j = i + 1;
      while (j < body.length) {
        if (body[j] === '\\' && q !== '`') { j += 2; continue; }
        if (body[j] === q) { if (body[j + 1] === q) { j += 2; continue; } j++; break; }
        j++;
      }
      cur += body.slice(i, j);
      i = j;
      continue;
    }
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    if (c === sep && depth === 0) { out.push(cur); cur = ''; i++; continue; }
    cur += c;
    i++;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

const CREATE_RE = /^CREATE\s+(?:TEMP(?:ORARY)?\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([`"\[]?[\w$]+[`"\]]?(?:\.[`"\[]?[\w$]+[`"\]]?)?)\s*\(/i;

function parseCreateTable(stmt: string, warnings: string[]): { name: string; columns: string[] } | null {
  const m = CREATE_RE.exec(stmt.trim());
  if (!m) return null;
  const name = unquoteIdent(m[1]);
  const openIdx = stmt.indexOf('(', m.index + m[0].length - 1);
  let depth = 0, closeIdx = -1, i = openIdx;
  while (i < stmt.length) {
    const c = stmt[i];
    if (c === "'" || c === '"' || c === '`') {
      const q = c;
      let j = i + 1;
      while (j < stmt.length) {
        if (stmt[j] === '\\' && q !== '`') { j += 2; continue; }
        if (stmt[j] === q) { if (stmt[j + 1] === q) { j += 2; continue; } j++; break; }
        j++;
      }
      i = j;
      continue;
    }
    if (c === '(') depth++;
    else if (c === ')') { depth--; if (depth === 0) { closeIdx = i; break; } }
    i++;
  }
  if (closeIdx < 0) { warnings.push(`CREATE TABLE ${name} looks truncated — column list may be incomplete.`); return { name, columns: [] }; }
  const body = stmt.slice(openIdx + 1, closeIdx);
  const columns: string[] = [];
  const CONSTRAINT_RE = /^(?:CONSTRAINT|PRIMARY\s+KEY|UNIQUE|FOREIGN\s+KEY|INDEX|KEY|FULLTEXT|SPATIAL|CHECK|EXCLUDE)\b/i;
  for (const part of splitTopLevel(body)) {
    const t = part.trim();
    if (!t || CONSTRAINT_RE.test(t)) continue;
    const cm = /^([`"\[]?[\w$]+[`"\]]?)/.exec(t);
    if (cm) {
      const col = unquoteIdent(cm[1]);
      if (!columns.includes(col)) columns.push(col);
    }
  }
  return { name, columns };
}

function parseSqlLiteral(raw: string, warnings: string[], context: string): unknown {
  const t = raw.trim();
  if (!t) return null;
  if (/^null$/i.test(t)) return null;
  if (/^true$/i.test(t)) return true;
  if (/^false$/i.test(t)) return false;
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(t)) {
    const n = Number(t);
    return Number.isFinite(n) ? n : t;
  }
  if (t.startsWith("'")) {
    let out = '';
    let i = 1;
    const end = t.length - (t.endsWith("'") ? 2 : 0);
    while (i <= end) {
      const c = t[i];
      if (c === '\\') {
        const n = t[i + 1];
        const map: Record<string, string> = { n: '\n', r: '\r', t: '\t', '0': '\0', '\\': '\\', "'": "'", '"': '"', b: '\b', Z: '\x1a' };
        if (n in map) { out += map[n]; i += 2; continue; }
        out += n ?? '';
        i += 2;
        continue;
      }
      if (c === "'" && t[i + 1] === "'") { out += "'"; i += 2; continue; }
      out += c;
      i++;
    }
    return out;
  }
  if (/^(?:now|current_timestamp|current_date|current_time)\s*(?:\(\s*\))?$/i.test(t)) return t;
  if (/^0x[0-9a-f]+$/i.test(t)) return parseInt(t.slice(2), 16);
  warnings.push(`${context}: unrecognised value “${t.slice(0, 40)}” — kept as a string.`);
  return t.replace(/^[`"]|[`"]$/g, '');
}

const INSERT_RE = /^INSERT\s+(?:IGNORE\s+)?(?:INTO\s+)?([`"\[]?[\w$]+[`"\]]?(?:\.[`"\[]?[\w$]+[`"\]]?)?)\s*(?:\(([^)]*)\))?\s*VALUES\s*/i;

export function parseInsert(stmt: string, knownColumns: Map<string, string[]>, warnings: string[]): { name: string; columns: string[]; rows: Array<{ values: unknown[]; hasColumnList: boolean }> } | null {
  const m = INSERT_RE.exec(stmt.trim());
  if (!m) return null;
  const name = unquoteIdent(m[1]);
  let columns: string[] = [];
  let hasColumnList = false;
  if (m[2] !== undefined) {
    hasColumnList = true;
    columns = splitTopLevel(m[2]).map((c) => unquoteIdent(c)).filter(Boolean);
  } else if (knownColumns.has(name)) {
    columns = [...(knownColumns.get(name) as string[])];
  }
  let rest = stmt.trim().slice(m[0].length);
  // trim trailing ON DUPLICATE KEY / ON CONFLICT / RETURNING clauses
  const tailMatch = /\b(?:ON\s+DUPLICATE\s+KEY\b|ON\s+CONFLICT\b|RETURNING\b)/i.exec(rest);
  if (tailMatch) rest = rest.slice(0, tailMatch.index);
  const tuples: string[] = [];
  let i = 0;
  while (i < rest.length) {
    while (i < rest.length && /[\s,]/.test(rest[i])) i++;
    if (i >= rest.length) break;
    if (rest[i] !== '(') break;
    let depth = 0, j = i;
    while (j < rest.length) {
      const c = rest[j];
      if (c === "'" || c === '"' || c === '`') {
        const q = c;
        let k = j + 1;
        while (k < rest.length) {
          if (rest[k] === '\\' && q !== '`') { k += 2; continue; }
          if (rest[k] === q) { if (rest[k + 1] === q) { k += 2; continue; } k++; break; }
          k++;
        }
        j = k;
        continue;
      }
      if (c === '(') depth++;
      else if (c === ')') { depth--; if (depth === 0) { j++; break; } }
      j++;
    }
    if (depth !== 0) { warnings.push(`INSERT into ${name}: a VALUES tuple is missing its closing ).`); break; }
    tuples.push(rest.slice(i + 1, j - 1));
    i = j;
  }
  const rows: Array<{ values: unknown[]; hasColumnList: boolean }> = [];
  for (const tup of tuples) {
    const parts = splitTopLevel(tup);
    rows.push({ values: parts.map((p, idx) => parseSqlLiteral(p, warnings, `INSERT into ${name}, value ${idx + 1}`)), hasColumnList });
  }
  if (!tuples.length) warnings.push(`INSERT into ${name}: no VALUES (...) tuples were found.`);
  return { name, columns, rows };
}

export function parseSqlToJson(input: string, options: SqlToJsonOptions = {}): SqlToJsonResult {
  const src = String(input ?? '');
  if (!src.trim()) return { ok: false, error: 'Paste SQL with CREATE TABLE and INSERT statements — for example INSERT INTO users (id, name) VALUES (1, \'Ada\');' };
  const split = splitSqlStatements(src);
  if (!split.ok) return split;
  if (!split.statements.length) return { ok: false, error: 'No SQL statements were found.' };
  const warnings: string[] = [];
  const pretty = options.pretty !== false;
  const indent = options.indent ?? 2;
  const mode = options.mode === 'values' ? 'values' : 'records';

  const tableOrder: string[] = [];
  const knownColumns = new Map<string, string[]>();
  const tableRows = new Map<string, Array<{ values: unknown[]; columns: string[] }>>();
  let inserts = 0, ignored = 0, totalRows = 0;

  for (const rawStmt of split.statements) {
    const stmt = stripSqlComments(rawStmt).trim();
    if (!stmt) continue;
    if (CREATE_RE.test(stmt)) {
      const ct = parseCreateTable(stmt, warnings);
      if (ct && !knownColumns.has(ct.name)) { knownColumns.set(ct.name, ct.columns); tableOrder.push(ct.name); }
      continue;
    }
    if (/^INSERT\b/i.test(stmt)) {
      const ins = parseInsert(stmt, knownColumns, warnings);
      if (!ins) { ignored++; continue; }
      inserts++;
      if (!knownColumns.has(ins.name)) { knownColumns.set(ins.name, []); tableOrder.push(ins.name); }
      const hasCols = ins.columns.length > 0;
      if (hasCols && knownColumns.get(ins.name)!.length === 0) knownColumns.set(ins.name, [...ins.columns]);
      const cols = hasCols ? ins.columns : (knownColumns.get(ins.name)!.length ? knownColumns.get(ins.name)! : []);
      if (!tableRows.has(ins.name)) tableRows.set(ins.name, []);
      for (const r of ins.rows) {
        let rowCols = cols;
        if (!rowCols.length) {
          rowCols = r.values.map((_, i) => `column${i + 1}`);
          warnings.push(`Table ${ins.name} has no column list or CREATE TABLE — used generic keys column1…column${r.values.length}.`);
        }
        if (r.values.length !== rowCols.length) {
          warnings.push(`INSERT into ${ins.name}: expected ${rowCols.length} value${rowCols.length === 1 ? '' : 's'} for (${rowCols.join(', ')}) but found ${r.values.length}.`);
        }
        tableRows.get(ins.name)!.push({ values: r.values, columns: rowCols });
        totalRows++;
      }
      continue;
    }
    ignored++;
  }

  if (!tableRows.size) {
    const hasCreate = [...knownColumns.values()].some((c) => c.length > 0);
    return { ok: false, error: hasCreate ? 'Only CREATE TABLE statements were found — add at least one INSERT INTO … VALUES (…) statement to get JSON rows.' : 'No INSERT INTO … VALUES (…) statements were found. Paste INSERT statements (CREATE TABLE is optional but gives better column names).' };
  }

  const tables: SqlTableResult[] = [];
  for (const name of tableOrder) {
    const entries = tableRows.get(name);
    if (!entries || !entries.length) continue;
    const rows = entries.map((e) => {
      if (mode === 'values') return e.values;
      const obj: Record<string, unknown> = {};
      e.columns.forEach((col, i) => { obj[col] = i < e.values.length ? e.values[i] : null; });
      return obj;
    });
    tables.push({ name, columns: knownColumns.get(name) || [], rows, rowCount: rows.length });
  }
  const payload: unknown = tables.length === 1 ? tables[0].rows : Object.fromEntries(tables.map((t) => [t.name, t.rows]));
  const json = JSON.stringify(payload, null, pretty ? indent : 0);
  if (ignored) warnings.push(`Skipped ${ignored} statement${ignored === 1 ? '' : 's'} that were not CREATE TABLE or INSERT (SELECT, UPDATE, SET, etc.).`);
  return {
    ok: true,
    json,
    tables,
    warnings: [...new Set(warnings)],
    stats: { statements: split.statements.length, inserts, rows: totalRows, tables: tables.length },
  };
}
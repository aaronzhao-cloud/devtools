// SQL DDL → ER diagram model, Mermaid text and standalone SVG. Pure functions, no dependencies.
export type ErColumn = {
  name: string;
  type: string;
  pk: boolean;
  unique: boolean;
  nullable: boolean;
  references?: { table: string; column: string; inferred: boolean };
};

export type ErTable = { name: string; columns: ErColumn[]; primaryKey: string[] };

export type ErRelation = {
  from: string;
  fromColumns: string[];
  to: string;
  toColumns: string[];
  inferred: boolean;
  name?: string;
};

export type ErSchema = {
  ok: boolean;
  errors: string[];
  warnings: string[];
  tables: ErTable[];
  relations: ErRelation[];
};

export type ParseOptions = { infer?: boolean };

const MULTI_TYPES: Record<string, string[]> = {
  double: ['precision'],
  character: ['varying'],
  bit: ['varying'],
  national: ['character', 'varying'],
  timestamp: ['with', 'without', 'time', 'zone'],
  time: ['with', 'without', 'time', 'zone'],
};

/* ---------------- low-level SQL scanning ---------------- */

export function stripSqlComments(sql: string): string {
  let out = '';
  let i = 0;
  let q: string | null = null;
  while (i < sql.length) {
    const c = sql[i];
    const n = sql[i + 1];
    if (q) {
      out += c;
      if (c === q) {
        if (q !== ']' && sql[i + 1] === q) {
          out += sql[i + 1];
          i += 2;
          continue;
        }
        q = null;
      } else if (c === '\\' && q === "'" && i + 1 < sql.length) {
        out += sql[i + 1];
        i += 2;
        continue;
      }
      i++;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      q = c;
      out += c;
      i++;
      continue;
    }
    if (c === '-' && n === '-') {
      while (i < sql.length && sql[i] !== '\n') {
        out += ' ';
        i++;
      }
      continue;
    }
    if (c === '#') {
      while (i < sql.length && sql[i] !== '\n') {
        out += ' ';
        i++;
      }
      continue;
    }
    if (c === '/' && n === '*') {
      i += 2;
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) {
        out += sql[i] === '\n' ? '\n' : ' ';
        i++;
      }
      i += 2;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

export function readSqlIdent(s: string, startPos = 0): { name: string; end: number } | null {
  let pos = startPos;
  while (pos < s.length && /\s/.test(s[pos])) pos++;
  if (pos >= s.length) return null;
  const ch = s[pos];
  if (ch === '`' || ch === '"' || ch === '[') {
    const close = ch === '[' ? ']' : ch;
    let j = pos + 1;
    let out = '';
    while (j < s.length) {
      if (s[j] === close) {
        if (close !== ']' && s[j + 1] === close) {
          out += close;
          j += 2;
          continue;
        }
        break;
      }
      out += s[j];
      j++;
    }
    if (j >= s.length) return null;
    return { name: out, end: j + 1 };
  }
  const m = /^[A-Za-z_][\w$]*/.exec(s.slice(pos));
  if (!m) return null;
  return { name: m[0], end: pos + m[0].length };
}

function readQualified(s: string, startPos = 0): { name: string; full: string; end: number } | null {
  let pos = startPos;
  const parts: string[] = [];
  let end = pos;
  for (;;) {
    const id = readSqlIdent(s, pos);
    if (!id) return parts.length ? { name: parts[parts.length - 1], full: parts.join('.'), end } : null;
    parts.push(id.name);
    end = id.end;
    let p = end;
    while (p < s.length && /\s/.test(s[p])) p++;
    if (s[p] === '.') {
      pos = p + 1;
      continue;
    }
    break;
  }
  return { name: parts[parts.length - 1], full: parts.join('.'), end };
}

function splitTopLevel(s: string, sep = ','): string[] {
  const out: string[] = [];
  let depth = 0;
  let q: string | null = null;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === q) {
        if (q !== ']' && s[i + 1] === q) {
          i++;
          continue;
        }
        q = null;
      }
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      q = c;
      continue;
    }
    if (c === '[') {
      q = ']';
      continue;
    }
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === sep && depth === 0) {
      out.push(s.slice(start, i));
      start = i + 1;
    }
  }
  out.push(s.slice(start));
  return out.map((x) => x.trim()).filter(Boolean);
}

function findMatchingParen(s: string, openIdx: number): number {
  let depth = 0;
  let q: string | null = null;
  for (let i = openIdx; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === q) {
        if (q !== ']' && s[i + 1] === q) {
          i++;
          continue;
        }
        q = null;
      }
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      q = c;
      continue;
    }
    if (c === '[') {
      q = ']';
      continue;
    }
    if (c === '(') depth++;
    else if (c === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** First parenthesised list after position `from`; returns inner text and the index of `)`. */
function firstParenList(s: string, from = 0): { inner: string; end: number } | null {
  const open = s.indexOf('(', from);
  if (open === -1) return null;
  const close = findMatchingParen(s, open);
  if (close === -1) return null;
  return { inner: s.slice(open + 1, close), end: close };
}

function parseIdentList(inner: string): string[] {
  return splitTopLevel(inner).map((p) => {
    const id = readSqlIdent(p, 0);
    return id ? id.name : '';
  }).filter(Boolean);
}

function extractColumnType(rest: string): { type: string; remainder: string } {
  let s = rest.trim();
  const m = /^([A-Za-z_][\w]*)/.exec(s);
  if (!m) return { type: '', remainder: s };
  let type = m[1];
  let after = s.slice(m[0].length);
  const words = MULTI_TYPES[type.toLowerCase()];
  if (words) {
    // consume following words for multi-word SQL types (double precision, timestamp with time zone…)
    const next = /^\s+([A-Za-z_]+)/.exec(after);
    if (next && words.includes(next[1].toLowerCase())) {
      type += ' ' + next[1];
      after = after.slice(next[0].length);
      if (next[1].toLowerCase() === 'character' || next[1].toLowerCase() === 'varying') {
        const more = /^\s+(varying)/i.exec(after);
        if (more && next[1].toLowerCase() === 'character') {
          type += ' ' + more[1];
          after = after.slice(more[0].length);
        }
      }
      if (['timestamp', 'time'].includes(m[1].toLowerCase())) {
        const opt = /^\s*(\([^)]*\))?\s*(with|without)\s+time\s+zone/i.exec(after);
        if (opt) {
          if (opt[1]) type += opt[1];
          type += ' ' + (opt[2] + ' time zone').toLowerCase();
          after = after.slice(opt[0].length);
        }
      }
    }
  }
  // type arguments like (255), (10,2), enum('a','b')
  const args = /^\s*(\([^)]*\))/.exec(after);
  if (args) {
    type += args[1].replace(/\s+/g, '');
    after = after.slice(args[0].length);
  }
  return { type, remainder: after.trim() };
}

/* ---------------- statement parsing ---------------- */

type RawTable = ErTable & {
  fkDefs: { columns: string[]; to: string; toColumns: string[]; name?: string }[];
  pendingPk: string[][];
  pendingUnique: string[][];
};

function parseReferences(clause: string): { to: string; toColumns: string[] } | null {
  const m = /\bREFERENCES\s+/i.exec(clause);
  if (!m) return null;
  const after = clause.slice(m.index + m[0].length);
  const target = readQualified(after, 0);
  if (!target) return null;
  const paren = firstParenList(after, target.end);
  if (!paren) return { to: target.name, toColumns: [] };
  return { to: target.name, toColumns: parseIdentList(paren.inner) };
}

function parseConstraintPart(part: string, table: RawTable, warnings: string[]): void {
  let s = part.trim();
  let constraintName: string | undefined;
  const cm = /^CONSTRAINT\b/i.exec(s);
  if (cm) {
    const rest = s.slice(cm[0].length);
    const nameId = readSqlIdent(rest, 0);
    if (nameId) {
      constraintName = nameId.name;
      s = rest.slice(nameId.end).trim();
    } else s = rest.trim();
  }
  if (/^PRIMARY\s+KEY\b/i.test(s)) {
    const paren = firstParenList(s);
    if (!paren) {
      warnings.push(`${table.name}: PRIMARY KEY has no column list.`);
      return;
    }
    table.pendingPk.push(parseIdentList(paren.inner));
    return;
  }
  if (/^UNIQUE\b/i.test(s)) {
    const paren = firstParenList(s);
    if (!paren) return;
    table.pendingUnique.push(parseIdentList(paren.inner));
    return;
  }
  if (/^FOREIGN\s+KEY\b/i.test(s)) {
    const afterKw = s.replace(/^FOREIGN\s+KEY\b/i, '').trim();
    // optional index name before the column list
    let pos = 0;
    const maybeName = readSqlIdent(afterKw, 0);
    if (maybeName) {
      let p = maybeName.end;
      while (p < afterKw.length && /\s/.test(afterKw[p])) p++;
      if (afterKw[p] === '(') pos = 0;
      else pos = maybeName.end;
    }
    const paren = firstParenList(afterKw, pos);
    if (!paren) {
      warnings.push(`${table.name}: FOREIGN KEY has no column list.`);
      return;
    }
    const cols = parseIdentList(paren.inner);
    const ref = parseReferences(afterKw.slice(paren.end + 1));
    if (!ref) {
      warnings.push(`${table.name}: FOREIGN KEY on (${cols.join(', ')}) has no REFERENCES clause.`);
      return;
    }
    table.fkDefs.push({ columns: cols, to: ref.to, toColumns: ref.toColumns, name: constraintName });
    return;
  }
  // KEY / INDEX / CHECK / FULLTEXT are ignored for the ER model.
}

function applyPending(table: RawTable, warnings: string[]): void {
  for (const cols of table.pendingPk) {
    for (const name of cols) {
      const c = resolveColumn(table, name);
      if (c) c.pk = true;
      else warnings.push(`${table.name}: PRIMARY KEY names unknown column "${name}".`);
    }
  }
  for (const cols of table.pendingUnique) {
    for (const name of cols) {
      const c = resolveColumn(table, name);
      if (c) c.unique = true;
    }
  }
  table.pendingPk = [];
  table.pendingUnique = [];
  table.primaryKey = table.columns.filter((c) => c.pk).map((c) => c.name);
  for (const c of table.columns) if (c.pk) c.nullable = false;
}

function parseTableBody(body: string, table: RawTable, warnings: string[]): void {
  for (const rawPart of splitTopLevel(body)) {
    const part = rawPart.trim();
    if (!part) continue;
    const head = (/^([A-Za-z_]+)/.exec(part)?.[1] || '').toUpperCase();
    const constraintHeads = ['CONSTRAINT', 'PRIMARY', 'FOREIGN', 'UNIQUE', 'FULLTEXT', 'SPATIAL', 'CHECK'];
    const columnish = /\b(NOT\s+NULL|DEFAULT|REFERENCES|AUTO_INCREMENT|GENERATED|COLLATE)\b/i.test(part);
    if (constraintHeads.includes(head)) {
      parseConstraintPart(part, table, warnings);
      continue;
    }
    if ((head === 'KEY' || head === 'INDEX') && !columnish) continue; // KEY / INDEX line — not part of the ER model
    const id = readSqlIdent(part, 0);
    if (!id) {
      warnings.push(`${table.name}: could not parse definition "${part.slice(0, 40)}".`);
      continue;
    }
    const afterName = part.slice(id.end);
    const { type, remainder } = extractColumnType(afterName);
    if (!type) {
      // Likely an unsupported table-level clause.
      parseConstraintPart(part, table, warnings);
      continue;
    }
    const pk = /\bPRIMARY\s+KEY\b/i.test(remainder);
    const notNull = /\bNOT\s+NULL\b/i.test(remainder);
    const unique = /\bUNIQUE\b/i.test(remainder);
    const ref = parseReferences(remainder);
    const col: ErColumn = {
      name: id.name,
      type: type.toLowerCase(),
      pk,
      unique,
      nullable: !pk && !notNull,
    };
    if (ref) {
      col.references = { table: ref.to, column: ref.toColumns[0] || 'id', inferred: false };
      table.fkDefs.push({ columns: [id.name], to: ref.to, toColumns: ref.toColumns });
      col.unique = col.unique || false;
    }
    if (table.columns.some((c) => c.name.toLowerCase() === col.name.toLowerCase())) {
      warnings.push(`${table.name}: duplicate column "${col.name}" — kept the first definition.`);
      continue;
    }
    table.columns.push(col);
  }
}

type TableLookup = Map<string, ErTable>;

function canonicalTable(lookup: TableLookup, name: string): ErTable | undefined {
  return lookup.get(name.toLowerCase());
}

function resolveColumn(table: ErTable, name: string): ErColumn | undefined {
  return table.columns.find((c) => c.name.toLowerCase() === name.toLowerCase());
}

function resolveReferences(table: RawTable, lookup: TableLookup, relations: ErRelation[], warnings: string[]): void {
  for (const fk of table.fkDefs) {
    const target = canonicalTable(lookup, fk.to);
    let toColumns = fk.toColumns.map((c) => {
      if (target) {
        const hit = resolveColumn(target, c);
        if (hit) return hit.name;
        warnings.push(`${table.name}: foreign key references ${target.name}.${c}, but ${target.name} has no column "${c}".`);
      }
      return c;
    });
    if (!target) {
      warnings.push(`${table.name}: references table "${fk.to}", which is not defined in this SQL.`);
    } else if (!toColumns.length) {
      toColumns = target.primaryKey.length ? [...target.primaryKey] : [target.columns[0]?.name || 'id'];
    }
    const fromCols: string[] = [];
    for (const c of fk.columns) {
      const hit = resolveColumn(table, c);
      if (hit) fromCols.push(hit.name);
      else warnings.push(`${table.name}: foreign key names unknown column "${c}".`);
    }
    if (!fromCols.length) continue;
    if (fromCols.length === 1) {
      const col = resolveColumn(table, fromCols[0])!;
      col.references = { table: target ? target.name : fk.to, column: toColumns[0] || 'id', inferred: false };
    }
    const dup = relations.some(
      (r) => !r.inferred && r.from.toLowerCase() === table.name.toLowerCase() && r.to.toLowerCase() === fk.to.toLowerCase() &&
        r.fromColumns.join(',').toLowerCase() === fromCols.join(',').toLowerCase()
    );
    if (!dup) relations.push({ from: table.name, fromColumns: fromCols, to: target ? target.name : fk.to, toColumns, inferred: false, name: fk.name });
  }
}

function inferRelations(tables: ErTable[], relations: ErRelation[], warnings: string[]): void {
  const lookup: TableLookup = new Map(tables.map((t) => [t.name.toLowerCase(), t]));
  for (const table of tables) {
    for (const col of table.columns) {
      if (col.references || col.pk) continue;
      const m = /^(.+)_id$/i.exec(col.name);
      if (!m) continue;
      const base = m[1].toLowerCase();
      const candidates = [base + 's', base, base.replace(/y$/, 'ies') + (base.endsWith('y') ? '' : 's'), base + 'es'];
      let target: ErTable | undefined;
      for (const cand of [...new Set(candidates)]) {
        const hit = lookup.get(cand);
        if (hit && hit.name.toLowerCase() !== table.name.toLowerCase()) {
          target = hit;
          break;
        }
      }
      if (!target) continue;
      const pkCol = resolveColumn(target, 'id') || (target.primaryKey.length === 1 ? resolveColumn(target, target.primaryKey[0]) : undefined);
      if (!pkCol) continue;
      const dup = relations.some(
        (r) => r.from.toLowerCase() === table.name.toLowerCase() && r.to.toLowerCase() === target!.name.toLowerCase() &&
          r.fromColumns.map((x) => x.toLowerCase()).join(',') === col.name.toLowerCase()
      );
      if (dup) continue;
      col.references = { table: target.name, column: pkCol.name, inferred: true };
      relations.push({ from: table.name, fromColumns: [col.name], to: target.name, toColumns: [pkCol.name], inferred: true });
      warnings.push(`${table.name}.${col.name} looks like a foreign key to ${target.name}.${pkCol.name} (guessed from the column name — no FK in the SQL).`);
    }
  }
}

export function parseSqlSchema(sql: string, options: ParseOptions = {}): ErSchema {
  const errors: string[] = [];
  const warnings: string[] = [];
  const tables: ErTable[] = [];
  const relations: ErRelation[] = [];
  const lookup: TableLookup = new Map();
  const cleaned = stripSqlComments(sql || '').trim();
  if (!cleaned) return { ok: false, errors: ['Paste one or more CREATE TABLE statements to build the diagram.'], warnings, tables, relations };

  const statements = splitTopLevel(cleaned, ';');
  let recognized = 0;

  for (const stmtRaw of statements) {
    const stmt = stmtRaw.trim();
    if (!stmt) continue;
    if (/^CREATE\s+(?:OR\s+REPLACE\s+)?(?:TEMPORARY\s+|TEMP\s+|UNLOGGED\s+)?TABLE\b/i.test(stmt)) {
      recognized++;
      const afterKw = stmt.replace(/^CREATE\s+(?:OR\s+REPLACE\s+)?(?:TEMPORARY\s+|TEMP\s+|UNLOGGED\s+)?TABLE\s+/i, '');
      // strip IF NOT EXISTS
      const ifne = /^IF\s+NOT\s+EXISTS\s+/i.exec(afterKw);
      const nameSrc = ifne ? afterKw.slice(ifne[0].length) : afterKw;
      const name = readQualified(nameSrc, 0);
      if (!name) {
        errors.push('Could not read a table name after CREATE TABLE.');
        continue;
      }
      const open = nameSrc.indexOf('(', name.end);
      if (open === -1) {
        errors.push(`CREATE TABLE ${name.name} has no column list in parentheses.`);
        continue;
      }
      const close = findMatchingParen(nameSrc, open);
      if (close === -1) {
        errors.push(`Unclosed parenthesis in CREATE TABLE ${name.name}.`);
        continue;
      }
      const body = nameSrc.slice(open + 1, close);
      const raw: RawTable = { name: name.name, columns: [], primaryKey: [], fkDefs: [], pendingPk: [], pendingUnique: [] };
      parseTableBody(body, raw, warnings);
      applyPending(raw, warnings);
      if (!raw.columns.length) {
        errors.push(`CREATE TABLE ${name.name} has no columns — nothing to draw for it.`);
        continue;
      }
      const existingIdx = tables.findIndex((t) => t.name.toLowerCase() === raw.name.toLowerCase());
      if (existingIdx >= 0) {
        warnings.push(`Table ${raw.name} is defined more than once — the later definition is used.`);
        const old = tables[existingIdx];
        lookup.delete(old.name.toLowerCase());
        tables[existingIdx] = raw;
      } else tables.push(raw);
      lookup.set(raw.name.toLowerCase(), raw);
    } else if (/^ALTER\s+TABLE\b/i.test(stmt)) {
      recognized++;
      const afterKw = stmt.replace(/^ALTER\s+TABLE\s+(?:ONLY\s+)?/i, '');
      const name = readQualified(afterKw, 0);
      if (!name) continue;
      const table = canonicalTable(lookup, name.name);
      if (!table) {
        warnings.push(`ALTER TABLE ${name.name} refers to a table that has not been defined yet — skipped.`);
        continue;
      }
      const rest = afterKw.slice(name.end).trim();
      if (!/^ADD\b/i.test(rest)) continue;
      const raw = table as RawTable;
      for (const clauseRaw of splitTopLevel(rest)) {
        const clause = clauseRaw.replace(/^ADD\s+/i, '').trim();
        if (/^COLUMN\b/i.test(clause)) continue;
        parseConstraintPart(clause, raw, warnings);
      }
      applyPending(raw, warnings);
    }
  }

  if (!recognized) {
    return { ok: false, errors: ['No CREATE TABLE statements found. Paste DDL such as CREATE TABLE users (id INT PRIMARY KEY, ...);'], warnings, tables: [], relations: [] };
  }
  if (errors.length) return { ok: false, errors, warnings, tables: [], relations: [] };

  // Resolve table-level and inline FKs after all tables exist.
  for (const t of tables) {
    const raw = t as RawTable;
    resolveReferences(raw, lookup, relations, warnings);
  }
  for (const t of tables) {
    const raw = t as RawTable;
    delete (raw as Partial<RawTable>).fkDefs;
    delete (raw as Partial<RawTable>).pendingPk;
    delete (raw as Partial<RawTable>).pendingUnique;
  }

  if (options.infer !== false) inferRelations(tables, relations, warnings);

  return { ok: tables.length > 0, errors, warnings, tables, relations };
}

/* ---------------- Mermaid output ---------------- */

const mIdent = (s: string): string => {
  const v = String(s).replace(/[^A-Za-z0-9_]/g, '_').replace(/^(\d)/, '_$1');
  return v || 'x';
};

const mType = (s: string): string => {
  const base = String(s || '').replace(/\(.*$/, '').split(/\s+/)[0].replace(/[^A-Za-z0-9_]/g, '') || 'string';
  return /^\d/.test(base) ? 't_' + base : base.toLowerCase();
};

export function toMermaid(schema: Pick<ErSchema, 'tables' | 'relations'>, options: { includeInferred?: boolean } = {}): string {
  const includeInferred = options.includeInferred !== false;
  const tables = schema.tables;
  const lookup = new Map(tables.map((t) => [t.name.toLowerCase(), t]));
  const alias = new Map<string, string>();
  const used = new Set<string>();
  for (const t of tables) {
    let a = mIdent(t.name);
    while (used.has(a)) a += '_';
    used.add(a);
    alias.set(t.name.toLowerCase(), a);
  }
  const lines: string[] = ['erDiagram'];
  for (const t of tables) {
    lines.push(`  ${alias.get(t.name.toLowerCase())} {`);
    const colNames = new Set<string>();
    for (const c of t.columns) {
      let cname = mIdent(c.name);
      while (colNames.has(cname)) cname += '_';
      colNames.add(cname);
      const keys: string[] = [];
      if (c.pk) keys.push('PK');
      if (c.references) keys.push('FK');
      if (c.unique && !c.pk) keys.push('UK');
      const comment = c.references && !c.references.inferred ? `"refs ${c.references.table}.${c.references.column}"` : c.references ? `"guessed ref to ${c.references.table}.${c.references.column}"` : '';
      lines.push(`    ${mType(c.type)} ${cname}${keys.length ? ' ' + keys.join(', ') : ''}${comment ? ' ' + comment : ''}`);
    }
    lines.push('  }');
  }
  for (const r of schema.relations) {
    if (r.inferred && !includeInferred) continue;
    const child = lookup.get(r.from.toLowerCase());
    const parent = lookup.get(r.to.toLowerCase());
    if (!child || !parent) continue;
    const first = child.columns.find((c) => c.name.toLowerCase() === (r.fromColumns[0] || '').toLowerCase());
    const label = r.fromColumns.join(', ').replace(/"/g, "'");
    const singlePk = child.primaryKey.length === 1 && Boolean(first?.pk);
    const one = first && (singlePk || first.unique) ? 'o|' : 'o{';
    const relLine = `  ${alias.get(parent.name.toLowerCase())} ||--${one} ${alias.get(child.name.toLowerCase())} : "${label}"`;
    lines.push(relLine);
  }
  return lines.join('\n');
}

/* ---------------- SVG layout + rendering ---------------- */

const escXml = (s: string): string =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const clip = (s: string, max: number): string => (s.length <= max ? s : s.slice(0, max - 1) + '…');

export const ER_NODE_W = 264;
export const ER_HEADER_H = 34;
export const ER_ROW_H = 23;
const LAYER_GAP = 108;
const ROW_GAP = 32;
const MARGIN = 36;
const BOTTOM_PAD = 8;

export type ErNode = { table: ErTable; x: number; y: number; w: number; h: number; layer: number };
export type ErEdge = { relation: ErRelation; path: string; x1: number; y1: number; x2: number; y2: number };
export type ErLayout = { width: number; height: number; nodes: ErNode[]; edges: ErEdge[] };

function nodeHeight(t: ErTable): number {
  return ER_HEADER_H + Math.max(1, t.columns.length) * ER_ROW_H + BOTTOM_PAD;
}

export function layoutEr(schema: Pick<ErSchema, 'tables' | 'relations'>, options: { includeInferred?: boolean } = {}): ErLayout {
  const includeInferred = options.includeInferred !== false;
  const tables = schema.tables;
  if (!tables.length) return { width: 0, height: 0, nodes: [], edges: [] };
  const byLower = new Map(tables.map((t) => [t.name.toLowerCase(), t]));
  const valid = schema.relations.filter((r) => {
    if (r.inferred && !includeInferred) return false;
    const a = byLower.get(r.from.toLowerCase());
    const b = byLower.get(r.to.toLowerCase());
    return Boolean(a && b);
  });

  // Layer = longest chain of references pointing at this table (parents on the left).
  const layer = new Map<string, number>();
  for (const t of tables) layer.set(t.name, 0);
  const maxLayers = tables.length;
  for (let iter = 0; iter < maxLayers; iter++) {
    let changed = false;
    for (const r of valid) {
      const p = byLower.get(r.to.toLowerCase())!;
      const c = byLower.get(r.from.toLowerCase())!;
      if (p === c) continue; // self-reference does not change layer
      const next = Math.min(maxLayers - 1, (layer.get(p.name) || 0) + 1);
      if (next > (layer.get(c.name) || 0)) {
        layer.set(c.name, next);
        changed = true;
      }
    }
    if (!changed) break;
  }
  const layerCount = Math.max(...[...layer.values()]) + 1;
  const groups: ErTable[][] = Array.from({ length: layerCount }, () => []);
  for (const t of tables) groups[layer.get(t.name) || 0].push(t);

  const heights = groups.map((g) => g.reduce((s, t) => s + nodeHeight(t), 0) + Math.max(0, g.length - 1) * ROW_GAP);
  const maxH = Math.max(...heights);
  const width = MARGIN * 2 + layerCount * ER_NODE_W + (layerCount - 1) * LAYER_GAP;
  const height = maxH + MARGIN * 2;

  const nodeMap = new Map<string, ErNode>();
  const nodes: ErNode[] = [];
  groups.forEach((group, li) => {
    let y = MARGIN + (maxH - heights[li]) / 2;
    const x = MARGIN + li * (ER_NODE_W + LAYER_GAP);
    for (const t of group) {
      const h = nodeHeight(t);
      const node: ErNode = { table: t, x, y, w: ER_NODE_W, h, layer: li };
      nodes.push(node);
      nodeMap.set(t.name.toLowerCase(), node);
      y += h + ROW_GAP;
    }
  });

  // Spread edges that share the same child → parent pair.
  const pairGroups = new Map<string, ErRelation[]>();
  for (const r of valid) {
    const key = r.from.toLowerCase() + '>' + r.to.toLowerCase();
    const list = pairGroups.get(key) || [];
    list.push(r);
    pairGroups.set(key, list);
  }
  const edges: ErEdge[] = [];
  for (const r of valid) {
    const cn = nodeMap.get(r.from.toLowerCase())!;
    const pn = nodeMap.get(r.to.toLowerCase())!;
    const list = pairGroups.get(r.from.toLowerCase() + '>' + r.to.toLowerCase()) || [r];
    const idx = list.indexOf(r);
    const spread = list.length > 1 ? (idx - (list.length - 1) / 2) * 9 : 0;

    const childIdx = Math.max(0, cn.table.columns.findIndex((c) => c.name.toLowerCase() === (r.fromColumns[0] || '').toLowerCase()));
    let y1 = cn.y + ER_HEADER_H + childIdx * ER_ROW_H + ER_ROW_H / 2 + spread * 0.4;
    y1 = Math.min(cn.y + cn.h - 8, Math.max(cn.y + 10, y1));
    const parentIdx = pn.table.columns.findIndex((c) => c.name.toLowerCase() === (r.toColumns[0] || '').toLowerCase());
    let y2 = parentIdx >= 0 ? pn.y + ER_HEADER_H + parentIdx * ER_ROW_H + ER_ROW_H / 2 + spread : pn.y + ER_HEADER_H / 2 + spread;
    y2 = Math.min(pn.y + pn.h - 8, Math.max(pn.y + 10, y2));

    if (cn === pn) {
      // Self-reference: loop out of the right edge and back in.
      const x = cn.x + cn.w;
      const out = 48 + Math.max(0, spread) * 2;
      const path = `M ${x.toFixed(1)} ${y1.toFixed(1)} C ${(x + out).toFixed(1)} ${y1.toFixed(1)}, ${(x + out).toFixed(1)} ${y2.toFixed(1)}, ${x.toFixed(1)} ${y2.toFixed(1)}`;
      edges.push({ relation: r, path, x1: x, y1, x2: x, y2 });
      continue;
    }
    let x1: number;
    let x2: number;
    if (cn.x > pn.x) {
      x1 = cn.x;
      x2 = pn.x + pn.w;
    } else if (cn.x + cn.w < pn.x) {
      x1 = cn.x + cn.w;
      x2 = pn.x;
    } else {
      // Same column (cycle): leave from the right edge and enter the parent's left edge.
      x1 = cn.x + cn.w;
      x2 = pn.x;
      y1 = cn.y + ER_HEADER_H / 2 + spread;
      y2 = pn.y + ER_HEADER_H / 2 + spread;
    }
    const dx = Math.abs(x2 - x1);
    const bend = Math.max(46, dx * 0.45);
    const c1x = x1 > x2 ? x1 - bend : x1 + bend;
    const c2x = x1 > x2 ? x2 + bend : x2 - bend;
    const path = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${c1x.toFixed(1)} ${y1.toFixed(1)}, ${c2x.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    edges.push({ relation: r, path, x1, y1, x2, y2 });
  }
  return { width, height, nodes, edges };
}

export function renderErSvg(schema: Pick<ErSchema, 'tables' | 'relations'>, options: { includeInferred?: boolean; title?: string } = {}): string {
  const layout = layoutEr(schema, options);
  if (!layout.nodes.length) return '';
  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${layout.width}" height="${layout.height}" viewBox="0 0 ${layout.width} ${layout.height}" role="img" aria-label="${escXml(options.title || 'SQL ER diagram')}" font-family="Arial, Helvetica, sans-serif">`);
  parts.push(`<title>${escXml(options.title || 'SQL ER diagram — generated by codetiny.org')}</title>`);
  parts.push('<defs>');
  parts.push('<marker id="er-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#64748b"/></marker>');
  parts.push('<marker id="er-arrow-guess" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#d97706"/></marker>');
  parts.push('</defs>');
  parts.push(`<rect x="0" y="0" width="${layout.width}" height="${layout.height}" fill="#ffffff"/>`);

  for (const e of layout.edges) {
    const r = e.relation;
    const tip = r.inferred
      ? `${r.from}.${r.fromColumns.join(',')} → ${r.to}.${r.toColumns.join(',')} (suggested, no FK declared)`
      : `${r.from}.${r.fromColumns.join(',')} → ${r.to}.${r.toColumns.join(',')}`;
    parts.push(
      `<path d="${e.path}" fill="none" stroke="${r.inferred ? '#d97706' : '#64748b'}" stroke-width="${r.inferred ? 1.5 : 1.7}"${r.inferred ? ' stroke-dasharray="5 4"' : ''} marker-end="url(#${r.inferred ? 'er-arrow-guess' : 'er-arrow'})"><title>${escXml(tip)}</title></path>`
    );
  }

  for (const n of layout.nodes) {
    const t = n.table;
    const parts2: string[] = [];
    parts2.push(`<g transform="translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})">`);
    parts2.push(`<rect x="0" y="0" width="${n.w}" height="${n.h}" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2"/>`);
    parts2.push(`<path d="M 10 0 H ${n.w - 10} Q ${n.w} 0 ${n.w} 10 V ${ER_HEADER_H - 4} H 0 V 10 Q 0 0 10 0 Z" fill="#1e293b"/>`);
    parts2.push(`<text x="12" y="22" fill="#ffffff" font-size="14" font-weight="700">${escXml(clip(t.name, 22))}</text>`);
    parts2.push(`<text x="${n.w - 12}" y="22" fill="#94a3b8" font-size="11" text-anchor="end">${t.columns.length} col${t.columns.length === 1 ? '' : 's'}</text>`);
    t.columns.forEach((c, i) => {
      const top = ER_HEADER_H + i * ER_ROW_H;
      const base = top + ER_ROW_H / 2 + 4;
      if (i % 2 === 1) parts2.push(`<rect x="1" y="${top}" width="${n.w - 2}" height="${ER_ROW_H}" fill="#f8fafc"/>`);
      let badge: [string, string] | null = null;
      if (c.pk) badge = ['PK', '#b45309'];
      else if (c.references) badge = ['FK', c.references.inferred ? '#b45309' : '#1d4ed8'];
      else if (c.unique) badge = ['UQ', '#64748b'];
      if (badge) {
        parts2.push(`<rect x="9" y="${top + 4}" width="24" height="15" rx="4" fill="${badge[1]}" fill-opacity="0.12"/>`);
        parts2.push(`<text x="21" y="${top + 15}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${badge[1]}">${badge[0]}</text>`);
      }
      parts2.push(`<text x="39" y="${base}" font-size="12" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" fill="#0f172a">${escXml(clip(c.name, 19))}</text>`);
      const typeStr = c.type.length > 17 ? '…' + c.type.slice(-16) : c.type;
      parts2.push(`<text x="${n.w - 10}" y="${base}" text-anchor="end" font-size="10.5" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" fill="#64748b">${escXml(typeStr)}</text>`);
    });
    parts2.push('</g>');
    parts.push(parts2.join(''));
  }
  parts.push('</svg>');
  return parts.join('\n');
}
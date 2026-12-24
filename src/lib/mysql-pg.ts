// MySQL → PostgreSQL converter (pure functions, no dependencies).
// Goal: produce runnable PostgreSQL DDL/DML for the common 90% of mysqldump-style SQL,
// and loudly list everything that was changed or needs a human decision.

export type MysqlPgResult = {
  ok: boolean;
  error?: string;
  sql: string;
  changes: string[];
  warnings: string[];
  stats: { statements: number; tables: number; inserts: number; other: number };
};

/** Split a SQL script into statements, respecting quotes and comments. */
export function splitSqlStatements(input: string): string[] {
  const out: string[] = [];
  let cur = '';
  let i = 0;
  const n = input.length;
  let state: 'code' | 'single' | 'double' | 'backtick' | 'line' | 'block' = 'code';
  while (i < n) {
    const ch = input[i];
    const next = input[i + 1];
    if (state === 'code') {
      if (ch === "'") { state = 'single'; cur += ch; i++; continue; }
      if (ch === '"') { state = 'double'; cur += ch; i++; continue; }
      if (ch === '`') { state = 'backtick'; cur += ch; i++; continue; }
      if (ch === '-' && next === '-' && (i + 2 >= n || /\s/.test(input[i + 2]))) { state = 'line'; cur += ch; i++; continue; }
      if (ch === '#') { state = 'line'; i++; continue; }
      if (ch === '/' && next === '*') { state = 'block'; cur += '/*'; i += 2; continue; }
      if (ch === ';') { if (cur.trim()) out.push(cur.trim()); cur = ''; i++; continue; }
      cur += ch; i++; continue;
    }
    if (state === 'single' || state === 'double') {
      cur += ch; i++;
      if (ch === '\\' && i < n) { cur += input[i]; i++; continue; }
      if ((state === 'single' && ch === "'") || (state === 'double' && ch === '"')) {
        if (input[i] === ch) { cur += input[i]; i++; continue; }
        state = 'code';
      }
      continue;
    }
    if (state === 'backtick') {
      cur += ch; i++;
      if (ch === '`') {
        if (input[i] === '`') { cur += input[i]; i++; continue; }
        state = 'code';
      }
      continue;
    }
    if (state === 'line') {
      cur += ch; i++;
      if (ch === '\n') state = 'code';
      continue;
    }
    if (state === 'block') {
      cur += ch; i++;
      if (ch === '*' && next === '/') { cur += '/'; i++; state = 'code'; }
      continue;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Split on top-level commas (outside parens and quotes). */
function splitTopCommas(s: string): string[] {
  const out: string[] = [];
  let cur = '';
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quote) {
      cur += ch;
      if (ch === '\\' && quote === "'" && i + 1 < s.length) { cur += s[++i]; continue; }
      if (ch === quote) {
        if (s[i + 1] === quote) { cur += s[++i]; continue; }
        quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') { quote = ch; cur += ch; continue; }
    if (ch === '(') { depth++; cur += ch; continue; }
    if (ch === ')') { depth--; cur += ch; continue; }
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Find the matching ")" for the "(" at openIdx. */
function matchParen(s: string, openIdx: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = openIdx; i < s.length; i++) {
    const ch = s[i];
    if (quote) {
      if (ch === '\\' && quote === "'" && i + 1 < s.length) { i++; continue; }
      if (ch === quote) {
        if (s[i + 1] === quote) { i++; continue; }
        quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
    if (ch === '(') depth++;
    else if (ch === ')') { depth--; if (depth === 0) return i; }
  }
  return -1;
}

type Changes = { changes: string[]; warnings: string[] };
const addUnique = (arr: string[], msg: string) => { if (!arr.includes(msg)) arr.push(msg); };

function unquoteIdent(s: string): string {
  const t = s.trim();
  if (t.startsWith('`') && t.endsWith('`')) return t.slice(1, -1).replace(/``/g, '`');
  if (t.startsWith('"') && t.endsWith('"')) return t.slice(1, -1).replace(/""/g, '"');
  return t;
}

function quoteIdent(name: string): string {
  return '"' + name.replace(/"/g, '""') + '"';
}

/** Replace backtick identifiers with double-quoted identifiers, skipping string literals. */
function backticksToQuotes(sql: string): string {
  let out = '';
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const ch = sql[i];
    if (ch === "'") {
      let j = i + 1;
      while (j < n) {
        if (sql[j] === '\\') { j += 2; continue; }
        if (sql[j] === "'") { if (sql[j + 1] === "'") { j += 2; continue; } break; }
        j++;
      }
      out += sql.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (ch === '`') {
      let j = i + 1;
      let name = '';
      while (j < n) {
        if (sql[j] === '`') { if (sql[j + 1] === '`') { name += '`'; j += 2; continue; } break; }
        name += sql[j]; j++;
      }
      out += quoteIdent(name);
      i = j + 1;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/** Convert MySQL string literals to PostgreSQL standard strings ('...' with '' escaping). */
function convertMysqlStrings(sql: string, warnings: string[]): string {
  let out = '';
  let i = 0;
  const n = sql.length;
  let convertedEscape = false;
  let unicodeEscapes = 0;
  while (i < n) {
    const ch = sql[i];
    if (ch !== "'") { out += ch; i++; continue; }
    // find end of MySQL string
    let j = i + 1;
    let raw = '';
    while (j < n) {
      const c = sql[j];
      if (c === '\\' && j + 1 < n) { raw += c + sql[j + 1]; j += 2; continue; }
      if (c === "'") {
        if (sql[j + 1] === "'") { raw += "''"; j += 2; continue; }
        break;
      }
      raw += c; j++;
    }
    // copy '' pairs, decode backslash escapes
    let val = '';
    for (let k = 0; k < raw.length; k++) {
      const c = raw[k];
      if (c === "'" && raw[k + 1] === "'") { val += "''"; k++; continue; }
      if (c === '\\' && k + 1 < raw.length) {
        const e = raw[k + 1];
        convertedEscape = true;
        k++;
        switch (e) {
          case 'n': val += '\n'; break;
          case 'r': val += '\r'; break;
          case 't': val += '\t'; break;
          case '0': val += '\0'; break;
          case 'b': val += '\b'; break;
          case 'Z': val += '\x1a'; break;
          case '\\': val += '\\'; break;
          case "'": val += "''"; break;
          case '"': val += '"'; break;
          case '%': val += '%%'; break;
          case '_': val += '_'; break;
          default:
            if (e === 'u' || e === 'x') unicodeEscapes++;
            val += e;
        }
        continue;
      }
      val += c;
    }
    // Escape single quotes inside decoded value (except the '' pairs already doubled)
    let safe = '';
    for (let k = 0; k < val.length; k++) {
      const c = val[k];
      if (c === "'") {
        if (val[k + 1] === "'") { safe += "''"; k++; continue; }
        safe += "''"; continue;
      }
      safe += c;
    }
    if (val.includes('\\')) safe = safe.replace(/\\/g, '\\');
    // Use E'' when the decoded value contains control characters PostgreSQL standard strings would keep raw
    if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(safe)) {
      addUnique(warnings, 'String literals contain control characters — review the generated E\'...\' strings before running.');
      out += "E'" + safe.replace(/\\/g, '\\\\') + "'";
    } else {
      out += "'" + safe + "'";
    }
    i = j + 1;
  }
  if (convertedEscape) addUnique(warnings, 'MySQL backslash escapes in strings were converted to PostgreSQL quoting — spot-check long text values.');
  if (unicodeEscapes) addUnique(warnings, 'Some strings used \\uXXXX / \\x hex escapes; verify those characters after import.');
  return out;
}

type TypeMap = { type: string; note?: string; warning?: string; check?: string; autoIdentity?: boolean };

function mapColumnType(rawType: string, colName: string, changes: string[], warnings: string[]): { type: string; check?: string } {
  let t = rawType.trim();
  const m = /^([a-z]+)\s*(?:\(([^)]*)\))?\s*(.*)$/i.exec(t);
  if (!m) return { type: t };
  let base = m[1].toLowerCase();
  let args = (m[2] || '').trim();
  let rest = (m[3] || '').trim();
  let unsigned = false;
  if (/\bunsigned\b/i.test(rest)) { unsigned = true; rest = rest.replace(/\bunsigned\b/gi, '').trim(); }
  if (/\bzerofill\b/i.test(rest)) { rest = rest.replace(/\bzerofill\b/gi, '').trim(); addUnique(changes, 'Removed ZEROFILL (PostgreSQL numbers have no zero padding).'); }
  let check: string | undefined;

  switch (base) {
    case 'tinyint':
      if (/^1$/.test(args)) { base = 'boolean'; args = ''; addUnique(changes, 'TINYINT(1) → BOOLEAN (MySQL stores booleans as TINYINT(1)).'); }
      else { base = 'smallint'; args = ''; addUnique(changes, 'TINYINT → SMALLINT.'); }
      break;
    case 'smallint': base = unsigned ? 'integer' : 'smallint'; args = ''; if (unsigned) addUnique(changes, 'SMALLINT UNSIGNED → INTEGER (PostgreSQL has no unsigned integers).'); break;
    case 'mediumint': base = 'integer'; args = ''; addUnique(changes, 'MEDIUMINT → INTEGER.'); break;
    case 'int':
    case 'integer':
      base = unsigned ? 'bigint' : 'integer'; args = '';
      if (unsigned) addUnique(changes, 'INT UNSIGNED → BIGINT (PostgreSQL has no unsigned integers).');
      break;
    case 'bigint':
      if (unsigned) { base = 'numeric'; args = '20,0'; addUnique(changes, 'BIGINT UNSIGNED → NUMERIC(20,0) to hold the full unsigned range.'); }
      else { base = 'bigint'; args = ''; }
      break;
    case 'double':
      base = 'double precision'; args = ''; addUnique(changes, 'DOUBLE → DOUBLE PRECISION.');
      break;
    case 'float':
      base = 'real'; args = ''; addUnique(changes, 'FLOAT → REAL.');
      break;
    case 'datetime':
      base = 'timestamp'; addUnique(changes, 'DATETIME → TIMESTAMP (without time zone); use TIMESTAMPTZ if you need UTC normalization.');
      break;
    case 'timestamp':
      base = 'timestamptz'; args = ''; addUnique(changes, 'TIMESTAMP → TIMESTAMPTZ (MySQL TIMESTAMP stores UTC).');
      break;
    case 'year': base = 'smallint'; args = ''; addUnique(changes, 'YEAR → SMALLINT.'); break;
    case 'blob':
    case 'tinyblob':
    case 'mediumblob':
    case 'longblob':
    case 'varbinary':
    case 'binary': base = 'bytea'; args = ''; addUnique(changes, 'BLOB/BINARY/VARBINARY → BYTEA.'); break;
    case 'tinytext':
    case 'mediumtext':
    case 'longtext': base = 'text'; args = ''; addUnique(changes, 'TINYTEXT/MEDIUMTEXT/LONGTEXT → TEXT.'); break;
    case 'json': base = 'jsonb'; args = ''; addUnique(changes, 'JSON → JSONB (binary JSON with indexing).'); break;
    case 'enum': {
      const items = args;
      base = 'text'; args = '';
      check = `${quoteIdent(colName)} IN (${items})`;
      addUnique(changes, 'ENUM → TEXT with a CHECK constraint.');
      break;
    }
    case 'set':
      base = 'text'; args = '';
      addUnique(warnings, `Column ${colName}: SET(...) converted to TEXT — PostgreSQL has no SET type, validate the allowed values yourself.`);
      break;
    case 'char':
      base = 'char'; break;
    case 'varchar':
      if (!args) { base = 'text'; args = ''; addUnique(changes, 'VARCHAR without a length → TEXT.'); }
      break;
    case 'decimal':
    case 'numeric':
      base = 'numeric'; if (!args) { args = '10,0'; addUnique(warnings, `Column ${colName}: DECIMAL without precision defaulted to NUMERIC(10,2).`); args = '10,2'; } break;
    default:
      if (!/^(text|date|time|uuid|serial|bigserial|boolean|inet|bytea|jsonb|real|smallint|integer|bigint|numeric|double|varchar|char|timestamptz|timestamp)$/.test(base)) {
        addUnique(warnings, `Column ${colName}: type "${base}" has no automatic mapping — check it.`);
      }
  }
  const type = args ? `${base}(${args})` : base;
  return { type, check };
}

type TablePlan = { sql: string[]; };

function convertCreateTable(stmt: string, changes: string[], warnings: string[]): string[] {
  const head = /^CREATE\s+(?:TEMPORARY\s+)?TABLE\s+(IF\s+NOT\s+EXISTS\s+)?/i.exec(stmt);
  if (!head) { warnings.push('Could not parse CREATE TABLE — left as is.'); return [stmt]; }
  const rest = stmt.slice(head[0].length);
  const open = rest.indexOf('(');
  if (open < 0) { warnings.push('CREATE TABLE without a column list — left as is.'); return [stmt]; }
  const close = matchParen(rest, open);
  if (close < 0) { warnings.push('Unbalanced parentheses in CREATE TABLE — left as is.'); return [stmt]; }
  const rawName = rest.slice(0, open).trim();
  const nameParts = rawName.split('.').map((s) => unquoteIdent(s));
  const tableName = nameParts[nameParts.length - 1];
  const qualified = nameParts.map(quoteIdent).join('.');
  const body = rest.slice(open + 1, close);
  const tail = rest.slice(close + 1).trim();
  const defs = splitTopCommas(body);
  const outCols: string[] = [];
  const extraIndexes: string[] = [];

  for (const def of defs) {
    const raw = def.trim();
    if (!raw) continue;

    // Table-level constraints
    if (/^PRIMARY\s+KEY/i.test(raw)) {
      let s = raw.replace(/USING\s+(BTREE|HASH)/ig, '').trim();
      s = s.replace(/\((\d+)\)/g, '');
      outCols.push(s);
      continue;
    }
    if (/^CONSTRAINT\s+/i.test(raw) || /^FOREIGN\s+KEY/i.test(raw) || /^CHECK\s*\(/i.test(raw)) {
      outCols.push(raw.replace(/USING\s+(BTREE|HASH)/ig, '').trim());
      continue;
    }
    if (/^FULLTEXT\s+(KEY|INDEX)/i.test(raw) || /^SPATIAL\s+(KEY|INDEX)/i.test(raw)) {
      addUnique(warnings, `Table ${tableName}: ${raw.split(/\s+/)[0]} index skipped — PostgreSQL needs a GIN index (to_tsvector / pg_trgm) instead; recreate it manually.`);
      continue;
    }
    const idx = /^(UNIQUE\s+)?(KEY|INDEX)\s+(`[^`]+`|\w+)\s*\(([^)]*)\)/i.exec(raw);
    if (idx) {
      const isUnique = Boolean(idx[1]);
      const idxName = unquoteIdent(idx[3]);
      let cols = idx[4].trim();
      if (/\(\d+\)/.test(cols)) {
        cols = cols.replace(/\(\d+\)/g, '');
        addUnique(warnings, `Table ${tableName}: index ${idxName} used MySQL prefix lengths like (191); PostgreSQL indexes the full column — if the column is very long, use a hash or expression index.`);
      }
      if (isUnique) {
        outCols.push(`CONSTRAINT ${quoteIdent(idxName)} UNIQUE (${cols})`);
      } else {
        extraIndexes.push(`CREATE INDEX ${quoteIdent(idxName)} ON ${qualified} (${cols});`);
      }
      continue;
    }

    // Column definition
    const colMatch = /^(`(?:[^`]|``)+`|"[^"]+"|[A-Za-z_][\w$]*)\s+([\s\S]+)$/.exec(raw);
    if (!colMatch) { warnings.push(`Could not parse definition in ${tableName}: ${raw.slice(0, 80)}`); outCols.push(raw); continue; }
    const colName = unquoteIdent(colMatch[1]);
    let restDef = colMatch[2].trim();

    // Pull out column-level COMMENT '...' and CHARACTER SET / COLLATE
    restDef = restDef.replace(/\s+COMMENT\s+'((?:[^'\\]|\\.|'')*)'/gi, (_m, c) => {
      addUnique(warnings, `Column ${tableName}.${colName}: comment "${String(c).replace(/''/g, "'").slice(0, 60)}" was dropped — add COMMENT ON COLUMN if you need it.`);
      return '';
    });
    restDef = restDef.replace(/\s+CHARACTER\s+SET\s+\S+/gi, '');
    restDef = restDef.replace(/\s+COLLATE\s+\S+/gi, '');
    restDef = restDef.replace(/\s+ON\s+UPDATE\s+CURRENT_TIMESTAMP(?:\(\d*\))?/gi, () => {
      addUnique(warnings, `Column ${tableName}.${colName}: ON UPDATE CURRENT_TIMESTAMP has no PostgreSQL equivalent — add a BEFORE UPDATE trigger to refresh it.`);
      return '';
    });
    restDef = restDef.replace(/\s+AUTO_INCREMENT\b/gi, () => {
      addUnique(changes, `Column ${tableName}.${colName}: AUTO_INCREMENT → GENERATED BY DEFAULT AS IDENTITY.`);
      return ' GENERATED BY DEFAULT AS IDENTITY';
    });

    // Split type token (with optional parens) from constraints
    const tm = /^([A-Za-z]+)(?:\s*\(([^)]*)\))?\s*([\s\S]*)$/.exec(restDef);
    if (!tm) { warnings.push(`Could not parse type for ${tableName}.${colName}: ${restDef.slice(0, 60)}`); outCols.push(`${quoteIdent(colName)} ${restDef}`); continue; }
    const fullType = tm[1] + (tm[2] !== undefined ? `(${tm[2]})` : '');
    // unsigned/zerofill may follow the type before constraints
    let afterType = tm[3] || '';
    let unsigned = false;
    if (/^\s*unsigned\b/i.test(afterType)) { unsigned = true; afterType = afterType.replace(/^\s*unsigned\b/i, ''); }
    if (/^\s*zerofill\b/i.test(afterType)) { afterType = afterType.replace(/^\s*zerofill\b/i, ''); addUnique(changes, 'Removed ZEROFILL.'); }
    const mapped = mapColumnType(fullType + (unsigned ? ' unsigned' : ''), colName, changes, warnings);
    const colSql = `${quoteIdent(colName)} ${mapped.type}${afterType ? ' ' + afterType.trim() : ''}${mapped.check ? ` CHECK (${mapped.check})` : ''}`;
    outCols.push(colSql.trim());
  }

  if (tail) {
    if (/ENGINE\s*=/i.test(tail)) addUnique(changes, `Table ${tableName}: dropped ENGINE=... option.`);
    if (/CHARSET\s*=|CHARACTER\s+SET/i.test(tail)) addUnique(changes, `Table ${tableName}: dropped charset/collation options (PostgreSQL uses the database encoding and ICU collations).`);
    if (/AUTO_INCREMENT\s*=/i.test(tail)) addUnique(changes, `Table ${tableName}: dropped table-level AUTO_INCREMENT=N counter — identity columns continue from the next value after inserts.`);
    if (/ROW_FORMAT\s*=|PARTITION\s+BY/i.test(tail)) addUnique(warnings, `Table ${tableName}: table options (${tail.slice(0, 60)}…) were dropped — review partitioning or row format needs manually.`);
  }
  const ifNotExists = head[1] ? 'IF NOT EXISTS ' : '';
  const create = `CREATE TABLE ${ifNotExists}${qualified} (\n  ${outCols.join(',\n  ')}\n);`;
  return [create, ...extraIndexes];
}

function convertInsert(stmt: string, changes: string[], warnings: string[], ctx: string[]): string {
  // Done before generic string conversion: string escapes need replacing first; backticks are outside strings.
  let s = stmt;
  if (/^INSERT\s+IGNORE\b/i.test(s)) {
    s = s.replace(/^INSERT\s+IGNORE\b/i, 'INSERT');
    addUnique(warnings, 'INSERT IGNORE → plain INSERT. Add ON CONFLICT DO NOTHING if you want to keep the ignore behaviour for duplicates.');
  }
  if (/^REPLACE\s+INTO\b/i.test(s)) {
    s = s.replace(/^REPLACE\s+INTO\b/i, 'INSERT INTO');
    addUnique(warnings, 'REPLACE INTO has no PostgreSQL equivalent — rewrite as INSERT ... ON CONFLICT (key) DO UPDATE SET ...');
  }
  if (/ON\s+DUPLICATE\s+KEY\s+UPDATE/i.test(s)) {
    s = s.replace(/\s+ON\s+DUPLICATE\s+KEY\s+UPDATE[\s\S]*$/i, '');
    addUnique(warnings, 'ON DUPLICATE KEY UPDATE was removed — rewrite as ON CONFLICT (key) DO UPDATE SET ...');
  }
  if (/\\\\/i.test("") ) {}
  return s;
}

function convertOther(stmt: string, changes: string[], warnings: string[]): string {
  let s = stmt;
  if (/\bIFNULL\s*\(/i.test(s)) { s = s.replace(/\bIFNULL\s*\(/gi, 'COALESCE('); addUnique(changes, 'IFNULL( → COALESCE(.'); }
  if (/\bNOW\s*\(\s*\)/i.test(s) && /^SELECT\b/i.test(s)) { /* NOW() exists in PostgreSQL */ }
  if (/\bLIMIT\s+\d+\s*,\s*\d+/i.test(s)) {
    s = s.replace(/\bLIMIT\s+(\d+)\s*,\s*(\d+)/gi, 'LIMIT $2 OFFSET $1');
    addUnique(changes, 'LIMIT offset, count → LIMIT count OFFSET offset.');
  }
  if (/\bGROUP_CONCAT\s*\(/i.test(s)) addUnique(warnings, 'GROUP_CONCAT( has no direct PostgreSQL function — rewrite using string_agg(expr, separator).');
  if (/\bDATE_FORMAT\s*\(/i.test(s)) addUnique(warnings, 'DATE_FORMAT( is MySQL-only — use to_char(col, \'YYYY-MM-DD\') in PostgreSQL.');
  if (/\bSTR_TO_DATE\s*\(/i.test(s)) addUnique(warnings, 'STR_TO_DATE( is MySQL-only — use to_timestamp(...) in PostgreSQL.');
  if (/\bIF\s*\(/i.test(s)) addUnique(warnings, 'IF(cond, a, b) → CASE WHEN cond THEN a ELSE b END.');
  if (/\bUNIX_TIMESTAMP\s*\(/i.test(s)) addUnique(warnings, 'UNIX_TIMESTAMP( → extract(epoch from ...) in PostgreSQL.');
  if (/\bAUTO_INCREMENT\b/i.test(s)) addUnique(warnings, 'AUTO_INCREMENT outside CREATE TABLE — check this statement manually.');
  if (/^\\/i.test(s) || /^DELIMITER\b/i.test(s)) addUnique(warnings, 'mysqldump directives (backslash commands / DELIMITER) are not SQL — remove them before running.');
  return s;
}

export function convertMysqlToPostgres(input: string): MysqlPgResult {
  const changes: string[] = [];
  const warnings: string[] = [];
  const stats = { statements: 0, tables: 0, inserts: 0, other: 0 };
  const sqlIn = (input || '').replace(/\r\n?/g, '\n').trim();
  if (!sqlIn) return { ok: false, error: 'Paste some MySQL SQL first — CREATE TABLE or INSERT statements.', sql: '', changes, warnings, stats };
  if (/\/\*!\d+/.test(sqlIn)) {
    // mysqldump versioned comments wrap real statements (/*!40101 SET ... */); strip them but keep inner statements
    addUnique(warnings, 'mysqldump versioned comments (/*!40101 ... */) were skipped — they are MySQL session settings.');
  }
  const rawStmts = splitSqlStatements(sqlIn);
  const out: string[] = [];
  for (let raw of rawStmts) {
      if (/^\/\*!\d+/.test(raw)) continue;
      if (/^(SET|USE|LOCK\s+TABLES|UNLOCK\s+TABLES|ALTER\s+TABLE\s+\S+\s+(DISABLE|ENABLE)\s+KEYS)\b/i.test(raw)) {
        addUnique(warnings, 'MySQL session commands (SET / USE / LOCK TABLES / ALTER TABLE ... KEYS) were skipped — PostgreSQL uses different session settings.');
        continue;
      }
      stats.statements++;
      if (/^CREATE\s+(?:TEMPORARY\s+)?TABLE\b/i.test(raw)) {
        stats.tables++;
        const stmts = convertCreateTable(raw, changes, warnings).map((x) => backticksToQuotes(x)).map((x) => convertMysqlStrings(x, warnings));
        out.push(...stmts);
        continue;
      }
      if (/^INSERT\b|^REPLACE\s+INTO\b/i.test(raw)) {
        stats.inserts++;
        let s = convertInsert(raw, changes, warnings, changes);
        s = backticksToQuotes(s);
        s = convertMysqlStrings(s, warnings);
        out.push(s + ';');
        continue;
      }
      stats.other++;
      let s = convertOther(raw, changes, warnings);
      s = backticksToQuotes(s);
      s = convertMysqlStrings(s, warnings);
      out.push(s + ';');
  }
  const sql = out.join('\n\n');
  if (!out.length) return { ok: false, error: 'No CREATE TABLE or INSERT statements found in the input.', sql: '', changes, warnings, stats };
  return { ok: true, sql, changes, warnings, stats };
}

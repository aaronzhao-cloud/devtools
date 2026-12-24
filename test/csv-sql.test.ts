import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { convertCsvToSql, detectDelimiter, parseCsv } from '../src/lib/csv-sql.ts';

const CSV = `id,name,email,active,balance,zip,note\r
1,"Alice, Smith",alice@example.com,true,12.50,00123,"line one\nline two"\r
2,"Bob ""The Builder""",bob@example.com,FALSE,0,51800,\r
3,张伟,zhang@example.com,true,-3.25,10001,"says ""hi"""\r
`;

test('detects delimiter: comma, semicolon, tab, pipe', () => {
  assert.equal(detectDelimiter('a,b,c\n1,2,3'), ',');
  assert.equal(detectDelimiter('a;b;c\n1;2;3'), ';');
  assert.equal(detectDelimiter('a\tb\tc\n1\t2\t3'), '\t');
  assert.equal(detectDelimiter('a|b|c\n1|2|3'), '|');
  assert.equal(detectDelimiter('single\nvalue'), ',');
});

test('parseCsv handles quotes, doubled quotes, embedded newlines and CRLF', () => {
  const r = parseCsv(CSV, ',');
  assert.equal(r.ok, true);
  assert.equal(r.rows.length, 4);
  assert.deepEqual(r.rows[0], ['id', 'name', 'email', 'active', 'balance', 'zip', 'note']);
  assert.equal(r.rows[1][1], 'Alice, Smith');
  assert.equal(r.rows[1][6], 'line one\nline two');
  assert.equal(r.rows[2][1], 'Bob "The Builder"');
  assert.equal(r.rows[3][2], 'zhang@example.com');
  assert.equal(r.rows[3][6], 'says "hi"');
});

test('CSV→SQL postgres: types inferred, leading-zero zip stays text, quotes and newlines escaped', () => {
  const r = convertCsvToSql(CSV, { dialect: 'postgres', tableName: 'users' });
  assert.equal(r.ok, true);
  assert.equal(r.delimiter, ',');
  assert.equal(r.rowCount, 3);
  assert.deepEqual(r.columns.map((c) => c.name), ['id', 'name', 'email', 'active', 'balance', 'zip', 'note']);
  assert.equal(r.columns.find((c) => c.name === 'id')!.type, 'integer');
  assert.equal(r.columns.find((c) => c.name === 'active')!.type, 'boolean');
  assert.equal(r.columns.find((c) => c.name === 'balance')!.type, 'double precision');
  assert.equal(r.columns.find((c) => c.name === 'zip')!.type, 'text');
  assert.equal(r.columns.find((c) => c.name === 'note')!.nullable, true);
  assert.match(r.sql, /CREATE TABLE "users"/);
  assert.match(r.sql, /'Alice, Smith'/);
  assert.match(r.sql, /'Bob "The Builder"'/);
  assert.match(r.sql, /'line one\nline two'/);
  assert.match(r.sql, /'says "hi"'/);
  assert.match(r.sql, /'00123'/);
  assert.match(r.sql, /'51800'/);
  assert.match(r.sql, /\(2, 'Bob "The Builder"', 'bob@example\.com', FALSE, 0, '51800', NULL\)/);
  assert.match(r.sql, /\(3, '张伟', 'zhang@example\.com', TRUE, -3\.25, '10001', 'says "hi"'\)/);
});

test('CSV→SQL mysql and sqlite dialects + single inserts + schema only', () => {
  const mysql = convertCsvToSql('a,b\n1,hello\n2,world\n', { dialect: 'mysql', tableName: 't', insertMode: 'single' });
  assert.equal(mysql.ok, true);
  assert.match(mysql.sql, /CREATE TABLE `t`/);
  assert.equal((mysql.sql.match(/INSERT INTO `t`/g) || []).length, 2);
  const lite = convertCsvToSql('a,b\n1,hello\n', { dialect: 'sqlite' });
  assert.match(lite.sql, /"a" INTEGER NOT NULL/);
  const schema = convertCsvToSql('a,b\n1,hello\n', { insertMode: 'schema-only' });
  assert.doesNotMatch(schema.sql, /INSERT/);
});

test('headerRow=false names columns column_1..N; inferTypes=false keeps everything text', () => {
  const noHead = convertCsvToSql('1,Alice,true\n2,Bob,false\n', { headerRow: false, dialect: 'postgres' });
  assert.equal(noHead.ok, true);
  assert.deepEqual(noHead.columns.map((c) => c.name), ['column_1', 'column_2', 'column_3']);
  assert.match(noHead.sql, /"column_1" integer NOT NULL/);
  const noInfer = convertCsvToSql('a,b\n1,true\n2,false\n', { inferTypes: false });
  assert.equal(noInfer.columns.every((c) => c.type === 'text'), true);
  assert.match(noInfer.sql, /\('1', 'true'\)|'2', 'false'/);
});

test('semicolon and tab delimited input, BOM, duplicate/empty headers', () => {
  const semi = '\uFEFFa;b;b;\n1;x;y;z\n';
  const r = convertCsvToSql(semi, { dialect: 'postgres', tableName: 't' });
  assert.equal(r.ok, true);
  assert.equal(r.delimiter, ';');
  assert.deepEqual(r.columns.map((c) => c.name), ['a', 'b', 'b_2', 'column_4']);
  const tsv = convertCsvToSql('id\tname\n1\tAlice\n', { dialect: 'postgres' });
  assert.equal(tsv.ok, true);
  assert.equal(tsv.delimiter, '\\t');
  assert.equal(tsv.rowCount, 1);
});

test('errors: empty input, header only, unclosed quote, missing cells', () => {
  assert.match(convertCsvToSql('').error!, /Paste CSV/);
  assert.match(convertCsvToSql('   \n').error!, /Paste CSV/);
  assert.match(convertCsvToSql('a,b\n').error!, /only has a header/);
  const unclosed = parseCsv('a,b\n1,"oops\n2,x\n', ',');
  assert.equal(unclosed.ok, false);
  assert.match(unclosed.error!, /Unclosed quote starting on line 2/);
  const short = convertCsvToSql('a,b,c\n1,2\n3,4,5\n', { dialect: 'postgres' });
  assert.equal(short.ok, true);
  assert.ok(short.warnings.some((w) => /fewer fields/.test(w)));
  assert.match(short.sql, /\(1, 2, NULL\)/);
});

test('sqlite: generated SQL runs in real sqlite3 with quotes, newlines and Chinese', () => {
  const probe = spawnSync('sqlite3', ['-version']);
  if (probe.error) return;
  const r = convertCsvToSql(CSV, { dialect: 'sqlite', tableName: 'users', insertMode: 'single' });
  assert.equal(r.ok, true);
  const q = r.sql + "\nSELECT COUNT(*), MAX(name), MAX(note) FROM users;\nSELECT name FROM users WHERE note LIKE 'line one%';\n";
  const out = spawnSync('sqlite3', [':memory:'], { input: q });
  assert.equal(out.status, 0, out.stderr?.toString());
  assert.equal(out.stdout.toString().trim(), '3|张伟|says "hi"\nAlice, Smith');
});

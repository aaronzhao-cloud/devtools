import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSqlToJson, splitSqlStatements } from '../src/lib/sql-to-json.ts';

test('sql-to-json: CREATE TABLE + multi-row INSERT → array of objects with typed values', () => {
  const sql = `
    CREATE TABLE users (
      id INT PRIMARY KEY AUTO_INCREMENT,
      name VARCHAR(100) NOT NULL,
      active BOOLEAN DEFAULT TRUE,
      score DECIMAL(5,2),
      note TEXT,
      CONSTRAINT fk_x FOREIGN KEY (id) REFERENCES other(id),
      UNIQUE KEY uniq_name (name)
    );
    INSERT INTO users (id, name, active, score, note) VALUES
      (1, 'Ada', TRUE, 9.5, NULL),
      (2, 'O''Brien', false, -1.25, 'line1\\nline2');
  `;
  const r = parseSqlToJson(sql);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const rows = JSON.parse(r.json);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { id: 1, name: 'Ada', active: true, score: 9.5, note: null });
  assert.equal(rows[1].id, 2);
  assert.equal(rows[1].name, "O'Brien");
  assert.equal(rows[1].active, false);
  assert.equal(rows[1].score, -1.25);
  assert.equal(rows[1].note, 'line1\nline2');
  assert.equal(r.stats.rows, 2);
  assert.equal(r.stats.tables, 1);
});

test('sql-to-json: column list from INSERT works without CREATE TABLE (generic keys with warning)', () => {
  const r1 = parseSqlToJson("INSERT INTO `orders` (`id`, `total`) VALUES (10, 3.5), (11, 4);");
  assert.equal(r1.ok, true);
  if (!r1.ok) return;
  assert.deepEqual(JSON.parse(r1.json), [{ id: 10, total: 3.5 }, { id: 11, total: 4 }]);

  const r2 = parseSqlToJson('INSERT INTO t VALUES (1, \'a\');');
  assert.equal(r2.ok, true);
  if (!r2.ok) return;
  assert.deepEqual(JSON.parse(r2.json), [{ column1: 1, column2: 'a' }]);
  assert.ok(r2.warnings.some((w) => /generic keys/.test(w)));
});

test('sql-to-json: CREATE TABLE supplies column names when INSERT omits them', () => {
  const sql = `CREATE TABLE items (id INT, title VARCHAR(20), price INT);
    INSERT INTO items VALUES (1, 'Mug', 12), (2, 'Pen', 3);`;
  const r = parseSqlToJson(sql);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const rows = JSON.parse(r.json);
  assert.deepEqual(rows[1], { id: 2, title: 'Pen', price: 3 });
});

test('sql-to-json: multiple tables → object keyed by table name; comments and other statements ignored', () => {
  const sql = `-- setup
    /* block comment */
    SET NAMES utf8;
    CREATE TABLE a (id INT, val TEXT);
    CREATE TABLE b (id INT, flag BOOLEAN);
    INSERT INTO a (id, val) VALUES (1, 'x; y');
    INSERT INTO b (id, flag) VALUES (2, TRUE) ON DUPLICATE KEY UPDATE flag = FALSE;
    SELECT * FROM a;`;
  const r = parseSqlToJson(sql, { pretty: false });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const data = JSON.parse(r.json);
  assert.deepEqual(data, { a: [{ id: 1, val: 'x; y' }], b: [{ id: 2, flag: true }] });
  assert.equal(r.stats.tables, 2);
  assert.ok(r.warnings.some((w) => /Skipped/.test(w)));
});

test('sql-to-json: values mode returns raw value arrays', () => {
  const r = parseSqlToJson("CREATE TABLE t (a INT, b TEXT); INSERT INTO t VALUES (1, 'z');", { mode: 'values' });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(JSON.parse(r.json), [[1, 'z']]);
});

test('sql-to-json: errors and warnings', () => {
  assert.equal(parseSqlToJson('').ok, false);
  const onlyCreate = parseSqlToJson('CREATE TABLE t (id INT);');
  assert.equal(onlyCreate.ok, false);
  const none = parseSqlToJson('SELECT 1;');
  assert.equal(none.ok, false);
  const unterminated = parseSqlToJson("INSERT INTO t (a) VALUES ('oops);");
  assert.equal(unterminated.ok, false);

  const mismatch = parseSqlToJson("CREATE TABLE t (a INT, b INT); INSERT INTO t (a) VALUES (1, 2, 3);");
  assert.equal(mismatch.ok, true);
  if (mismatch.ok) {
    assert.ok(mismatch.warnings.some((w) => /expected 1 value/.test(w)));
    assert.deepEqual(JSON.parse(mismatch.json), [{ a: 1 }]);
    assert.equal(mismatch.stats.rows, 1);
  }
});

test('sql-to-json: splitSqlStatements respects strings containing semicolons', () => {
  const r = splitSqlStatements("INSERT INTO t VALUES ('a;b'); INSERT INTO t VALUES ('c');");
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.statements.length, 2);
  const bad = splitSqlStatements("INSERT INTO t VALUES ('abc);");
  assert.equal(bad.ok, false);
});
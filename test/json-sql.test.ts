import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { convertJsonToSql } from '../src/lib/json-sql.ts';

const SAMPLE = JSON.stringify([
  { id: 1, name: 'Alice', active: true, balance: 12.5, meta: { role: 'admin', tags: ['a', 'b'] }, created_at: '2025-01-02' },
  { id: 2, name: "O'Reilly", active: false, balance: 0, meta: { role: 'user', tags: [] }, created_at: null },
  { id: 3, name: 'Bob', active: true, balance: 3, meta: null, extra: 'only here' },
], null, 2);

test('json→sql: postgres DDL infers types, nullability and jsonb', () => {
  const r = convertJsonToSql(SAMPLE, { dialect: 'postgres', tableName: 'users' });
  assert.equal(r.ok, true);
  assert.equal(r.rowCount, 3);
  assert.match(r.sql, /CREATE TABLE "users" \(/);
  assert.match(r.sql, /"id" integer NOT NULL/);
  assert.match(r.sql, /"name" text NOT NULL/);
  assert.match(r.sql, /"active" boolean NOT NULL/);
  assert.match(r.sql, /"balance" double precision NOT NULL/);
  assert.match(r.sql, /"meta" jsonb/);
  assert.match(r.sql, /"created_at" text/);
  assert.match(r.sql, /"extra" text/);
  assert.match(r.sql, /INSERT INTO "users" \("id", "name", "active", "balance", "meta", "created_at", "extra"\) VALUES/);
  assert.match(r.sql, /\(2, 'O''Reilly', FALSE, 0, /);
  assert.match(r.sql, /\{"role":"admin","tags":\["a","b"\]\}/);
});

test('json→sql: mysql quoting, backtick identifiers and TINYINT(1)', () => {
  const r = convertJsonToSql(SAMPLE, { dialect: 'mysql', tableName: 'users', insertMode: 'single' });
  assert.equal(r.ok, true);
  assert.match(r.sql, /CREATE TABLE `users`/);
  assert.match(r.sql, /`active` TINYINT\(1\) NOT NULL/);
  assert.match(r.sql, /`meta` JSON/);
  assert.match(r.sql, /`balance` DOUBLE NOT NULL/);
  assert.equal((r.sql.match(/INSERT INTO `users`/g) || []).length, 3);
  assert.match(r.sql, /VALUES \(2, 'O''Reilly', 0, 0, /);
});

test('json→sql: flatten nested objects, keep arrays as JSON', () => {
  const r = convertJsonToSql(SAMPLE, { dialect: 'postgres', tableName: 'users', nested: 'flatten' });
  assert.match(r.sql, /"meta_role" text/);
  assert.match(r.sql, /"meta_tags" jsonb/);
  assert.doesNotMatch(r.sql, /"meta" jsonb/);
  assert.ok(r.columns.some((c) => c.name === 'meta_role'));
});

test('json→sql: split mode creates child table with FK and rows', () => {
  const input = JSON.stringify([
    { id: 10, name: 'Order A', items: [{ sku: 'x1', qty: 2 }, { sku: 'x2', qty: 1 }] },
    { id: 11, name: 'Order B', items: [{ sku: 'y1', qty: 5 }] },
    { id: 12, name: 'Order C', items: [] },
  ]);
  const r = convertJsonToSql(input, { dialect: 'sqlite', tableName: 'orders', nested: 'split' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.tables, ['orders', 'orders_items']);
  assert.match(r.sql, /CREATE TABLE "orders_items"/);
  assert.match(r.sql, /"orders_id" INTEGER NOT NULL/);
  assert.match(r.sql, /FOREIGN KEY \("orders_id"\) REFERENCES "orders" \("id"\)/);
  assert.match(r.sql, /"sku" TEXT NOT NULL/);
  assert.match(r.sql, /VALUES\n  \(10, 'x1', 2\),\n  \(10, 'x2', 1\),\n  \(11, 'y1', 5\);/);
  assert.equal(r.rowCount, 3);
});

test('json→sql: split mode adds synthetic id when parent rows have none', () => {
  const input = JSON.stringify([{ title: 'A', tags: [{ k: 'x' }] }, { title: 'B', tags: [{ k: 'y' }] }]);
  const r = convertJsonToSql(input, { dialect: 'postgres', tableName: 'posts', nested: 'split' });
  assert.match(r.sql, /"id" integer NOT NULL/);
  assert.match(r.sql, /PRIMARY KEY \("id"\)/);
  assert.match(r.sql, /INSERT INTO "posts_tags"/);
  assert.match(r.sql, /\(1, 'x'\),\n  \(2, 'y'\)/);
  assert.ok(r.warnings.some((w) => w.includes('synthetic "id"')));
});

test('json→sql: schema-only emits no inserts; mixed types become text/json with warnings', () => {
  const input = JSON.stringify([{ a: 1 }, { a: 'two' }, { a: { x: 1 } }]);
  const r = convertJsonToSql(input, { dialect: 'postgres', tableName: 'mixed', insertMode: 'schema-only' });
  assert.equal(r.ok, true);
  assert.doesNotMatch(r.sql, /INSERT/);
  assert.match(r.sql, /"a" jsonb/);
  assert.ok(r.warnings.some((w) => w.includes('mixed JSON types')));
});

test('json→sql: errors on empty array, non-object array, bad JSON and empty input', () => {
  assert.match(convertJsonToSql('').error!, /Paste a JSON/);
  assert.match(convertJsonToSql('{bad').error!, /Invalid JSON/);
  assert.match(convertJsonToSql('[]').error!, /empty/);
  assert.match(convertJsonToSql('[1,2,3]').error!, /must be a JSON object/);
  assert.match(convertJsonToSql('"hello"').error!, /must be an array/);
});

test('json→sql: sqlite output runs in a real sqlite3 database', () => {
  const probe = spawnSync('sqlite3', ['-version']);
  if (probe.error) return; // sqlite3 CLI not available on this machine
  const r = convertJsonToSql(SAMPLE, { dialect: 'sqlite', tableName: 'users' });
  assert.equal(r.ok, true);
  const res = spawnSync('sqlite3', [':memory:'], { input: r.sql + "\nSELECT COUNT(*), MAX(id), SUM(active) FROM users;\n" });
  assert.equal(res.status, 0, res.stderr?.toString());
  assert.match(res.stdout.toString().trim(), /^3\|3\|2$/);
  const split = convertJsonToSql(JSON.stringify([
    { id: 1, name: 'A', items: [{ sku: 's1' }, { sku: 's2' }] }, { id: 2, name: 'B', items: [{ sku: 's3' }] },
  ]), { dialect: 'sqlite', tableName: 'orders', nested: 'split' });
  const res2 = spawnSync('sqlite3', [':memory:'], { input: split.sql + "\nSELECT COUNT(*) FROM orders_items;\nPRAGMA foreign_key_check;\n" });
  assert.equal(res2.status, 0, res2.stderr?.toString());
  assert.match(res2.stdout.toString().trim(), /^3$/);
});

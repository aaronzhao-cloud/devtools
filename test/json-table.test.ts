import test from 'node:test';
import assert from 'node:assert/strict';
import { jsonToTable, tableToCsv } from '../src/lib/json-table.ts';

const orders = [
  { id: 'A-1', customer: { name: 'Ada', email: 'a@x.com' }, total: 10.5, tags: ['vip', 'new'], items: [{ sku: 'K1', qty: 1 }, { sku: 'K2', qty: 2 }], note: null },
  { id: 'A-2', total: 20, tags: [], extra: { deep: { x: 1 } } },
];

test('jsonToTable: flattens nested objects and arrays of objects', () => {
  const t = jsonToTable(orders);
  assert.equal(t.rowCount, 2);
  assert.equal(t.truncated, false);
  assert.deepEqual(t.columns, [
    'id',
    'customer.name',
    'customer.email',
    'total',
    'tags',
    'items.0.sku',
    'items.0.qty',
    'items.1.sku',
    'items.1.qty',
    'note',
    'extra.deep.x',
  ]);
  assert.deepEqual(t.rows[0], {
    id: 'A-1',
    'customer.name': 'Ada',
    'customer.email': 'a@x.com',
    total: '10.5',
    tags: 'vip, new',
    'items.0.sku': 'K1',
    'items.0.qty': '1',
    'items.1.sku': 'K2',
    'items.1.qty': '2',
    note: '',
  });
  assert.equal(t.rows[1].tags, '');
  assert.equal(t.rows[1]['extra.deep.x'], '1');
  assert.equal(t.rows[1]['customer.name'] ?? '', '');
});

test('jsonToTable: flatten=false keeps nested values as JSON strings', () => {
  const t = jsonToTable(orders, { flatten: false });
  assert.deepEqual(t.columns, ['id', 'customer', 'total', 'tags', 'items', 'note', 'extra']);
  assert.equal(t.rows[0].customer, '{"name":"Ada","email":"a@x.com"}');
  assert.equal(t.rows[0].tags, '["vip","new"]');
  assert.equal(t.rows[0].note, '');
});

test('jsonToTable: object wrapping a single array is unwrapped', () => {
  const t = jsonToTable({ data: [{ a: 1 }, { a: 2 }] });
  assert.equal(t.columns.join(','), 'a');
  assert.equal(t.rows.length, 2);
});

test('jsonToTable: plain object and primitives become a single row', () => {
  assert.deepEqual(jsonToTable({ a: 1, b: 'x' }).rows, [{ a: '1', b: 'x' }]);
  assert.deepEqual(jsonToTable('hello').rows, [{ value: 'hello' }]);
  assert.deepEqual(jsonToTable([1, 2]).rows, [{ value: '1' }, { value: '2' }]);
});

test('jsonToTable: maxRows truncates and sets flags', () => {
  const many = Array.from({ length: 10 }, (_, i) => ({ i }));
  const t = jsonToTable(many, { maxRows: 3 });
  assert.equal(t.rowCount, 10);
  assert.equal(t.truncated, true);
  assert.equal(t.rows.length, 3);
  assert.equal(t.rows[2].i, '2');
});

test('jsonToTable: deep nesting beyond max depth is serialized, not lost', () => {
  const t = jsonToTable([{ a: { b: { c: { d: { e: { f: 1 } } } } } }]);
  assert.equal(t.rows[0]['a.b.c.d.e'], '{"f":1}');
});

test('tableToCsv: BOM, CRLF, quoting of commas/quotes/newlines', () => {
  const csv = tableToCsv(['name', 'note'], [
    { name: 'Ada', note: 'a,b' },
    { name: 'say "hi"', note: 'line1\nline2' },
  ]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.equal(csv, '\uFEFFname,note\r\nAda,"a,b"\r\n"say ""hi""","line1\nline2"\r\n');
});

test('tableToCsv: missing cells become empty', () => {
  const csv = tableToCsv(['a', 'b'], [{ a: '1' }]);
  assert.equal(csv, '\uFEFFa,b\r\n1,\r\n');
});
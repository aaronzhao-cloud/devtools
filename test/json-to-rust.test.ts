import test from 'node:test';
import assert from 'node:assert/strict';
import { convertJsonToRust, toSnakeCase } from '../src/lib/json-to-rust.ts';

const SAMPLE = JSON.stringify({
  id: 1042,
  fullName: 'Ada Lovelace',
  'e-mail': 'ada@example.com',
  active: true,
  balance: 19.5,
  type: 'vip',
  tags: ['admin', 'editor'],
  address: { city: 'Shenzhen', zip: null },
  orders: [
    { orderId: 'A-100', total: 42.9, paid: true },
    { orderId: 'B-220', total: 7.5, paid: false },
  ],
});

test('json-to-rust: snake_case JSON produces plain snake_case structs', () => {
  const r = convertJsonToRust(JSON.stringify({
    id: 1,
    full_name: 'Ada',
    active: true,
    balance: 19.5,
    tags: ['a', 'b'],
    address: { city: 'Shenzhen', zip: null },
    orders: [{ order_id: 'A-1', total: 42.9, paid: true }],
  }), { rootName: 'User' });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.startsWith('use serde::{Deserialize, Serialize};'));
  assert.ok(r.code.includes('#[derive(Debug, Clone, Serialize, Deserialize)]\npub struct User {'));
  assert.ok(r.code.includes('    pub id: i64,'));
  assert.ok(r.code.includes('    pub full_name: String,'));
  assert.ok(r.code.includes('    pub active: bool,'));
  assert.ok(r.code.includes('    pub balance: f64,'));
  assert.ok(r.code.includes('    pub tags: Vec<String>,'));
  assert.ok(r.code.includes('    pub address: Address,'));
  assert.ok(r.code.includes('    pub orders: Vec<Order>,'));
  assert.ok(r.code.includes('    pub zip: Option<serde_json::Value>,'));
  assert.ok(!r.code.includes('rename_all'));
  assert.ok(r.code.includes('pub struct Address {'));
  assert.ok(r.code.includes('pub struct Order {'));
  assert.deepEqual(r.structs, ['User', 'Address', 'Order']);
  assert.ok(r.warnings.some((w) => w.includes('“zip”')));
});

test('json-to-rust: camelCase keys use rename_all, dashed and keyword keys get per-field rename', () => {
  const r = convertJsonToRust(SAMPLE, { rootName: 'User' });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes('#[serde(rename_all = "camelCase")]\npub struct User {'));
  assert.ok(r.code.includes('    pub id: i64,'));
  assert.ok(r.code.includes('    pub full_name: String,'));
  assert.ok(r.code.includes('    #[serde(rename = "e-mail")]\n    pub e_mail: String,'));
  assert.ok(r.code.includes('    #[serde(rename = "type")]\n    pub type_: String,'));
  assert.ok(r.code.includes('    pub orders: Vec<Order>,'));
  // Order only has snake_case order_id, so no rename_all and no rename attr there
  assert.ok(r.code.includes('pub struct Order {\n    pub order_id: String,'));
  assert.ok(!r.code.includes('rename = "orderId"'));
});

test('json-to-rust: skip_serializing_if, PartialEq and non-pub options', () => {
  const r = convertJsonToRust('{"id":1,"note":null,"ratio":0.5}', { rootName: 'Row', skipNone: true, partialEq: true, makePub: false });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes('#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]'));
  assert.ok(r.code.includes('struct Row {'));
  assert.ok(!r.code.includes('pub struct'));
  assert.ok(r.code.includes('    id: i64,'));
  assert.ok(r.code.includes('    #[serde(default, skip_serializing_if = "Option::is_none")]\n    note: Option<serde_json::Value>,'));
});

test('json-to-rust: renameAll can be turned off, then snake_case fields still rename camelCase keys', () => {
  const r = convertJsonToRust('{"userId":1,"displayName":"Ada"}', { renameAll: false });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(!r.code.includes('rename_all'));
  assert.ok(r.code.includes('#[serde(rename = "userId")]\n    pub user_id: i64,'));
  assert.ok(r.code.includes('#[serde(rename = "displayName")]\n    pub display_name: String,'));
});

test('json-to-rust: root array of objects, mixed arrays, big integers and booleans', () => {
  const arr = convertJsonToRust('[{"id":1},{"id":2,"name":"x"}]', { rootName: 'User' });
  assert.equal(arr.ok, true);
  if (!arr.ok) return;
  assert.ok(arr.code.startsWith('// The root JSON value is an array'));
  assert.ok(arr.code.includes('pub struct User {'));
  assert.ok(arr.code.includes('pub name: Option<String>,'));

  const mixed = convertJsonToRust('{"id":9007199254740993,"weird":[1,"a"],"empty":[],"nums":[1,2.5]}', {});
  assert.equal(mixed.ok, true);
  if (!mixed.ok) return;
  assert.ok(mixed.code.includes('    pub id: i64,'));
  assert.ok(mixed.code.includes('    pub weird: Vec<serde_json::Value>,'));
  assert.ok(mixed.code.includes('    pub empty: Vec<serde_json::Value>,'));
  assert.ok(mixed.code.includes('    pub nums: Vec<f64>,'));
  assert.ok(mixed.warnings.some((w) => w.includes('larger than JavaScript can represent exactly')));
  assert.ok(mixed.warnings.some((w) => w.includes('“weird”')));
});

test('json-to-rust: invalid JSON, empty input and primitive roots return errors', () => {
  const bad = convertJsonToRust('{"a":');
  assert.equal(bad.ok, false);
  assert.equal(convertJsonToRust('').ok, false);
  const prim = convertJsonToRust('42');
  assert.equal(prim.ok, false);
  if (!prim.ok) assert.match(prim.error, /not an object/);
});

test('json-to-rust: toSnakeCase handles camelCase, dashes, keywords and digits', () => {
  assert.equal(toSnakeCase('fullName'), 'full_name');
  assert.equal(toSnakeCase('orderId'), 'order_id');
  assert.equal(toSnakeCase('e-mail'), 'e_mail');
  assert.equal(toSnakeCase('type'), 'type_');
  assert.equal(toSnakeCase('match'), 'match_');
  assert.equal(toSnakeCase('2fa'), 'f_2fa');
  assert.equal(toSnakeCase('HTMLParser'), 'html_parser');
});
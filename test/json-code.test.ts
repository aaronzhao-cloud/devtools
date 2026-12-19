import test from 'node:test';
import assert from 'node:assert/strict';
import { infer, merge, toTypeScript, toJavaRecords, toJsonSchema, toCSharpClasses, toGoStruct } from '../src/lib/json-code.ts';

const sample = {
  id: 1,
  name: 'Ada',
  active: true,
  score: 9.5,
  address: { city: 'Shenzhen', zip: '518000' },
  tags: ['a', 'b'],
  items: [
    { sku: 'A', qty: 1 },
    { sku: 'B', qty: 2, note: 'x' },
  ],
};

test('infer: primitive and composite types', () => {
  assert.deepEqual(infer('x'), { t: 'string' });
  assert.deepEqual(infer(1), { t: 'number', int: true });
  assert.deepEqual(infer(1.5), { t: 'number', int: false });
  assert.deepEqual(infer(true), { t: 'boolean' });
  assert.deepEqual(infer(null), { t: 'null' });
  assert.deepEqual(infer([]), { t: 'array', of: { t: 'any' } });
  const arr = infer([1, 2]);
  assert.deepEqual(arr, { t: 'array', of: { t: 'number', int: true } });
});

test('merge: null is ignored, mixed types become any, objects merge with optional fields', () => {
  assert.deepEqual(merge({ t: 'null' }, { t: 'string' }), { t: 'string' });
  assert.deepEqual(merge({ t: 'string' }, { t: 'null' }), { t: 'string' });
  assert.deepEqual(merge({ t: 'string' }, { t: 'number', int: true }), { t: 'any' });
  assert.deepEqual(merge({ t: 'number', int: true }, { t: 'number', int: false }), { t: 'number', int: false });
  const a = infer({ x: 1 });
  const b = infer({ y: 's' });
  const m = merge(a, b) as any;
  assert.equal(m.t, 'object');
  const fx = m.fields.find((f: any) => f.key === 'x');
  const fy = m.fields.find((f: any) => f.key === 'y');
  // a field missing from either side of a merge becomes optional
  assert.equal(fx.optional, true);
  assert.equal(fy.optional, true);
});

test('toTypeScript: nested interfaces, optional fields, arrays', () => {
  const out = toTypeScript(infer(sample), 'Order');
  assert.match(out, /export interface Order \{/);
  assert.match(out, /id: number;/);
  assert.match(out, /name: string;/);
  assert.match(out, /active: boolean;/);
  assert.match(out, /score: number;/);
  assert.match(out, /address: Address;/);
  assert.match(out, /export interface Address \{/);
  assert.match(out, /tags: Array<Tag>;|tags: Array<string>;/);
  assert.match(out, /items: Array<Item>;/);
  assert.match(out, /export interface Item \{/);
  // `note` only exists on one of the items → optional
  assert.match(out, /note\?: string;/);
});

test('toTypeScript: non-identifier keys are quoted', () => {
  const out = toTypeScript(infer({ 'first-name': 'x', 'class': 'y' }), 'Root');
  assert.match(out, /"first-name": string;/);
  assert.match(out, /class: string;/);
});

test('toTypeScript: root array produces a type alias', () => {
  const out = toTypeScript(infer([{ a: 1 }]), 'Rows');
  assert.match(out, /export type Rows = Array<Row>;/);
  assert.match(out, /export interface Row \{/);
});

test('toJavaRecords: record syntax with Long/Double/List', () => {
  const out = toJavaRecords(infer(sample), 'Order');
  assert.match(out, /public record Order\(/);
  assert.match(out, /Long id/);
  assert.match(out, /String name/);
  assert.match(out, /Boolean active/);
  assert.match(out, /Double score/);
  assert.match(out, /List<String> tags|List<Tag> tags/);
  assert.match(out, /List<Item> items/);
  assert.match(out, /public record Item\(/);
});

test('toJavaRecords: root array wraps items', () => {
  const out = toJavaRecords(infer([1, 2, 3]), 'Numbers');
  assert.match(out, /public record Numbers\(List<Long> items\)/);
});

test('toJsonSchema: valid JSON with types, required and array items', () => {
  const text = toJsonSchema(infer(sample), 'Order');
  const schema = JSON.parse(text);
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.equal(schema.title, 'Order');
  assert.equal(schema.type, 'object');
  assert.equal(schema.properties.id.type, 'integer');
  assert.equal(schema.properties.score.type, 'number');
  assert.equal(schema.properties.active.type, 'boolean');
  assert.equal(schema.properties.address.type, 'object');
  assert.equal(schema.properties.address.required.includes('city'), true);
  assert.equal(schema.properties.items.type, 'array');
  assert.equal(schema.properties.items.items.type, 'object');
  assert.deepEqual(schema.required.sort(), ['active', 'address', 'id', 'items', 'name', 'score', 'tags']);
});

test('toJsonSchema: optional fields are not in required', () => {
  const schema = JSON.parse(toJsonSchema(infer([{ a: 1 }, { a: 2, b: 'x' }]), 'Rows'));
  assert.equal(schema.type, 'array');
  assert.deepEqual(schema.items.required, ['a']);
  assert.ok(schema.items.properties.b);
});

test('toCSharpClasses: classes, nullable optionals, List<T>', () => {
  const out = toCSharpClasses(infer(sample), 'Order');
  assert.match(out, /public class Order/);
  assert.match(out, /public long Id \{ get; set; \}/);
  assert.match(out, /public double Score \{ get; set; \}/);
  assert.match(out, /public bool Active \{ get; set; \}/);
  assert.match(out, /public Address Address \{ get; set; \}/);
  assert.match(out, /public class Address/);
  assert.match(out, /public class Item/);
  assert.match(out, /public string\? Note \{ get; set; \}/);
  assert.match(out, /List<Item> Items/);
});

test('toCSharpClasses: root array wraps Value', () => {
  const out = toCSharpClasses(infer([{ a: 1 }]), 'Row');
  assert.match(out, /public class Row/);
  assert.match(out, /List<Row2> Value/);
});

test('toGoStruct: root object with nested structs, slices, json tags and nullable field', () => {
  const out = toGoStruct(infer({ id: 1, score: 9.5, name: 'Ada', active: true, address: { city: 'SZ' }, orders: [{ sku: 'A', qty: 2 }], note: null }), 'Order');
  assert.match(out, /type Order struct \{/);
  assert.match(out, /Id int64 `json:"id"`/);
  assert.match(out, /Score float64 `json:"score"`/);
  assert.match(out, /Name string `json:"name"`/);
  assert.match(out, /Active bool `json:"active"`/);
  assert.match(out, /Address Address `json:"address"`/);
  assert.match(out, /Orders \[\]Order2 `json:"orders"`|Orders \[\]Order2? `json:"orders"`/);
  assert.match(out, /Note interface\{\} `json:"note"`/);
  assert.match(out, /type Address struct \{\n\tCity string `json:"city"`\n\}/);
  assert.match(out, /type Order2 struct \{/);
  assert.ok(!/type undefined/.test(out));
});

test('toGoStruct: optional array fields get omitempty and odd keys use json tags', () => {
  const out = toGoStruct(infer([{ id: 1, 'user-name': 'a' }, { id: 2, 'user-name': 'b', extra: true }]), 'Row');
  assert.match(out, /type Row \[\]Row2/);
  assert.match(out, /type Row2 struct \{/);
  assert.match(out, /UserName string `json:"user-name"`/);
  assert.match(out, /Extra bool `json:"extra,omitempty"`/);
});

test('toGoStruct: non-object root (primitive) produces a type alias', () => {
  const out = toGoStruct(infer('hi'), 'Label');
  assert.equal(out.trim(), 'type Label string');
});


test('infer: empty array merged with a typed array keeps the concrete element type', () => {
  const n = infer([{ items: [{ sku: 'A', qty: 1 }] }, { items: [] }]) as any;
  const items = n.of.fields.find((f: any) => f.key === 'items');
  assert.equal(items.node.t, 'array');
  assert.equal(items.node.of.t, 'object');
  const go = toGoStruct(infer({ orders: [{ items: [{ sku: 'A' }] }, { items: [] }] }), 'Root');
  assert.match(go, /Items \[\]Item `json:"items"`/);
  assert.ok(!/\[\]interface\{\}/.test(go));
});

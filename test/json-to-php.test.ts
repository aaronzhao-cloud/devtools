import test from 'node:test';
import assert from 'node:assert/strict';
import { convertJsonToPhp, phpString, toPhpArray, toPhpClasses } from '../src/lib/json-to-php.ts';

test('json-to-php: array mode outputs short array syntax wrapped in $data', () => {
  const r = convertJsonToPhp('{"name":"Ada","age":36,"active":true,"nothing":null}');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.style, 'array');
  assert.ok(r.code.startsWith('<?php'));
  assert.ok(r.code.includes('$data = ['));
  assert.ok(r.code.includes("'name' => 'Ada',"));
  assert.ok(r.code.includes("'age' => 36,"));
  assert.ok(r.code.includes("'active' => true,"));
  assert.ok(r.code.includes("'nothing' => null,"));
  assert.ok(r.code.trim().endsWith('];'));
});

test('json-to-php: legacy array() syntax and custom variable', () => {
  const r = convertJsonToPhp('{"items":[1,2,3]}', { shortArray: false, wrapVariable: '$payload' });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes('$payload = array('));
  assert.ok(r.code.includes('1,'));
  assert.ok(r.code.trim().endsWith(');'));
});

test('json-to-php: list keys, numeric-string keys, escaping and big integers', () => {
  const arr = toPhpArray({ list: ['a', 'b'], '0': 'zero', huge: 1e20, risky: 'line\nbreak', quote: "it's" });
  assert.ok(arr.includes("'list' => ["));
  assert.ok(arr.includes("0 => 'zero',"));
  assert.ok(arr.includes("'huge' => '100000000000000000000'"));
  assert.ok(arr.includes('"line\\nbreak"'));
  assert.ok(arr.includes("'it\\'s'"));
  assert.equal(phpString('plain'), "'plain'");
});

test('json-to-php: class mode builds a typed DTO with fromArray and toArray', () => {
  const json = JSON.stringify({ id: 1, name: 'Ada', tags: ['x', 'y'], address: { city: 'Shenzhen', zip: null }, items: [{ sku: 'A1', qty: 2 }] });
  const r = convertJsonToPhp(json, { style: 'class', rootName: 'Order', namespace: 'App\\Dto', strictTypes: true });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.style, 'class');
  assert.ok(r.code.includes('declare(strict_types=1);'));
  assert.ok(r.code.includes('namespace App\\Dto;'));
  assert.ok(r.code.includes('final class Order'));
  assert.ok(r.code.includes('final class Address'));
  assert.ok(r.code.includes('final class Item'));
  assert.ok(r.code.includes('public int $id,'));
  assert.ok(r.code.includes('public string $name,'));
  assert.ok(r.code.includes('public mixed $zip = null,'));
  assert.ok(r.code.includes('public static function fromArray(array $data): self'));
  assert.ok(r.code.includes('public function toArray(): array'));
  assert.ok(r.code.includes('Address::fromArray((array) $data'));
  assert.ok(r.code.includes('array_map(fn ($item) => Item::fromArray((array) $item), (array) $data'));
  assert.ok(r.classes.includes('Order'));
  assert.ok(r.classes.includes('Item'));
  assert.equal((r.code.match(/final class /g) || []).length, 3);
});

test('json-to-php: class mode root array maps rows into the item class', () => {
  const r = convertJsonToPhp('[{"id":1,"title":"A"},{"id":2,"title":"B"}]', { style: 'class', rootName: 'Book' });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes('array_map(fn ($item) => Book::fromArray((array) $item), $data)'));
  assert.ok(r.code.includes('final class Book'));
});

test('json-to-php: reserved words and odd property names are sanitised', () => {
  const res = toPhpClasses({ class: 'x', 'first-name': 'a', '123': 'y', 'list': 'z' }, 'Data');
  assert.ok(res.code.includes('public string $firstName,'));
  assert.ok(res.code.includes('public string $_123,'));
  assert.ok(res.code.includes("'first-name' => $this->firstName,"));
  assert.ok(res.code.includes("'123' => $this->_123,"));
  assert.ok(res.code.includes('final class Data'));
});

test('json-to-php: rejects empty or invalid JSON', () => {
  assert.equal(convertJsonToPhp('').ok, false);
  assert.equal(convertJsonToPhp('{a:1}').ok, false);
  const bad = convertJsonToPhp('not json');
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.ok(bad.error);
});
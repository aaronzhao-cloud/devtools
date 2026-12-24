import test from 'node:test';
import assert from 'node:assert/strict';
import { convertJsonToRuby, rubyString, toRubySnake } from '../src/lib/json-to-ruby.ts';

const SAMPLE = JSON.stringify({
  id: 1042,
  full_name: 'Ada "Lovelace"',
  email: 'ada@example.com',
  active: true,
  balance: 19.5,
  class: 'vip',
  note: 'hi #{x}\nline2',
  tags: ['admin', 'editor'],
  mixed: [1, 'a', true],
  address: { city: 'Shenzhen', zip: null },
  orders: [
    { order_id: 'A-100', total: 42.9, paid: true },
    { order_id: 'B-220', total: 7.5, paid: false },
  ],
});

test('json-to-ruby: hash mode prints a ready literal with nested hashes, arrays and escapes', () => {
  const r = convertJsonToRuby(SAMPLE);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.style, 'hash');
  assert.ok(r.code.startsWith('data = {\n'));
  assert.ok(r.code.includes('  "id" => 1042,'));
  assert.ok(r.code.includes('  "full_name" => "Ada \\"Lovelace\\"",'));
  assert.ok(r.code.includes('  "active" => true,'));
  assert.ok(r.code.includes('  "balance" => 19.5,'));
  assert.ok(r.code.includes('  "note" => "hi \\#{x}\\nline2",'));
  assert.ok(r.code.includes('  "tags" => ["admin", "editor"],'));
  assert.ok(r.code.includes('  "mixed" => [1, "a", true],'));
  assert.ok(r.code.includes('  "zip" => nil,'));
  assert.ok(r.code.includes('  "orders" => [\n    {\n      "order_id" => "A-100",'));
  assert.ok(r.code.trim().endsWith('}'));
  assert.deepEqual(r.warnings, []);
});

test('json-to-ruby: symbol keys, custom variable name and special key quoting', () => {
  const r = convertJsonToRuby(JSON.stringify({ id: 1, 'full name': 'Ada', class: 'vip', '123': 'x' }), { symbolKeys: true, rootName: 'payload' });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.startsWith('payload = {\n'));
  assert.ok(r.code.includes('  :id => 1,'));
  assert.ok(r.code.includes('  :"full name" => "Ada",'));
  assert.ok(r.code.includes('  :"class" => "vip",'));
  assert.ok(r.code.includes('  :"123" => "x",'));
});

test('json-to-ruby: empty objects and arrays render inline', () => {
  const r = convertJsonToRuby('{"a":{},"b":[],"c":{"d":[]}}');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes('  "a" => {},'));
  assert.ok(r.code.includes('  "b" => [],'));
  assert.ok(r.code.includes('  "d" => [],'));
});

test('json-to-ruby: class mode builds attr_accessor, initialize(attrs) and to_h with nested classes', () => {
  const r = convertJsonToRuby(SAMPLE, { style: 'class', rootName: 'User', moduleName: 'Models' });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.style, 'class');
  assert.deepEqual(r.classes, ['User', 'Address', 'Order']);
  assert.ok(r.code.startsWith('module Models\n  class User\n'));
  assert.ok(r.code.includes('    attr_accessor :id, :full_name, :email, :active, :balance, :class_, :note, :tags, :mixed, :address, :orders'));
  assert.ok(r.code.includes('    def initialize(attrs = {})\n      attrs = (attrs || {}).transform_keys(&:to_s)\n      @id = attrs["id"]'));
  assert.ok(r.code.includes('      @class_ = attrs["class"]'));
  assert.ok(r.code.includes('      @address = Address.new(attrs["address"])'));
  assert.ok(r.code.includes('      @orders = (attrs["orders"] || []).map { |item| Order.new(item) }'));
  assert.ok(r.code.includes('        "class" => @class_,'));
  assert.ok(r.code.includes('        "address" => @address&.to_h,'));
  assert.ok(r.code.includes('        "orders" => @orders&.map(&:to_h),'));
  assert.ok(r.code.includes('  class Address\n'));
  assert.ok(r.code.includes('  class Order\n'));
  assert.ok(r.code.trim().endsWith('end'));
  assert.equal(r.stats.classes, 3);
});

test('json-to-ruby: class mode without a module and with a root array', () => {
  const r = convertJsonToRuby('[{"id":1},{"id":2,"name":"x"}]', { style: 'class', rootName: 'User' });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.startsWith('# The root JSON value is an array — wrap each item with User.new(item).'));
  assert.ok(r.code.includes('class User\n  attr_accessor :id, :name\n'));
  assert.ok(r.code.includes('  @name = attrs["name"]'));
});

test('json-to-ruby: class mode handles nested arrays of arrays and nullable objects', () => {
  const r = convertJsonToRuby(JSON.stringify({
    groups: [[{ sku: 'a' }]],
    owner: { id: 1 },
    backup: null,
  }), { style: 'class', rootName: 'Root' });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.classes, ['Root', 'Group', 'Owner']);
  assert.ok(r.code.includes('@groups = (attrs["groups"] || []).map { |item| (item || []).map { |item| Group.new(item) } }'));
  assert.ok(r.code.includes('@owner = Owner.new(attrs["owner"])'));
  assert.ok(r.code.includes('@backup = attrs["backup"]'));
  assert.ok(r.code.includes('"groups" => @groups&.map { |row| row.map(&:to_h) },'));
});

test('json-to-ruby: invalid JSON, empty input, primitive roots and bad names return errors', () => {
  const bad = convertJsonToRuby('{"a":');
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.match(bad.error, /Invalid JSON/);
  assert.equal(convertJsonToRuby('   ').ok, false);
  const prim = convertJsonToRuby('true', { style: 'class' });
  assert.equal(prim.ok, false);
  if (!prim.ok) assert.match(prim.error, /not an object/);
  const badVar = convertJsonToRuby('{"a":1}', { rootName: 'class' });
  assert.equal(badVar.ok, false);
  if (!badVar.ok) assert.match(badVar.error, /variable name/);
  const badMod = convertJsonToRuby('{"a":1}', { style: 'class', moduleName: 'models' });
  assert.equal(badMod.ok, false);
  if (!badMod.ok) assert.match(badMod.error, /module name/);
});

test('json-to-ruby: helpers escape strings and snake_case identifiers', () => {
  assert.equal(rubyString('plain'), '"plain"');
  assert.equal(rubyString('a"b\\c'), '"a\\"b\\\\c"');
  assert.equal(rubyString('#{x}'), '"\\#{x}"');
  assert.equal(rubyString('#$global'), '"\\#$global"');
  assert.equal(toRubySnake('fullName'), 'full_name');
  assert.equal(toRubySnake('order_id'), 'order_id');
  assert.equal(toRubySnake('class'), 'class_');
  assert.equal(toRubySnake('2fa'), 'f_2fa');
  assert.equal(toRubySnake('e-mail'), 'e_mail');
});
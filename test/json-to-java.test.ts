import test from 'node:test';
import assert from 'node:assert/strict';
import { convertJsonToJava, toCamelCase } from '../src/lib/json-to-java.ts';

const SAMPLE = JSON.stringify({
  id: 1042,
  full_name: 'Ada Lovelace',
  email: 'ada@example.com',
  active: true,
  balance: 19.5,
  class: 'vip',
  tags: ['admin', 'editor'],
  address: { city: 'Shenzhen', zip: null },
  orders: [
    { order_id: 'A-100', total: 42.9, paid: true },
    { order_id: 'B-220', total: 7.5, paid: false },
  ],
});

test('json-to-java: record mode builds a public record plus nested package-private records', () => {
  const r = convertJsonToJava(SAMPLE, { rootName: 'User', packageName: 'com.example.model', jackson: true });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.style, 'record');
  assert.deepEqual(r.classes, ['User', 'Address', 'Order']);
  assert.ok(r.code.startsWith('package com.example.model;'));
  assert.ok(r.code.includes('import java.util.List;'));
  assert.ok(r.code.includes('import com.fasterxml.jackson.annotation.JsonProperty;'));
  assert.ok(r.code.includes('public record User('));
  assert.ok(r.code.includes('    Integer id,'));
  assert.ok(r.code.includes('    @JsonProperty("full_name")\n    String fullName,'));
  assert.ok(r.code.includes('    @JsonProperty("class")\n    String class_,'));
  assert.ok(r.code.includes('    List<String> tags,'));
  assert.ok(r.code.includes('    Address address,'));
  assert.ok(r.code.includes('    List<Order> orders'));
  assert.ok(r.code.includes('\nrecord Address('));
  assert.ok(r.code.includes('\nrecord Order('));
  assert.ok(r.code.includes('    @JsonProperty("order_id")\n    String orderId,'));
  assert.ok(!r.code.includes('public record Address'));
  assert.equal(r.stats.classes, 3);
  assert.equal(r.classes.length, 3);
  assert.ok(r.stats.fields >= 14);
});

test('json-to-java: plain class mode adds a no-arg constructor, getters and setters', () => {
  const r = convertJsonToJava('{"id":1,"name":"Ada","active":true,"rating":4.5}', { style: 'class', rootName: 'User', jackson: false });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.style, 'class');
  assert.ok(r.code.includes('public class User {'));
  assert.ok(r.code.includes('    private Integer id;'));
  assert.ok(r.code.includes('    public User() {'));
  assert.ok(r.code.includes('    public Integer getId() {\n        return id;\n    }'));
  assert.ok(r.code.includes('    public void setId(Integer id) {\n        this.id = id;\n    }'));
  assert.ok(r.code.includes('    public Boolean getActive() {'));
  assert.ok(r.code.includes('    public Double getRating() {'));
  assert.ok(!r.code.includes('@JsonProperty'));
});

test('json-to-java: primitives when wrappers are off, but nullable fields keep their wrapper', () => {
  const r = convertJsonToJava('{"id":1,"active":false,"score":9.5,"note":null,"nick":["a","b"]}', { style: 'class', boxed: false });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes('    private int id;'));
  assert.ok(r.code.includes('    private boolean active;'));
  assert.ok(r.code.includes('    private double score;'));
  assert.ok(r.code.includes('    private Object note;'));
  assert.ok(r.code.includes('    public boolean isActive() {'));
  assert.ok(r.code.includes('    public void setActive(boolean active) {'));
  assert.ok(r.code.includes('    private List<String> nick;'));
  assert.ok(r.warnings.some((w) => w.includes('“note”') && w.includes('Object')));
});

test('json-to-java: Lombok mode uses @Data, @Builder and imports; BigDecimal option', () => {
  const r = convertJsonToJava('{"id":1,"price":19.5}', { style: 'lombok', rootName: 'Item', builder: true, bigDecimal: true });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes('import lombok.Data;'));
  assert.ok(r.code.includes('import lombok.NoArgsConstructor;'));
  assert.ok(r.code.includes('import lombok.AllArgsConstructor;'));
  assert.ok(r.code.includes('import lombok.Builder;'));
  assert.ok(r.code.includes('import java.math.BigDecimal;'));
  assert.ok(r.code.includes('@Data\n@NoArgsConstructor\n@AllArgsConstructor\n@Builder\npublic class Item {'));
  assert.ok(r.code.includes('    private BigDecimal price;'));
  assert.ok(!r.code.includes('getId()'));
});

test('json-to-java: wide numbers become Long, huge numbers become double with a warning', () => {
  const r = convertJsonToJava('{"big":3000000000,"huge":1e30}', {});
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes('Long big,'));
  assert.ok(r.code.includes('Double huge'));
  assert.ok(r.warnings.some((w) => w.includes('larger than Java long')));
});

test('json-to-java: root array of objects uses the root name for the item class and adds a comment', () => {
  const r = convertJsonToJava('[{"id":1,"title":"Hello"},{"id":2,"title":"World","pinned":true}]', { rootName: 'Post' });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.startsWith('// The root JSON value is an array'));
  assert.ok(r.code.includes('public record Post('));
  assert.ok(r.code.includes('    Boolean pinned'));
  assert.ok(r.code.includes('List<Post>'));
});

test('json-to-java: identical nested shapes reuse one class, same name with a different shape gets a suffix', () => {
  const shared = convertJsonToJava(JSON.stringify({
    billing_address: { city: 'A', zip: '100' },
    shipping_address: { city: 'B', zip: '200' },
    meta: { street: 'x' },
  }), { rootName: 'Order' });
  assert.equal(shared.ok, true);
  if (!shared.ok) return;
  assert.deepEqual(shared.classes, ['Order', 'BillingAddress', 'Meta']);
  assert.ok(shared.code.includes('BillingAddress billingAddress'));
  assert.ok(shared.code.includes('BillingAddress shippingAddress'));

  const clash = convertJsonToJava(JSON.stringify({
    order: { items: [{ sku: 'A', qty: 1 }] },
    cart: { items: [{ price: 9.5, gift: true }] },
  }), { rootName: 'Root' });
  assert.equal(clash.ok, true);
  if (!clash.ok) return;
  assert.deepEqual(clash.classes, ['Root', 'Order', 'Cart', 'Item', 'Item2']);
  assert.ok(clash.code.includes('    List<Item> items\n'));
  assert.ok(clash.code.includes('    List<Item2> items\n'));
});

test('json-to-java: invalid JSON, empty input, primitive roots and bad package names return errors', () => {
  const bad = convertJsonToJava('{"a":');
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.match(bad.error, /Invalid JSON/);
  const empty = convertJsonToJava('   ');
  assert.equal(empty.ok, false);
  const prim = convertJsonToJava('"hello"');
  assert.equal(prim.ok, false);
  if (!prim.ok) assert.match(prim.error, /not an object/);
  const pkg = convertJsonToJava('{"a":1}', { packageName: 'com.1bad' });
  assert.equal(pkg.ok, false);
  if (!pkg.ok) assert.match(pkg.error, /package name/);
});

test('json-to-java: toCamelCase handles snake_case, camelCase, keywords and digits', () => {
  assert.equal(toCamelCase('full_name'), 'fullName');
  assert.equal(toCamelCase('order_id'), 'orderId');
  assert.equal(toCamelCase('firstName'), 'firstName');
  assert.equal(toCamelCase('class'), 'class_');
  assert.equal(toCamelCase('2fa'), 'f2fa');
  assert.equal(toCamelCase('e-mail'), 'eMail');
});

test('json-to-java: mixed array types fall back to List<Object> with a warning', () => {
  const r = convertJsonToJava('{"values":[1,"two",true]}', {});
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes('List<Object> values'));
  assert.ok(r.warnings.some((w) => w.includes('values')));
});
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJson, sortKeysDeep, stringifyPretty, stringifyMin, byteLength, formatBytes } from '../src/lib/json-format.ts';

test('parseJson: valid JSON', () => {
  const r = parseJson('{"a":1,"b":[true,null,"x"]}');
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.value, { a: 1, b: [true, null, 'x'] });
});

test('parseJson: invalid JSON reports line and column', () => {
  const r = parseJson('{\n  "a": 1,\n  "b": }\n}');
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.ok(r.message.length > 0);
    assert.equal(r.line, 3);
    assert.ok(r.column >= 7);
  }
});

test('parseJson: empty string fails cleanly without throwing', () => {
  const r = parseJson('   ');
  assert.equal(r.ok, false);
});

test('sortKeysDeep: sorts nested object keys, keeps array order', () => {
  const out = sortKeysDeep({ b: 1, a: { d: 4, c: [3, { z: 1, y: 2 }] } });
  assert.deepEqual(out, { a: { c: [3, { y: 2, z: 1 }], d: 4 }, b: 1 });
  assert.deepEqual(Object.keys(out as object), ['a', 'b']);
});

test('stringifyPretty: indent 2 / 4 / tab and sortKeys', () => {
  const v = { b: 1, a: 2 };
  assert.equal(stringifyPretty(v), '{\n  "b": 1,\n  "a": 2\n}');
  assert.equal(stringifyPretty(v, 4), '{\n    "b": 1,\n    "a": 2\n}');
  assert.equal(stringifyPretty(v, 'tab'), '{\n\t"b": 1,\n\t"a": 2\n}');
  assert.equal(stringifyPretty(v, 2, true), '{\n  "a": 2,\n  "b": 1\n}');
});

test('stringifyMin: compact output', () => {
  assert.equal(stringifyMin({ a: [1, 2], b: 'x' }), '{"a":[1,2],"b":"x"}');
  assert.equal(stringifyMin({ b: 1, a: 2 }, true), '{"a":2,"b":1}');
});

test('byteLength: UTF-8 bytes (Chinese = 3 bytes)', () => {
  assert.equal(byteLength('abc'), 3);
  assert.equal(byteLength('中文'), 6);
});

test('formatBytes', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(1024 * 1024 * 2.5), '2.50 MB');
});
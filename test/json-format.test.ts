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
import { analyzeJson, buildJsonTree, buildErrorSnippet, shortJsonError } from '../src/lib/json-format.ts';

test('shortJsonError strips engine position tail and keeps the useful message', () => {
  assert.equal(shortJsonError('Expected double-quoted property name in JSON at position 9 (line 1 column 10)'), 'Expected double-quoted property name');
  assert.equal(shortJsonError('Unexpected token } in JSON at position 12'), 'Unexpected token }');
  assert.equal(shortJsonError(`Unexpected token '}', ..."1,\n  "b": }\n}" is not valid JSON`), 'Unexpected token }');
  assert.equal(shortJsonError('Unexpected end of JSON input'), 'Unexpected end of JSON input');
});

test('analyzeJson counts keys, containers, depth and scalar values', () => {
  assert.deepEqual(analyzeJson({ a: 1, b: [true, { c: 'x', d: null }] }), {
    keys: 4, objects: 2, arrays: 1, maxDepth: 3, values: 4,
  });
  assert.equal(analyzeJson('hello').maxDepth, 0);
  assert.equal(analyzeJson([]).maxDepth, 1);
});

test('buildJsonTree builds paths, previews and counts', () => {
  const tree = buildJsonTree({ orders: [{ orderId: 'A-1', total: 12.5 }], tags: ['a'] });
  assert.equal(tree.truncated, false);
  assert.equal(tree.root.type, 'object');
  assert.equal(tree.root.count, 2);
  const orders = tree.root.children!.find((c) => c.label === 'orders')!;
  assert.equal(orders.path, '$.orders');
  assert.equal(orders.preview, '1 item');
  assert.equal(orders.children![0].path, '$.orders[0]');
  assert.equal(orders.children![0].children!.find((c) => c.label === 'total')!.path, '$.orders[0].total');
  assert.equal(orders.children![0].children!.find((c) => c.label === 'total')!.value, '12.5');
  const weird = buildJsonTree({ 'first-name': 1 });
  assert.equal(weird.root.children![0].path, '$["first-name"]');
});

test('buildJsonTree truncates huge documents at maxNodes', () => {
  const big = Array.from({ length: 20 }, (_, i) => ({ i }));
  const tree = buildJsonTree(big, 5);
  assert.equal(tree.truncated, true);
  assert.ok(tree.total <= 5);
});

test('buildErrorSnippet finds context lines, expands tabs and marks the bad line', () => {
  const raw = '{\n\t"a": 1,\n\t"b": }\n}';
  const snip = buildErrorSnippet(raw, 3, 8);
  assert.equal(snip.lines.length, 4);
  assert.equal(snip.lines.find((l) => l.bad)!.no, 3);
  assert.equal(snip.lines.find((l) => l.bad)!.text, '  "b": }');
  assert.equal(snip.displayColumn, 9);
});

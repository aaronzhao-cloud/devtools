import test from 'node:test';
import assert from 'node:assert/strict';
import { repairJson } from '../src/lib/json-repair.ts';

test('json-repair: fixes trailing commas, single quotes and unquoted keys', () => {
  const r = repairJson("{'name': 'Ada', age: 36, tags: ['a', 'b',],}");
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.value, { name: 'Ada', age: 36, tags: ['a', 'b'] });
  const kinds = r.fixes.map((f) => f.kind);
  assert.ok(kinds.includes('quotes'));
  assert.ok(kinds.includes('keys'));
  assert.ok(kinds.includes('commas'));
  assert.ok(r.output.includes('\n  "name": "Ada"'));
});

test('json-repair: strips comments and converts Python literals', () => {
  const r = repairJson(`{
    // database settings
    "host": "db.internal", /* inline */
    "enabled": True,
    "retries": None,
    "debug": False
  }`);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.value, { host: 'db.internal', enabled: true, retries: null, debug: false });
  assert.ok(r.fixes.some((f) => f.kind === 'comments' && f.count === 2));
  assert.ok(r.fixes.some((f) => f.kind === 'literals' && f.count === 3));
});

test('json-repair: normalises smart quotes and raw newlines inside strings', () => {
  const r = repairJson('{\u201cname\u201d: \u201cAda\u201d, "note": "line1\nline2\tend"}');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.value, { name: 'Ada', note: 'line1\nline2\tend' });
  assert.ok(r.fixes.some((f) => f.kind === 'strings'));
});

test('json-repair: closes truncated objects, arrays, strings and dangling keys', () => {
  const a = repairJson('{"a":1,"b":[1,2,{"c":"hel');
  assert.equal(a.ok, true);
  if (a.ok) assert.deepEqual(a.value, { a: 1, b: [1, 2, { c: 'hel' }] });

  const b = repairJson('{"a":1,"b":');
  assert.equal(b.ok, true);
  if (b.ok) assert.deepEqual(b.value, { a: 1, b: null });

  const c = repairJson('{"a":1,"b"');
  assert.equal(c.ok, true);
  if (c.ok) assert.deepEqual(c.value, { a: 1, b: null });

  const d = repairJson('{"users":[{"id":1},{"id":2');
  assert.equal(d.ok, true);
  if (d.ok) assert.deepEqual(d.value, { users: [{ id: 1 }, { id: 2 }] });
});

test('json-repair: inserts missing commas between properties and array items', () => {
  const a = repairJson('{"a":1 "b":2 "c":"x" "d":{"e":true}}');
  assert.equal(a.ok, true);
  if (a.ok) assert.deepEqual(a.value, { a: 1, b: 2, c: 'x', d: { e: true } });

  const b = repairJson('[1 2 3]');
  assert.equal(b.ok, true);
  if (b.ok) assert.deepEqual(b.value, [1, 2, 3]);
});

test('json-repair: wraps concatenated JSON values (NDJSON) into an array', () => {
  const r = repairJson('{"id":1,"ok":true}\n{"id":2,"ok":false}');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.value, [{ id: 1, ok: true }, { id: 2, ok: false }]);
  assert.ok(r.fixes.some((f) => f.kind === 'wrapper'));
});

test('json-repair: tolerates trailing junk and outer parentheses', () => {
  const a = repairJson('{"a":1} — copied from a log');
  assert.equal(a.ok, true);
  if (a.ok) assert.deepEqual(a.value, { a: 1 });

  const b = repairJson('({"a":1});');
  assert.equal(b.ok, true);
  if (b.ok) assert.deepEqual(b.value, { a: 1 });
});

test('json-repair: valid JSON passes through unchanged without fixes', () => {
  const src = '{"a": 1, "b": [true, null]}';
  const r = repairJson(src);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.fixes.length, 0);
  assert.equal(r.changed, false);
});

test('json-repair: replaces NaN / Infinity with null and warns', () => {
  const r = repairJson('{"nan": NaN, "inf": Infinity}');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.value, { nan: null, inf: null });
  assert.equal(r.warnings.length, 2);
});

test('json-repair: reports unfixable input and empty input', () => {
  const empty = repairJson('   ');
  assert.equal(empty.ok, false);
  const broken = repairJson('<html><body>not json at all</body></html>');
  assert.equal(broken.ok, false);
  if (!broken.ok) assert.ok(broken.error.length > 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  diffJson,
  countByKind,
  previewValue,
  diffToText,
  diffToPatch,
  detectArrayKey,
  formatJsonValue,
  tokenizeJsonLine,
  inlineDiff,
  type DiffEntry,
} from '../src/lib/json-diff.ts';

test('diffJson: identical documents produce no entries', () => {
  assert.deepEqual(diffJson({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2] }), []);
  assert.equal(diffToText([]), 'No differences. The two JSON documents are identical.');
});

test('diffJson: added / removed / changed with JSONPath and JSON Pointer', () => {
  const a = { user: { name: 'Ada' }, old: true, list: [1, 2, 3] };
  const b = { user: { name: 'Grace', age: 30 }, list: [1, 9] };
  const d = diffJson(a, b);
  const byPath = Object.fromEntries(d.map((e) => [e.path, e]));

  assert.equal(byPath['$.user.name'].kind, 'changed');
  assert.equal(byPath['$.user.name'].before, 'Ada');
  assert.equal(byPath['$.user.name'].after, 'Grace');
  assert.equal(byPath['$.user.name'].pointer, '/user/name');

  assert.equal(byPath['$.user.age'].kind, 'added');
  assert.equal(byPath['$.user.age'].pointer, '/user/age');

  assert.equal(byPath['$.old'].kind, 'removed');
  assert.equal(byPath['$.old'].pointer, '/old');

  assert.equal(byPath['$.list[1]'].kind, 'changed');
  assert.equal(byPath['$.list[2]'].kind, 'removed');
  assert.deepEqual(countByKind(d), { added: 1, removed: 2, changed: 2 });
});

test('diffJson: special keys produce quoted path and escaped pointer', () => {
  const d = diffJson({ 'a/b~c': 1, 'first-name': 'x' }, { 'a/b~c': 2, 'first-name': 'y' });
  const e = d.find((x) => x.pointer === '/a~1b~0c')!;
  assert.ok(e);
  assert.equal(e.path, '$["a/b~c"]');
  assert.equal(e.kind, 'changed');
  const e2 = d.find((x) => x.pointer === '/first-name')!;
  assert.equal(e2.path, '$["first-name"]');
});

test('diffJson: arrays of different length - adds then removes in patch-safe order', () => {
  const d = diffJson({ arr: [1, 2] }, { arr: [1, 2, 3, 4] });
  assert.deepEqual(
    d.map((e) => [e.pointer, e.kind]),
    [
      ['/arr/2', 'added'],
      ['/arr/3', 'added'],
    ]
  );
  const d2 = diffJson({ arr: [1, 2, 3, 4] }, { arr: [1] });
  assert.deepEqual(
    d2.map((e) => [e.pointer, e.kind]),
    [
      ['/arr/3', 'removed'],
      ['/arr/2', 'removed'],
      ['/arr/1', 'removed'],
    ]
  );
});

test('diffToPatch + naive apply reproduces target document', () => {
  const apply = (doc: any, ops: ReturnType<typeof diffToPatch>) => {
    const root = structuredClone(doc);
    for (const op of ops) {
      const parts = op.path.split('/').slice(1).map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'));
      if (parts.length === 0) return op.value;
      let parent = root;
      for (let i = 0; i < parts.length - 1; i++) parent = parent[Array.isArray(parent) ? Number(parts[i]) : parts[i]];
      const key = parts[parts.length - 1];
      if (op.op === 'remove') {
        if (Array.isArray(parent)) parent.splice(Number(key), 1);
        else delete parent[key];
      } else {
        parent[Array.isArray(parent) ? Number(key) : key] = op.value;
      }
    }
    return root;
  };
  const from = { a: 1, b: { c: 'x' }, list: [1, 2, 3], gone: 1 };
  const to = { a: 2, b: { c: 'x', d: true }, list: [1], added: [1, 2] };
  const patch = diffToPatch(diffJson(from, to));
  assert.deepEqual(apply(from, patch), to);
});

test('previewValue truncates long values', () => {
  assert.equal(previewValue('abcdefghij', 6), '"abcd…');
  assert.equal(previewValue(undefined), 'undefined');
  assert.equal(previewValue({ a: 1 }), '{"a":1}');
});

test('diffToText formats added / removed / changed lines', () => {
  const entries: DiffEntry[] = [
    { path: '$.a', pointer: '/a', kind: 'added', after: 1 },
    { path: '$.b', pointer: '/b', kind: 'removed', before: 2 },
    { path: '$.c', pointer: '/c', kind: 'changed', before: 3, after: 4 },
  ];
  const lines = diffToText(entries).split('\n');
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^\+ added\s+\$\.a = 1$/);
  assert.match(lines[1], /^- removed \$\.b = 2$/);
  assert.match(lines[2], /^~ changed \$\.c: 3 → 4$/);
});
test('diffJson: ignoreKeys skips noisy keys at every depth', () => {
  const a = { id: 1, updatedAt: '10:00', nested: { updatedAt: '10:00', value: 1 }, rows: [{ id: 'a', updatedAt: 1 }] };
  const b = { id: 1, updatedAt: '11:00', nested: { updatedAt: '11:00', value: 2 }, rows: [{ id: 'a', updatedAt: 2 }, { id: 'b', updatedAt: 3 }] };
  const d = diffJson(a, b, { ignoreKeys: ['updatedAt'] });
  assert.deepEqual(
    d.map((e) => [e.path, e.kind]),
    [
      ['$.nested.value', 'changed'],
      ['$.rows[1]', 'added'],
    ]
  );
  assert.equal(d.some((e) => e.path.includes('updatedAt')), false);
});

test('diffJson: arrays can be matched by an identity key instead of index', () => {
  const a = {
    orders: [
      { orderId: 'A-1', total: 12.5 },
      { orderId: 'A-2', total: 7 },
    ],
  };
  const b = {
    orders: [
      { orderId: 'A-2', total: 9.5 },
      { orderId: 'A-1', total: 12.5 },
      { orderId: 'A-3', total: 4 },
    ],
  };
  // Index comparison would report every shifted item as changed.
  assert.ok(diffJson(a, b).length > 1);
  // Identity matching sees only the real value change and the new item;
  // the reorder alone is not a difference.
  const d = diffJson(a, b, { arrayKey: 'orderId' });
  assert.deepEqual(
    d.map((e) => [e.path, e.kind]),
    [
      ['$.orders[0].total', 'changed'],
      ['$.orders[2]', 'added'],
    ]
  );
  const removed = diffJson({ items: [{ id: 1, v: 'x' }, { id: 2, v: 'y' }] }, { items: [{ id: 2, v: 'y' }] }, { arrayKey: 'id' });
  assert.deepEqual(
    removed.map((e) => [e.path, e.kind]),
    [['$.items[0]', 'removed']]
  );
});

test('detectArrayKey + autoArrayKey picks id / orderId and ignores reorders', () => {
  const a = { rows: [{ orderId: 'A', qty: 1 }, { orderId: 'B', qty: 2 }] };
  const b = { rows: [{ orderId: 'B', qty: 2 }, { orderId: 'A', qty: 1 }] };
  assert.equal(detectArrayKey([{ orderId: 'A' }], [{ orderId: 'A' }]), 'orderId');
  assert.equal(detectArrayKey([{ qty: 1 }], [{ qty: 1 }]), null);
  assert.deepEqual(diffJson(a, b, { autoArrayKey: true }), []);
  const inserted = diffJson(a, { rows: [{ orderId: 'A', qty: 1 }, { orderId: 'C', qty: 3 }, { orderId: 'B', qty: 2 }] }, { autoArrayKey: true });
  assert.deepEqual(
    inserted.map((e) => [e.path, e.kind]),
    [['$.rows[1]', 'added']]
  );
});

test('formatJsonValue + sortKeysDeep sorts keys recursively without reordering arrays', () => {
  const out = formatJsonValue({ b: 1, a: { d: 2, c: [{ z: 1, y: 2 }] } }, 2, true);
  assert.equal(out, '{\n  "a": {\n    "c": [\n      {\n        "y": 2,\n        "z": 1\n      }\n    ],\n    "d": 2\n  },\n  "b": 1\n}');
});

test('tokenizeJsonLine highlights keys, values and punctuation', () => {
  const tokens = tokenizeJsonLine('  "plan": "pro",');
  assert.deepEqual(tokens, [
    { type: 'plain', text: '  ' },
    { type: 'key', text: '"plan"' },
    { type: 'punct', text: ':' },
    { type: 'plain', text: ' ' },
    { type: 'string', text: '"pro"' },
    { type: 'punct', text: ',' },
  ]);
  const nums = tokenizeJsonLine('  "total": 12.5, "ok": true, "none": null');
  assert.ok(nums.some((t) => t.type === 'number' && t.text === '12.5'));
  assert.ok(nums.some((t) => t.type === 'boolean' && t.text === 'true'));
  assert.ok(nums.some((t) => t.type === 'null' && t.text === 'null'));
});

test('inlineDiff highlights only the changed part of a line', () => {
  assert.deepEqual(inlineDiff('  "plan": "free",', '  "plan": "pro",'), [
    { type: 'same', text: '  "plan": "' },
    { type: 'del', text: 'free' },
    { type: 'add', text: 'pro' },
    { type: 'same', text: '",' },
  ]);
  assert.deepEqual(inlineDiff('same', 'same'), [{ type: 'same', text: 'same' }]);
});

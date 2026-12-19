import test from 'node:test';
import assert from 'node:assert/strict';
import { diffJson, countByKind, previewValue, diffToText, diffToPatch, type DiffEntry } from '../src/lib/json-diff.ts';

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
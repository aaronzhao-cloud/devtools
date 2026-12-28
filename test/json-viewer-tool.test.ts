import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildViewerTree,
  viewerStats,
  tokenizeJsonLines,
  resolveJsonPath,
  findTableCandidates,
  formatTableCell,
  tableToCsv,
  nodeCopyValue,
  nodeCopyJson,
  describeNode,
  joinViewerPath,
  formatViewerScalar,
  nodeTypeOf,
} from '../src/lib/json-viewer-tool.ts';

const sample = {
  store: 'CodeTiny Books',
  'first-name': 'Ada',
  orders: [
    { id: 'A-1', total: 12.5, tags: ['priority', 'gift'], note: null },
    { id: 'A-2', total: 42, tags: [], vip: true },
  ],
  meta: { page: 1, ok: false },
};

test('buildViewerTree builds depth-first nodes with paths, types and children', () => {
  const t = buildViewerTree(sample);
  assert.equal(t.truncated, false);
  assert.equal(t.nodes[0].path, '$');
  assert.equal(t.nodes[0].type, 'object');
  assert.equal(t.nodes[0].childCount, 4);
  assert.equal(t.nodes[0].children.length, 4);
  const orders = t.nodes.find((n) => n.path === '$.orders')!;
  assert.equal(orders.type, 'array');
  assert.equal(orders.childCount, 2);
  const first = t.nodes.find((n) => n.path === '$.orders[0].tags')!;
  assert.equal(first.type, 'array');
  assert.deepEqual(first.children.map((id) => t.nodes[id].path), ['$.orders[0].tags[0]', '$.orders[0].tags[1]']);
  const weird = t.nodes.find((n) => n.path === '$["first-name"]')!;
  assert.equal(weird.label, 'first-name');
  const nullNode = t.nodes.find((n) => n.path === '$.orders[0].note')!;
  assert.equal(nullNode.type, 'null');
  assert.equal(nullNode.preview, 'null');
  const str = t.nodes.find((n) => n.path === '$.store')!;
  assert.equal(str.value, 'CodeTiny Books');
  assert.equal(str.preview, '"CodeTiny Books"');
  assert.equal(str.searchText, 'CodeTiny Books');
});

test('buildViewerTree sortKeys sorts object keys lazily but keeps sample unchanged', () => {
  const unsorted = buildViewerTree(sample);
  const sorted = buildViewerTree(sample, { sortKeys: true });
  assert.deepEqual(unsorted.nodes[0].children.map((id) => unsorted.nodes[id].label), ['store', 'first-name', 'orders', 'meta']);
  assert.deepEqual(sorted.nodes[0].children.map((id) => sorted.nodes[id].label), ['first-name', 'meta', 'orders', 'store']);
  // array order is preserved
  const sOrders = sorted.nodes.find((n) => n.path === '$.orders')!;
  assert.equal(sorted.nodes[sOrders.children[0]].path, '$.orders[0]');
  assert.deepEqual(Object.keys(sample), ['store', 'first-name', 'orders', 'meta']);
});

test('buildViewerTree truncates at maxNodes', () => {
  const big = Array.from({ length: 50 }, (_, i) => ({ i, extra: { deep: true } }));
  const t = buildViewerTree(big, { maxNodes: 12 });
  assert.equal(t.truncated, true);
  assert.equal(t.nodes.length, 12);
  assert.equal(t.built, 12);
  // the last parent lists only children that were actually added
  for (const n of t.nodes) {
    for (const id of n.children) assert.ok(id < t.nodes.length);
  }
});

test('viewerStats includes type breakdown and nodes count', () => {
  const s = viewerStats(sample);
  assert.equal(s.objects, 4);
  assert.equal(s.arrays, 3);
  assert.equal(s.maxDepth, 4);
  assert.equal(s.values, 12);
  assert.equal(s.nodes, s.objects + s.arrays + s.values);
  assert.equal(s.strings, 6);
  assert.equal(s.numbers, 3);
  assert.equal(s.booleans, 2);
  assert.equal(s.nulls, 1);
  assert.equal(s.keys, 14);
  assert.equal(viewerStats('plain').nodes, 1);
});

test('tokenizeJsonLines colours keys, strings, numbers, literals and punctuation', () => {
  const lines = tokenizeJsonLines('{\n  "name": "Ada \\"A\\"",\n  "age": 36,\n  "ok": true,\n  "off": false,\n  "x": null,\n  "list": [1, -2.5, 3e4]\n}');
  assert.equal(lines.length, 8);
  assert.deepEqual(lines[1].filter((t) => t.t !== 'plain'), [
    { t: 'key', s: '"name"' },
    { t: 'punct', s: ':' },
    { t: 'string', s: '"Ada \\"A\\""' },
    { t: 'punct', s: ',' },
  ]);
  const line2 = lines[2].filter((t) => t.t !== 'plain');
  assert.deepEqual(line2, [
    { t: 'key', s: '"age"' }, { t: 'punct', s: ':' }, { t: 'number', s: '36' }, { t: 'punct', s: ',' },
  ]);
  const line3 = lines[3].filter((t) => t.t !== 'plain').map((t) => `${t.t}:${t.s}`);
  assert.deepEqual(line3, ['key:"ok"', 'punct::', 'boolean:true', 'punct:,']);
  const line4 = lines[4].filter((t) => t.t !== 'plain').map((t) => t.s);
  assert.deepEqual(line4, ['"off"', ':', 'false', ',']);
  const line5 = lines[5].filter((t) => t.t !== 'plain').map((t) => `${t.t}:${t.s}`);
  assert.deepEqual(line5, ['key:"x"', 'punct::', 'null:null', 'punct:,']);
  const line6 = lines[6].filter((t) => t.t !== 'plain').map((t) => `${t.t}:${t.s}`);
  assert.deepEqual(line6, ['key:"list"', 'punct::', 'punct:[', 'number:1', 'punct:,', 'number:-2.5', 'punct:,', 'number:3e4', 'punct:]']);
  // plain whitespace kept exactly
  assert.equal(lines[1][0].s, '  ');
  // round-trip: joining tokens restores the input
  assert.equal(lines.map((ln) => ln.map((t) => t.s).join('')).join('\n'), '{\n  "name": "Ada \\"A\\"",\n  "age": 36,\n  "ok": true,\n  "off": false,\n  "x": null,\n  "list": [1, -2.5, 3e4]\n}');
});

test('tokenizeJsonLines handles unicode keys and nested lookahead colons', () => {
  const lines = tokenizeJsonLines('{"中文": "值", "a": {"b": [true]}}');
  const flat = lines.flat().filter((t) => t.t !== 'plain');
  assert.equal(flat[0].t, 'punct');
  assert.equal(flat[1].t, 'key');
  assert.equal(flat[1].s, '"中文"');
  assert.equal(flat[3].t, 'string');
  assert.equal(flat[3].s, '"值"');
  assert.ok(flat.some((t) => t.t === 'key' && t.s === '"b"'));
  assert.equal(lines.length, 1);
});

test('resolveJsonPath resolves dot paths, indexes, quoted keys and missing input', () => {
  const ok1 = resolveJsonPath(sample, '$.orders[1].total');
  assert.equal(ok1.ok, true);
  if (ok1.ok) { assert.equal(ok1.value, 42); assert.equal(ok1.path, '$.orders[1].total'); }
  const ok2 = resolveJsonPath(sample, 'orders[0].tags[1]');
  assert.equal(ok2.ok, true);
  if (ok2.ok) { assert.equal(ok2.value, 'gift'); assert.equal(ok2.path, '$.orders[0].tags[1]'); }
  const ok3 = resolveJsonPath(sample, '$["first-name"]');
  assert.equal(ok3.ok, true);
  if (ok3.ok) { assert.equal(ok3.value, 'Ada'); assert.equal(ok3.path, '$["first-name"]'); }
  const ok4 = resolveJsonPath(sample, "$['first-name']");
  assert.equal(ok4.ok, true);
  if (ok4.ok) assert.equal(ok4.value, 'Ada');
  const ok5 = resolveJsonPath(sample, '$');
  assert.equal(ok5.ok, true);
  if (ok5.ok) assert.equal(ok5.value, sample);
});

test('resolveJsonPath reports clear errors', () => {
  const a = resolveJsonPath(sample, '$.nope');
  assert.equal(a.ok, false);
  if (!a.ok) assert.match(a.error, /Key "nope" not found in \$/);
  const b = resolveJsonPath(sample, '$.orders[9]');
  assert.equal(b.ok, false);
  if (!b.ok) assert.match(b.error, /out of range/);
  const c = resolveJsonPath(sample, '$.orders.id');
  assert.equal(c.ok, false);
  if (!c.ok) assert.match(c.error, /Cannot read key "id" on array/);
  const d = resolveJsonPath(sample, '$.store.x');
  assert.equal(d.ok, false);
  if (!d.ok) assert.match(d.error, /Cannot read key "x" on string/);
  const e = resolveJsonPath(sample, '$.orders[x]');
  assert.equal(e.ok, false);
  if (!e.ok) assert.match(e.error, /non-negative integer/);
  const f = resolveJsonPath(sample, '$.orders[');
  assert.equal(f.ok, false);
  if (!f.ok) assert.match(f.error, /Missing closing/);
  const g = resolveJsonPath(sample, '   ');
  assert.equal(g.ok, false);
  if (!g.ok) assert.match(g.error, /Enter a path/);
});

test('findTableCandidates finds arrays of objects, unions columns and caps rows', () => {
  const rootArr = [{ a: 1 }, { a: 2, b: 3 }];
  const cands = findTableCandidates(rootArr);
  assert.equal(cands.length, 1);
  assert.equal(cands[0].path, '$');
  assert.deepEqual(cands[0].columns, ['a', 'b']);
  assert.equal(cands[0].rowCount, 2);
  assert.equal(cands[0].truncatedRows, false);

  const nested = findTableCandidates(sample);
  assert.equal(nested.length, 1);
  assert.equal(nested[0].path, '$.orders');
  assert.deepEqual(nested[0].columns, ['id', 'total', 'tags', 'note', 'vip']);
  assert.equal(nested[0].rowCount, 2);

  // arrays of scalars, empty arrays and mixed arrays are ignored
  assert.deepEqual(findTableCandidates({ a: [1, 2], b: [], c: [{ x: 1 }, 2] }), []);

  // caps rows/cols/candidates
  const many = Array.from({ length: 10 }, (_, i) => ({ i, x: i, y: i }));
  const capped = findTableCandidates(many, { maxRows: 3, maxCols: 2, maxCandidates: 1 });
  assert.equal(capped.length, 1);
  assert.equal(capped[0].rows.length, 3);
  assert.equal(capped[0].rowCount, 10);
  assert.equal(capped[0].truncatedRows, true);
  assert.deepEqual(capped[0].columns, ['i', 'x']);
});

test('findTableCandidates prefers root table, then shallow paths', () => {
  const data = { z: { rows: [{ a: 1 }] }, rows: [{ a: 1 }, { a: 2 }] };
  const cands = findTableCandidates(data);
  assert.deepEqual(cands.map((c) => c.path), ['$.rows', '$.z.rows']);
  const root = [{ a: 1 }, ...[]];
  assert.equal(findTableCandidates({ nested: root })[0].path, '$.nested');
  assert.equal(findTableCandidates(root)[0].path, '$');
});

test('formatTableCell and tableToCsv handle quoting, nulls and nested values', () => {
  assert.equal(formatTableCell(null), 'null');
  assert.equal(formatTableCell(undefined), 'null');
  assert.equal(formatTableCell('Ada'), 'Ada');
  assert.equal(formatTableCell(12.5), '12.5');
  assert.equal(formatTableCell(false), 'false');
  assert.equal(formatTableCell({ a: 1 }), '{"a":1}');

  const csv = tableToCsv(['name', 'note', 'tags'], [
    { name: 'Ada, "Countess"', note: 'line1\nline2', tags: ['a', 'b'] },
    { name: 'Alan', note: null, tags: [] },
  ]);
  const rows = csv.split('\r\n');
  assert.equal(rows.length, 3);
  assert.equal(rows[0], 'name,note,tags');
  assert.equal(rows[1], '"Ada, ""Countess""","line1\nline2","[""a"",""b""]"');
  assert.equal(rows[2], 'Alan,null,[]');
});

test('nodeCopyValue, nodeCopyJson and describeNode', () => {
  assert.equal(nodeCopyValue('abc'), 'abc');
  assert.equal(nodeCopyValue(12), '12');
  assert.equal(nodeCopyValue(false), 'false');
  assert.equal(nodeCopyValue(null), 'null');
  assert.equal(nodeCopyValue({ a: 1 }), '{\n  "a": 1\n}');
  assert.equal(nodeCopyJson(undefined), 'null');
  assert.equal(nodeCopyJson([1, 2]), '[\n  1,\n  2\n]');
  assert.equal(describeNode([1, 2]), 'array · 2 items');
  assert.equal(describeNode({ a: 1 }), 'object · 1 key');
  assert.equal(describeNode('hi\nthere'), 'string · 8 chars · 2 lines');
  assert.equal(describeNode(3), 'number · integer');
  assert.equal(describeNode(3.5), 'number · decimal');
  assert.equal(describeNode(null), 'null');
});

test('small helpers: types, path join and scalar previews', () => {
  assert.equal(nodeTypeOf(undefined), 'boolean');
  assert.equal(nodeTypeOf(NaN), 'number');
  assert.equal(joinViewerPath('$', 'a'), '$.a');
  assert.equal(joinViewerPath('$', 'a-b'), '$["a-b"]');
  assert.equal(joinViewerPath('$', 3), '$[3]');
  assert.equal(formatViewerScalar('x'.repeat(200), 20).endsWith('…"'), true);
  assert.equal(formatViewerScalar('x'.repeat(200), 20).length, 20);
});

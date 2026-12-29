import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addChildAtPath,
  buildEditorRows,
  collectExpandablePaths,
  decodeJsonPath,
  deleteAtPath,
  duplicateAtPath,
  editorSize,
  editorStats,
  formatEditorJson,
  formatJsonPath,
  getAtPath,
  nodeType,
  parseEditorJson,
  parseTypedValue,
  renameKeyAtPath,
  setAtPath,
} from '../src/lib/json-editor.ts';
import { toolBySlug } from '../src/data/tools.ts';

test('formatJsonPath and decodeJsonPath round-trip simple, quoted and array paths', () => {
  assert.equal(formatJsonPath([]), '$');
  assert.equal(formatJsonPath(['config', 'theme']), '$.config.theme');
  assert.equal(formatJsonPath(['todos', 0, 'title']), '$.todos[0].title');
  assert.equal(formatJsonPath(['a b', 'x-y', '__proto__']), '$["a b"]["x-y"].__proto__');
  const path = ['todos', 1, 'title'];
  assert.deepEqual(decodeJsonPath(JSON.stringify(path)), path);
  assert.equal(decodeJsonPath('not json'), null);
  assert.equal(decodeJsonPath('{"a":1}'), null);
  assert.equal(decodeJsonPath('[1, true]'), null);
});

test('nodeType and editorStats report structure, keys, arrays and depth', () => {
  assert.equal(nodeType(null), 'null');
  assert.equal(nodeType([]), 'array');
  assert.equal(nodeType({}), 'object');
  assert.equal(nodeType('x'), 'string');
  assert.equal(nodeType(2), 'number');
  assert.equal(nodeType(false), 'boolean');
  const stats = editorStats({ a: 1, b: [true, null], c: { d: 'x' } });
  assert.equal(stats.objects, 2);
  assert.equal(stats.arrays, 1);
  assert.equal(stats.keys, 4);
  assert.equal(stats.maxDepth, 2);
  assert.equal(stats.nodes, 2 + 1 + stats.values);
  assert.equal(editorSize(0), '0 B');
  assert.match(editorSize(2048), /KB/i);
});

test('parseEditorJson separates empty, valid and invalid JSON with line, column and snippet', () => {
  const empty = parseEditorJson('   \n ');
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.match(empty.message, /Empty document/);
  const ok = parseEditorJson('{"a": 1}');
  assert.equal(ok.ok, true);
  if (ok.ok) assert.deepEqual(ok.value, { a: 1 });
  const bad = parseEditorJson('{\n  "a": 1,\n  "b": \n}');
  assert.equal(bad.ok, false);
  if (!bad.ok) {
    assert.ok(bad.line && bad.line >= 3, `line ${bad.line}`);
    assert.ok(bad.column && bad.column >= 1);
    assert.match(bad.snippet || '', /\^/);
  }
  const bad2 = parseEditorJson('{"a": 1,}');
  assert.equal(bad2.ok, false);
  if (!bad2.ok) {
    assert.equal(bad2.line, 1);
    assert.match(bad2.message, /property name|trailing comma|Unexpected/i);
    assert.match(bad2.snippet || '', /1 \| \{"a": 1,\}/);
  }
});

test('getAtPath and setAtPath traverse objects and arrays and return fresh copies', () => {
  const root = { a: { b: [1, { c: 'x' }] }, n: 2 };
  const got = getAtPath(root, ['a', 'b', 1, 'c']);
  assert.equal(got.ok, true);
  if (got.ok) assert.equal(got.value, 'x');
  const missing = getAtPath(root, ['a', 'b', 5]);
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.match(missing.message, /\$\.a\.b\[5\]/);
  assert.equal(getAtPath(root, ['nope']).ok, false);

  const next = setAtPath(root, ['a', 'b', 1, 'c'], 'y');
  assert.equal(next.ok, true);
  if (next.ok) {
    assert.equal((next.value as typeof root).a.b[1].c, 'y');
    assert.equal((root.a.b[1] as { c: string }).c, 'x', 'original object must not be mutated');
  }
  assert.equal(setAtPath(root, ['a', 'missing'], 1).ok, false);
  assert.equal(setAtPath(root, ['a', 'b', 9], 1).ok, false);
  const rootReplace = setAtPath(root, [], [1, 2, 3]);
  assert.equal(rootReplace.ok, true);
  if (rootReplace.ok) assert.deepEqual(rootReplace.value, [1, 2, 3]);
});

test('addChildAtPath appends to arrays and adds unique keys to objects', () => {
  const root = { list: [1, 2], config: { theme: 'dark' }, name: 'x' };
  const arr = addChildAtPath(root, ['list'], 'ignored', { a: 1 });
  assert.equal(arr.ok, true);
  if (arr.ok) {
    assert.deepEqual((arr.value as typeof root).list, [1, 2, { a: 1 }]);
    assert.deepEqual(arr.path, ['list', 2]);
    assert.equal(root.list.length, 2, 'original untouched');
  }
  const obj = addChildAtPath(root, ['config'], 'autosave', true);
  assert.equal(obj.ok, true);
  if (obj.ok) {
    assert.equal((obj.value as typeof root).config.autosave, true);
    assert.deepEqual(obj.path, ['config', 'autosave']);
    assert.equal('autosave' in root.config, false);
  }
  assert.equal(addChildAtPath(root, ['config'], '', 1).ok, false);
  assert.equal(addChildAtPath(root, ['config'], 'theme', 'light').ok, false);
  assert.equal(addChildAtPath(root, ['name'], 'sub', 1).ok, false);
  assert.equal(addChildAtPath(root, ['missing'], 'x', 1).ok, false);
});

test('renameKeyAtPath keeps original key order and rejects invalid renames', () => {
  const root = { first: 1, second: { old: true, keep: 2 }, third: 3 };
  const nested = renameKeyAtPath(root, ['second', 'old'], 'renamed');
  assert.equal(nested.ok, true);
  if (nested.ok) {
    assert.deepEqual(Object.keys((nested.value as typeof root).second), ['renamed', 'keep']);
    assert.deepEqual(nested.newPath, ['second', 'renamed']);
    assert.equal((nested.value as typeof root).second.renamed, true);
    assert.equal('renamed' in root.second, false);
  }
  const top = renameKeyAtPath(root, ['first'], 'primary');
  assert.equal(top.ok, true);
  if (top.ok) {
    assert.deepEqual(Object.keys(top.value as typeof root), ['primary', 'second', 'third']);
    assert.deepEqual(top.newPath, ['primary']);
  }
  assert.equal(renameKeyAtPath(root, [], 'x').ok, false);
  assert.equal(renameKeyAtPath(root, ['second', 'old'], 'keep').ok, false);
  assert.equal(renameKeyAtPath(root, ['second', 'old'], '   ').ok, false);
  assert.equal(renameKeyAtPath({ list: [1] }, ['list', 0], 'x').ok, false);
  const same = renameKeyAtPath(root, ['first'], 'first');
  assert.equal(same.ok, true);
  if (same.ok) assert.equal((same.value as Record<string, unknown>).first, 1);
});

test('deleteAtPath removes object keys and array items but never the root', () => {
  const root = { a: 1, b: [10, 20, 30], c: { d: 4 } };
  const delKey = deleteAtPath(root, ['a']);
  assert.equal(delKey.ok, true);
  if (delKey.ok) {
    assert.equal('a' in (delKey.value as typeof root), false);
    assert.equal(root.a, 1);
  }
  const delItem = deleteAtPath(root, ['b', 1]);
  assert.equal(delItem.ok, true);
  if (delItem.ok) assert.deepEqual((delItem.value as typeof root).b, [10, 30]);
  const delNested = deleteAtPath(root, ['c', 'd']);
  assert.equal(delNested.ok, true);
  if (delNested.ok) assert.deepEqual((delNested.value as typeof root).c, {});
  const rootDel = deleteAtPath(root, []);
  assert.equal(rootDel.ok, false);
  if (!rootDel.ok) assert.match(rootDel.message, /root value cannot be deleted/i);
  assert.equal(deleteAtPath(root, ['c', 'missing']).ok, false);
  assert.equal(deleteAtPath(root, ['b', 7]).ok, false);
});

test('duplicateAtPath copies object keys and inserts array items right after the original', () => {
  const root = { preset: { a: 1 }, preset_copy: { a: 2 }, list: [{ id: 1 }, { id: 2 }] };
  const obj = duplicateAtPath(root, ['preset']);
  assert.equal(obj.ok, true);
  if (obj.ok) {
    assert.deepEqual(obj.newPath, ['preset_copy_2']);
    assert.deepEqual((obj.value as typeof root).preset_copy_2, { a: 1 });
    assert.equal(root.preset.a, 1);
  }
  const arr = duplicateAtPath(root, ['list', 0]);
  assert.equal(arr.ok, true);
  if (arr.ok) {
    assert.deepEqual(arr.newPath, ['list', 1]);
    assert.deepEqual((arr.value as typeof root).list, [{ id: 1 }, { id: 1 }, { id: 2 }]);
    assert.equal(root.list.length, 2);
  }
  const first = duplicateAtPath({ preset: { a: 1 } }, ['preset']);
  assert.equal(first.ok, true);
  if (first.ok) assert.deepEqual(first.newPath, ['preset_copy']);
  assert.equal(duplicateAtPath(root, []).ok, false);
  assert.equal(duplicateAtPath(root, ['nope']).ok, false);
});

test('parseTypedValue handles scalars, containers and validation errors', () => {
  assert.deepEqual(parseTypedValue('hello', 'string'), { ok: true, value: 'hello' });
  assert.deepEqual(parseTypedValue('42', 'number'), { ok: true, value: 42 });
  assert.deepEqual(parseTypedValue(' -3.5 ', 'number'), { ok: true, value: -3.5 });
  assert.equal(parseTypedValue('abc', 'number').ok, false);
  assert.equal(parseTypedValue('', 'number').ok, false);
  assert.deepEqual(parseTypedValue('TRUE', 'boolean'), { ok: true, value: true });
  assert.deepEqual(parseTypedValue('false', 'boolean'), { ok: true, value: false });
  assert.equal(parseTypedValue('yes', 'boolean').ok, false);
  assert.deepEqual(parseTypedValue('anything', 'null'), { ok: true, value: null });
  assert.deepEqual(parseTypedValue('{"a":1}', 'object'), { ok: true, value: { a: 1 } });
  assert.deepEqual(parseTypedValue('', 'object'), { ok: true, value: {} });
  assert.deepEqual(parseTypedValue('', 'array'), { ok: true, value: [] });
  assert.deepEqual(parseTypedValue('[1,2]', 'array'), { ok: true, value: [1, 2] });
  assert.equal(parseTypedValue('[1]', 'object').ok, false);
  assert.equal(parseTypedValue('{"a":1}', 'array').ok, false);
  assert.equal(parseTypedValue('{bad}', 'object').ok, false);
  assert.deepEqual(parseTypedValue('42', 'auto'), { ok: true, value: 42 });
  assert.deepEqual(parseTypedValue('true', 'auto'), { ok: true, value: true });
  assert.deepEqual(parseTypedValue('null', 'auto'), { ok: true, value: null });
  assert.deepEqual(parseTypedValue('plain', 'auto'), { ok: true, value: 'plain' });
  assert.deepEqual(parseTypedValue('{"a":1}', 'auto'), { ok: true, value: { a: 1 } });
  assert.deepEqual(parseTypedValue('hello', 'auto'), { ok: true, value: 'hello' });
});

test('formatEditorJson formats, minifies, sorts keys and supports tab indent', () => {
  const raw = '{"b":1,"a":{"z":true,"y":[1,2]}}';
  const pretty = formatEditorJson(raw);
  assert.equal(pretty.ok, true);
  if (pretty.ok) {
    assert.match(pretty.output, /\n  "b": 1,/);
    assert.deepEqual(pretty.value, { b: 1, a: { z: true, y: [1, 2] } });
  }
  const min = formatEditorJson(raw, { minify: true });
  assert.equal(min.ok, true);
  if (min.ok) assert.equal(min.output, '{"b":1,"a":{"z":true,"y":[1,2]}}');
  const sorted = formatEditorJson(raw, { indent: 2, sortKeys: true });
  assert.equal(sorted.ok, true);
  if (sorted.ok) {
    assert.ok(sorted.output.indexOf('"a"') < sorted.output.indexOf('"b"'));
    assert.ok(sorted.output.indexOf('"y"') < sorted.output.indexOf('"z"'));
  }
  const tab = formatEditorJson('{"a":[1]}', { indent: 'tab' });
  assert.equal(tab.ok, true);
  if (tab.ok) assert.match(tab.output, /\n\t"a": \[/);
  const bad = formatEditorJson('{oops}', { sortKeys: true });
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.ok(bad.line);
});

test('collectExpandablePaths expands branches up to the requested depth', () => {
  const doc = { a: { b: { c: 1 } }, list: [{ x: 1 }], scalar: 'no' };
  const depth1 = collectExpandablePaths(doc, 1);
  assert.deepEqual([...depth1].sort(), ['$', '$.a', '$.list'].sort());
  const depth2 = collectExpandablePaths(doc, 2);
  assert.ok(depth2.has('$'));
  assert.ok(depth2.has('$.a'));
  assert.ok(depth2.has('$.a.b'));
  assert.ok(depth2.has('$.list'));
  assert.ok(depth2.has('$.list[0]'));
  assert.equal(depth2.has('$.scalar'), false);
  const all = collectExpandablePaths(doc, 100);
  assert.ok(all.has('$.a.b'));
  assert.ok(all.has('$.list[0]'));
});

test('buildEditorRows returns depth-first rows, respects collapse and filter, and caps nodes', () => {
  const doc = { name: 'Ada', config: { theme: 'dark', nested: { flag: true } }, list: [1, 'two'] };
  const collapsed = buildEditorRows(doc, { expanded: new Set(), filter: '' });
  assert.equal(collapsed.rows.length, 1);
  assert.equal(collapsed.rows[0].pathKey, '$');
  assert.equal(collapsed.rows[0].keyLabel, '$');
  assert.equal(collapsed.rows[0].type, 'object');
  assert.equal(collapsed.rows[0].isBranch, true);
  assert.equal(collapsed.rows[0].expanded, false);

  const open = buildEditorRows(doc, { expanded: collectExpandablePaths(doc, 1), filter: '' });
  assert.ok(open.rows.some((r) => r.pathKey === '$.config' && r.expanded && r.isBranch));
  assert.ok(open.rows.some((r) => r.pathKey === '$["name"]' || r.pathKey === '$.name'));
  assert.equal(open.rows.find((r) => r.keyLabel === 'name')?.type, 'string');
  assert.equal(open.rows.find((r) => r.keyLabel === 'name')?.preview, '"Ada"');
  assert.equal(open.rows.find((r) => r.pathKey === '$.list').preview, '[2 items]');
  assert.equal(open.rows.find((r) => r.pathKey === '$.list[1]')?.keyLabel, '[1]');
  const nestedRow = open.rows.find((r) => r.pathKey === '$.config.nested');
  assert.ok(nestedRow, 'nested branch row is visible under its expanded parent');
  assert.equal(nestedRow!.expanded, false, 'depth 1 keeps nested branch collapsed');
  assert.ok(!open.rows.some((r) => r.pathKey === '$.config.nested.flag'), 'children of the collapsed nested branch stay hidden');

  const found = buildEditorRows(doc, { expanded: new Set(), filter: 'true' });
  assert.equal(found.matches, 1);
  assert.ok(found.rows.some((r) => r.pathKey === '$.config.nested.flag' && r.matched));
  assert.ok(found.rows.some((r) => r.pathKey === '$.config'), 'ancestor is visible when a descendant matches');
  assert.ok(found.rows.find((r) => r.pathKey === '$')?.expanded, 'ancestors are force-expanded for filter matches');
  assert.ok(!found.rows.some((r) => r.pathKey === '$.name'), 'non-matching sibling is hidden');

  const none = buildEditorRows(doc, { expanded: new Set(), filter: 'zzz-no-match' });
  assert.equal(none.matches, 0);
  assert.equal(none.rows.length, 0);

  const capped = buildEditorRows({ items: Array.from({ length: 20 }, (_, i) => ({ i })) }, {
    expanded: new Set(['$']),
    maxNodes: 5,
  });
  assert.equal(capped.truncated, true);
  assert.ok(capped.total <= 5);
  assert.ok(capped.rows.length <= 5);
});

test('registry json-editor copy, FAQ, troubleshoot and computed examples stay consistent', () => {
  const tool = toolBySlug('json-editor');
  assert.ok(tool);
  assert.ok(tool!.title.length >= 55 && tool!.title.length <= 60, `title length ${tool!.title.length}`);
  assert.ok(tool!.description.length >= 140 && tool!.description.length <= 160, `description length ${tool!.description.length}`);
  assert.ok(tool!.intro.length > 120);
  assert.ok(tool!.faq.length >= 5);
  assert.ok((tool!.troubleshoot?.length || 0) >= 3);
  assert.ok((tool!.examples?.length || 0) >= 2);
  assert.equal(tool!.updated, '2026-12-30');
  const faqText = tool!.faq.map((f) => `${f.q} ${f.a}`).join(' ');
  assert.match(faqText, /editable tree/i);
  assert.doesNotMatch(faqText, /read-only/i);
  assert.match(tool!.troubleshoot!.map((t) => t.symptom).join(' '), /4,000 nodes/);
  assert.match(tool!.troubleshoot!.map((t) => t.fix).join(' '), /Large JSON Formatter/);

  const [ex1, ex2, ex3] = tool!.examples!;
  const r1 = formatEditorJson(ex1.input, { indent: 2, sortKeys: true });
  assert.equal(r1.ok, true);
  if (r1.ok) assert.equal(r1.output, ex1.output, 'example 1 must match real Format + Sort keys output');

  const r2 = addChildAtPath(parseEditorJson(ex2.input).ok ? (parseEditorJson(ex2.input) as { ok: true; value: unknown }).value : null, ['config'], 'autosave', true);
  assert.equal(r2.ok, true);
  if (r2.ok) assert.equal(JSON.stringify(r2.value, null, 2), ex2.output, 'example 2 must match real Add child output');

  const parsed3 = parseEditorJson(ex3.input);
  assert.equal(parsed3.ok, true);
  if (parsed3.ok) {
    const d = duplicateAtPath(parsed3.value, ['presets', 0]);
    assert.equal(d.ok, true);
    if (d.ok) {
      const rn = renameKeyAtPath(d.value, d.newPath.concat('name'), 'label');
      assert.equal(rn.ok, true);
      if (rn.ok) assert.equal(JSON.stringify(rn.value, null, 2), ex3.output, 'example 3 must match real Duplicate + Rename output');
    }
  }
});
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lineDiff, diffStats, unifiedDiff, splitLines } from '../src/lib/diff.ts';
import { detectDelimiter, parseCsv, csvToJson, jsonToCsv } from '../src/lib/diff.ts';

test('splitLines normalises CRLF and trailing newline', () => {
  assert.deepEqual(splitLines('a\r\nb\r\n'), ['a', 'b']);
  assert.deepEqual(splitLines('a\nb'), ['a', 'b']);
  assert.deepEqual(splitLines(''), []);
  assert.deepEqual(splitLines('one'), ['one']);
});

test('lineDiff: identical text → all same, no changes', () => {
  const ops = lineDiff('a\nb\nc', 'a\nb\nc');
  assert.deepEqual(ops, [
    { type: 'same', text: 'a' },
    { type: 'same', text: 'b' },
    { type: 'same', text: 'c' },
  ]);
  const s = diffStats(ops);
  assert.deepEqual(s, { additions: 0, deletions: 0, unchanged: 3, changed: false });
});

test('lineDiff: insertion in the middle', () => {
  const ops = lineDiff('a\nb\nc', 'a\nx\nb\nc');
  assert.deepEqual(ops, [
    { type: 'same', text: 'a' },
    { type: 'add', text: 'x' },
    { type: 'same', text: 'b' },
    { type: 'same', text: 'c' },
  ]);
  assert.deepEqual(diffStats(ops), { additions: 1, deletions: 0, unchanged: 3, changed: true });
});

test('lineDiff: deletion and modification', () => {
  const ops = lineDiff('a\nb\nc', 'a\nc');
  assert.deepEqual(ops, [
    { type: 'same', text: 'a' },
    { type: 'del', text: 'b' },
    { type: 'same', text: 'c' },
  ]);
  const mod = lineDiff('a\nb', 'a\nB');
  assert.deepEqual(mod, [
    { type: 'same', text: 'a' },
    { type: 'del', text: 'b' },
    { type: 'add', text: 'B' },
  ]);
});

test('lineDiff: empty inputs and trailing newline ignored', () => {
  assert.deepEqual(lineDiff('', ''), []);
  assert.deepEqual(lineDiff('', 'a'), [{ type: 'add', text: 'a' }]);
  assert.deepEqual(lineDiff('a', ''), [{ type: 'del', text: 'a' }]);
  assert.deepEqual(lineDiff('a\nb\n', 'a\nb'), [
    { type: 'same', text: 'a' },
    { type: 'same', text: 'b' },
  ]);
});

test('lineDiff: huge differing blocks fall back without hanging', () => {
  const a = Array.from({ length: 1500 }, (_, i) => 'old ' + i).join('\n');
  const b = Array.from({ length: 1500 }, (_, i) => 'new ' + i).join('\n');
  const ops = lineDiff(a, b);
  assert.equal(ops.length, 3000);
  assert.deepEqual(diffStats(ops), { additions: 1500, deletions: 1500, unchanged: 0, changed: true });
});

test('unifiedDiff outputs hunks with context and markers', () => {
  const before = 'l1\nl2\nl3\nl4\nl5';
  const after = 'l1\nl2\nCHANGED\nl4\nl5';
  const u = unifiedDiff(before, after, 1);
  assert.ok(u.startsWith('@@ -2,3 +2,3 @@'));
  assert.ok(u.includes('-l3'));
  assert.ok(u.includes('+CHANGED'));
  assert.ok(u.includes(' l2'));
  assert.equal(unifiedDiff('same', 'same'), '');
});

test('detectDelimiter picks tab, semicolon, pipe or comma', () => {
  assert.equal(detectDelimiter('a,b,c\n1,2,3'), ',');
  assert.equal(detectDelimiter('a\tb\tc\n1\t2\t3'), '\t');
  assert.equal(detectDelimiter('a;b;c\n1;2;3'), ';');
  assert.equal(detectDelimiter('a|b|c'), '|');
  assert.equal(detectDelimiter('\uFEFFname,age'), ',');
});

test('parseCsv handles quotes, escaped quotes, commas and newlines inside fields', () => {
  const csv = 'name,note\n"Doe, John","He said ""hi"""\nAnn,"line1\nline2"';
  const r = parseCsv(csv);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.headers, ['name', 'note']);
  assert.deepEqual(r.rows, [
    ['Doe, John', 'He said "hi"'],
    ['Ann', 'line1\nline2'],
  ]);
});

test('parseCsv dedupes empty/duplicate headers, pads short rows, skips blank lines', () => {
  const csv = 'id,,id\n1,2,3\n4,5\n\n6,7,8';
  const r = parseCsv(csv);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.headers, ['id', 'column2', 'id_2']);
  assert.deepEqual(r.rows, [
    ['1', '2', '3'],
    ['4', '5', ''],
    ['6', '7', '8'],
  ]);
});

test('parseCsv errors on empty input and unclosed quote', () => {
  assert.equal(parseCsv('').ok, false);
  assert.equal(parseCsv('   ').ok, false);
  const bad = parseCsv('a,b\n"oops,1');
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.match(bad.message, /Unclosed quote/);
});

test('csvToJson strings by default, typed when inferTypes is on', () => {
  const csv = 'name,age,active,score,blank,zip\nAnn,30,true,1.5,,01234';
  const plain = csvToJson(csv);
  assert.ok(plain.ok);
  if (plain.ok) assert.deepEqual(plain.value, [{ name: 'Ann', age: '30', active: 'true', score: '1.5', blank: '', zip: '01234' }]);
  const typed = csvToJson(csv, { inferTypes: true });
  assert.ok(typed.ok);
  if (typed.ok) assert.deepEqual(typed.value, [{ name: 'Ann', age: 30, active: true, score: 1.5, blank: null, zip: '01234' }]);
});

test('jsonToCsv: array of objects, union of keys, quoting and nested values', () => {
  const r = jsonToCsv([
    { id: 1, name: 'Ann, Jr.', tags: ['a', 'b'] },
    { id: 2, note: 'said "hi"\nnext' },
  ]);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.columns, 4);
  assert.equal(r.rows, 2);
  assert.equal(
    r.value,
    'id,name,tags,note\n1,"Ann, Jr.","[""a"",""b""]",\n2,,,"said ""hi""\nnext"',
  );
});

test('jsonToCsv: accepts JSON string, single object, primitive arrays; errors cleanly', () => {
  const single = jsonToCsv('{"a":1,"b":true}');
  assert.ok(single.ok && single.value === 'a,b\n1,true');
  const prim = jsonToCsv([1, 'two, three', null]);
  assert.ok(prim.ok && prim.value === 'value\n1\n"two, three"\n');
  assert.equal(jsonToCsv('{bad json').ok, false);
  assert.equal(jsonToCsv([]).ok, false);
  assert.equal(jsonToCsv([{}, {}]).ok, false);
  assert.equal(jsonToCsv(null).ok, false);
});

test('csv → json → csv round trip survives commas, quotes and newlines', () => {
  const original = 'name,note\n"Doe, John","He said ""hi"""\nAnn,"a\nb"';
  const j = csvToJson(original);
  assert.ok(j.ok);
  if (!j.ok) return;
  const back = jsonToCsv(j.value);
  assert.ok(back.ok);
  if (!back.ok) return;
  const reparsed = parseCsv(back.value);
  assert.ok(reparsed.ok);
  if (!reparsed.ok) return;
  assert.deepEqual(reparsed.rows, [
    ['Doe, John', 'He said "hi"'],
    ['Ann', 'a\nb'],
  ]);
});
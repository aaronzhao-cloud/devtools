import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, csvToJson } from '../src/lib/diff.ts';
import { jsonToTable, tableToCsv } from '../src/lib/json-table.ts';
import { lineSnippet, jsonArrayToNdjson, csvToJsonText, jsonToCsvText, csvJsonDownloadMeta } from '../src/lib/table-tools.ts';
import { toolBySlug } from '../src/data/tools.ts';

test('parseCsv: headerRow=false names columns and keeps every row', () => {
  const r = parseCsv('Ada,31\nLiam,29', ',', { headerRow: false });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.headers, ['column1', 'column2']);
  assert.deepEqual(r.rows, [['Ada', '31'], ['Liam', '29']]);
});

test('parseCsv: trim option trims cells but defaults to preserving spacing', () => {
  const raw = 'name,age\n Ada , 31 ';
  const plain = parseCsv(raw);
  assert.ok(plain.ok);
  if (plain.ok) assert.deepEqual(plain.rows, [[' Ada ', ' 31 ']]);
  const trimmed = parseCsv(raw, ',', { trim: true });
  assert.ok(trimmed.ok);
  if (trimmed.ok) assert.deepEqual(trimmed.rows, [['Ada', '31']]);
});

test('parseCsv: unclosed quote reports a 1-based line/column', () => {
  const r = parseCsv('a,b\n"oops,1');
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.match(r.message, /Unclosed quote/);
    assert.equal(r.line, 2);
    assert.equal(r.column, 1);
  }
});

test('csvToJson supports headerRow=false and trim options', () => {
  const r = csvToJson('Ada, 31\nLiam, 29', { headerRow: false, trim: true, inferTypes: true });
  assert.ok(r.ok);
  if (r.ok) {
    assert.deepEqual(r.value, [
      { column1: 'Ada', column2: 31 },
      { column1: 'Liam', column2: 29 },
    ]);
  }
});

test('jsonToTable: arrayMode join and json preserve arrays differently', () => {
  const rows = [{ id: 1, items: [{ sku: 'K1' }, { sku: 'K2' }], tags: ['a', 'b'] }];
  const joined = jsonToTable(rows, { arrayMode: 'join' });
  assert.equal(joined.rows[0].tags, 'a, b');
  assert.equal(joined.rows[0].items, '{"sku":"K1"}, {"sku":"K2"}');
  const json = jsonToTable(rows, { arrayMode: 'json' });
  assert.equal(json.rows[0].tags, '["a","b"]');
  assert.equal(json.rows[0].items, '[{"sku":"K1"},{"sku":"K2"}]');
});

test('jsonToTable: maxDepth and maxCols options are honoured', () => {
  const deep = jsonToTable([{ a: { b: { c: { d: 1 } } } }], { maxDepth: 2 });
  assert.equal(deep.rows[0]['a.b'], '{"c":{"d":1}}');
  const wide = jsonToTable([{ a: 1, b: 2, c: 3, d: 4 }], { maxCols: 2 });
  assert.deepEqual(wide.columns, ['a', 'b']);
});

test('tableToCsv: custom delimiter, LF endings, no BOM, no header', () => {
  const csv = tableToCsv(['a', 'b'], [{ a: '1', b: 'x;y' }], {
    delimiter: ';',
    lineEnding: '\n',
    bom: false,
    header: false,
  });
  assert.equal(csv, '1;"x;y"\n');
});

test('lineSnippet marks the right line with a caret', () => {
  const s = lineSnippet('{\n  "a": 1,\n}', 2, 3);
  assert.match(s, /> 2 \|   "a": 1,/);
  assert.match(s, /\^/);
});

test('jsonArrayToNdjson writes one compact object per line', () => {
  assert.equal(jsonArrayToNdjson([{ a: 1 }, { b: 2 }]), '{"a":1}\n{"b":2}');
});

test('csvToJsonText: typed array, NDJSON and auto delimiter', () => {
  const arr = csvToJsonText('name;age\nAnn;30\n', { inferTypes: true, trim: true, output: 'array' });
  assert.ok(arr.ok);
  if (arr.ok) {
    assert.equal(arr.delimiter, ';');
    assert.equal(arr.rows, 1);
    assert.equal(arr.columns, 2);
    assert.equal(arr.text, '[\n  {\n    "name": "Ann",\n    "age": 30\n  }\n]');
  }
  const nd = csvToJsonText('id,name\n1,Ada\n2,Liam', { output: 'ndjson', inferTypes: true });
  assert.ok(nd.ok);
  if (nd.ok) assert.equal(nd.text, '{"id":1,"name":"Ada"}\n{"id":2,"name":"Liam"}');
});

test('csvToJsonText: errors include line, column and caret snippet', () => {
  const bad = csvToJsonText('a,b\n"oops,1');
  assert.equal(bad.ok, false);
  if (!bad.ok) {
    assert.equal(bad.line, 2);
    assert.equal(bad.column, 1);
    assert.match(bad.snippet || '', /\^/);
  }
  const empty = csvToJsonText('   ');
  assert.equal(empty.ok, false);
});

test('jsonToCsvText: flatten, join and keep-json modes plus row limits', () => {
  const src = '[{"id":1,"tags":["a","b"],"items":[{"sku":"K1"}]},{"id":2}]';
  const flat = jsonToCsvText(src, { flatten: true, arrayMode: 'index', bom: false, lineEnding: '\n' });
  assert.ok(flat.ok);
  if (flat.ok) {
    assert.equal(flat.csv, 'id,tags,items.0.sku\n1,"a, b",K1\n2,,\n');
    assert.equal(flat.columns, 3);
    assert.equal(flat.rows, 2);
  }
  const joined = jsonToCsvText(src, { flatten: true, arrayMode: 'join', bom: false, lineEnding: '\n' });
  assert.ok(joined.ok);
  if (joined.ok) assert.equal(joined.csv, 'id,tags,items\n1,"a, b","{""sku"":""K1""}"\n2,,\n');

  const kept = jsonToCsvText(src, { flatten: false, bom: false, lineEnding: '\n' });
  assert.ok(kept.ok);
  if (kept.ok) assert.match(kept.csv, /"\[""a"",""b""\]"/);

  const limited = jsonToCsvText(src, { maxRows: 1, bom: false, lineEnding: '\n' });
  assert.ok(limited.ok);
  if (limited.ok) {
    assert.equal(limited.rows, 1);
    assert.equal(limited.rowCount, 2);
    assert.equal(limited.truncated, true);
  }
});

test('jsonToCsvText: invalid JSON and empty values return clean errors', () => {
  const bad = jsonToCsvText('{\n  "a": 1,\n}');
  assert.equal(bad.ok, false);
  if (!bad.ok) {
    assert.ok(bad.line && bad.line >= 2);
    assert.match(bad.snippet || '', /\^/);
  }
  assert.equal(jsonToCsvText(null).ok, false);
  assert.equal(jsonToCsvText([]).ok, false);
});

test('csvJsonDownloadMeta picks extensions by direction and output', () => {
  assert.deepEqual(csvJsonDownloadMeta('csv2json'), { fileName: 'data.json', mime: 'application/json' });
  assert.deepEqual(csvJsonDownloadMeta('csv2json', 'ndjson'), { fileName: 'data.ndjson', mime: 'application/x-ndjson' });
  assert.deepEqual(csvJsonDownloadMeta('json2csv'), { fileName: 'data.csv', mime: 'text/csv' });
});

test('registry json-to-excel and csv-to-json entries have valid copy and real examples', () => {
  for (const slug of ['json-to-excel', 'csv-to-json']) {
    const tool = toolBySlug(slug);
    assert.ok(tool, `${slug} entry exists`);
    assert.ok(tool!.title.length >= 55 && tool!.title.length <= 60, `${slug} title length ${tool!.title.length}`);
    assert.ok(
      tool!.description.length >= 140 && tool!.description.length <= 160,
      `${slug} description length ${tool!.description.length}`
    );
    assert.ok(tool!.faq.length >= 5, `${slug} has at least 5 FAQ`);
    assert.ok((tool!.troubleshoot?.length || 0) >= 3, `${slug} has troubleshooting`);
    assert.equal(tool!.examples?.length, 2, `${slug} has 2 examples`);
    assert.equal(tool!.updated, '2026-12-30');
  }

  const excelEntry = toolBySlug('json-to-excel')!;
  for (const ex of excelEntry.examples!) {
    const res = jsonToCsvText(ex.input, { flatten: true, arrayMode: 'index', bom: false, lineEnding: '\n' });
    assert.equal(res.ok, true);
    if (res.ok) assert.equal(res.csv, ex.output, `json-to-excel example "${ex.title}" must match real output`);
  }

  const csvEntry = toolBySlug('csv-to-json')!;
  for (const ex of csvEntry.examples!) {
    const isJson = /^\s*[[{]/.test(ex.input);
    if (isJson) {
      const res = jsonToCsvText(ex.input, { flatten: true, arrayMode: 'index', bom: false, lineEnding: '\n' });
      assert.equal(res.ok, true);
      if (res.ok) assert.equal(res.csv, ex.output, `csv-to-json example "${ex.title}" must match real output`);
    } else {
      const res = csvToJsonText(ex.input, { inferTypes: true, trim: true, headerRow: true, output: 'array', indent: 2 });
      assert.equal(res.ok, true);
      if (res.ok) assert.equal(res.text, ex.output, `csv-to-json example "${ex.title}" must match real output`);
    }
  }
});
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as XLSX from 'xlsx';
import { convertExcelToJson, workbookSheetNames, MAX_EXCEL_BYTES } from '../src/lib/excel-json.ts';

function makeBook(sheets: Record<string, unknown[][]>): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name);
  }
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}

test('excel→json: header row, types preserved, blanks omitted by default', () => {
  const book = makeBook({ Users: [
    ['id', 'name', 'active', 'score', 'note'],
    [1, 'Alice', true, 9.5, 'vip'],
    [2, 'Bob', false, 7, null],
    [null, null, null, null, null],
  ] });
  const r = convertExcelToJson(book);
  assert.equal(r.ok, true);
  assert.equal(r.sheet, 'Users');
  assert.deepEqual(r.columns, ['id', 'name', 'active', 'score', 'note']);
  assert.equal(r.rowCount, 2);
  const rows = JSON.parse(r.json);
  assert.deepEqual(rows[0], { id: 1, name: 'Alice', active: true, score: 9.5, note: 'vip' });
  assert.deepEqual(rows[1], { id: 2, name: 'Bob', active: false, score: 7 });
});

test('excel→json: emptyAsNull keeps blank cells as null', () => {
  const book = makeBook({ S: [['a', 'b'], [1, null], [null, 'x']] });
  const r = convertExcelToJson(book, { emptyAsNull: true });
  const rows = JSON.parse(r.json);
  assert.deepEqual(rows, [{ a: 1, b: null }, { a: null, b: 'x' }]);
});

test('excel→json: Chinese headers, duplicate and blank header names, multi-sheet selection', () => {
  const book = makeBook({
    First: [['名称', '价格', '价格', ''], ['苹果', 3.5, 4.5, 'x']],
    Second: [['city', 'pop'], ['深圳', 17000000]],
  });
  assert.deepEqual(workbookSheetNames(book), ['First', 'Second']);
  const a = convertExcelToJson(book);
  assert.deepEqual(a.columns, ['名称', '价格', '价格_2', 'column_4']);
  assert.deepEqual(JSON.parse(a.json), [{ 名称: '苹果', 价格: 3.5, 价格_2: 4.5, column_4: 'x' }]);
  const b = convertExcelToJson(book, { sheet: 'Second' });
  assert.equal(b.sheet, 'Second');
  assert.deepEqual(JSON.parse(b.json), [{ city: '深圳', pop: 17000000 }]);
  const c = convertExcelToJson(book, { sheet: 'Nope' });
  assert.equal(c.sheet, 'First');
});

test('excel→json: headerRow false returns arrays; compact JSON when pretty=false', () => {
  const book = makeBook({ S: [['a', 'b'], [1, 2], [3, null]] });
  const r = convertExcelToJson(book, { headerRow: false, pretty: false });
  assert.equal(r.ok, true);
  assert.equal(r.json, '[["a","b"],[1,2],[3,null]]');
  assert.deepEqual(r.columns, ['column_1', 'column_2']);
});

test('excel→json: dates become ISO strings', () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([['name', 'joined'], ['A', 45672], ['B', 45672 + (9 * 60 + 30) / 1440]]);
  ws['B2'].z = 'yyyy-mm-dd';
  ws['B3'].z = 'yyyy-mm-dd hh:mm';
  XLSX.utils.book_append_sheet(wb, ws, 'D');
  const book = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
  const r = convertExcelToJson(book);
  assert.equal(r.ok, true);
  const rows = JSON.parse(r.json);
  assert.equal(rows[0].joined, '2025-01-15');
  assert.equal(rows[1].joined, '2025-01-15T09:30:00');
});

test('excel→json: csv input works too', () => {
  const csv = new TextEncoder().encode('name,score\nAlice,9\nBob,7\n');
  const r = convertExcelToJson(csv);
  assert.equal(r.ok, true);
  assert.deepEqual(JSON.parse(r.json), [{ name: 'Alice', score: 9 }, { name: 'Bob', score: 7 }]);
});

test('excel→json: errors for empty input, bad bytes, empty sheet, oversized file', () => {
  assert.match(convertExcelToJson(new Uint8Array()).error!, /empty/);
  const corruptZip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4]);
  assert.equal(convertExcelToJson(corruptZip).ok, false);
  const blank = new Uint8Array(XLSX.write((() => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([]), 'Empty'); return wb; })(), { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
  assert.match(convertExcelToJson(blank).error!, /no data rows|no non-empty/);
  const huge = { length: MAX_EXCEL_BYTES + 1 } as unknown as Uint8Array;
  assert.match(convertExcelToJson(huge).error!, /over the 20 MB/);
});

test('excel→json: real xlsx saved to /tmp round-trips', () => {
  const book = makeBook({ Data: [['k', 'v'], ['x', 1]] });
  const tmp = '/tmp/ct-excel-test.xlsx';
  // write through XLSX and read back with fs (simulates a real uploaded file)
  const wb = XLSX.read(book, { type: 'array' });
  XLSX.writeFile(wb, tmp);
  const raw = readFileSync(tmp);
  const r = convertExcelToJson(new Uint8Array(raw));
  assert.equal(r.ok, true);
  assert.deepEqual(JSON.parse(r.json), [{ k: 'x', v: 1 }]);
});

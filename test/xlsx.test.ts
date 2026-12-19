import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { buildXlsx } from '../src/lib/xlsx.ts';

const dec = new TextDecoder();

/** Parse a stored (uncompressed) ZIP produced by xlsx.ts and return name → text. */
function readStoredZip(bytes: Uint8Array): Map<string, { data: Uint8Array; crc: number }> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Map<string, { data: Uint8Array; crc: number }>();
  let pos = 0;
  while (pos + 4 <= bytes.length && view.getUint32(pos, true) === 0x04034b50) {
    const method = view.getUint16(pos + 8, true);
    assert.equal(method, 0, 'ZIP entries must be stored (no compression)');
    const crc = view.getUint32(pos + 14, true);
    const size = view.getUint32(pos + 18, true);
    const nameLen = view.getUint16(pos + 26, true);
    const extraLen = view.getUint16(pos + 28, true);
    const name = dec.decode(bytes.subarray(pos + 30, pos + 30 + nameLen));
    const dataStart = pos + 30 + nameLen + extraLen;
    out.set(name, { data: bytes.subarray(dataStart, dataStart + size), crc });
    pos = dataStart + size;
  }
  // EOCD must sit right after the central directory
  assert.ok(pos + 22 <= bytes.length, 'missing end-of-central-directory record');
  assert.equal(view.getUint32(bytes.length - 22, true), 0x06054b50, 'EOCD signature not at end');
  const entries = view.getUint16(bytes.length - 22 + 10, true);
  assert.equal(entries, out.size, 'EOCD entry count mismatch');
  return out;
}

test('buildXlsx: produces a valid stored ZIP with the 5 required OOXML parts', () => {
  const bytes = buildXlsx(['id', 'name'], [{ id: '1', name: 'Ada' }, { id: '2', name: '张三' }], 'Orders');
  assert.ok(bytes instanceof Uint8Array);
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  const zip = readStoredZip(bytes);
  assert.deepEqual([...zip.keys()].sort(), [
    '[Content_Types].xml',
    '_rels/.rels',
    'xl/_rels/workbook.xml.rels',
    'xl/workbook.xml',
    'xl/worksheets/sheet1.xml',
  ]);
  for (const [name, entry] of zip) {
    assert.equal(zlib.crc32(entry.data) >>> 0, entry.crc, `CRC mismatch for ${name}`);
  }
});

test('buildXlsx: sheet XML has header + data rows with correct cell refs and inline strings', () => {
  const bytes = buildXlsx(['id', 'name'], [{ id: '1', name: 'Ada' }, { id: '2', name: '张三' }], 'Orders');
  const sheet = dec.decode(readStoredZip(bytes).get('xl/worksheets/sheet1.xml')!.data);
  assert.match(sheet, /<row r="1"><c r="A1" t="inlineStr"><is><t xml:space="preserve">id<\/t><\/is><\/c><c r="B1" t="inlineStr"><is><t xml:space="preserve">name<\/t><\/is><\/c><\/row>/);
  assert.match(sheet, /<row r="2"><c r="A2"[^>]*><is><t xml:space="preserve">1<\/t><\/is><\/c><c r="B2"[^>]*><is><t xml:space="preserve">Ada<\/t><\/is><\/c><\/row>/);
  assert.match(sheet, /<row r="3"><c r="A3"[^>]*><is><t xml:space="preserve">2<\/t><\/is><\/c><c r="B3"[^>]*><is><t xml:space="preserve">张三<\/t><\/is><\/c><\/row>/);
});

test('buildXlsx: XML special chars are escaped and control chars stripped', () => {
  const bytes = buildXlsx(['a'], [{ a: 'x & y <z> "q"\u0007' }]);
  const sheet = dec.decode(readStoredZip(bytes).get('xl/worksheets/sheet1.xml')!.data);
  assert.match(sheet, /x &amp; y &lt;z&gt; &quot;q&quot;/);
  assert.ok(!sheet.includes('\u0007'));
});

test('buildXlsx: column names roll over past Z (AA, AB) and missing cells become empty', () => {
  const cols = Array.from({ length: 30 }, (_, i) => `c${i}`);
  const row: Record<string, string> = {};
  row.c0 = 'first';
  row.c25 = 'z-col';
  row.c26 = 'aa-col';
  const bytes = buildXlsx(cols, [row]);
  const sheet = dec.decode(readStoredZip(bytes).get('xl/worksheets/sheet1.xml')!.data);
  assert.match(sheet, /<c r="A2"[^>]*><is><t xml:space="preserve">first<\/t>/);
  assert.match(sheet, /<c r="Z2"[^>]*><is><t xml:space="preserve">z-col<\/t>/);
  assert.match(sheet, /<c r="AA2"[^>]*><is><t xml:space="preserve">aa-col<\/t>/);
  assert.match(sheet, /<c r="AB2"[^>]*><is><t xml:space="preserve"><\/t>/);
  assert.match(sheet, /<c r="AD2"[^>]*><is><t xml:space="preserve"><\/t>/);
});

test('buildXlsx: sheet name is sanitized (forbidden chars removed, 31-char limit)', () => {
  const wb = dec.decode(readStoredZip(buildXlsx(['a'], [], 'bad/na\\me:*?[]' + 'x'.repeat(40))).get('xl/workbook.xml')!.data);
  const m = /<sheet name="([^"]+)"/.exec(wb)!;
  assert.ok(m);
  assert.ok(!/[\\/?*[\]:]/.test(m[1]));
  assert.ok(m[1].length <= 31);
  assert.ok(m[1].startsWith('badname'));
});

test('buildXlsx: workbook references the worksheet and rels are consistent', () => {
  const zip = readStoredZip(buildXlsx(['a'], [{ a: '1' }]));
  const wb = dec.decode(zip.get('xl/workbook.xml')!.data);
  const rels = dec.decode(zip.get('xl/_rels/workbook.xml.rels')!.data);
  assert.match(wb, /r:id="rId1"/);
  assert.match(rels, /Id="rId1"[^>]*Target="worksheets\/sheet1.xml"/);
  const types = dec.decode(zip.get('[Content_Types].xml')!.data);
  assert.match(types, /PartName="\/xl\/worksheets\/sheet1.xml"/);
});
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NAMESPACES,
  VERSION_INFO,
  bytesToHex,
  createV7Generator,
  exportUuids,
  formatUuid,
  generateUuids,
  generateV1,
  generateV3,
  generateV4,
  generateV5,
  generateV6,
  inspectUuid,
  md5,
  normalizeUuid,
  parseUuidInput,
  sha1,
  uuidVariants,
  EXAMPLE_UUID,
} from '../src/lib/uuid-tool.ts';

const DNS = NAMESPACES.DNS.uuid;
const te = new TextEncoder();

test('md5 matches RFC 1321 test vectors', () => {
  assert.equal(bytesToHex(md5(te.encode(''))), 'd41d8cd98f00b204e9800998ecf8427e');
  assert.equal(bytesToHex(md5(te.encode('abc'))), '900150983cd24fb0d6963f7d28e17f72');
  assert.equal(bytesToHex(md5(te.encode('The quick brown fox jumps over the lazy dog'))), '9e107d9d372bb6826bd81d3542a419d6');
  assert.equal(bytesToHex(md5(te.encode('a'.repeat(100)))), '36a92cc94a9e0fa21f625f8bfb007adf');
});

test('sha1 matches FIPS 180-4 test vectors', () => {
  assert.equal(bytesToHex(sha1(te.encode(''))), 'da39a3ee5e6b4b0d3255bfef95601890afd80709');
  assert.equal(bytesToHex(sha1(te.encode('abc'))), 'a9993e364706816aba3e25717850c26c9cd0d89d');
  assert.equal(bytesToHex(sha1(te.encode('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'))), '84983e441c3bd26ebaae4aa1f95129e5e54670f1');
  assert.equal(bytesToHex(sha1(te.encode('a'.repeat(100)))), '7f9000257a4918d7072655ea468540cdcbd42e0c');
});

test('v3 and v5 match the RFC 4122 appendix vectors for www.widgets.com', () => {
  assert.equal(generateV3(DNS, 'www.widgets.com'), '3d813cbb-47fb-32ba-91df-831e1593ac29');
  assert.equal(generateV5(DNS, 'www.widgets.com'), '21f7f8de-8051-5b89-8680-0195ef798b6a');
});

test('v3/v5 are deterministic, UTF-8 aware and change with namespace or name', () => {
  const a = generateV3(NAMESPACES.URL.uuid, 'https://codetiny.org/');
  const b = generateV3(NAMESPACES.URL.uuid, 'https://codetiny.org/');
  assert.equal(a, b);
  assert.notEqual(a, generateV3(NAMESPACES.DNS.uuid, 'https://codetiny.org/'));
  assert.notEqual(a, generateV3(NAMESPACES.URL.uuid, 'https://codetiny.org'));
  const cjk = generateV5(DNS, '中文名称');
  assert.match(cjk, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(cjk, generateV5(DNS, '中文名称'));
});

test('v4 has version 4, RFC variant, correct length and does not repeat', () => {
  const set = new Set<string>();
  const re = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  for (let i = 0; i < 500; i++) {
    const id = generateV4();
    assert.match(id, re);
    set.add(id);
  }
  assert.equal(set.size, 500);
});

test('v7 embeds the millisecond timestamp and batch output is strictly increasing', () => {
  const ms = 1645557742000; // RFC 9562 worked example: 2022-02-22T19:22:22.000Z
  const ids = generateUuids({ version: 'v7', count: 50, timestampMs: ms });
  assert.equal(ids.length, 50);
  assert.equal(new Set(ids).size, 50);
  for (let i = 0; i < ids.length; i++) {
    assert.match(ids[i], /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.equal(inspectUuid(ids[i]).timestampMs, ms);
    if (i > 0) assert.ok(ids[i] > ids[i - 1], `id ${i} should sort after id ${i - 1}`);
  }
  assert.ok(ids[0].startsWith('017f22e2-79b0-7'));
});

test('v7 generator survives sequence overflow inside one millisecond', () => {
  const gen = createV7Generator(() => 1700000000000);
  const prev = gen(1700000000000);
  let last = prev;
  for (let i = 0; i < 5000; i++) {
    const id = gen(1700000000000);
    assert.ok(id > last, 'monotonic even past 4096 ids in the same millisecond');
    last = id;
  }
  assert.ok(inspectUuid(last).timestampMs! >= 1700000000000);
});

test('v1 round-trips the timestamp, node and clock sequence', () => {
  const ts = Date.UTC(2026, 11, 27, 8, 0, 0);
  const id = generateV1({ timestampMs: ts, clockSeq: 0x2ace, node: '001122334455' });
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-1[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  const info = inspectUuid(id);
  assert.equal(info.valid, true);
  assert.equal(info.version, 1);
  assert.equal(info.variantCode, 'rfc');
  assert.equal(info.timestampMs, ts);
  assert.equal(info.timestampIso, '2026-12-27T08:00:00.000Z');
  assert.equal(info.clockSeq, 0x2ace);
  assert.equal(info.node, '00:11:22:33:44:55');
  assert.equal(info.nodeIsRandom, false);
});

test('v1 random node sets the multicast bit and batch stays unique', () => {
  const ts = Date.UTC(2026, 0, 1);
  const ids = generateUuids({ version: 'v1', count: 200, timestampMs: ts });
  assert.equal(new Set(ids).size, 200);
  for (const id of ids) {
    const info = inspectUuid(id);
    assert.equal(info.timestampMs, ts);
    assert.equal(info.nodeIsRandom, true);
  }
});

test('v6 sorts after older timestamps and decodes back to the ms value', () => {
  const early = generateV6({ timestampMs: Date.UTC(2020, 0, 1), node: '001122334455', clockSeq: 1 });
  const late = generateV6({ timestampMs: Date.UTC(2026, 0, 1), node: '001122334455', clockSeq: 1 });
  assert.ok(late > early);
  assert.match(early, /^[0-9a-f]{8}-[0-9a-f]{4}-6[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(inspectUuid(early).timestampMs, Date.UTC(2020, 0, 1));
  assert.equal(inspectUuid(late).timestampMs, Date.UTC(2026, 0, 1));
  assert.equal(inspectUuid(late).node, '00:11:22:33:44:55');
});

test('generateUuids handles counts, name lists and validation errors', () => {
  assert.equal(generateUuids({ version: 'v4', count: 7 }).length, 7);
  const byName = generateUuids({ version: 'v5', count: 99, namespace: DNS, names: 'alpha\n\n beta \n' });
  assert.deepEqual(byName, [generateV5(DNS, 'alpha'), generateV5(DNS, 'beta')]);
  const nsCustom = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';
  assert.deepEqual(generateUuids({ version: 'v3', count: 1, namespace: `{${nsCustom}}`, names: 'x' }), [generateV3(DNS, 'x')]);
  assert.throws(() => generateUuids({ version: 'v4', count: 0 }), /at least 1/);
  assert.throws(() => generateUuids({ version: 'v4', count: 1001 }), /capped at/);
  assert.throws(() => generateUuids({ version: 'v5', count: 1, namespace: DNS, names: '   ' }), /Enter a name/);
  assert.throws(() => generateUuids({ version: 'v5', count: 1, namespace: 'nope', names: 'x' }), /valid UUID/);
});

test('formatUuid applies presets and casing', () => {
  const id = '017f22e2-79b0-7cc3-98c4-dc0c0c07398f';
  assert.equal(formatUuid(id, 'standard', false), id);
  assert.equal(formatUuid(id, 'standard', true), id.toUpperCase());
  assert.equal(formatUuid(id, 'simple'), '017f22e279b07cc398c4dc0c0c07398f');
  assert.equal(formatUuid(id, 'braces'), `{${id}}`);
  assert.equal(formatUuid(id, 'urn'), `urn:uuid:${id}`);
  assert.equal(formatUuid(`{${id.toUpperCase()}}`, 'standard', false), id);
});

test('exportUuids produces txt, json, csv and sql', () => {
  const ids = ['a', 'b'];
  assert.equal(exportUuids(ids, 'txt'), 'a\nb');
  assert.equal(exportUuids(ids, 'json'), JSON.stringify(ids, null, 2));
  assert.equal(exportUuids(ids, 'csv'), 'id\na\nb');
  assert.equal(exportUuids(ids, 'sql'), "INSERT INTO items (id) VALUES ('a');\nINSERT INTO items (id) VALUES ('b');");
});

test('parseUuidInput accepts common shapes and rejects malformed ones with reasons', () => {
  assert.equal(parseUuidInput('  {017F22E2-79B0-7CC3-98C4-DC0C0C07398F} ').ok, true);
  assert.equal(normalizeUuid('urn:uuid:017f22e2-79b0-7cc3-98c4-dc0c0c07398f'), '017f22e279b07cc398c4dc0c0c07398f');
  assert.equal(normalizeUuid('"017f22e2-79b0-7cc3-98c4-dc0c0c07398f"'), '017f22e279b07cc398c4dc0c0c07398f');
  const short = parseUuidInput('017f22e2-79b0-7cc3-98c4');
  assert.equal(short.ok, false);
  assert.match((short as { error: string }).error, /8-4-4-4-12/);
  const letter = parseUuidInput('017f22e2-79b0-7cc3-98c4-dc0c0c07398g');
  assert.equal(letter.ok, false);
  assert.match((letter as { error: string }).error, /Invalid character “g” at position 36/);
  const bare = parseUuidInput('017f22e279b07cc398c4dc0c0c07398');
  assert.equal(bare.ok, false);
  assert.match((bare as { error: string }).error, /got 31/);
});

test('inspectUuid decodes the RFC 9562 v7 example and detects variants', () => {
  const info = inspectUuid(EXAMPLE_UUID);
  assert.equal(info.valid, true);
  assert.equal(info.version, 7);
  assert.equal(info.versionName, 'v7 · Time-ordered');
  assert.equal(info.variantCode, 'rfc');
  assert.equal(info.timestampMs, 1645557742000);
  assert.equal(info.timestampIso, '2022-02-22T19:22:22.000Z');
  assert.equal(info.sortable, true);
  assert.equal(info.entropyBits, 74);

  const ncs = inspectUuid('f81d4fae-7dec-11d0-0765-00a0c91e6bf6');
  assert.equal(ncs.variantCode, 'ncs');
  const ms = inspectUuid('f81d4fae-7dec-11d0-c765-00a0c91e6bf6');
  assert.equal(ms.variantCode, 'microsoft');
  const future = inspectUuid('f81d4fae-7dec-11d0-f765-00a0c91e6bf6');
  assert.equal(future.variantCode, 'future');

  const v4 = inspectUuid(generateV4());
  assert.equal(v4.version, 4);
  assert.equal(v4.entropyBits, 122);
  assert.equal(v4.timestampMs, undefined);

  const nil = inspectUuid('00000000-0000-0000-0000-000000000000');
  assert.equal(nil.valid, true);
  assert.equal(nil.versionName, 'Nil UUID');
  assert.equal(nil.entropyBits, 0);

  const max = inspectUuid('ffffffff-ffff-ffff-ffff-ffffffffffff');
  assert.equal(max.versionName, 'Max UUID');
});

test('inspectUuid reports invalid input instead of guessing', () => {
  assert.equal(inspectUuid('').valid, false);
  const bad = inspectUuid('hello');
  assert.equal(bad.valid, false);
  assert.match(bad.error!, /Invalid character/);
});

test('uuidVariants lists the five common formats and version info is complete', () => {
  const v = uuidVariants(EXAMPLE_UUID);
  assert.deepEqual(v.map((x) => x.label), ['Standard', 'Uppercase', 'No hyphens', 'Braces', 'URN']);
  assert.equal(v[4].value, `urn:uuid:${EXAMPLE_UUID}`);
  for (const key of Object.keys(VERSION_INFO)) assert.ok(VERSION_INFO[key as keyof typeof VERSION_INFO].blurb.length > 20);
});
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  HASH_ALGS,
  HASH_ALG_IDS,
  HASH_EXAMPLES,
  computeDigestBytes,
  computeDigests,
  crc32Bytes,
  crc32Number,
  bytesToHex,
  bytesToBase64,
  bytesToBase64Url,
  base64ToBytes,
  formatDigest,
  identifyExpectedHash,
  verifyExpected,
  prepareTextBytes,
  textStats,
  buildChecksumExport,
  terminalSnippets,
  shellQuote,
} from '../src/lib/hash-tool.ts';

const enc = new TextEncoder();
const NODE_NAME: Record<string, string> = {
  MD5: 'md5',
  'SHA-1': 'sha1',
  'SHA-256': 'sha256',
  'SHA-384': 'sha384',
  'SHA-512': 'sha512',
  'SHA3-256': 'sha3-256',
  'SHA3-512': 'sha3-512',
};

test('hash: every algorithm matches Node crypto (empty, ASCII, UTF-8, block boundaries)', async () => {
  const inputs = ['', 'abc', 'hello world', '你好，世界 👋', 'a'.repeat(64), 'a'.repeat(72), 'a'.repeat(136), 'x'.repeat(1000)];
  for (const [alg, nodeAlg] of Object.entries(NODE_NAME)) {
    for (const s of inputs) {
      const got = bytesToHex(await computeDigestBytes(alg as any, enc.encode(s)));
      const want = crypto.createHash(nodeAlg).update(s).digest('hex');
      assert.equal(got, want, `${alg} on ${JSON.stringify(s).slice(0, 24)}`);
    }
  }
});

test('hash: published test vectors (MD5, SHA-256, SHA3-256, SHA3-512, CRC32)', async () => {
  const hex = async (alg: any, s: string) => bytesToHex(await computeDigestBytes(alg, enc.encode(s)));
  assert.equal(await hex('MD5', ''), 'd41d8cd98f00b204e9800998ecf8427e');
  assert.equal(await hex('MD5', 'abc'), '900150983cd24fb0d6963f7d28e17f72');
  assert.equal(await hex('SHA-256', 'abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(await hex('SHA3-256', ''), 'a7ffc6f8bf1ed76651c14756a061d662f580ff4de43b49fa82d80a4b80f8434a');
  assert.equal(await hex('SHA3-256', 'abc'), '3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532');
  assert.equal(await hex('SHA3-512', 'abc'), 'b751850b1a57168a5693cd924b6b096e08f621827444f70d884f5d0240d2712e10e116e9192af3c91a7ec57647e3934057340b4cf408d5a56592f8274eec53f0');
  assert.equal(crc32Number(enc.encode('123456789')), 0xcbf43926);
  assert.equal(bytesToHex(crc32Bytes(enc.encode('123456789'))), 'cbf43926');
  assert.equal(bytesToHex(crc32Bytes(new Uint8Array())), '00000000');
});

test('hash: computeDigests returns all 8 rows in fixed order', async () => {
  const rows = await computeDigests(enc.encode('hello world'));
  assert.equal(rows.length, 8);
  assert.deepEqual(rows.map((r) => r.alg), HASH_ALG_IDS);
  assert.equal(rows.find((r) => r.alg === 'SHA-256')!.hex, 'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9');
  assert.equal(rows.find((r) => r.alg === 'CRC32')!.hex.length, 8);
  for (const r of rows) assert.match(r.hex, /^[0-9a-f]+$/);
});

test('hash: algorithm metadata is consistent with digest lengths', async () => {
  assert.equal(HASH_ALGS.length, 8);
  assert.deepEqual(HASH_ALGS.filter((a) => a.safety === 'legacy').map((a) => a.id), ['MD5', 'SHA-1']);
  assert.equal(HASH_ALGS.find((a) => a.id === 'CRC32')!.safety, 'checksum');
  for (const a of HASH_ALGS) {
    const bytes = await computeDigestBytes(a.id, enc.encode('abc'));
    assert.equal(bytes.length * 2, a.hexLength, a.id);
  }
  assert.ok(HASH_EXAMPLES.some((e) => e.id === 'newline' && e.text === 'hello world\n'));
  assert.ok(HASH_EXAMPLES.some((e) => e.id === 'empty' && e.text === ''));
});

test('hash: output formats — lowercase hex, uppercase hex, Base64 and Base64URL', async () => {
  const bytes = await computeDigestBytes('SHA-256', enc.encode('hello world'));
  const hex = bytesToHex(bytes);
  assert.equal(formatDigest(bytes, 'hex'), hex);
  assert.equal(formatDigest(bytes, 'HEX'), hex.toUpperCase());
  const b64 = formatDigest(bytes, 'base64');
  assert.equal(b64, crypto.createHash('sha256').update('hello world').digest('base64'));
  assert.match(b64, /=$/);
  const b64url = formatDigest(bytes, 'base64url');
  assert.ok(!/[+/=]/.test(b64url));
  assert.equal(bytesToBase64(bytes), b64);
  assert.equal(bytesToBase64Url(bytes), b64url);
  assert.equal(bytesToBase64(new Uint8Array([1, 2])), 'AQI=');
});

test('hash: Base64 / Base64URL decoder accepts both, rejects junk', () => {
  assert.equal(bytesToHex(base64ToBytes('AQI=').ok ? (base64ToBytes('AQI=') as any).bytes : new Uint8Array()), '0102');
  const urlSafe = base64ToBytes('-_8');
  assert.equal(urlSafe.ok && bytesToHex(urlSafe.bytes), 'fbff');
  assert.equal(base64ToBytes('***').ok, false);
  assert.equal(base64ToBytes('A').ok, false);
});

test('hash: text options — CRLF, trailing newline add/strip', async () => {
  const sha = async (bytes: Uint8Array) => bytesToHex(await computeDigestBytes('SHA-256', bytes));
  assert.equal(
    await sha(prepareTextBytes('hello world', { trailingNewline: 'add' })),
    crypto.createHash('sha256').update('hello world\n').digest('hex'),
  );
  assert.equal(
    await sha(prepareTextBytes('hello world\n', { trailingNewline: 'strip' })),
    crypto.createHash('sha256').update('hello world').digest('hex'),
  );
  assert.equal(
    await sha(prepareTextBytes('hello\nworld', { lineEnding: 'crlf' })),
    crypto.createHash('sha256').update('hello\r\nworld').digest('hex'),
  );
  assert.equal(
    await sha(prepareTextBytes('hello\r\nworld\r\n', { lineEnding: 'lf', trailingNewline: 'strip' })),
    crypto.createHash('sha256').update('hello\nworld').digest('hex'),
  );
  assert.equal(
    await sha(prepareTextBytes('hello\nworld', { lineEnding: 'crlf', trailingNewline: 'add' })),
    crypto.createHash('sha256').update('hello\r\nworld\r\n').digest('hex'),
  );
  // default: bytes exactly as typed
  assert.equal(
    await sha(prepareTextBytes('hello world\n')),
    crypto.createHash('sha256').update('hello world\n').digest('hex'),
  );
});

test('hash: textStats counts UTF-8 bytes separately from characters', () => {
  assert.deepEqual(textStats('你好 👋'), { chars: 4, bytes: 11, lines: 1 });
  assert.deepEqual(textStats(''), { chars: 0, bytes: 0, lines: 0 });
  assert.deepEqual(textStats('a\nb\r\nc'), { chars: 6, bytes: 6, lines: 3 });
});

test('hash: identifyExpectedHash detects every supported length', () => {
  const cases: Array<[string, string, number]> = [
    ['cbf43926', 'CRC32', 4],
    ['d41d8cd98f00b204e9800998ecf8427e', 'MD5', 16],
    ['a9993e364706816aba3e25717850c26c9cd0d89d', 'SHA-1', 20],
    ['ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'SHA-256', 32],
    ['cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7', 'SHA-384', 48],
    ['ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f', 'SHA-512', 64],
  ];
  for (const [hex, alg, bytes] of cases) {
    const r = identifyExpectedHash(hex);
    assert.equal(r.ok, true, alg);
    if (r.ok) {
      assert.ok(r.value.candidates.includes(alg as any), `expected ${alg}`);
      assert.equal(r.value.byteLength, bytes);
      assert.equal(r.value.hex, hex);
    }
  }
  const s3 = identifyExpectedHash('3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532');
  assert.equal(s3.ok && s3.value.candidates.join(','), 'SHA-256,SHA3-256');
  const s5 = identifyExpectedHash('b751850b1a57168a5693cd924b6b096e08f621827444f70d884f5d0240d2712e10e116e9192af3c91a7ec57647e3934057340b4cf408d5a56592f8274eec53f0');
  assert.equal(s5.ok && s5.value.candidates.join(','), 'SHA-512,SHA3-512');
});

test('hash: identifyExpectedHash normalises case, 0x, separators, Base64 and checksum lines', () => {
  const upper = identifyExpectedHash('BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD');
  assert.equal(upper.ok && upper.value.hex, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

  const prefixed = identifyExpectedHash('0xba7816bf 8f01cfea 414140de 5dae2223 b00361a3 96177a9c b410ff61 f20015ad');
  assert.equal(prefixed.ok && prefixed.value.candidates[0], 'SHA-256');

  const gnu = identifyExpectedHash('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  *dist/app.tar.gz');
  assert.equal(gnu.ok && gnu.value.fileName, 'dist/app.tar.gz');

  const bsd = identifyExpectedHash('SHA256 (app.tar.gz) = ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(bsd.ok && bsd.value.fileName, 'app.tar.gz');
  assert.equal(bsd.ok && bsd.value.candidates[0], 'SHA-256');

  const b64 = identifyExpectedHash('ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=');
  assert.equal(b64.ok && b64.value.format, 'base64');
  assert.equal(b64.ok && b64.value.hex, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

  const b64url = identifyExpectedHash('ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0');
  assert.equal(b64url.ok && b64url.value.hex, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

  assert.equal(identifyExpectedHash('').ok, false);
  assert.equal(identifyExpectedHash('not a hash').ok, false);
  assert.equal(identifyExpectedHash('hello').ok, false);
  // Wrong-length hex must not fall through to Base64 (6 hex chars would decode to a 4-byte "CRC32").
  assert.equal(identifyExpectedHash('abc123').ok, false);
  assert.equal(identifyExpectedHash('deadbeefcafe').ok, false);
});

test('hash: verifyExpected matches the right algorithm and explains mismatches', async () => {
  const rows = await computeDigests(enc.encode('hello world'));
  const sha256 = rows.find((r) => r.alg === 'SHA-256')!.hex;

  const hit = verifyExpected(sha256, rows);
  assert.equal(hit.ok, true);
  assert.deepEqual(hit.matched, ['SHA-256']);
  assert.match(hit.message, /^Match: the digest equals SHA-256/);

  // SHA3-256 has the same length but a different digest — only SHA-256 matches.
  const sameLen = verifyExpected(sha256.toUpperCase(), rows);
  assert.equal(sameLen.ok, true);
  assert.deepEqual(sameLen.matched, ['SHA-256']);
  assert.deepEqual(sameLen.candidates, ['SHA-256', 'SHA3-256']);

  // Base64 expected value
  const b64 = crypto.createHash('sha256').update('hello world').digest('base64');
  assert.equal(verifyExpected(b64, rows).ok, true);

  // Checksum line with file name
  const gnu = verifyExpected(`${sha256}  photo.png`, rows);
  assert.equal(gnu.ok, true);
  assert.equal(gnu.fileName, 'photo.png');
  assert.match(gnu.message, /photo\.png/);

  // Mismatch: right length, wrong digest
  const bad = verifyExpected('0'.repeat(64), rows);
  assert.equal(bad.ok, false);
  assert.match(bad.message, /No match/);
  assert.match(bad.message, /trailing newline/);

  // CRC32
  const crc = rows.find((r) => r.alg === 'CRC32')!.hex;
  assert.equal(verifyExpected(crc, rows).matched[0], 'CRC32');

  // Invalid length
  assert.match(verifyExpected('zz', rows).message, /not a recognised hash/);
});

test('hash: checksum export produces sha256sum-compatible lines and JSON', async () => {
  const a = { name: 'app.tar.gz', size: 1234, digests: await computeDigests(enc.encode('a')) };
  const b = { name: 'my file.txt', size: 12, digests: await computeDigests(enc.encode('b')) };
  const txt = buildChecksumExport([a, b]);
  const lines = txt.split('\n');
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^[0-9a-f]{64}  app\.tar\.gz$/);
  assert.equal(lines[0].split('  ')[0], a.digests.find((d) => d.alg === 'SHA-256')!.hex);
  assert.equal(lines[1], `${b.digests.find((d) => d.alg === 'SHA-256')!.hex}  my file.txt`);

  const md5 = buildChecksumExport([a], { alg: 'MD5' }).split('  ')[0];
  assert.equal(md5, a.digests.find((d) => d.alg === 'MD5')!.hex);

  const json = JSON.parse(buildChecksumExport([a], { format: 'json' }));
  assert.equal(json[0].file, 'app.tar.gz');
  assert.equal(json[0].hashes['SHA-256'], a.digests.find((d) => d.alg === 'SHA-256')!.hex);
  assert.equal(Object.keys(json[0].hashes).length, 8);
});

test('hash: terminal snippets mirror the chosen text and never use echo for text', () => {
  const text = terminalSnippets({ kind: 'text', alg: 'SHA-256', text: "it's a test" });
  assert.ok(text.some((s) => s.cmd.includes("openssl dgst -sha256")));
  assert.ok(text.every((s) => !/\becho\b/.test(s.cmd)));
  assert.ok(text.some((s) => s.cmd.includes('printf') && s.cmd.includes(`'it'\\''s a test'`)));
  assert.ok(text.some((s) => s.cmd.includes('shasum -a 256')));
  assert.ok(text.some((s) => s.cmd.includes('sha256sum')));
  assert.ok(text.some((s) => s.cmd.includes('createHash')));

  const long = terminalSnippets({ kind: 'text', alg: 'MD5', text: 'z'.repeat(500) });
  assert.ok(long.every((s) => s.cmd.includes('<paste your text>') || s.cmd.includes('md5')));

  const file = terminalSnippets({ kind: 'file', alg: 'SHA-512', fileName: 'my app.dmg' });
  assert.ok(file.some((s) => s.cmd === `shasum -a 512 'my app.dmg'`));
  assert.ok(file.some((s) => s.cmd === `sha512sum 'my app.dmg'`));
  assert.ok(file.some((s) => s.cmd.startsWith('Get-FileHash -Algorithm SHA512')));
  assert.ok(file.some((s) => s.cmd === 'certutil -hashfile "my app.dmg" SHA512'));

  const crc = terminalSnippets({ kind: 'file', alg: 'CRC32', fileName: 'a.zip' });
  assert.equal(crc.length, 1);
  assert.match(crc[0].cmd, /zlib\.crc32/);

  const sha3 = terminalSnippets({ kind: 'text', alg: 'SHA3-256', text: 'x' });
  assert.ok(sha3.some((s) => s.cmd.includes('openssl dgst -sha3-256')));
  assert.ok(sha3.some((s) => s.cmd.includes("createHash('sha3-256')")));

  assert.equal(shellQuote("a'b"), `'a'\\''b'`);
});
/* ---- streaming, HMAC, checksum files, HMAC snippets ---- */

import {
  createHasher,
  createHmac,
  hashBlob,
  hmacBlockSize,
  parseHmacKey,
  parseChecksumLines,
  verifyChecksumLines,
  HASH_MAX_FILE_BYTES,
  utf8Bytes,
  type FileDigestBundle,
} from '../src/lib/hash-tool.ts';

test('hash: streaming hasher in odd-size chunks equals one-shot for every algorithm', async () => {
  const data = enc.encode('The quick brown fox jumps over the lazy dog. '.repeat(70)); // 3150 bytes
  for (const alg of HASH_ALG_IDS) {
    const h = createHasher(alg);
    // feed 13-byte chunks to force mid-block and multi-block paths
    for (let off = 0; off < data.length; off += 13) h.update(data.subarray(off, off + 13));
    const streamed = bytesToHex(h.digest());
    const oneShot = bytesToHex(await computeDigestBytes(alg, data));
    assert.equal(streamed, oneShot, alg);
  }
});

test('hash: hashBlob streams in small chunks and matches Node crypto', async () => {
  const text = 'stream me in pieces \u{1F680} '.repeat(500);
  const blob = new Blob([text]);
  const algs = ['MD5', 'SHA-1', 'SHA-256', 'SHA-384', 'SHA-512', 'SHA3-256', 'SHA3-512', 'CRC32'] as const;
  const progress: number[] = [];
  const res = await hashBlob(blob, [...algs], { chunkSize: 65 * 1024, onProgress: (done) => progress.push(done) });
  assert.ok(res);
  assert.equal(res!.length, 8);
  for (const r of res!) {
    const nodeName = NODE_NAME[r.alg];
    if (nodeName) assert.equal(r.hex, crypto.createHash(nodeName).update(text).digest('hex'), r.alg);
    else assert.equal(r.hex, bytesToHex(await computeDigestBytes(r.alg, enc.encode(text))));
  }
  assert.equal(progress[0], 0);
  assert.equal(progress[progress.length - 1], blob.size);
});

test('hash: hashBlob cancel returns null and oversize files throw', async () => {
  const cancelled = { current: false };
  const blob = new Blob(['x'.repeat(200000)]);
  const p = hashBlob(blob, ['SHA-256'], { chunkSize: 64 * 1024, cancelled });
  cancelled.current = true;
  const res = await p;
  // Either it was cancelled before the first chunk or finished — never a partial digest.
  assert.ok(res === null || res.length === 1);

  const fakeOversize = { size: HASH_MAX_FILE_BYTES + 1, slice: () => { throw new Error('should not read'); } } as unknown as Blob;
  await assert.rejects(() => hashBlob(fakeOversize, ['SHA-256']), /limit is 200\.0 MB/);
});

test('hash: HMAC matches Node crypto for MD5, SHA-1, SHA-2 and SHA-3', async () => {
  const keys = [enc.encode('secret'), enc.encode('k'.repeat(200)), new Uint8Array(0)];
  const msg = 'The quick brown fox jumps over the lazy dog';
  for (const alg of HASH_ALG_IDS) {
    if (alg === 'CRC32') continue;
    for (const key of keys) {
      const h = createHmac(alg, key);
      h.update(enc.encode(msg));
      const got = bytesToHex(h.digest());
      const want = crypto.createHmac(NODE_NAME[alg], Buffer.from(key)).update(msg).digest('hex');
      assert.equal(got, want, `${alg} keylen=${key.length}`);
    }
  }
  assert.equal(hmacBlockSize('SHA3-256'), 136);
  assert.equal(hmacBlockSize('SHA3-512'), 72);
  assert.equal(hmacBlockSize('CRC32'), 0);
  assert.throws(() => createHmac('CRC32', new Uint8Array(1)), /does not support HMAC/);
});

test('hash: computeDigests skips CRC32 in HMAC mode and returns HMAC rows', async () => {
  const key = enc.encode('webhook-secret');
  const rows = await computeDigests(enc.encode('hello world'), HASH_ALG_IDS, { hmacKey: key });
  assert.equal(rows.length, 7);
  assert.ok(!rows.some((r) => r.alg === 'CRC32'));
  const sha256 = rows.find((r) => r.alg === 'SHA-256')!.hex;
  assert.equal(sha256, crypto.createHmac('sha256', 'webhook-secret').update('hello world').digest('hex'));
});

test('hash: parseHmacKey handles UTF-8, hex (0x, spaces) and Base64 with clear errors', () => {
  const utf = parseHmacKey('key', 'utf8');
  assert.ok(utf.ok && bytesToHex(utf.bytes) === '6b6579');
  const hex = parseHmacKey('0x6b 65 79', 'hex');
  assert.ok(hex.ok && bytesToHex(hex.bytes) === '6b6579' && hex.bytes.length === utf8Bytes('key').length);
  const b64 = parseHmacKey('a2V5', 'base64');
  assert.ok(b64.ok && bytesToHex(b64.bytes) === '6b6579');
  const badHex = parseHmacKey('zz', 'hex');
  assert.equal(badHex.ok, false);
  assert.match(!badHex.ok ? badHex.error : '', /not valid hex/i);
  const oddHex = parseHmacKey('abc', 'hex');
  assert.equal(oddHex.ok, false);
  assert.match(!oddHex.ok ? oddHex.error : '', /even number/);
  const badB64 = parseHmacKey('***', 'base64');
  assert.equal(badB64.ok, false);
  assert.match(!badB64.ok ? badB64.error : '', /Base64/);
  assert.equal(parseHmacKey('  ', 'utf8').ok, true); // empty UTF-8 key allowed
});

test('hash: parseChecksumLines + verifyChecksumLines verify matched, mismatch, missing, unavailable and invalid', async () => {
  const fileA: FileDigestBundle = { name: 'dist/app.zip', size: 3, digests: await computeDigests(enc.encode('abc')) };
  const fileB: FileDigestBundle = { name: 'photo.png', size: 3, digests: await computeDigests(enc.encode('xyz')) };
  const shaA = fileA.digests.find((d) => d.alg === 'SHA-256')!.hex;
  const shaB = fileB.digests.find((d) => d.alg === 'SHA-256')!.hex;
  const md5B = fileB.digests.find((d) => d.alg === 'MD5')!.hex;
  const text = [
    '# release checksums',
    `${shaA}  app.zip`,
    `${'0'.repeat(64)}  photo.png`,
    `${shaB}  *missing.bin`,
    `SHA256 (photo.png) = ${'f'.repeat(64)}`,
    md5B,
    'not-a-hash  file.txt',
  ].join('\n');
  const entries = parseChecksumLines(text);
  assert.equal(entries.length, 6);
  const rows = verifyChecksumLines(entries, [fileA, fileB]);
  assert.equal(rows.length, 6);
  assert.equal(rows[0].status, 'matched');
  assert.equal(rows[0].alg, 'SHA-256');
  assert.match(rows[0].message, /dist\/app\.zip/);
  assert.equal(rows[1].status, 'mismatch');
  assert.equal(rows[2].status, 'missing');
  assert.equal(rows[3].status, 'mismatch');
  assert.equal(rows[4].status, 'invalid'); // bare hash line
  assert.equal(rows[5].status, 'invalid'); // unreadable

  // Algorithm switched off → "unavailable" rather than a mismatch.
  const onlyMd5 = [fileA].map((f) => ({ ...f, digests: f.digests.filter((d) => d.alg === 'MD5' || d.alg === 'CRC32') }));
  const rows2 = verifyChecksumLines([entries[0]], onlyMd5);
  assert.equal(rows2[0].status, 'unavailable');
  assert.match(rows2[0].message, /Turn on/);

  // CRC32 checksum line with GNU spacing works too.
  const crc = fileA.digests.find((d) => d.alg === 'CRC32')!.hex;
  const crcRows = verifyChecksumLines(parseChecksumLines(`${crc}  app.zip`), [fileA]);
  assert.equal(crcRows[0].status, 'matched');
  assert.equal(crcRows[0].alg, 'CRC32');
});

test('hash: verifyExpected reports status for match, mismatch, unavailable and invalid', async () => {
  const rows = await computeDigests(enc.encode('hello world'), ['MD5', 'SHA-256']);
  const sha = '0'.repeat(64);
  assert.equal(verifyExpected(sha, rows).status, 'mismatch');
  assert.equal(verifyExpected('not a hash', rows).status, 'invalid');
  const onlyMd5 = rows.filter((r) => r.alg === 'MD5');
  const un = verifyExpected(sha, onlyMd5);
  assert.equal(un.status, 'unavailable');
  assert.match(un.message, /not in the computed results/);
});

test('hash: terminal snippets switch to HMAC commands when asked', () => {
  const text = terminalSnippets({ kind: 'text', alg: 'SHA-256', text: 'hello', hmac: true, key: 's3cret' });
  assert.ok(text.some((s) => s.cmd.includes('openssl dgst -sha256 -hmac') && s.cmd.includes('s3cret')));
  assert.ok(text.some((s) => s.cmd.includes('createHmac')));
  assert.ok(text.some((s) => s.cmd.includes('hmac.new')));
  const file = terminalSnippets({ kind: 'file', alg: 'SHA-512', fileName: 'a.bin', hmac: true, key: 'k' });
  assert.ok(file.some((s) => s.cmd.includes('openssl dgst -sha512 -hmac')));
  assert.ok(file.every((s) => s.label !== 'Windows PowerShell' || s.cmd.includes('HMAC')) || file.some((s) => s.cmd.includes('createHmac')));
});

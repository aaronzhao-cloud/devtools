import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  urlEncode,
  urlDecode,
  decodeJwt,
  md5Hex,
  md5Bytes,
  hashHex,
  uuidV4,
  convertBase,
  parseIpv4,
  intToIp,
  subnetInfo,
  buildQrMatrix,
  qrToSvg,
} from '../src/lib/web-tools.ts';
import jsQR from 'jsqr';
import { bytesToHex } from '../src/lib/web-tools.ts';

/* ---------------- URL ---------------- */

test('urlEncode / urlDecode: component vs full URL, UTF-8 round-trip', () => {
  const raw = 'a b&c=d/中文?x=1#h';
  const comp = urlEncode(raw, true);
  assert.equal(comp, 'a%20b%26c%3Dd%2F%E4%B8%AD%E6%96%87%3Fx%3D1%23h');
  assert.deepEqual(urlDecode(comp, true), { ok: true, value: raw });

  const whole = urlEncode('https://example.com/中文?q=a b&x=1', false);
  assert.equal(whole, 'https://example.com/%E4%B8%AD%E6%96%87?q=a%20b&x=1');
  assert.deepEqual(urlDecode(whole, false), { ok: true, value: 'https://example.com/中文?q=a b&x=1' });
});

test('urlDecode: invalid percent-encoding returns ok:false instead of throwing', () => {
  for (const bad of ['%', '%E4%B8', '%ZZ']) {
    const r = urlDecode(bad, true);
    assert.equal(r.ok, false, bad);
  }
  assert.equal(urlDecode('%E4%B8%AD', true).ok, true);
});

/* ---------------- JWT ---------------- */

const b64u = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const makeJwt = (h: unknown, p: unknown, sig = 'sig') => b64u(h) + '.' + b64u(p) + '.' + sig;

test('decodeJwt: decodes header, payload and claims with expiry judgement', () => {
  const now = 1_800_000_000_000; // ms
  const token = makeJwt({ alg: 'HS256', typ: 'JWT' }, { sub: 'u1', name: '中文', iat: 1700000000, exp: 1900000000, nbf: 1900000000 });
  const r = decodeJwt(token, now);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.header, { alg: 'HS256', typ: 'JWT' });
  assert.equal(r.payload.sub, 'u1');
  assert.equal(r.payload.name, '中文');
  assert.equal(r.signature, 'sig');
  assert.equal(r.expired, false);
  const exp = r.claims.find((c) => c.name === 'exp')!;
  assert.equal(exp.iso, new Date(1900000000 * 1000).toISOString());
  assert.equal(exp.note, 'valid');
  assert.equal(r.claims.find((c) => c.name === 'iat')!.iso, new Date(1700000000 * 1000).toISOString());
  assert.equal(r.claims.find((c) => c.name === 'nbf')!.note, 'not active yet');
});

test('decodeJwt: expired token is flagged; Bearer prefix stripped', () => {
  const token = 'Bearer ' + makeJwt({ alg: 'HS512' }, { exp: 1000 });
  const r = decodeJwt(token, 5000 * 1000);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.expired, true);
  assert.equal(r.claims.find((c) => c.name === 'exp')!.note, 'expired');
});

test('decodeJwt: rejects bad inputs with clear errors', () => {
  assert.equal(decodeJwt('').ok, false);
  assert.equal(decodeJwt('abc.def').ok, false);
  assert.equal(decodeJwt('!!!.abc.def').ok, false);
  assert.equal(decodeJwt(b64u([1, 2]) + '.' + b64u({ a: 1 }) + '.x').ok, false);
  assert.equal(decodeJwt(b64u({ alg: 'none' }) + '.' + b64u([1]) + '.x').ok, false);
});

/* ---------------- MD5 / SHA ---------------- */

test('md5Hex matches Node crypto for standard vectors, UTF-8, long inputs', () => {
  const cases = ['', 'a', 'abc', 'message digest', 'hello world', '你好，世界', '😀 emoji', 'x'.repeat(1000), 'y'.repeat(55), 'z'.repeat(56), 'w'.repeat(64)];
  for (const s of cases) {
    assert.equal(md5Hex(s), crypto.createHash('md5').update(s, 'utf8').digest('hex'), `md5 mismatch for length ${s.length}`);
  }
  assert.equal(md5Hex('abc'), '900150983cd24fb0d6963f7d28e17f72');
  const raw = md5Bytes(new Uint8Array([0x61, 0x62, 0x63]));
  assert.ok(raw instanceof Uint8Array && raw.length === 16);
  assert.equal(bytesToHex(raw), '900150983cd24fb0d6963f7d28e17f72');
});

test('hashHex: SHA-1/256/384/512 match Node crypto; MD5 path works through hashHex', async () => {
  const algs = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const;
  for (const alg of algs) {
    for (const s of ['', 'abc', 'hello 世界 👋']) {
      const expected = crypto.createHash(alg.replace('-', '').toLowerCase()).update(s, 'utf8').digest('hex');
      assert.equal(await hashHex(alg, s), expected, `${alg} mismatch`);
    }
  }
  assert.equal(await hashHex('MD5', 'abc'), '900150983cd24fb0d6963f7d28e17f72');
  assert.equal(await hashHex('SHA-256', 'abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

/* ---------------- UUID ---------------- */

test('uuidV4: shape, version nibble, variant, uniqueness and formatting options', () => {
  const ids = uuidV4(200);
  assert.equal(ids.length, 200);
  assert.equal(new Set(ids).size, 200);
  const re = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  for (const id of ids) assert.match(id, re);

  const [upper] = uuidV4(1, { uppercase: true });
  assert.match(upper, /^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/);
  const [braced] = uuidV4(1, { braces: true });
  assert.match(braced, /^\{.+\}$/);
  const [flat] = uuidV4(1, { noHyphens: true });
  assert.match(flat, /^[0-9a-f]{32}$/);
  assert.equal(uuidV4(0).length, 1, 'count is clamped to at least 1');
});

/* ---------------- Base conversion ---------------- */

test('convertBase: binary/octal/decimal/hex/base36 conversions', () => {
  assert.deepEqual(convertBase('ff', 16, 10), { ok: true, value: '255' });
  assert.deepEqual(convertBase('255', 10, 2), { ok: true, value: '11111111' });
  assert.deepEqual(convertBase('11111111', 2, 16), { ok: true, value: 'ff' });
  assert.deepEqual(convertBase('777', 8, 10), { ok: true, value: '511' });
  assert.deepEqual(convertBase('z', 36, 10), { ok: true, value: '35' });
  assert.deepEqual(convertBase('35', 10, 36), { ok: true, value: 'z' });
  assert.deepEqual(convertBase('0', 10, 16), { ok: true, value: '0' });
  assert.deepEqual(convertBase('-FF', 16, 10), { ok: true, value: '-255' });
  assert.deepEqual(convertBase('+10', 10, 10), { ok: true, value: '10' });
  assert.deepEqual(convertBase('0xFF', 16, 10), { ok: true, value: '255' });
  assert.deepEqual(convertBase('0b1010', 2, 10), { ok: true, value: '10' });
  assert.deepEqual(convertBase('0o17', 8, 10), { ok: true, value: '15' });
  assert.deepEqual(convertBase('1 000', 10, 16), { ok: true, value: '3e8' });
});

test('convertBase: arbitrary precision beyond 2^53', () => {
  assert.deepEqual(convertBase('9007199254740993', 10, 16), { ok: true, value: '20000000000001' });
  assert.deepEqual(convertBase('1fffffffffffff', 16, 10), { ok: true, value: '9007199254740991' });
  const big = '123456789012345678901234567890';
  const hex = convertBase(big, 10, 16);
  assert.equal(hex.ok, true);
  if (hex.ok) assert.deepEqual(convertBase(hex.value, 16, 10), { ok: true, value: big });
});

test('convertBase: invalid digits, empty input and bad bases', () => {
  for (const [v, from, to] of [
    ['2', 2, 10],
    ['8', 8, 10],
    ['g', 16, 10],
    ['', 10, 16],
    ['-', 10, 16],
    ['10', 1, 10],
    ['10', 10, 37],
    ['10', 0, 10],
    ['10', 10, 2.5],
  ] as Array<[string, number, number]>) {
    assert.equal(convertBase(v, from, to).ok, false, `${v} base ${from}->${to}`);
  }
  const msg = convertBase('12g', 10, 2);
  assert.equal(msg.ok, false);
  if (!msg.ok) assert.match(msg.message, /"g"/);
});

/* ---------------- Subnet ---------------- */

test('parseIpv4 / intToIp', () => {
  assert.equal(parseIpv4('192.168.1.10'), 3232235786);
  assert.equal(parseIpv4('0.0.0.0'), 0);
  assert.equal(parseIpv4('255.255.255.255'), 4294967295);
  for (const bad of ['256.1.1.1', '1.2.3', '1.2.3.4.5', '01.2.3.4', 'a.b.c.d', ' 1.2.3.4 x', '']) assert.equal(parseIpv4(bad), null, bad);
  assert.equal(intToIp(3232235786), '192.168.1.10');
  assert.equal(intToIp(4294967295), '255.255.255.255');
});

test('subnetInfo: /24 typical private network', () => {
  const r = subnetInfo('192.168.1.10', 24);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const v = r.value;
  assert.equal(v.network, '192.168.1.0');
  assert.equal(v.broadcast, '192.168.1.255');
  assert.equal(v.mask, '255.255.255.0');
  assert.equal(v.wildcard, '0.0.0.255');
  assert.equal(v.firstHost, '192.168.1.1');
  assert.equal(v.lastHost, '192.168.1.254');
  assert.equal(v.totalAddresses, 256);
  assert.equal(v.usableHosts, 254);
  assert.equal(v.ipClass, 'C');
  assert.equal(v.isPrivate, true);
  assert.equal(v.binary, '11000000.10101000.00000001.00001010');
});

test('subnetInfo: /31, /32, /0, /8, /16, /28 and public ranges', () => {
  const a = subnetInfo('10.0.0.5', 31);
  assert.equal(a.ok && a.value.network, '10.0.0.4');
  assert.equal(a.ok && a.value.broadcast, '10.0.0.5');
  assert.equal(a.ok && a.value.usableHosts, 2);
  assert.equal(a.ok && a.value.firstHost, '10.0.0.4');
  assert.equal(a.ok && a.value.lastHost, '10.0.0.5');
  assert.equal(a.ok && a.value.ipClass, 'A');

  const b = subnetInfo('8.8.8.8', 32);
  assert.equal(b.ok && b.value.network, '8.8.8.8');
  assert.equal(b.ok && b.value.broadcast, '8.8.8.8');
  assert.equal(b.ok && b.value.usableHosts, 1);
  assert.equal(b.ok && b.value.isPrivate, false);

  const c = subnetInfo('0.0.0.0', 0);
  assert.equal(c.ok && c.value.totalAddresses, 4294967296);
  assert.equal(c.ok && c.value.usableHosts, 4294967294);
  assert.equal(c.ok && c.value.mask, '0.0.0.0');
  assert.equal(c.ok && c.value.wildcard, '255.255.255.255');

  const d = subnetInfo('172.20.5.9', 16);
  assert.equal(d.ok && d.value.network, '172.20.0.0');
  assert.equal(d.ok && d.value.broadcast, '172.20.255.255');
  assert.equal(d.ok && d.value.usableHosts, 65534);
  assert.equal(d.ok && d.value.isPrivate, true);

  assert.equal(subnetInfo('172.15.0.1', 16).ok && (subnetInfo('172.15.0.1', 16) as any).value.isPrivate, false);
  assert.equal(subnetInfo('172.31.255.1', 16).ok && (subnetInfo('172.31.255.1', 16) as any).value.isPrivate, true);
  assert.equal(subnetInfo('192.168.0.1', 16).ok && (subnetInfo('192.168.0.1', 16) as any).value.isPrivate, true);
  assert.equal(subnetInfo('192.167.0.1', 16).ok && (subnetInfo('192.167.0.1', 16) as any).value.isPrivate, false);
  assert.equal(subnetInfo('11.0.0.1', 8).ok && (subnetInfo('11.0.0.1', 8) as any).value.isPrivate, false);

  const e = subnetInfo('203.0.113.130', 28);
  assert.equal(e.ok && e.value.network, '203.0.113.128');
  assert.equal(e.ok && e.value.broadcast, '203.0.113.143');
  assert.equal(e.ok && e.value.usableHosts, 14);
  assert.equal(e.ok && e.value.firstHost, '203.0.113.129');
  assert.equal(e.ok && e.value.lastHost, '203.0.113.142');
});

test('subnetInfo: rejects invalid IP and CIDR', () => {
  assert.equal(subnetInfo('999.1.1.1', 24).ok, false);
  assert.equal(subnetInfo('1.2.3', 24).ok, false);
  assert.equal(subnetInfo('192.168.1.1', 33).ok, false);
  assert.equal(subnetInfo('192.168.1.1', -1).ok, false);
  assert.equal(subnetInfo('192.168.1.1', 24.5).ok, false);
  assert.equal(subnetInfo('', 24).ok, false);
});

/* ---------------- QR ---------------- */

/** Draw a QR matrix onto an RGBA buffer and decode it with jsQR (our own decoder). */
function roundTripQr(text: string, ec: 'L' | 'M' | 'Q' | 'H' = 'M'): string | null {
  const built = buildQrMatrix(text, ec);
  assert.equal(built.ok, true, `build failed for ${text}`);
  if (!built.ok) return null;
  const m = built.value;
  const scale = 4;
  const margin = 4;
  const dim = (m.size + margin * 2) * scale;
  const data = new Uint8ClampedArray(dim * dim * 4).fill(255);
  for (let r = 0; r < m.size; r++) {
    for (let c = 0; c < m.size; c++) {
      if (!m.modules[r][c]) continue;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const x = (c + margin) * scale + dx;
          const y = (r + margin) * scale + dy;
          const i = (y * dim + x) * 4;
          data[i] = 0;
          data[i + 1] = 0;
          data[i + 2] = 0;
        }
      }
    }
  }
  const res = jsQR(data, dim, dim);
  return res ? res.data : null;
}

test('buildQrMatrix + jsQR round-trip: URL, plain text and UTF-8 Chinese/emoji', () => {
  assert.equal(roundTripQr('https://codetiny.org/'), 'https://codetiny.org/');
  assert.equal(roundTripQr('Hello QR 123'), 'Hello QR 123');
  assert.equal(roundTripQr('你好，CodeTiny 👋'), '你好，CodeTiny 👋');
  assert.equal(roundTripQr('https://codetiny.org/qr-code-generator/', 'H'), 'https://codetiny.org/qr-code-generator/');
});

test('buildQrMatrix: matrix is square, has finder patterns, EC level changes density; SVG is well-formed', () => {
  const m1 = buildQrMatrix('hello', 'L');
  const m4 = buildQrMatrix('hello', 'H');
  assert.equal(m1.ok && m4.ok, true);
  if (!m1.ok || !m4.ok) return;
  assert.equal(m1.value.modules.length, m1.value.size);
  for (const row of m1.value.modules) assert.equal(row.length, m1.value.size);
  // top-left finder pattern: 7x7 dark border with a 3x3 dark centre
  for (const [r, c] of [[0, 0], [0, 6], [6, 0], [3, 3], [6, 6]] as Array<[number, number]>) {
    assert.equal(m1.value.modules[r][c], true);
  }
  assert.equal(m1.value.modules[1][1], false);
  assert.ok(m4.value.size >= m1.value.size);
  const svg = qrToSvg(m1.value);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /<path d="M\d+ \d+h8v8h-8z/);
  assert.ok(svg.endsWith('</svg>'));
  assert.equal((svg.match(/M\d+/g) || []).length, m1.value.modules.flat().filter(Boolean).length);
});

test('buildQrMatrix: empty input and over-long input return errors instead of throwing', () => {
  assert.equal(buildQrMatrix('').ok, false);
  const huge = buildQrMatrix('a'.repeat(5000), 'H');
  assert.equal(huge.ok, false);
});

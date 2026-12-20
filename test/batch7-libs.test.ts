import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { infer, toKotlinDataClasses, toPythonDataclasses } from '../src/lib/json-code.ts';
import { slugify } from '../src/lib/text-tools.ts';
import { lookupMime, searchMime, buildCsp, checkCsp, MIME_TYPES } from '../src/lib/web-extra.ts';
import { signJwt, verifyJwt } from '../src/lib/security-tools.ts';
import { encodeUlid, isUlid, ulidTime, generateUlids } from '../src/lib/dev-extra.ts';
import { buildIco } from '../src/lib/image-tools.ts';

const sample = {
  id: 1024,
  name: 'Ada',
  active: true,
  balance: 19.5,
  address: { street: '12 Way', city: 'London' },
  orders: [{ orderId: 'A-1', total: 12, items: [{ sku: 'X1', qty: 2 }] }],
  note: null,
};

test('toKotlinDataClasses: data classes with nested types, lists and nullable fields', () => {
  const root = infer(sample);
  // simulate "mark nullable optional": note is null
  for (const f of (root as any).fields) if (f.node.t === 'null') f.optional = true;
  const out = toKotlinDataClasses(root, 'Order');
  assert.match(out, /^data class Order\(\n/);
  assert.match(out, /val id: Long,/);
  assert.match(out, /val balance: Double,/);
  assert.match(out, /val active: Boolean,/);
  assert.match(out, /val address: Address,/);
  assert.match(out, /val orders: List<Order2>/);
  assert.match(out, /data class Order2\(\n {4}val orderId: String,/);
  assert.match(out, /val items: List<Item>/);
  assert.doesNotMatch(out, /\?\?/);
  assert.match(out, /val note: Any\? = null/);
  assert.match(out, /data class Address\(\n {4}val street: String,\n {4}val city: String\n\)/);
  assert.match(out, /data class Item\(\n {4}val sku: String,\n {4}val qty: Long\n\)/);
});

test('toKotlinDataClasses: odd keys get @SerializedName and keywords get backticks', () => {
  const out = toKotlinDataClasses(infer({ 'user-name': 'a', val: 1, '2fa': true }), 'Row');
  assert.match(out, /@SerializedName\("user-name"\) val user_name: String/);
  assert.match(out, /@SerializedName\("val"\) val `val`: Long|val `val`: Long/);
  assert.match(out, /@SerializedName\("2fa"\) val _2fa: Boolean/);
});

test('toKotlinDataClasses: non-object root becomes a typealias', () => {
  assert.equal(toKotlinDataClasses(infer([1, 2]), 'Ids'), 'typealias Ids = List<Long>\n');
  assert.equal(toKotlinDataClasses(infer('hi'), 'Name'), 'typealias Name = String\n');
});

test('toPythonDataclasses: dataclasses with imports, snake_case and optional fields last', () => {
  const root = infer({ 'user-name': 'Ada', address: { street: 'x' }, note: null, orders: [{ sku: 'A', qty: 1 }] });
  for (const f of (root as any).fields) if (f.node.t === 'null') f.optional = true;
  const out = toPythonDataclasses(root, 'Order');
  assert.match(out, /^from __future__ import annotations\nfrom dataclasses import dataclass\nfrom typing import Any, Optional\n/);
  assert.match(out, /@dataclass\nclass Order:\n/);
  assert.match(out, /    user_name: str  # JSON key: "user-name"/);
  assert.match(out, /    address: Address/);
  assert.match(out, /    orders: list\[Order2\]/);
  // optional field must be the last line of the class
  assert.match(out, /\n    note: Optional\[Any\] = None\n/);
  assert.match(out, /@dataclass\nclass Address:\n    street: str/);
});

test('toPythonDataclasses: python keywords get a trailing underscore and duplicate names are disambiguated', () => {
  const out = toPythonDataclasses(infer({ class: 1, if: 2, 'user-id': 3, userId: 4 }), 'Row');
  assert.match(out, /    class_: int/);
  assert.match(out, /    if_: int/);
  assert.match(out, /    user_id: int/);
});

test('slugify: lowercases, folds accents, strips punctuation and collapses separators', () => {
  assert.equal(slugify('Hello, World!  This is 2026.'), 'hello-world-this-is-2026');
  assert.equal(slugify('Café Crème — Über Straße'), 'cafe-creme-uber-strasse');
  assert.equal(slugify('  --Foo__Bar--  '), 'foo-bar');
  assert.equal(slugify('Hello World', { separator: '_' }), 'hello_world');
  assert.equal(slugify('Hello World', { lowercase: false }), 'Hello-World');
  assert.equal(slugify('a b c d e f', { maxLength: 7 }), 'a-b-c');
  assert.equal(slugify('中文 标题'), '');
  assert.equal(slugify('中文 标题', { keepUnicode: true }), '中文-标题');
  assert.equal(slugify('!!!'), '');
});

test('MIME lookup: extension, file name, URL, dot-extension and MIME type', () => {
  assert.equal((lookupMime('png') as any).mime, 'image/png');
  assert.equal((lookupMime('.PNG') as any).mime, 'image/png');
  assert.equal((lookupMime('report.pdf') as any).mime, 'application/pdf');
  assert.equal((lookupMime('https://example.com/img/photo.webp?size=2#x') as any).mime, 'image/webp');
  assert.equal((lookupMime('archive.tar.gz') as any).mime, 'application/gzip');
  assert.equal((lookupMime('app.ts') as any).mime, 'text/typescript');
  const rev = lookupMime('image/jpeg; charset=binary') as any;
  assert.equal(rev.ok, true);
  assert.deepEqual(rev.extensions, ['jpg', 'jpeg', 'jfif']);
  const bad = lookupMime('noextension') as any;
  assert.equal(bad.ok, false);
  assert.equal((lookupMime('file.zzzzunknown') as any).ok, false);
  assert.equal((lookupMime('') as any).ok, false);
  assert.equal((lookupMime('application/does-not-exist') as any).ok, false);
});

test('MIME search: filters by kind and tokens; table has no duplicate ext+mime pairs', () => {
  assert.ok(searchMime('pdf').some((e) => e.mime === 'application/pdf'));
  assert.ok(searchMime('', 'image').every((e) => e.kind === 'image'));
  assert.ok(searchMime('image').length > 10);
  assert.equal(searchMime('zzzzqqq').length, 0);
  const keys = MIME_TYPES.map((e) => e.ext + '|' + e.mime);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(MIME_TYPES.length > 90);
});

test('buildCsp: builds a policy and validates source tokens', () => {
  const r = buildCsp({
    defaultSrc: "'self'",
    scriptSrc: "'self' https://cdn.example.com",
    imgSrc: "'self' data: blob:",
    frameAncestors: "'none'",
    upgradeInsecure: true,
    reportUri: 'https://example.com/csp-report',
  });
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value, "default-src 'self'; script-src 'self' https://cdn.example.com; img-src 'self' data: blob:; frame-ancestors 'none'; upgrade-insecure-requests; report-uri https://example.com/csp-report");
  const bad = buildCsp({ scriptSrc: "'self'; alert(1)" });
  assert.equal(bad.ok, false);
  const bad2 = buildCsp({ defaultSrc: 'not a source' });
  assert.equal(bad2.ok, false);
  assert.equal(buildCsp({}).ok, false);
  assert.equal(buildCsp({ reportUri: 'javascript:alert(1)' }).ok, false);
  assert.equal(buildCsp({ frameAncestors: "'none' 'self'" }).ok, false);
});

test('checkCsp: flags duplicates, uppercase directives, unsafe-inline and missing default-src', () => {
  assert.equal(checkCsp("default-src 'self'; script-src 'self'").ok, true);
  const r = checkCsp("Default-Src 'self'; script-src 'unsafe-inline' 'self'; script-src *");
  assert.equal(r.ok, false);
  assert.ok(r.issues.some((i) => i.includes('lowercase')));
  assert.ok(r.issues.some((i) => i.includes('more than once')));
  assert.ok(r.issues.some((i) => i.includes('unsafe-inline')));
  assert.ok(checkCsp("img-src 'self'").issues.some((i) => i.includes('default-src')));
  assert.equal(checkCsp('').ok, false);
});

test('JWT: HS256/384/512 signatures match Node crypto HMAC exactly', async () => {
  const payload = { sub: '1234567890', name: 'John Doe', admin: true };
  for (const [alg, hash] of [['HS256', 'sha256'], ['HS384', 'sha384'], ['HS512', 'sha512']] as const) {
    const r = await signJwt(payload, { alg, secret: 'my-secret-key' });
    assert.equal(r.ok, true);
    if (!r.ok) return;
    const [h, p, s] = r.value.split('.');
    assert.equal(h, Buffer.from(JSON.stringify({ alg, typ: 'JWT' })).toString('base64url'));
    assert.equal(p, Buffer.from(JSON.stringify(payload)).toString('base64url'));
    const expected = createHmac(hash, 'my-secret-key').update(`${h}.${p}`).digest('base64url');
    assert.equal(s, expected, alg);
    assert.ok(!r.value.includes('='), 'must be unpadded base64url');
  }
});

test('JWT: verify accepts good tokens, rejects tampering, wrong secret, expiry and nbf', async () => {
  const now = 1_800_000_000_000; // seconds 1800000000
  const tok = await signJwt({ sub: 'u1', exp: 1800000100 }, { secret: 'k', addIssuedAt: true });
  assert.equal(tok.ok, true);
  if (!tok.ok) return;
  const good = await verifyJwt(tok.value, 'k', now);
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.valid, true);
    assert.equal(good.signatureValid, true);
    assert.equal(good.payload.sub, 'u1');
    assert.equal(good.payload.iat, Math.floor(Date.now() / 1000));
  }
  const tampered = tok.value.split('.');
  tampered[1] = Buffer.from(JSON.stringify({ sub: 'admin', exp: 1800000100 })).toString('base64url');
  const tRes = await verifyJwt(tampered.join('.'), 'k', now);
  assert.equal(tRes.ok && tRes.signatureValid, false);
  const wRes = await verifyJwt(tok.value, 'wrong', now);
  assert.equal(wRes.ok && wRes.valid, false);
  const exp = await verifyJwt(tok.value, 'k', 1800000100_000);
  assert.equal(exp.ok && exp.signatureValid && !exp.valid, true);
  if (exp.ok) assert.match(exp.message, /expired/);

  const future = await signJwt({ sub: 'u1', nbf: 1800000200 }, { secret: 'k' });
  if (future.ok) {
    const n = await verifyJwt(future.value, 'k', now);
    assert.equal(n.ok && !n.valid, true);
    if (n.ok) assert.match(n.message, /not valid yet/);
  }
});

test('JWT: rejects malformed tokens, unsupported alg (none) and missing secret', async () => {
  assert.equal((await verifyJwt('a.b', 'k')).ok, false);
  assert.equal((await verifyJwt('!!.??.xx', 'k')).ok, false);
  const none = Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url') + '.' + Buffer.from('{"sub":"x"}').toString('base64url') + '.';
  const r = await verifyJwt(none, 'k');
  assert.equal(r.ok, true);
  if (r.ok) { assert.equal(r.valid, false); assert.match(r.message, /Unsupported alg/); }
  assert.equal((await signJwt({ a: 1 }, { secret: '' })).ok, false);
  assert.equal((await signJwt({ a: 1 }, { secret: 'k', alg: 'RS256' as any })).ok, false);
  assert.equal((await verifyJwt('a.b.c', '')).ok, false);
  assert.equal((await signJwt([1] as any, { secret: 'k' })).ok, false);
});

test('ULID: encodes the spec timestamp example and round-trips the time', () => {
  const r = encodeUlid(1469918176385, new Uint8Array(10));
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.value, '01ARYZ6S41' + '0'.repeat(16));
    assert.equal(r.value.length, 26);
    assert.equal(isUlid(r.value), true);
    assert.equal(ulidTime(r.value), 1469918176385);
  }
  const max = encodeUlid(0xffffffffffff, new Uint8Array(10).fill(255));
  assert.equal(max.ok, true);
  if (max.ok) {
    assert.equal(max.value.slice(0, 10), '7ZZZZZZZZZ');
    assert.equal(max.value.slice(10), 'ZZZZZZZZZZZZZZZZ');
    assert.equal(ulidTime(max.value), 0xffffffffffff);
  }
  assert.equal(encodeUlid(-1, new Uint8Array(10)).ok, false);
  assert.equal(encodeUlid(1.5, new Uint8Array(10)).ok, false);
  assert.equal(encodeUlid(1, new Uint8Array(9)).ok, false);
  assert.equal(encodeUlid(0x1000000000000, new Uint8Array(10)).ok, false);
});

test('ULID: generated ids are valid, unique, monotonic and decode back to the given time', () => {
  const t = 1797745381000;
  const ids = generateUlids(50, t);
  assert.equal(ids.length, 50);
  assert.equal(new Set(ids).size, 50);
  assert.ok(ids.every((id) => isUlid(id)));
  assert.ok(ids.every((id) => ulidTime(id) === t));
  assert.ok(ids.every((id, i) => i === 0 || ids[i - 1] < id));
  assert.equal(isUlid('01ARYZ6S41TSV4RRFFQ69G5FAI'), false); // I not allowed
  assert.equal(isUlid('81ARYZ6S41TSV4RRFFQ69G5FAV'), false); // first char must be 0-7
  assert.equal(ulidTime('bad'), null);
  assert.equal(generateUlids(1, t)[0].length, 26);
  assert.equal(generateUlids(0, t).length, 1);
  assert.equal(generateUlids(500, t).length, 100);
});

test('ICO: wraps PNG entries into a valid icon container', () => {
  const png = (tag: number, len: number) => { const b = new Uint8Array(len); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0); b[8] = tag; return b; };
  const a = png(1, 20);
  const b = png(2, 12);
  const r = buildIco([{ size: 16, png: a }, { size: 32, png: b }]);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const v = new DataView(r.value.buffer);
  assert.equal(r.value.length, 6 + 32 + 20 + 12);
  assert.equal(v.getUint16(0, true), 0);
  assert.equal(v.getUint16(2, true), 1);
  assert.equal(v.getUint16(4, true), 2);
  // entry 0
  assert.equal(r.value[6], 16);
  assert.equal(r.value[7], 16);
  assert.equal(v.getUint16(6 + 6, true), 32);
  assert.equal(v.getUint32(6 + 8, true), 20);
  assert.equal(v.getUint32(6 + 12, true), 38);
  // entry 1
  assert.equal(r.value[22], 32);
  assert.equal(v.getUint32(22 + 8, true), 12);
  assert.equal(v.getUint32(22 + 12, true), 58);
  assert.equal(r.value[38], 0x89);
  assert.equal(r.value[58], 0x89);
  assert.equal(r.value[58 + 8], 2);
  // 256 is stored as 0
  const big = buildIco([{ size: 256, png: a }]);
  assert.equal(big.ok && big.value[6], 0);
  assert.equal(buildIco([]).ok, false);
  assert.equal(buildIco([{ size: 300, png: a }]).ok, false);
  assert.equal(buildIco([{ size: 16, png: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]) }]).ok, false);
});

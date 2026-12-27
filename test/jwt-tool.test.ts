import test from 'node:test';
import assert from 'node:assert/strict';
import { createPublicKey } from 'node:crypto';
import {
  JwtError,
  JWT_SAMPLES,
  algInfo,
  b64UrlToBytes,
  bytesToB64Url,
  certificateToSpki,
  decodeJwtToken,
  formatRelative,
  formatUtc,
  headerNotes,
  normalizeToken,
  pkcs1ToSpki,
  verificationSnippets,
  verifyJwtSignature,
} from '../src/lib/jwt-tool.ts';

const NOW = Date.UTC(2026, 11, 27, 2, 0, 0); // 2026-12-27 02:00 UTC
const SAMPLE = Object.fromEntries(JWT_SAMPLES.map((s) => [s.id, s]));
const DEMO_SECRET = SAMPLE.hs256.key as string;
const DEMO_PUB = SAMPLE.rs256.key as string;

const CERT_PEM = `-----BEGIN CERTIFICATE-----
MIICrDCCAZQCCQD8ExzHZN9pmjANBgkqhkiG9w0BAQsFADAYMRYwFAYDVQQDDA1j
b2RldGlueS1kZW1vMB4XDTI2MTIyNzAxMzEwOFoXDTM2MTIyNDAxMzEwOFowGDEW
MBQGA1UEAwwNY29kZXRpbnktZGVtbzCCASIwDQYJKoZIhvcNAQEBBQADggEPADCC
AQoCggEBAOAW8k0WLYvcd1e0DeHkk1rJOGNygQQJJPsfxiIvZSmwIlHXtiG4rFZ/
NMvPS6lPjqPoCew2YFCg0Kf4xivznBKqmx8/fpnqM4xexlt7ap/HoNEXCy5KhvI0
Fn49UXkgwZY1ohNXjkmFL332gLZYG67CarOs60ZYdhYcJIT4O7YTmCIB10l0TT8B
0ZTstm1dC5XLFE4hp/TN/3IQ2v6qPd7NwQe8alecbX2HBciEAo4rlgFk7eVquwsy
OsYIcIl6rPsC9fVj1XIy4rq0Hm9lhx+c13WpwaJtiX/WAqbrTqwaRa/F/jvf5bYx
O71PpYw4/OFJ4VZrgfkZuP/1C1PfYl8CAwEAATANBgkqhkiG9w0BAQsFAAOCAQEA
VgSGmm8lvwGWRdrXP4PxRYbydVq0LQcgnSNeO16avACW1hygF9zEuB/OxqW250+o
ee1DL46N4ECDSJ9vF54IkObW04U/C0c/7yx0VFE+RwS1BZTsBL44hUfekxp1ULgB
FyDKcQUwuoZPUO03bV+q8WMPCe3FXi28xgdEeUvUdwRJDwpAsFCq+2LnIvFqWZCg
1XAkA3Kwo8vTRFJo9aKwNFDMYQgZ4mrYB8uP5IpnBDj2IvPjfjUa4aHybfvF5x26
nS5vs98BtchZ9jBBbRgQpDx1vW+DBCIyK9wA7f3C6IPmdZ1RasfoiqfB2hNhsKPa
xbTCdz6kBCcMsp7ylcpxbQ==
-----END CERTIFICATE-----`;

/* ---------------- decode ---------------- */

test('decode: valid HS256 sample', () => {
  const d = decodeJwtToken(SAMPLE.hs256.token, NOW);
  assert.equal(d.alg, 'HS256');
  assert.equal(d.typ, 'JWT');
  assert.equal(d.algInfo.family, 'hmac');
  assert.equal(d.algInfo.hash, 'SHA-256');
  assert.equal(d.unsigned, false);
  assert.equal(d.validity.state, 'valid');
  assert.equal(d.validity.badge, 'Valid');
  assert.match(d.validity.message, /2030-01-01 00:00:00 UTC/);
  const exp = d.claims.find((c) => c.key === 'exp')!;
  assert.equal(exp.standard, true);
  assert.equal(exp.title, 'Expiration time');
  assert.equal(exp.time!.utc, '2030-01-01 00:00:00 UTC');
  assert.deepEqual(exp.tag, { text: 'valid', tone: 'ok' });
  const role = d.claims.find((c) => c.key === 'role')!;
  assert.equal(role.standard, false);
  assert.equal(role.title, 'Custom claim');
  assert.equal(d.headerJson.includes('"alg": "HS256"'), true);
  assert.equal(d.warnings.length, 0);
});

test('decode: expired sample is still structurally valid', () => {
  const d = decodeJwtToken(SAMPLE.expired.token, NOW);
  assert.equal(d.validity.state, 'expired');
  assert.equal(d.validity.tone, 'bad');
  assert.match(d.validity.message, /^Expired 6 years ago \(2020-09-13 13:26:40 UTC\)\.$/);
  const exp = d.claims.find((c) => c.key === 'exp')!;
  assert.deepEqual(exp.tag, { text: 'expired', tone: 'bad' });
});

test('decode: alg none sample is flagged unsigned', () => {
  const d = decodeJwtToken(SAMPLE.none.token, NOW);
  assert.equal(d.unsigned, true);
  assert.equal(d.alg, 'none');
  assert.equal(d.algInfo.family, 'none');
  assert.ok(d.warnings.some((w) => /alg is “none”/.test(w)));
});

test('decode: RS256 sample exposes kid, aud and algorithm info', () => {
  const d = decodeJwtToken(SAMPLE.rs256.token, NOW);
  assert.equal(d.alg, 'RS256');
  assert.equal(d.kid, 'demo-2026');
  assert.equal(d.algInfo.family, 'rsa');
  const aud = d.claims.find((c) => c.key === 'aud')!;
  assert.equal(aud.value, 'https://api.example.com');
  assert.equal(d.validity.state, 'valid');
});

test('normalizeToken strips Bearer, quotes and line breaks', () => {
  const tok = SAMPLE.hs256.token;
  assert.equal(normalizeToken(tok), tok);
  assert.equal(normalizeToken('Bearer ' + tok), tok);
  assert.equal(normalizeToken('bearer  ' + tok.replace(/\./g, '.\n')), tok);
  assert.equal(normalizeToken('  "' + tok + '"  '), tok);
  assert.equal(normalizeToken(''), '');
});

test('decode: structural error messages are specific', () => {
  const code = (fn: () => unknown): string => {
    try {
      fn();
      return 'NO_ERROR';
    } catch (e) {
      return e instanceof JwtError ? e.code + ':' + e.message : 'OTHER';
    }
  };
  assert.match(code(() => decodeJwtToken('', NOW)), /^empty:Paste a JWT first/);
  assert.match(code(() => decodeJwtToken('hello', NOW)), /^parts:.*found 1/);
  assert.match(code(() => decodeJwtToken('aaa.bbb', NOW)), /^parts:Only 2 of 3 parts/);
  assert.match(code(() => decodeJwtToken('a.b.c.d', NOW)), /^parts:Found 4 dot-separated parts/);
  assert.match(code(() => decodeJwtToken('a.b.c.d.e', NOW)), /^jwe:.*JWE/);
  const jweReal = 'eyJhbGciOiJSU0EtT0FFUCIsImVuYyI6IkEyNTZHQ00ifQ.abc.def.ghi.jkl';
  assert.match(code(() => decodeJwtToken(jweReal, NOW)), /JWE.*alg: RSA-OAEP, enc: A256GCM/);
  assert.match(code(() => decodeJwtToken('eyJhbGci$OiJIUzI1NiJ9.eyJhIjoxfQ.sig', NOW)), /^header:Header isn’t valid Base64URL — illegal character/);
  // valid base64url but not JSON
  const notJson = bytesToB64Url(new TextEncoder().encode('not json'));
  assert.match(code(() => decodeJwtToken(`${notJson}.${notJson}.sig`, NOW)), /^header:Header isn’t valid JSON/);
  // JSON array instead of object
  const arr = bytesToB64Url(new TextEncoder().encode('[1,2]'));
  assert.match(code(() => decodeJwtToken(`${arr}.${arr}.sig`, NOW)), /must be a JSON object/);
  // payload error is labelled as payload
  const h = bytesToB64Url(new TextEncoder().encode('{"alg":"HS256"}'));
  assert.match(code(() => decodeJwtToken(`${h}.${notJson}.sig`, NOW)), /^payload:Payload isn’t valid JSON/);
  // empty payload segment
  assert.match(code(() => decodeJwtToken(`${h}..sig`, NOW)), /^payload:The payload part is empty/);
  // signature with illegal characters
  assert.match(code(() => decodeJwtToken(`${h}.${h}.si$g`, NOW)), /^signature:The signature part isn’t valid Base64URL/);
});

test('decode: time edge cases — nbf in future, no exp, non-numeric exp', () => {
  const enc = (o: unknown) => bytesToB64Url(new TextEncoder().encode(JSON.stringify(o)));
  const mk = (payload: Record<string, unknown>) => `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc(payload)}.sig`;
  const future = Math.floor(NOW / 1000) + 3600;
  const nbf = decodeJwtToken(mk({ nbf: future }), NOW);
  assert.equal(nbf.validity.state, 'not-yet');
  assert.match(nbf.validity.message, /Not valid before .* \(in 1 hour\)/);
  assert.ok(nbf.warnings.some((w) => w.startsWith('No exp claim')));

  const noExp = decodeJwtToken(mk({ sub: 'u1' }), NOW);
  assert.equal(noExp.validity.state, 'no-expiry');
  assert.equal(noExp.validity.tone, 'warn');
  assert.ok(noExp.warnings.some((w) => w.startsWith('No exp claim')));

  const strExp = decodeJwtToken(mk({ exp: '1893456000' }), NOW);
  assert.equal(strExp.validity.state, 'no-expiry');
  assert.ok(strExp.warnings.some((w) => /exp is not a number/.test(w)));

  // expired wins over a future nbf
  const both = decodeJwtToken(mk({ exp: 1600000000, nbf: future }), NOW);
  assert.equal(both.validity.state, 'expired');

  const noAlg = decodeJwtToken(`${enc({ typ: 'JWT' })}.${enc({ a: 1 })}.sig`, NOW);
  assert.ok(noAlg.warnings.some((w) => /no “alg” field/.test(w)));
  assert.equal(noAlg.algInfo.family, 'unknown');

  const jku = decodeJwtToken(`${enc({ alg: 'RS256', jku: 'https://evil.example/jwks.json' })}.${enc({ a: 1 })}.sig`, NOW);
  assert.ok(jku.warnings.some((w) => /jku/.test(w)));
});

test('formatUtc and formatRelative', () => {
  assert.equal(formatUtc(Date.UTC(2030, 0, 1, 0, 0, 0)), '2030-01-01 00:00:00 UTC');
  assert.equal(formatRelative(NOW + 30000, NOW), 'in 30 seconds');
  assert.equal(formatRelative(NOW - 60000, NOW), '1 minute ago');
  assert.equal(formatRelative(NOW + 600, NOW), 'in a moment');
  assert.equal(formatRelative(NOW - 100, NOW), 'just now');
  assert.equal(formatRelative(NOW + 7200000, NOW), 'in 2 hours');
});

test('algInfo, headerNotes and snippets', () => {
  assert.equal(algInfo('HS512').hash, 'SHA-512');
  assert.equal(algInfo('RS256').family, 'rsa');
  assert.equal(algInfo('PS384').family, 'pss');
  assert.equal(algInfo('ES512').family, 'ecdsa');
  assert.equal(algInfo('EdDSA').family, 'eddsa');
  assert.equal(algInfo('none').family, 'none');
  assert.equal(algInfo('XY123').family, 'unknown');
  assert.equal(algInfo('').label, 'No algorithm');

  const notes = headerNotes({ alg: 'HS256', typ: 'JWT', kid: 'k1', custom: 1 });
  assert.equal(notes.find((n) => n.key === 'kid')!.note, 'Key ID — tells the verifier which key to use.');
  assert.equal(notes.find((n) => n.key === 'custom')!.note, 'Additional header parameter.');

  const hs = verificationSnippets('HS256');
  assert.deepEqual(hs.map((s) => s.id), ['node', 'python', 'java', 'go']);
  assert.ok(hs.every((s) => s.code.includes('HS256')));
  assert.ok(hs.find((s) => s.id === 'node')!.code.includes("algorithms: ['HS256']"));
  assert.ok(hs.find((s) => s.id === 'python')!.code.includes('algorithms=["HS256"]'));
  const rs = verificationSnippets('RS256');
  assert.ok(rs.find((s) => s.id === 'go')!.code.includes('ParseRSAPublicKeyFromPEM'));
  assert.ok(rs.find((s) => s.id === 'go')!.code.includes('"RS256"'));
  assert.equal(verificationSnippets('none').length, 0);
  assert.equal(verificationSnippets('nope').length, 0);
});

/* ---------------- verification: HMAC ---------------- */

test('verify: known jwt.io HS256 vector', async () => {
  const io =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
  const ok = await verifyJwtSignature(io, 'your-256-bit-secret');
  assert.equal(ok.status, 'verified');
  assert.equal(ok.headline, 'Signature verified');
  assert.ok(ok.warning && /only 19 bytes/.test(ok.warning));

  const bad = await verifyJwtSignature(io, 'wrong-secret');
  assert.equal(bad.status, 'invalid');
  assert.equal(bad.headline, 'Invalid signature');
});

test('verify: HS256 demo sample with plain and Base64 secret', async () => {
  const ok = await verifyJwtSignature(SAMPLE.hs256.token, DEMO_SECRET);
  assert.equal(ok.status, 'verified');
  assert.equal(ok.warning, undefined);

  const b64 = Buffer.from(DEMO_SECRET).toString('base64');
  const okB64 = await verifyJwtSignature(SAMPLE.hs256.token, b64, { encoding: 'base64' });
  assert.equal(okB64.status, 'verified');

  const wrongB64 = await verifyJwtSignature(SAMPLE.hs256.token, 'not*base64', { encoding: 'base64' });
  assert.equal(wrongB64.status, 'error');
  assert.match(wrongB64.detail, /isn’t valid Base64/);

  // tampered payload → invalid
  const parts = SAMPLE.hs256.token.split('.');
  const tamperedPayload = bytesToB64Url(new TextEncoder().encode('{"sub":"1234567890","name":"Mallory","iat":1700000000,"exp":1893456000}'));
  const tampered = `${parts[0]}.${tamperedPayload}.${parts[2]}`;
  const bad = await verifyJwtSignature(tampered, DEMO_SECRET);
  assert.equal(bad.status, 'invalid');
});

test('verify: guard rails — empty key, PEM given for HS, alg none, unknown alg', async () => {
  const empty = await verifyJwtSignature(SAMPLE.hs256.token, '   ');
  assert.equal(empty.status, 'error');
  assert.equal(empty.headline, 'Enter a key first');
  assert.match(empty.detail, /shared secret/);

  const pemForHs = await verifyJwtSignature(SAMPLE.hs256.token, DEMO_PUB);
  assert.equal(pemForHs.status, 'error');
  assert.match(pemForHs.headline, /HS256 uses a shared secret/);

  const none = await verifyJwtSignature(SAMPLE.none.token, 'anything');
  assert.equal(none.status, 'unsigned');
  assert.match(none.headline, /Unsigned token/);

  const enc = (o: unknown) => bytesToB64Url(new TextEncoder().encode(JSON.stringify(o)));
  const unknown = await verifyJwtSignature(`${enc({ alg: 'XX999' })}.${enc({ a: 1 })}.sig`, 'key');
  assert.equal(unknown.status, 'error');
  assert.equal(unknown.headline, 'Unsupported algorithm');

  const broken = await verifyJwtSignature('a.b', 'key');
  assert.equal(broken.status, 'error');
  assert.match(broken.detail, /Only 2 of 3 parts/);
});

/* ---------------- verification: RSA sample ---------------- */

test('verify: RS256 sample with SPKI PEM, PKCS#1 PEM, certificate, JWK and JWKS', async () => {
  const ok = await verifyJwtSignature(SAMPLE.rs256.token, DEMO_PUB);
  assert.equal(ok.status, 'verified');

  // PKCS#1 "RSA PUBLIC KEY" form
  const pkcs1 = createPublicKey(DEMO_PUB).export({ type: 'pkcs1', format: 'pem' }).toString();
  assert.match(pkcs1, /BEGIN RSA PUBLIC KEY/);
  const okPkcs1 = await verifyJwtSignature(SAMPLE.rs256.token, pkcs1);
  assert.equal(okPkcs1.status, 'verified');

  // X.509 certificate
  const okCert = await verifyJwtSignature(SAMPLE.rs256.token, CERT_PEM);
  assert.equal(okCert.status, 'verified');

  // single JWK
  const jwk = createPublicKey(DEMO_PUB).export({ format: 'jwk' }) as Record<string, unknown>;
  const okJwk = await verifyJwtSignature(SAMPLE.rs256.token, JSON.stringify(jwk));
  assert.equal(okJwk.status, 'verified');

  // JWKS picks the matching kid
  const jwks = JSON.stringify({ keys: [{ ...jwk, kid: 'other-key' }, { ...jwk, kid: 'demo-2026' }] });
  const okJwks = await verifyJwtSignature(SAMPLE.rs256.token, jwks);
  assert.equal(okJwks.status, 'verified');

  const wrongKid = JSON.stringify({ keys: [{ ...jwk, kid: 'other-key' }] });
  const badKid = await verifyJwtSignature(SAMPLE.rs256.token, wrongKid);
  assert.equal(badKid.status, 'error');
  assert.match(badKid.detail, /No key in this JWKS matches kid “demo-2026”.*other-key/);

  // tampered payload → invalid signature
  const [h, , s] = SAMPLE.rs256.token.split('.');
  const p2 = bytesToB64Url(new TextEncoder().encode('{"sub":"admin","exp":1893456000}'));
  const bad = await verifyJwtSignature(`${h}.${p2}.${s}`, DEMO_PUB);
  assert.equal(bad.status, 'invalid');

  // guard rails
  const secretForRs = await verifyJwtSignature(SAMPLE.rs256.token, DEMO_SECRET);
  assert.equal(secretForRs.status, 'error');
  assert.match(secretForRs.headline, /RS256 needs a public key/);

  const privLike = await verifyJwtSignature(
    SAMPLE.rs256.token,
    '-----BEGIN PRIVATE KEY-----\nMIIB\n-----END PRIVATE KEY-----',
  );
  assert.equal(privLike.status, 'error');
  assert.match(privLike.detail, /private key/);

  const garbagePem = await verifyJwtSignature(SAMPLE.rs256.token, '-----BEGIN PUBLIC KEY-----\nAAAA\n-----END PUBLIC KEY-----');
  assert.equal(garbagePem.status, 'error');
  assert.match(garbagePem.headline, /doesn’t fit RS256/);

  const badJson = await verifyJwtSignature(SAMPLE.rs256.token, '{not json');
  assert.equal(badJson.status, 'error');
  assert.match(badJson.detail, /isn’t valid JSON/);
});

/* ---------------- verification: generated keys for other algorithms ---------------- */

const enc = (o: unknown) => bytesToB64Url(new TextEncoder().encode(JSON.stringify(o)));
const toPem = (label: string, der: ArrayBuffer | Uint8Array) => {
  const b64 = Buffer.from(der instanceof Uint8Array ? der : new Uint8Array(der)).toString('base64');
  const lines = b64.match(/.{1,64}/g) || [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----`;
};

test('verify: HS384 / HS512', async () => {
  const subtle = globalThis.crypto.subtle;
  for (const [alg, hash, hashName] of [
    ['HS384', 'SHA-384', 'sha384'],
    ['HS512', 'SHA-512', 'sha512'],
  ] as const) {
    const secret = 'k'.repeat(64);
    const input = `${enc({ alg, typ: 'JWT' })}.${enc({ sub: 'u', iat: 1700000000 })}`;
    const key = await subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash }, false, ['sign']);
    const sig = await subtle.sign('HMAC', key, new TextEncoder().encode(input));
    const token = `${input}.${bytesToB64Url(new Uint8Array(sig))}`;
    const d = decodeJwtToken(token, NOW);
    assert.equal(d.algInfo.hash, 'SHA-' + hashName.slice(3));
    assert.equal((await verifyJwtSignature(token, secret)).status, 'verified');
    assert.equal((await verifyJwtSignature(token, secret + 'x')).status, 'invalid');
  }
});

test('verify: RS256/RS384/RS512 and PS256 generated keys', async () => {
  const subtle = globalThis.crypto.subtle;
  const cases: [string, 'RSASSA-PKCS1-v1_5' | 'RSA-PSS', 'SHA-256' | 'SHA-384' | 'SHA-512'][] = [
    ['RS256', 'RSASSA-PKCS1-v1_5', 'SHA-256'],
    ['RS384', 'RSASSA-PKCS1-v1_5', 'SHA-384'],
    ['RS512', 'RSASSA-PKCS1-v1_5', 'SHA-512'],
    ['PS256', 'RSA-PSS', 'SHA-256'],
  ];
  for (const [alg, name, hash] of cases) {
    const pair = await subtle.generateKey(
      { name, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash },
      true,
      ['sign', 'verify'],
    );
    const spki = await subtle.exportKey('spki', pair.publicKey);
    const pem = toPem('PUBLIC KEY', spki);
    const input = `${enc({ alg, typ: 'JWT' })}.${enc({ sub: 'alice', iat: 1700000000 })}`;
    const signParams = name === 'RSA-PSS' ? { name, saltLength: hash === 'SHA-256' ? 32 : hash === 'SHA-384' ? 48 : 64 } : { name };
    const sig = await subtle.sign(signParams, pair.privateKey, new TextEncoder().encode(input));
    const token = `${input}.${bytesToB64Url(new Uint8Array(sig))}`;
    const ok = await verifyJwtSignature(token, pem);
    assert.equal(ok.status, 'verified', `${alg} should verify`);
    // a different key → invalid
    const other = await subtle.generateKey(
      { name, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash },
      true,
      ['sign', 'verify'],
    );
    const otherPem = toPem('PUBLIC KEY', await subtle.exportKey('spki', other.publicKey));
    assert.equal((await verifyJwtSignature(token, otherPem)).status, 'invalid', `${alg} wrong key should be invalid`);
  }
});

test('verify: ES256 / ES384 / ES512 generated keys (PEM and JWK)', async () => {
  const subtle = globalThis.crypto.subtle;
  const cases: [string, string, 'SHA-256' | 'SHA-384' | 'SHA-512'][] = [
    ['ES256', 'P-256', 'SHA-256'],
    ['ES384', 'P-384', 'SHA-384'],
    ['ES512', 'P-521', 'SHA-512'],
  ];
  for (const [alg, namedCurve, hash] of cases) {
    const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve }, true, ['sign', 'verify']);
    const pem = toPem('PUBLIC KEY', await subtle.exportKey('spki', pair.publicKey));
    const jwk = await subtle.exportKey('jwk', pair.publicKey);
    const input = `${enc({ alg, typ: 'JWT' })}.${enc({ sub: 'bob', iat: 1700000000 })}`;
    const sig = await subtle.sign({ name: 'ECDSA', hash }, pair.privateKey, new TextEncoder().encode(input));
    const token = `${input}.${bytesToB64Url(new Uint8Array(sig))}`;
    assert.equal((await verifyJwtSignature(token, pem)).status, 'verified', `${alg} PEM`);
    assert.equal((await verifyJwtSignature(token, JSON.stringify(jwk))).status, 'verified', `${alg} JWK`);

    // wrong curve key → error with a clear message
    const p256 = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const p256Pem = toPem('PUBLIC KEY', await subtle.exportKey('spki', p256.publicKey));
    if (namedCurve !== 'P-256') {
      const mismatch = await verifyJwtSignature(token, p256Pem);
      assert.equal(mismatch.status, 'error', `${alg} P-256 key should be rejected`);
      assert.match(mismatch.headline, /doesn’t fit/);
      const viaJwk = await verifyJwtSignature(token, JSON.stringify(await subtle.exportKey('jwk', p256.publicKey)));
      assert.equal(viaJwk.status, 'error');
      assert.match(viaJwk.detail, /doesn’t match/);
    }
  }
});

test('verify: EdDSA (Ed25519) when the runtime supports it', async (t) => {
  const subtle = globalThis.crypto.subtle;
  let pair: CryptoKeyPair;
  try {
    pair = (await subtle.generateKey({ name: 'Ed25519' } as never, true, ['sign', 'verify'])) as CryptoKeyPair;
  } catch {
    t.skip('Ed25519 not supported by this Node build');
    return;
  }
  const pem = toPem('PUBLIC KEY', await subtle.exportKey('spki', pair.publicKey));
  const input = `${enc({ alg: 'EdDSA', typ: 'JWT' })}.${enc({ sub: 'carol', iat: 1700000000 })}`;
  const sig = await subtle.sign({ name: 'Ed25519' } as never, pair.privateKey, new TextEncoder().encode(input));
  const token = `${input}.${bytesToB64Url(new Uint8Array(sig))}`;
  assert.equal((await verifyJwtSignature(token, pem)).status, 'verified');
  assert.equal((await verifyJwtSignature(token.slice(0, -4) + 'AAAA', pem)).status, 'invalid');
});

test('base64url helpers and DER helpers', () => {
  const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
  const encd = bytesToB64Url(bytes);
  assert.equal(/^[A-Za-z0-9_-]+$/.test(encd), true);
  assert.deepEqual(Array.from(b64UrlToBytes(encd)), Array.from(bytes));
  assert.throws(() => b64UrlToBytes('ab$'), JwtError);

  const spki = createPublicKey(DEMO_PUB).export({ type: 'spki', format: 'der' });
  const pkcs1 = createPublicKey(DEMO_PUB).export({ type: 'pkcs1', format: 'der' });
  assert.deepEqual(Array.from(pkcs1ToSpki(new Uint8Array(pkcs1))), Array.from(new Uint8Array(spki)));
  const certDer = new Uint8Array(Buffer.from(CERT_PEM.replace(/-----[^-]+-----|\s+/g, ''), 'base64'));
  assert.deepEqual(Array.from(certificateToSpki(certDer)), Array.from(new Uint8Array(spki)));
});
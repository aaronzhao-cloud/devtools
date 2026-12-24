import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { computeHmac, hmacMd5, signaturesMatch, fromHex, decodeInput } from '../src/lib/hmac.ts';

const enc = new TextEncoder();

test('hmac: HMAC-MD5 matches the RFC 2104 / known test vector', () => {
  const mac = hmacMd5(enc.encode('key'), enc.encode('The quick brown fox jumps over the lazy dog'));
  assert.equal(Buffer.from(mac).toString('hex'), '80070713463e7749b90c2dc24911e275');
});

test('hmac: SHA family matches Node crypto for RFC 4231 vector', async () => {
  const key = 'Jefe';
  const msg = 'what do ya want for nothing?';
  for (const [alg, nodeAlg] of [['SHA-1', 'sha1'], ['SHA-256', 'sha256'], ['SHA-384', 'sha384'], ['SHA-512', 'sha512']] as const) {
    const r = await computeHmac({ alg, key, message: msg });
    assert.equal(r.ok, true, `${alg} failed`);
    if (!r.ok) continue;
    const expected = crypto.createHmac(nodeAlg, key).update(msg).digest('hex');
    assert.equal(r.hex, expected, alg);
    assert.equal(Buffer.from(r.bytes).toString('base64'), r.base64);
    assert.ok(!/[+/=]/.test(r.base64url));
  }
});

test('hmac: MD5 is computed through computeHmac as well', async () => {
  const r = await computeHmac({ alg: 'MD5', key: 'key', message: 'The quick brown fox jumps over the lazy dog' });
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.hex, '80070713463e7749b90c2dc24911e275');
});

test('hmac: key and message accept hex and base64 encodings', async () => {
  const keyBytes = crypto.randomBytes(24);
  const msg = 'hello world';
  const hex = await computeHmac({ alg: 'SHA-256', key: keyBytes.toString('hex'), keyEncoding: 'hex', message: msg });
  const b64 = await computeHmac({ alg: 'SHA-256', key: keyBytes.toString('base64'), keyEncoding: 'base64', message: msg });
  const expected = crypto.createHmac('sha256', keyBytes).update(msg).digest('hex');
  assert.equal(hex.ok && hex.hex, expected);
  assert.equal(b64.ok && b64.hex, expected);
  const msgHex = await computeHmac({ alg: 'SHA-256', key: 'k', message: Buffer.from(msg).toString('hex'), messageEncoding: 'hex' });
  assert.equal(msgHex.ok && msgHex.hex, crypto.createHmac('sha256', 'k').update(msg).digest('hex'));
});

test('hmac: rejects empty keys and malformed hex / base64', async () => {
  assert.equal((await computeHmac({ alg: 'SHA-256', key: '', message: 'x' })).ok, false);
  const badHex = await computeHmac({ alg: 'SHA-256', key: 'abc', keyEncoding: 'hex', message: 'x' });
  assert.equal(badHex.ok, false);
  if (!badHex.ok) assert.match(badHex.error, /odd number/);
  const badHex2 = await computeHmac({ alg: 'SHA-256', key: 'zz', keyEncoding: 'hex', message: 'x' });
  assert.equal(badHex2.ok, false);
  assert.equal(decodeInput('!!!', 'base64').ok, false);
  assert.equal(fromHex('0x0a0b').ok, true);
});

test('hmac: constant-time signature comparison normalises case, spacing and padding', () => {
  assert.equal(signaturesMatch('A B-C', 'ab-c').match, true);
  assert.equal(signaturesMatch('abc', 'abd').match, false);
  assert.equal(signaturesMatch('', 'abc').match, false);
});

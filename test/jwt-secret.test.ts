import test from 'node:test';
import assert from 'node:assert/strict';
import { generateJwtSecret, estimateSecretStrength, encodeBase64Url, encodeHex, usageSnippets } from '../src/lib/jwt-secret.ts';

test('generates requested bit sizes and formats with the right lengths', () => {
  const b64 = generateJwtSecret(32, 'base64');
  assert.equal(b64.bits, 256);
  assert.equal(b64.bytes, 32);
  assert.equal(b64.length, 44); // 32 bytes → 44 base64 chars incl. '='
  assert.match(b64.value, /^[A-Za-z0-9+/]{43}=$/);
  assert.equal(b64.entropyBits, 256);

  const hex = generateJwtSecret(64, 'hex');
  assert.equal(hex.bits, 512);
  assert.equal(hex.length, 128);
  assert.match(hex.value, /^[0-9a-f]{128}$/);

  const url = generateJwtSecret(32, 'base64url');
  assert.match(url.value, /^[A-Za-z0-9_-]{43}$/);

  const ascii = generateJwtSecret(32, 'ascii');
  assert.equal(ascii.value.length, 43); // ceil(256/6)
  assert.ok(ascii.entropyBits >= 256);
  assert.match(ascii.value, /^[A-Za-z0-9_-]+$/);
});

test('randomness: two secrets differ and bytes are not constant', () => {
  const a = generateJwtSecret(32, 'hex').value;
  const b = generateJwtSecret(32, 'hex').value;
  assert.notEqual(a, b);
  assert.ok(new Set(a).size > 8);
});

test('size is clamped to a safe range', () => {
  assert.equal(generateJwtSecret(1, 'hex').bytes, 16);
  assert.equal(generateJwtSecret(500, 'hex').bytes, 128);
});

test('encoders: base64url strips padding, hex pads each byte', () => {
  assert.equal(encodeHex(new Uint8Array([0, 1, 15, 16, 255])), '00010f10ff');
  assert.equal(encodeBase64Url(new Uint8Array([251, 255, 254])), '-__-');
});

test('strength estimate: weak vs strong, charset detection', () => {
  assert.equal(estimateSecretStrength('').weak, true);
  const weak = estimateSecretStrength('secret');
  assert.equal(weak.weak, true);
  assert.equal(weak.charset, 'letters, digits and - _');
  assert.equal(weak.poolSize, 26);
  assert.equal(weak.entropyBits, 28);
  assert.ok(['very weak', 'weak'].includes(weak.level));
  assert.ok(weak.notes.some((n) => /predictable|repeated/.test(n)));

  const strong = generateJwtSecret(32, 'base64');
  const r = estimateSecretStrength(strong.value);
  assert.equal(r.weak, false);
  assert.equal(r.charset, 'base64');
  assert.equal(r.poolSize, 64);
  assert.ok(r.entropyBits >= 250);

  const short64 = estimateSecretStrength('abcdef0123456789abcdef0123456789'); // hex? 32 chars → 128 bits
  assert.equal(short64.charset, 'hex');
  assert.equal(short64.entropyBits, 128);
  assert.equal(short64.weak, false);
});

test('usage snippets reference the env var and note the minimum secret length', () => {
  const s = usageSnippets('base64');
  assert.match(s.env, /JWT_SECRET=<paste the generated value>/);
  assert.match(s.node, /process\.env\.JWT_SECRET/);
  assert.doesNotMatch(s.node, /JWT_SECRET\s*=\s*['"][A-Za-z0-9+/]{20,}/);
  assert.match(s.node, /HS256 needs at least 32/);
  assert.match(s.python, /os\.environ\["JWT_SECRET"\]/);
  assert.match(s.java, /System\.getenv\("JWT_SECRET"\)/);
});

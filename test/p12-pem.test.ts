import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { convertP12ToPem } from '../src/lib/p12-pem.ts';

const read = (name: string) => new Uint8Array(readFileSync(new URL('./fixtures/' + name, import.meta.url)));
const SHOP_PFX = read('shop-chain.pfx'); // password: test123, leaf + intermediate + root
const NOPASS_P12 = read('nopass.p12'); // empty password, leaf only

const countPem = (pem: string | undefined, label: string) => (pem?.match(new RegExp(`-----BEGIN ${label}-----`, 'g')) || []).length;

test('p12: extracts leaf cert, private key and CA chain from a real openssl pfx', () => {
  const r = convertP12ToPem(SHOP_PFX, 'test123');
  assert.equal(r.ok, true, r.error);
  assert.equal(r.errorCode, undefined);
  assert.equal(r.leaf?.subject, 'C=US, O=CodeTiny Test, CN=shop.example.com');
  assert.equal(r.leaf?.issuer, 'C=US, O=CodeTiny Test, CN=CodeTiny Test Intermediate CA');
  assert.equal(r.leaf?.isCA, false);
  assert.deepEqual(r.leaf?.san.sort(), ['DNS:shop.example.com', 'DNS:www.shop.example.com']);
  assert.ok(r.leaf!.serial.length > 0);
  assert.ok(r.leaf!.validTo > r.leaf!.validFrom);

  assert.equal(countPem(r.certPem, 'CERTIFICATE'), 1);
  assert.ok(r.certPem!.includes('CN=shop.example.com') || r.certPem!.startsWith('-----BEGIN CERTIFICATE-----'));
  assert.equal((r.keyPem!.match(/-----BEGIN RSA PRIVATE KEY-----/g) || []).length, 1);
  assert.equal(countPem(r.chainPem, 'CERTIFICATE'), 2);
  assert.equal(r.chainCount, 2);
  assert.deepEqual(r.chain?.map((c) => c.subject), [
    'C=US, O=CodeTiny Test, CN=CodeTiny Test Intermediate CA',
    'C=US, O=CodeTiny Test, CN=CodeTiny Test Root CA',
  ]);
  // fullchain = leaf first, then intermediates/root in issuer order
  const blocks = r.fullchainPem!.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) || [];
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0], r.certPem!.trim());
  assert.equal(r.fullchainPem, r.certPem + r.chainPem);
  assert.match(r.keyPem!, /^-----BEGIN RSA PRIVATE KEY-----/);
  assert.ok(!/PRIVATE KEY/.test(r.fullchainPem!));
  assert.ok(!r.warnings.some((w) => /No CA/.test(w)));
});

test('p12: wrong password returns a clear password error', () => {
  const r = convertP12ToPem(SHOP_PFX, 'wrong-password');
  assert.equal(r.ok, false);
  assert.equal(r.errorCode, 'password');
  assert.match(r.error!, /Incorrect password/);
  assert.equal(r.keyPem, undefined);
  assert.equal(r.certPem, undefined);
});

test('p12: empty password fails clearly on a protected file and works on an unprotected one', () => {
  const bad = convertP12ToPem(SHOP_PFX, '');
  assert.equal(bad.ok, false);
  assert.equal(bad.errorCode, 'password');

  const ok = convertP12ToPem(NOPASS_P12, '');
  assert.equal(ok.ok, true, ok.error);
  assert.equal(ok.leaf?.subject, 'C=US, O=CodeTiny Test, CN=shop.example.com');
  assert.equal(ok.chainCount, 0);
  assert.equal(ok.chainPem, '');
  assert.equal(countPem(ok.fullchainPem, 'CERTIFICATE'), 1);
  assert.ok(ok.warnings.some((w) => /No CA \/ intermediate/.test(w)));
});

test('p12: rejects empty files and non-PKCS#12 data', () => {
  const empty = convertP12ToPem(new Uint8Array(0), 'x');
  assert.equal(empty.ok, false);
  assert.equal(empty.errorCode, 'empty');

  const garbage = convertP12ToPem(new TextEncoder().encode('-----BEGIN CERTIFICATE-----\nnot a pfx\n'), 'x');
  assert.equal(garbage.ok, false);
  assert.equal(garbage.errorCode, 'format');
  assert.match(garbage.error!, /Could not read this file as PKCS#12/);
});

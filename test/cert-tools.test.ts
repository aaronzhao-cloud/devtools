import test from 'node:test';
import assert from 'node:assert/strict';
import forge from 'node-forge';
import {
  generateCsr, generateSelfSignedCert, parseCsrPem, parseCertificatePem, parsePemBlocks, splitCertChain,
  validateCommonName, validateSanEntry, parsePrivateKeyPem,
} from '../src/lib/cert-tools.ts';

test('cert helpers: CN and SAN validation', () => {
  assert.equal(validateCommonName('example.com'), null);
  assert.match(validateCommonName('')!, /required/);
  assert.match(validateCommonName('bad domain.com')!, /spaces/);
  assert.equal(validateSanEntry('*.example.com'), true);
  assert.equal(validateSanEntry('203.0.113.10'), true);
  assert.equal(validateSanEntry('999.0.0.1'), false);
  assert.equal(validateSanEntry('not a host'), false);
});

test('csr: generate, parse and verify signature with node-forge + openssl-style fields', async () => {
  const out = await generateCsr({ commonName: 'example.com', organization: 'Example Inc', country: 'US', san: ['example.com', 'www.example.com', '203.0.113.10'], keyBits: 2048 });
  assert.match(out.csrPem, /^-----BEGIN CERTIFICATE REQUEST-----/);
  assert.match(out.privateKeyPem, /^-----BEGIN RSA PRIVATE KEY-----/);
  assert.match(out.publicKeyPem, /^-----BEGIN PUBLIC KEY-----/);
  const csr = forge.pki.certificationRequestFromPem(out.csrPem);
  assert.equal(csr.verify(), true);
  const info = parseCsrPem(out.csrPem);
  assert.equal(info.kind, 'csr');
  assert.equal(info.commonName, 'example.com');
  assert.equal(info.keyType, 'RSA');
  assert.equal(info.keyBits, 2048);
  assert.match(info.signatureAlgorithm, /sha256/i);
  const dns = info.altNames.filter((a) => a.type === 'DNS').map((a) => a.value);
  assert.deepEqual(dns, ['example.com', 'www.example.com']);
  assert.deepEqual(info.altNames.filter((a) => a.type === 'IP').map((a) => a.value), ['203.0.113.10']);
});

test('csr: rejects empty CN, bad country code and bad SAN', async () => {
  await assert.rejects(() => generateCsr({ commonName: '' }), /required/);
  await assert.rejects(() => generateCsr({ commonName: 'example.com', country: 'USA' }), /2-letter/);
  await assert.rejects(() => generateCsr({ commonName: 'example.com', san: ['bad host'] }), /Invalid SAN/);
});

test('self-signed: generate, parse subject/issuer/SAN/validity/fingerprints/usage', async () => {
  const out = await generateSelfSignedCert({ commonName: 'localhost', organization: 'Dev', san: ['localhost', '127.0.0.1'], days: 30, isCA: true });
  assert.match(out.certPem, /^-----BEGIN CERTIFICATE-----/);
  const now = new Date();
  const info = parseCertificatePem(out.certPem, now);
  assert.equal(info.kind, 'certificate');
  assert.equal(info.commonName, 'localhost');
  assert.equal(info.issuerCommonName, 'localhost');
  assert.equal(info.expired, false);
  assert.ok(info.daysLeft >= 29 && info.daysLeft <= 30, `daysLeft=${info.daysLeft}`);
  assert.equal(info.keyType, 'RSA');
  assert.equal(info.keyBits, 2048);
  assert.equal(info.isCA, true);
  assert.deepEqual(info.altNames.map((a) => `${a.type}:${a.value}`), ['DNS:localhost', 'IP:127.0.0.1']);
  assert.match(info.signatureAlgorithm, /sha256/i);
  assert.match(info.sha256Fingerprint, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  assert.match(info.sha1Fingerprint, /^([0-9A-F]{2}:){19}[0-9A-F]{2}$/);
  assert.ok(info.keyUsage.includes('digitalSignature'));
  assert.ok(info.keyUsage.includes('keyCertSign'));
  assert.ok(info.extKeyUsage.includes('serverAuth'));
  assert.ok(splitCertChain(out.certPem).length === 1);
});

test('self-signed: validity limits and default SAN from CN', async () => {
  await assert.rejects(() => generateSelfSignedCert({ commonName: 'example.com', days: 0 }), /between 1 and 3650/);
  await assert.rejects(() => generateSelfSignedCert({ commonName: 'example.com', days: 9999 }), /between 1 and 3650/);
  const out = await generateSelfSignedCert({ commonName: 'dev.local', days: 1 });
  const info = parseCertificatePem(out.certPem);
  assert.equal(info.commonName, 'dev.local');
  assert.deepEqual(info.altNames.map((a) => a.value), ['dev.local']);
  assert.equal(info.isCA, false);
});

test('parsePemBlocks: handles cert chain + key + csr, and DER base64 certificate', async () => {
  const self = await generateSelfSignedCert({ commonName: 'chain.example.com', days: 10 });
  const csr = await generateCsr({ commonName: 'csr.example.com' });
  const combined = `${self.certPem}\n${csr.csrPem}\n${self.privateKeyPem}`;
  const parsed = parsePemBlocks(combined);
  assert.equal(parsed.blocks.length, 3);
  assert.deepEqual(parsed.blocks.map((b) => b.kind), ['certificate', 'csr', 'private-key']);
  assert.equal(parsed.blocks[0].info.commonName, 'chain.example.com');
  assert.equal(parsed.blocks[1].info.commonName, 'csr.example.com');
  assert.equal(parsed.blocks[2].info.keyBits, 2048);
  // DER base64
  const b64 = forge.util.encode64(forge.pki.certificateToAsn1(forge.pki.certificateFromPem(self.certPem)) && forge.asn1.toDer(forge.pki.certificateToAsn1(forge.pki.certificateFromPem(self.certPem))).getBytes());
  const der = parsePemBlocks(b64);
  assert.equal(der.blocks.length, 1);
  assert.equal(der.blocks[0].kind, 'certificate');
  // garbage gets a helpful error
  assert.match(parsePemBlocks('hello world').error!, /No PEM blocks/);
  assert.match(parsePemBlocks('').error!, /Paste a PEM/);
});

test('parsePrivateKeyPem: unparseable input gives plain error', () => {
  assert.throws(() => parsePrivateKeyPem('-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----'), /Could not parse/);
});

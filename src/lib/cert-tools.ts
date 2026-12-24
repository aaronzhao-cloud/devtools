// CSR generation/decoding, X.509 certificate decoding and self-signed certificate generation.
// Runs 100% in the browser via node-forge (MIT) — keys and certificates never leave the tab.
import forge from 'node-forge';

const pki = forge.pki;

export type CsrInput = {
  commonName: string;
  organization?: string;
  organizationalUnit?: string;
  locality?: string;
  state?: string;
  country?: string;
  email?: string;
  san?: string[];
  keyBits?: 2048 | 4096;
};

export type SelfSignedInput = {
  commonName: string;
  organization?: string;
  country?: string;
  san?: string[];
  days?: number;
  keyBits?: 2048 | 4096;
  isCA?: boolean;
};

export type SubjectAttr = { name: string; value: string; shortName?: string };
export type AltName = { type: 'DNS' | 'IP' | 'EMAIL' | 'URI'; value: string };

export type CsrInfo = {
  kind: 'csr';
  subject: SubjectAttr[];
  commonName: string;
  altNames: AltName[];
  keyType: string;
  keyBits: number | null;
  signatureAlgorithm: string;
};

export type CertInfo = {
  kind: 'certificate';
  version: number;
  serialNumber: string;
  subject: SubjectAttr[];
  issuer: SubjectAttr[];
  commonName: string;
  issuerCommonName: string;
  validFrom: string;
  validTo: string;
  daysLeft: number;
  expired: boolean;
  altNames: AltName[];
  keyType: string;
  keyBits: number | null;
  signatureAlgorithm: string;
  sha1Fingerprint: string;
  sha256Fingerprint: string;
  isCA: boolean | null;
  keyUsage: string[];
  extKeyUsage: string[];
};

export type PrivateKeyInfo = {
  kind: 'private-key';
  keyType: string;
  keyBits: number | null;
};

export type PublicKeyInfo = {
  kind: 'public-key';
  keyType: string;
  keyBits: number | null;
};

export function generateRsaKeyPair(bits: 2048 | 4096 = 2048): Promise<forge.pki.rsa.KeyPair> {
  return new Promise((resolve, reject) => {
    pki.rsa.generateKeyPair({ bits }, (err, keypair) => {
      if (err) reject(err);
      else resolve(keypair);
    });
  });
}

function sanToAltNames(san: string[]): forge.pki.CertificateField[] | any[] {
  const out: any[] = [];
  const seen = new Set<string>();
  for (const raw of san) {
    for (const piece of String(raw).split(/[,\s]+/)) {
      const s = piece.trim();
      if (!s) continue;
      const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(s) || /^[0-9a-f:]+$/i.test(s) && s.includes(':');
      const key = (isIp ? 'ip:' : 'dns:') + s.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      if (isIp) out.push({ type: 7, ip: s });
      else out.push({ type: 2, value: s.toLowerCase() });
    }
  }
  return out;
}

function normalizeSan(cn: string, san?: string[]): string[] {
  const list = (san || []).map((s) => s.trim()).filter(Boolean);
  if (!list.length && cn) return [cn];
  return list;
}

export function validateCommonName(cn: string): string | null {
  const v = cn.trim();
  if (!v) return 'Common Name is required (for example example.com or localhost).';
  if (v.length > 64) return 'Common Name must be 64 characters or fewer.';
  if (/[\s<>]/.test(v)) return 'Common Name cannot contain spaces or angle brackets.';
  return null;
}

export function validateSanEntry(v: string): boolean {
  const s = v.trim();
  if (!s) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(s)) return s.split('.').every((p) => Number(p) <= 255);
  if (s.includes(':') && /^[0-9a-f:]+$/i.test(s)) return true;
  return /^(\*\.)?[a-z0-9_]([a-z0-9_-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i.test(s);
}

export async function generateCsr(input: CsrInput): Promise<{ csrPem: string; privateKeyPem: string; publicKeyPem: string; altNames: AltName[] }> {
  const cn = (input.commonName || '').trim();
  const cnErr = validateCommonName(cn);
  if (cnErr) throw new Error(cnErr);
  const san = normalizeSan(cn, input.san);
  for (const s of san) {
    if (!validateSanEntry(s)) throw new Error(`Invalid SAN entry: ${s}`);
  }
  const bits = input.keyBits === 4096 ? 4096 : 2048;
  const keypair = await generateRsaKeyPair(bits);
  const csr = pki.createCertificationRequest();
  csr.publicKey = keypair.publicKey;
  const subject: forge.pki.CertificateField[] = [{ name: 'commonName', value: cn, shortName: 'CN' }];
  if (input.organization?.trim()) subject.push({ name: 'organizationName', value: input.organization.trim(), shortName: 'O' });
  if (input.organizationalUnit?.trim()) subject.push({ name: 'organizationalUnitName', value: input.organizationalUnit.trim(), shortName: 'OU' });
  if (input.locality?.trim()) subject.push({ name: 'localityName', value: input.locality.trim(), shortName: 'L' });
  if (input.state?.trim()) subject.push({ name: 'stateOrProvinceName', value: input.state.trim(), shortName: 'ST' });
  if (input.country?.trim()) {
    const c = input.country.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(c)) throw new Error('Country must be a 2-letter code such as US, GB or DE.');
    subject.push({ name: 'countryName', value: c, shortName: 'C' });
  }
  if (input.email?.trim()) subject.push({ name: 'emailAddress', value: input.email.trim() });
  csr.setSubject(subject);
  const extensions: any[] = [{ name: 'subjectAltName', altNames: sanToAltNames(san) }];
  csr.setAttributes([{ name: 'extensionRequest', extensions }]);
  csr.sign(keypair.privateKey, forge.md.sha256.create());
  // Verify our own signature before handing it back.
  if (!csr.verify()) throw new Error('CSR signature verification failed — please retry.');
  const publicKeyPem = pki.publicKeyToPem(keypair.publicKey);
  const privateKeyPem = pki.privateKeyToPem(keypair.privateKey);
  const csrPem = pki.certificationRequestToPem(csr);
  return { csrPem, privateKeyPem, publicKeyPem, altNames: extractCsrAltNames(csr) };
}

function serialHex(): string {
  const bytes = forge.random.getBytesSync(16);
  const arr = bytes.split('').map((c) => c.charCodeAt(0));
  arr[0] = arr[0] & 0x7f; // keep serial positive
  if (arr[0] === 0) arr[0] = 1;
  return forge.util.bytesToHex(arr.join(''));
}

export async function generateSelfSignedCert(input: SelfSignedInput): Promise<{ certPem: string; privateKeyPem: string; altNames: AltName[]; days: number }> {
  const cn = (input.commonName || '').trim();
  const cnErr = validateCommonName(cn);
  if (cnErr) throw new Error(cnErr);
  const san = normalizeSan(cn, input.san);
  for (const s of san) if (!validateSanEntry(s)) throw new Error(`Invalid SAN entry: ${s}`);
  const daysRaw = input.days === undefined ? 365 : Number(input.days);
  if (!Number.isInteger(daysRaw) || daysRaw < 1 || daysRaw > 3650) throw new Error('Validity must be a whole number of days between 1 and 3650.');
  const bits = input.keyBits === 4096 ? 4096 : 2048;
  const keypair = await generateRsaKeyPair(bits);
  const cert = pki.createCertificate();
  cert.publicKey = keypair.publicKey;
  cert.serialNumber = serialHex();
  const now = new Date();
  cert.validity.notBefore = new Date(now.getTime() - 5 * 60 * 1000);
  cert.validity.notAfter = new Date(now.getTime() + daysRaw * 24 * 3600 * 1000);
  const subject: forge.pki.CertificateField[] = [{ name: 'commonName', value: cn, shortName: 'CN' }];
  if (input.organization?.trim()) subject.push({ name: 'organizationName', value: input.organization.trim(), shortName: 'O' });
  if (input.country?.trim()) {
    const c = input.country.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(c)) throw new Error('Country must be a 2-letter code such as US, GB or DE.');
    subject.push({ name: 'countryName', value: c, shortName: 'C' });
  }
  cert.setSubject(subject);
  cert.setIssuer(subject);
  cert.setExtensions([
    { name: 'basicConstraints', cA: Boolean(input.isCA) },
    { name: 'keyUsage', digitalSignature: true, keyEncipherment: true, ...(input.isCA ? { keyCertSign: true, cRLSign: true } : {}) },
    { name: 'extKeyUsage', serverAuth: true, clientAuth: true },
    { name: 'subjectAltName', altNames: sanToAltNames(san) },
  ]);
  cert.sign(keypair.privateKey, forge.md.sha256.create());
  return {
    certPem: pki.certificateToPem(cert),
    privateKeyPem: pki.privateKeyToPem(keypair.privateKey),
    altNames: extractCertAltNames(cert),
    days: daysRaw,
  };
}

function attrList(attrs: any[]): SubjectAttr[] {
  return (attrs || []).map((a) => ({
    name: a.name || a.shortName || '',
    value: String(a.value ?? ''),
    shortName: a.shortName || undefined,
  }));
}

function cnOf(attrs: any[]): string {
  const cn = (attrs || []).find((a) => a.shortName === 'CN' || a.name === 'commonName');
  return cn ? String(cn.value) : '';
}

const ALT_TYPE: Record<number, AltName['type']> = { 1: 'EMAIL', 2: 'DNS', 6: 'URI', 7: 'IP' };

function altList(ext: any): AltName[] {
  if (!ext || !Array.isArray(ext.altNames)) return [];
  const out: AltName[] = [];
  for (const a of ext.altNames) {
    const type = ALT_TYPE[a.type];
    if (!type) continue;
    const value = a.ip ?? a.value ?? '';
    if (value) out.push({ type, value: String(value) });
  }
  return out;
}

function findExt(extensions: any[], name: string): any | undefined {
  return (extensions || []).find((e) => e.name === name);
}

function extractCsrAltNames(csr: any): AltName[] {
  const attr = csr.getAttribute ? csr.getAttribute({ name: 'extensionRequest' }) : null;
  if (!attr || !attr.extensions) return [];
  return altList(findExt(attr.extensions, 'subjectAltName'));
}

function extractCertAltNames(cert: any): AltName[] {
  return altList(findExt(cert.extensions || [], 'subjectAltName'));
}

const OID_NAMES: Record<string, string> = {
  '1.2.840.113549.1.1.11': 'sha256WithRSAEncryption',
  '1.2.840.113549.1.1.12': 'sha384WithRSAEncryption',
  '1.2.840.113549.1.1.13': 'sha512WithRSAEncryption',
  '1.2.840.113549.1.1.5': 'sha1WithRSAEncryption',
  '1.2.840.113549.1.1.1': 'rsaEncryption',
  '1.2.840.10045.4.3.2': 'ecdsa-with-SHA256',
  '1.2.840.10045.2.1': 'ecPublicKey',
  '1.3.101.112': 'Ed25519',
};

function algName(oid: string): string {
  return OID_NAMES[oid] || (pki.oids as any)[oid] || oid || 'Unknown';
}

function keyInfo(publicKey: any): { keyType: string; keyBits: number | null } {
  if (!publicKey) return { keyType: 'Unknown', keyBits: null };
  if (publicKey.n && typeof publicKey.n.bitLength === 'function') return { keyType: 'RSA', keyBits: publicKey.n.bitLength() };
  if (publicKey.type) return { keyType: String(publicKey.type), keyBits: null };
  return { keyType: 'Unknown', keyBits: null };
}

function fp(der: string, alg: 'sha1' | 'sha256'): string {
  const md = alg === 'sha1' ? forge.md.sha1.create() : forge.md.sha256.create();
  md.update(der, 'raw');
  return md.digest().toHex().match(/.{2}/g)!.join(':').toUpperCase();
}

export function parseCsrPem(pem: string): CsrInfo {
  let csr: any;
  try {
    csr = pki.certificationRequestFromPem(pem);
  } catch {
    throw new Error('Could not parse this CSR. Paste the full PEM block starting with -----BEGIN CERTIFICATE REQUEST-----.');
  }
  const k = keyInfo(csr.publicKey);
  return {
    kind: 'csr',
    subject: attrList(csr.subject?.attributes),
    commonName: cnOf(csr.subject?.attributes),
    altNames: extractCsrAltNames(csr),
    keyType: k.keyType,
    keyBits: k.keyBits,
    signatureAlgorithm: algName(csr.signatureOid),
  };
}

export function parseCertificatePem(pem: string, now: Date = new Date()): CertInfo {
  let cert: any;
  try {
    cert = pki.certificateFromPem(pem);
  } catch {
    throw new Error('Could not parse this certificate. Paste a PEM block starting with -----BEGIN CERTIFICATE-----.');
  }
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = forge.util.decode64(body);
  const k = keyInfo(cert.publicKey);
  const from = cert.validity?.notBefore instanceof Date ? cert.validity.notBefore : new Date(cert.validity?.notBefore);
  const to = cert.validity?.notAfter instanceof Date ? cert.validity.notAfter : new Date(cert.validity?.notAfter);
  const daysLeft = Math.floor((to.getTime() - now.getTime()) / 86400000);
  const bc = findExt(cert.extensions || [], 'basicConstraints');
  const ku = findExt(cert.extensions || [], 'keyUsage');
  const eku = findExt(cert.extensions || [], 'extKeyUsage');
  const keyUsage: string[] = [];
  if (ku) for (const key of ['digitalSignature', 'nonRepudiation', 'keyEncipherment', 'dataEncipherment', 'keyAgreement', 'keyCertSign', 'cRLSign', 'encipherOnly', 'decipherOnly']) if (ku[key]) keyUsage.push(key);
  const extKeyUsage: string[] = [];
  if (eku) for (const key of ['serverAuth', 'clientAuth', 'codeSigning', 'emailProtection', 'timeStamping', 'OCSPSigning']) if (eku[key]) extKeyUsage.push(key);
  return {
    kind: 'certificate',
    version: cert.version ?? 0,
    serialNumber: String(cert.serialNumber || ''),
    subject: attrList(cert.subject?.attributes),
    issuer: attrList(cert.issuer?.attributes),
    commonName: cnOf(cert.subject?.attributes),
    issuerCommonName: cnOf(cert.issuer?.attributes),
    validFrom: from.toISOString(),
    validTo: to.toISOString(),
    daysLeft,
    expired: daysLeft < 0,
    altNames: extractCertAltNames(cert),
    keyType: k.keyType,
    keyBits: k.keyBits,
    signatureAlgorithm: algName(cert.signatureOid),
    sha1Fingerprint: fp(der, 'sha1'),
    sha256Fingerprint: fp(der, 'sha256'),
    isCA: bc ? Boolean(bc.cA) : null,
    keyUsage,
    extKeyUsage,
  };
}

export function parsePrivateKeyPem(pem: string): PrivateKeyInfo {
  let key: any;
  try {
    key = pki.privateKeyFromPem(pem);
  } catch {
    throw new Error('Could not parse this private key. Encrypted keys are not supported — decrypt it first (openssl pkcs8 -topk8 -nocrypt).');
  }
  const k = keyInfo(key);
  return { kind: 'private-key', keyType: k.keyType, keyBits: k.keyBits };
}

export function parsePublicKeyPem(pem: string): PublicKeyInfo {
  let key: any;
  try {
    key = pki.publicKeyFromPem(pem);
  } catch {
    throw new Error('Could not parse this public key.');
  }
  const k = keyInfo(key);
  return { kind: 'public-key', keyType: k.keyType, keyBits: k.keyBits };
}

export type PemBlock = { label: string; pem: string; kind: 'certificate' | 'csr' | 'private-key' | 'public-key' | 'unknown'; info?: any };

const PEM_RE = /-----BEGIN ([A-Z0-9 ]+)-----[\s\S]*?-----END \1-----/g;

/** Split any pasted text into PEM blocks and parse each one (cert / CSR / key). */
export function parsePemBlocks(text: string, now: Date = new Date()): { blocks: PemBlock[]; der?: { kind: string; info: any } | null; error?: string } {
  const src = (text || '').trim();
  if (!src) return { blocks: [], error: 'Paste a PEM certificate, key or CSR first.' };
  const matches = src.match(PEM_RE);
  const blocks: PemBlock[] = [];
  if (matches) {
    for (const pem of matches) {
      const label = /-----BEGIN ([A-Z0-9 ]+)-----/.exec(pem)![1];
      try {
        if (/^CERTIFICATE$/.test(label)) blocks.push({ label, pem, kind: 'certificate', info: parseCertificatePem(pem, now) });
        else if (/CERTIFICATE REQUEST$/.test(label)) blocks.push({ label, pem, kind: 'csr', info: parseCsrPem(pem) });
        else if (/PRIVATE KEY$/.test(label)) blocks.push({ label, pem, kind: 'private-key', info: parsePrivateKeyPem(pem) });
        else if (/PUBLIC KEY$/.test(label)) blocks.push({ label, pem, kind: 'public-key', info: parsePublicKeyPem(pem) });
        else blocks.push({ label, pem, kind: 'unknown' });
      } catch (e: any) {
        blocks.push({ label, pem, kind: 'unknown', info: { error: e?.message || 'Parse failed' } });
      }
    }
    return { blocks };
  }
  // Try raw base64 DER certificate
  const b64 = src.replace(/\s+/g, '');
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(b64) && b64.length % 4 === 0 && b64.length > 100) {
    try {
      const der = forge.util.decode64(b64);
      const asn1 = forge.asn1.fromDer(der);
      const cert = pki.certificateFromAsn1(asn1);
      const pem = pki.certificateToPem(cert);
      return { blocks: [{ label: 'CERTIFICATE', pem, kind: 'certificate', info: parseCertificatePem(pem, now) }], der: { kind: 'certificate', info: null } };
    } catch {
      try {
        const pem = `-----BEGIN CERTIFICATE-----\n${b64.match(/.{1,64}/g)!.join('\n')}\n-----END CERTIFICATE-----\n`;
        const info = parseCertificatePem(pem, now);
        return { blocks: [{ label: 'CERTIFICATE', pem, kind: 'certificate', info }], der: { kind: 'certificate', info } };
      } catch {
        return { blocks: [], error: 'Input is not a PEM block or a base64-encoded DER certificate.' };
      }
    }
  }
  return { blocks: [], error: 'No PEM blocks found. Expected -----BEGIN CERTIFICATE-----, -----BEGIN CERTIFICATE REQUEST----- or -----BEGIN PRIVATE KEY-----.' };
}

/** Extract the certificate-only chain from a fullchain PEM, in order. */
export function splitCertChain(text: string): string[] {
  const out: string[] = [];
  const re = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push(m[0] + '\n');
  return out;
}

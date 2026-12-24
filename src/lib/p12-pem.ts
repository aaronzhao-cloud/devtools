// PKCS#12 (.pfx / .p12) → PEM converter. Runs entirely in the browser via node-forge;
// the file and its password never leave the device.
import forge from 'node-forge';

export type P12CertInfo = {
  subject: string;
  issuer: string;
  validFrom: string;
  validTo: string;
  daysLeft: number;
  serial: string;
  isCA: boolean;
  san: string[];
};

export type P12Result = {
  ok: boolean;
  error?: string;
  errorCode?: 'password' | 'format' | 'empty' | 'nocert' | 'nokey';
  keyPem?: string;
  certPem?: string;
  chainPem?: string;
  fullchainPem?: string;
  chainCount: number;
  leaf?: P12CertInfo;
  chain?: P12CertInfo[];
  warnings: string[];
};

function toBinaryString(bytes: Uint8Array): string {
  let out = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)) as any);
  }
  return out;
}

function dnString(attrs: any[] | undefined): string {
  if (!attrs || !attrs.length) return '';
  return attrs.map((a) => `${a.shortName || a.type || a.name || '?'}=${a.value}`).join(', ');
}

function dnKey(attrs: any[] | undefined): string {
  if (!attrs || !attrs.length) return '';
  return attrs.map((a) => `${String(a.type || a.name || '').toLowerCase()}=${a.value}`).join('|');
}

function certInfo(cert: any, now: Date): P12CertInfo {
  let isCA = false;
  let san: string[] = [];
  try {
    const bc = cert.getExtension('basicConstraints');
    if (bc && bc.cA !== undefined) isCA = Boolean(bc.cA);
    const alt = cert.getExtension('subjectAltName');
    if (alt && Array.isArray(alt.altNames)) {
      san = alt.altNames.map((a: any) => {
        const kind = a.type === 2 ? 'DNS' : a.type === 7 ? 'IP' : a.type === 6 ? 'URI' : a.type === 1 ? 'email' : 'other';
        return `${kind}:${a.value ?? a.ip ?? ''}`;
      }).filter((x: string) => !x.endsWith(':'));
    }
  } catch {}
  const validFrom: Date = cert.validity?.notBefore || now;
  const validTo: Date = cert.validity?.notAfter || now;
  return {
    subject: dnString(cert.subject?.attributes),
    issuer: dnString(cert.issuer?.attributes),
    validFrom: validFrom.toISOString(),
    validTo: validTo.toISOString(),
    daysLeft: Math.floor((validTo.getTime() - now.getTime()) / 86400000),
    serial: cert.serialNumber || '',
    isCA,
    san,
  };
}

function keyMatchesCert(key: any, cert: any): boolean {
  try {
    const k = key?.n;
    const c = cert?.publicKey?.n;
    if (!k || !c) return false;
    if (typeof k.equals === 'function') return k.equals(c);
    return k.toString(16) === c.toString(16);
  } catch {
    return false;
  }
}

/** Order the non-leaf certificates as an issuer chain starting from the leaf. */
function orderChain(leaf: any, rest: any[]): any[] {
  const remaining = [...rest];
  const ordered: any[] = [];
  let current = leaf;
  for (let guard = 0; guard < rest.length + 2 && remaining.length; guard++) {
    const want = dnKey(current.issuer?.attributes);
    const idx = remaining.findIndex((c) => dnKey(c.subject?.attributes) === want);
    if (idx === -1) break;
    const next = remaining.splice(idx, 1)[0];
    ordered.push(next);
    current = next;
    if (dnKey(next.subject?.attributes) === dnKey(next.issuer?.attributes)) break; // self-signed root
  }
  return ordered.concat(remaining);
}

export function convertP12ToPem(bytes: Uint8Array, password: string, now: Date = new Date()): P12Result {
  const warnings: string[] = [];
  if (!bytes || !bytes.length) {
    return { ok: false, error: 'Choose a .pfx or .p12 file first.', errorCode: 'empty', chainCount: 0, warnings };
  }
  const bin = toBinaryString(bytes);
  const oids: any = forge.pki.oids;
  let p12: any;
  try {
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(bin), { parseAllBytes: false });
    try {
      p12 = forge.pkcs12.pkcs12FromAsn1(asn1, password);
    } catch (e: any) {
      // Some exports use an empty password with no MAC — retry without a password.
      if (password === '' && !/invalid|mac|password|decrypt/i.test(String(e?.message || ''))) {
        p12 = forge.pkcs12.pkcs12FromAsn1(asn1);
      } else {
        throw e;
      }
    }
  } catch (e: any) {
    const msg = String(e?.message || e || '');
    if (/invalid password|mac could not be verified|password|decrypt|invalid cipher/i.test(msg)) {
      return {
        ok: false,
        error: 'Incorrect password — this .pfx / .p12 file could not be decrypted. Passwords are case-sensitive. If the file came from IIS or a Windows export, double-check the export password.',
        errorCode: 'password',
        chainCount: 0,
        warnings,
      };
    }
    return {
      ok: false,
      error: 'Could not read this file as PKCS#12. Make sure it is a valid binary .pfx or .p12 export (not a renamed PEM or text file).',
      errorCode: 'format',
      chainCount: 0,
      warnings,
    };
  }

  const getBags = (bagType: string): any[] => {
    try {
      const got = p12.getBags({ bagType });
      return (got && got[bagType]) || [];
    } catch {
      return [];
    }
  };

  const shrouded = getBags(oids.pkcs8ShroudedKeyBag);
  const plainKeys = getBags(oids.keyBag);
  const keyBag = shrouded.find((b) => b.key) || plainKeys.find((b) => b.key);
  const privateKey = keyBag?.key;
  const certBags = getBags(oids.certBag).filter((b) => b.cert);
  const certs: any[] = certBags.map((b) => b.cert);

  if (!certs.length && !privateKey) {
    return { ok: false, error: 'This PKCS#12 file contains no certificate or private key.', errorCode: 'nocert', chainCount: 0, warnings };
  }

  // Leaf = certificate whose public key matches the private key; otherwise first non-CA / first cert.
  let leafIdx = -1;
  if (privateKey) leafIdx = certs.findIndex((c) => keyMatchesCert(privateKey, c));
  if (leafIdx === -1 && certs.length) {
    leafIdx = certs.findIndex((c) => {
      try {
        return !Boolean(c.getExtension('basicConstraints')?.cA);
      } catch {
        return true;
      }
    });
    if (leafIdx === -1) leafIdx = 0;
  }
  if (!privateKey) warnings.push('No private key was found in this file — only certificates were exported.');
  if (leafIdx === -1) {
    return { ok: false, error: 'No certificate found in this file.', errorCode: 'nocert', chainCount: 0, warnings };
  }
  const leaf = certs[leafIdx];
  const rest = certs.filter((_, i) => i !== leafIdx);
  const chain = orderChain(leaf, rest);

  const certPem = forge.pki.certificateToPem(leaf).trim() + '\n';
  const chainPem = chain.length ? chain.map((c) => forge.pki.certificateToPem(c).trim()).join('\n') + '\n' : '';
  const fullchainPem = certPem + chainPem;
  const keyPem = privateKey ? forge.pki.privateKeyToPem(privateKey).trim() + '\n' : undefined;

  const leafInfo = certInfo(leaf, now);
  const chainInfo = chain.map((c) => certInfo(c, now));
  if (leafInfo.daysLeft < 0) warnings.push(`The leaf certificate expired on ${leafInfo.validTo.slice(0, 10)}.`);
  else if (leafInfo.daysLeft <= 30) warnings.push(`The leaf certificate expires in ${leafInfo.daysLeft} day${leafInfo.daysLeft === 1 ? '' : 's'} (${leafInfo.validTo.slice(0, 10)}).`);
  if (!chain.length) warnings.push('No CA / intermediate certificates were included in this file, so the exported chain is just the leaf certificate.');
  else if (leafInfo.issuer && dnKey(leaf.issuer?.attributes) !== dnKey(chain[0]?.subject?.attributes)) {
    warnings.push('The CA chain in this file does not line up with the leaf certificate issuer — check the chain order before deploying.');
  }
  if (privateKey && leafInfo.isCA) warnings.push('The certificate matching the private key is marked as a CA certificate (not an end-entity certificate).');

  return {
    ok: true,
    keyPem,
    certPem,
    chainPem,
    fullchainPem,
    chainCount: chain.length,
    leaf: leafInfo,
    chain: chainInfo,
    warnings,
  };
}
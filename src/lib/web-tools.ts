// Pure helpers for the extra browser tools: URL encode, JWT decode, hashing, UUID,
// number base conversion, subnet calculator and QR matrix building.
// No DOM access here so every function is unit-testable in Node.

/* ---------------- URL encode / decode ---------------- */

export function urlEncode(input: string, component = true): string {
  return component ? encodeURIComponent(input) : encodeURI(input);
}

export function urlDecode(input: string, component = true): { ok: true; value: string } | { ok: false; message: string } {
  try {
    return { ok: true, value: component ? decodeURIComponent(input) : decodeURI(input) };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Invalid percent-encoding' };
  }
}

/* ---------------- JWT decode ---------------- */

export type JwtClaim = { name: string; value: string; iso?: string; note?: string };
export type JwtResult =
  | { ok: true; header: Record<string, unknown>; payload: Record<string, unknown>; signature: string; claims: JwtClaim[]; expired: boolean | null }
  | { ok: false; message: string };

function base64UrlToText(part: string): string {
  let s = part.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

const JWT_TIME_CLAIMS = new Set(['exp', 'nbf', 'iat', 'auth_time']);

export function decodeJwt(token: string, nowMs: number = Date.now()): JwtResult {
  const raw = token.trim().replace(/^Bearer\s+/i, '');
  if (!raw) return { ok: false, message: 'Paste a JWT first.' };
  const parts = raw.split('.');
  if (parts.length !== 3) return { ok: false, message: 'A JWT must have three dot-separated parts: header.payload.signature.' };
  let header: unknown;
  let payload: unknown;
  try {
    header = JSON.parse(base64UrlToText(parts[0]));
  } catch {
    return { ok: false, message: 'Could not decode the header — is this really a JWT?' };
  }
  try {
    payload = JSON.parse(base64UrlToText(parts[1]));
  } catch {
    return { ok: false, message: 'Could not decode the payload — is this really a JWT?' };
  }
  if (!header || typeof header !== 'object' || Array.isArray(header) || !payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, message: 'JWT header and payload must be JSON objects.' };
  }
  const h = header as Record<string, unknown>;
  const p = payload as Record<string, unknown>;
  const claims: JwtClaim[] = [];
  let expired: boolean | null = null;
  for (const key of ['alg', 'typ']) {
    if (typeof h[key] === 'string') claims.push({ name: key, value: String(h[key]) });
  }
  for (const [key, value] of Object.entries(p)) {
    if (key === 'exp' || key === 'nbf' || key === 'iat') {
      if (typeof value === 'number') {
        const d = new Date(value * 1000);
        const iso = isNaN(d.getTime()) ? '' : d.toISOString();
        let note = '';
        if (key === 'exp') {
          expired = value * 1000 < nowMs;
          note = expired ? 'expired' : 'valid';
        } else if (key === 'nbf' && value * 1000 > nowMs) note = 'not active yet';
        claims.push({ name: key, value: String(value), iso, note });
      } else {
        claims.push({ name: key, value: JSON.stringify(value) });
      }
    } else if (key === 'sub' || key === 'iss' || key === 'aud' || key === 'jti') {
      claims.push({ name: key, value: typeof value === 'string' ? value : JSON.stringify(value) });
    }
  }
  return { ok: true, header: h, payload: p, signature: parts[2] || '', claims, expired };
}

/* ---------------- MD5 (UTF-8 input → lowercase hex) ---------------- */

const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

const MD5_K = (() => {
  const k = new Uint32Array(64);
  for (let i = 0; i < 64; i++) k[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
  return k;
})();

const rotl = (x: number, c: number) => ((x << c) | (x >>> (32 - c))) >>> 0;

export function md5Bytes(bytes: Uint8Array): Uint8Array {
  const len = bytes.length;
  const padded = new Uint8Array((((len + 8) >> 6) + 1) << 6);
  padded.set(bytes);
  padded[len] = 0x80;
  const bitLen = len * 8;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, bitLen >>> 0, true);
  view.setUint32(padded.length - 4, Math.floor(bitLen / 4294967296) >>> 0, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  const M = new Uint32Array(16);

  for (let off = 0; off < padded.length; off += 64) {
    for (let j = 0; j < 16; j++) M[j] = view.getUint32(off + j * 4, true);
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;
    for (let i = 0; i < 64; i++) {
      let F: number;
      let g: number;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      F = (F + A + MD5_K[i] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      B = (B + rotl(F, MD5_S[i])) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const ov = new DataView(out.buffer);
  ov.setUint32(0, a0, true);
  ov.setUint32(4, b0, true);
  ov.setUint32(8, c0, true);
  ov.setUint32(12, d0, true);
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function md5Hex(text: string): string {
  return bytesToHex(md5Bytes(new TextEncoder().encode(text)));
}

export type ShaAlg = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export async function shaBytes(alg: ShaAlg, bytes: Uint8Array): Promise<Uint8Array> {
  const buf = await crypto.subtle.digest(alg, bytes);
  return new Uint8Array(buf);
}

export async function hashHex(alg: 'MD5' | ShaAlg, text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  if (alg === 'MD5') return bytesToHex(md5Bytes(bytes));
  return bytesToHex(await shaBytes(alg, bytes));
}

/* ---------------- UUID v4 ---------------- */

export function uuidV4(count = 1, opts: { uppercase?: boolean; braces?: boolean; noHyphens?: boolean } = {}): string[] {
  const n = Math.max(1, Math.min(500, Math.floor(count) || 1));
  const out: string[] = [];
  const bytes = new Uint8Array(16);
  for (let i = 0; i < n; i++) {
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
    bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 4122 variant
    const hex = bytesToHex(bytes);
    let s = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    if (opts.noHyphens) s = s.replace(/-/g, '');
    if (opts.uppercase) s = s.toUpperCase();
    if (opts.braces) s = `{${s}}`;
    out.push(s);
  }
  return out;
}

/* ---------------- Number base conversion (arbitrary precision via BigInt) ---------------- */

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

export function convertBase(value: string, from: number, to: number): { ok: true; value: string } | { ok: false; message: string } {
  if (!Number.isInteger(from) || from < 2 || from > 36) return { ok: false, message: 'Source base must be between 2 and 36.' };
  if (!Number.isInteger(to) || to < 2 || to > 36) return { ok: false, message: 'Target base must be between 2 and 36.' };
  let s = value.trim().toLowerCase().replace(/[\s_,]/g, '');
  if (!s) return { ok: false, message: 'Enter a number first.' };
  let neg = false;
  if (s[0] === '-' || s[0] === '+') {
    neg = s[0] === '-';
    s = s.slice(1);
  }
  if (from === 16 && /^0x/.test(s)) s = s.slice(2);
  if (from === 2 && /^0b/.test(s)) s = s.slice(2);
  if (from === 8 && /^0o/.test(s)) s = s.slice(2);
  if (!s) return { ok: false, message: 'Enter a number first.' };
  let n = 0n;
  const bigFrom = BigInt(from);
  for (const ch of s) {
    const d = DIGITS.indexOf(ch);
    if (d < 0 || d >= from) return { ok: false, message: `"${ch}" is not a valid digit for base ${from}.` };
    n = n * bigFrom + BigInt(d);
  }
  if (n === 0n) return { ok: true, value: '0' };
  let out = '';
  const bigTo = BigInt(to);
  while (n > 0n) {
    out = DIGITS[Number(n % bigTo)] + out;
    n = n / bigTo;
  }
  return { ok: true, value: (neg ? '-' : '') + out };
}

/* ---------------- IPv4 subnet calculator ---------------- */

export function parseIpv4(ip: string): number | null {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(p)) return null;
    const v = Number(p);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n >>> 0;
}

export function intToIp(n: number): string {
  const u = n >>> 0;
  return `${u >>> 24}.${(u >>> 16) & 255}.${(u >>> 8) & 255}.${u & 255}`;
}

export type SubnetInfo = {
  ip: string;
  cidr: number;
  mask: string;
  wildcard: string;
  network: string;
  broadcast: string;
  firstHost: string;
  lastHost: string;
  totalAddresses: number;
  usableHosts: number;
  ipClass: string;
  isPrivate: boolean;
  binary: string;
};

export function subnetInfo(ip: string, cidr: number): { ok: true; value: SubnetInfo } | { ok: false; message: string } {
  const n = parseIpv4(ip);
  if (n === null) return { ok: false, message: 'Enter a valid IPv4 address, like 192.168.1.10.' };
  if (!Number.isInteger(cidr) || cidr < 0 || cidr > 32) return { ok: false, message: 'CIDR prefix must be a whole number from 0 to 32.' };
  const mask = cidr === 0 ? 0 : (0xffffffff << (32 - cidr)) >>> 0;
  const network = (n & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const total = Math.pow(2, 32 - cidr);
  const usable = cidr >= 31 ? (cidr === 32 ? 1 : 2) : total - 2;
  const firstHost = cidr >= 31 ? network : (network + 1) >>> 0;
  const lastHost = cidr >= 31 ? broadcast : (broadcast - 1) >>> 0;
  const firstOctet = n >>> 24;
  const secondOctet = (n >>> 16) & 255;
  const ipClass = firstOctet < 128 ? 'A' : firstOctet < 192 ? 'B' : firstOctet < 224 ? 'C' : firstOctet < 240 ? 'D' : 'E';
  const isPrivate = firstOctet === 10 || (firstOctet === 172 && secondOctet >= 16 && secondOctet <= 31) || (firstOctet === 192 && secondOctet === 168);
  return {
    ok: true,
    value: {
      ip: intToIp(n),
      cidr,
      mask: intToIp(mask),
      wildcard: intToIp(~mask >>> 0),
      network: intToIp(network),
      broadcast: intToIp(broadcast),
      firstHost: intToIp(firstHost),
      lastHost: intToIp(lastHost),
      totalAddresses: total,
      usableHosts: usable,
      ipClass,
      isPrivate,
      binary: (n >>> 0).toString(2).padStart(32, '0').replace(/(.{8})(?=.)/g, '$1.'),
    },
  };
}

/* ---------------- QR code matrix ---------------- */

import qrcode from 'qrcode-generator';

// qrcode-generator's default byte encoder masks code units to 8 bits; switch to real UTF-8
// so Chinese, emoji and other non-Latin text encode correctly.
qrcode.stringToBytes = ((s: string) => Array.from(new TextEncoder().encode(s))) as typeof qrcode.stringToBytes;

export type QrMatrix = { text: string; size: number; modules: boolean[][]; errorCorrection: string };

export function buildQrMatrix(text: string, ec: 'L' | 'M' | 'Q' | 'H' = 'M'): { ok: true; value: QrMatrix } | { ok: false; message: string } {
  if (!text) return { ok: false, message: 'Enter some text or a URL first.' };
  try {
    const qr = qrcode(0, ec);
    qr.addData(text);
    qr.make();
    const size = qr.getModuleCount();
    const modules: boolean[][] = [];
    for (let r = 0; r < size; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < size; c++) row.push(qr.isDark(r, c));
      modules.push(row);
    }
    return { ok: true, value: { text, size, modules, errorCorrection: ec } };
  } catch (e) {
    return { ok: false, message: 'Could not generate a QR code: ' + (e instanceof Error ? e.message : String(e)) };
  }
}

/** Build an SVG string (paths only, safe to inject) from a QR matrix. */
export function qrToSvg(m: QrMatrix, cell = 8, margin = 4): string {
  const dim = (m.size + margin * 2) * cell;
  let d = '';
  for (let r = 0; r < m.size; r++) {
    for (let c = 0; c < m.size; c++) {
      if (m.modules[r][c]) d += `M${(c + margin) * cell} ${(r + margin) * cell}h${cell}v${cell}h-${cell}z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${dim}" height="${dim}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
// HMAC calculator — MD5 / SHA-1 / SHA-256 / SHA-384 / SHA-512.
// SHA family uses Web Crypto (works in browsers and Node 22); HMAC-MD5 is
// implemented directly on top of the pure-JS MD5 already used by the hash tool.

import { md5Bytes } from './web-tools.ts';

export type HmacAlg = 'MD5' | 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';
export type InputEncoding = 'utf8' | 'hex' | 'base64';

export const HMAC_ALGS: Array<{ id: HmacAlg; label: string; short: string; note: string }> = [
  { id: 'SHA-256', label: 'HMAC-SHA256', short: 'HS256', note: 'Webhooks, JWT HS256, TOTP, API signatures — the default choice' },
  { id: 'SHA-1', label: 'HMAC-SHA1', short: 'HS1', note: 'Legacy APIs, some OAuth 1.0 and payment signers' },
  { id: 'SHA-512', label: 'HMAC-SHA512', short: 'HS512', note: 'JWT HS512 and extra-strength signatures' },
  { id: 'SHA-384', label: 'HMAC-SHA384', short: 'HS384', note: 'JWT HS384' },
  { id: 'MD5', label: 'HMAC-MD5', short: 'HSMD5', note: 'Legacy systems only — not collision resistant' },
];

export type HmacResult =
  | { ok: true; bytes: Uint8Array; hex: string; base64: string; base64url: string }
  | { ok: false; error: string };

export function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

export function fromHex(input: string): { ok: true; bytes: Uint8Array } | { ok: false; error: string } {
  const clean = input.replace(/[\s:_-]/g, '').replace(/^0x/i, '');
  if (clean.length === 0) return { ok: true, bytes: new Uint8Array() };
  if (clean.length % 2 !== 0) return { ok: false, error: 'Hex input has an odd number of digits — every byte needs two hex characters.' };
  if (!/^[0-9a-fA-F]+$/.test(clean)) return { ok: false, error: 'Hex input contains characters other than 0-9 and a-f.' };
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return { ok: true, bytes };
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}

export function fromBase64(input: string): { ok: true; bytes: Uint8Array } | { ok: false; error: string } {
  let clean = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!clean) return { ok: true, bytes: new Uint8Array() };
  const pad = clean.length % 4;
  if (pad === 1) return { ok: false, error: 'Base64 input has an invalid length.' };
  if (pad) clean += '='.repeat(4 - pad);
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) return { ok: false, error: 'Base64 input contains invalid characters.' };
  try {
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { ok: true, bytes };
  } catch {
    return { ok: false, error: 'Base64 input could not be decoded.' };
  }
}

export function decodeInput(input: string, encoding: InputEncoding): { ok: true; bytes: Uint8Array } | { ok: false; error: string } {
  if (encoding === 'hex') return fromHex(input);
  if (encoding === 'base64') return fromBase64(input);
  return { ok: true, bytes: new TextEncoder().encode(input) };
}

/** HMAC-MD5 (RFC 2104) built on the pure-JS MD5. Block size 64 bytes. */
export function hmacMd5(key: Uint8Array, message: Uint8Array): Uint8Array {
  const block = 64;
  let k = key.length > block ? md5Bytes(key) : key.slice();
  const padded = new Uint8Array(block);
  padded.set(k);
  const ipad = new Uint8Array(block + message.length);
  const opad = new Uint8Array(block + 16);
  for (let i = 0; i < block; i++) {
    ipad[i] = padded[i] ^ 0x36;
    opad[i] = padded[i] ^ 0x5c;
  }
  ipad.set(message, block);
  const inner = md5Bytes(ipad);
  opad.set(inner, block);
  return md5Bytes(opad);
}

async function hmacSha(alg: Exclude<HmacAlg, 'MD5'>, key: Uint8Array, message: Uint8Array): Promise<Uint8Array> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('Web Crypto is not available in this browser — SHA-1 and SHA-256/384/512 HMAC need a secure context (https).');
  // TS lib types are picky about BufferSource vs Uint8Array<ArrayBufferLike>; copy into fresh buffers.
  const keyBuf = new Uint8Array(key).buffer;
  const msgBuf = new Uint8Array(message).buffer;
  const cryptoKey = await subtle.importKey('raw', keyBuf, { name: 'HMAC', hash: { name: alg } }, false, ['sign']);
  const sig = await subtle.sign('HMAC', cryptoKey, msgBuf);
  return new Uint8Array(sig);
}

export type HmacOptions = {
  alg: HmacAlg;
  key: string;
  message: string;
  keyEncoding?: InputEncoding;
  messageEncoding?: InputEncoding;
};

/** Compute HMAC and return hex, standard base64 and URL-safe base64. */
export async function computeHmac(opts: HmacOptions): Promise<HmacResult> {
  const keyDec = decodeInput(opts.key, opts.keyEncoding ?? 'utf8');
  if (!keyDec.ok) return { ok: false, error: `Key: ${keyDec.error}` };
  const msgDec = decodeInput(opts.message, opts.messageEncoding ?? 'utf8');
  if (!msgDec.ok) return { ok: false, error: `Message: ${msgDec.error}` };
  if (keyDec.bytes.length === 0) return { ok: false, error: 'Enter a secret key first.' };
  try {
    const bytes = opts.alg === 'MD5'
      ? hmacMd5(keyDec.bytes, msgDec.bytes)
      : await hmacSha(opts.alg, keyDec.bytes, msgDec.bytes);
    const hex = toHex(bytes);
    return { ok: true, bytes, hex, base64: bytesToBase64(bytes), base64url: bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'HMAC computation failed.' };
  }
}

/** Compare two hex/base64 signatures without leaking position through timing. */
export function signaturesMatch(expected: string, actual: string): { match: boolean; normalizedExpected: string; normalizedActual: string } {
  const norm = (s: string) => s.trim().toLowerCase().replace(/[\s:_-]/g, '').replace(/=+$/, '');
  const a = norm(expected);
  const b = norm(actual);
  if (!a) return { match: false, normalizedExpected: a, normalizedActual: b };
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return { match: diff === 0, normalizedExpected: a, normalizedActual: b };
}

/** Ready-to-paste snippets using the same inputs. */
export function hmacSnippets(opts: { alg: HmacAlg; keyEncoding: InputEncoding; messageEncoding: InputEncoding }): Array<{ id: string; label: string; code: string }> {
  const alg = opts.alg;
  const nodeAlg = alg === 'MD5' ? 'md5' : alg.toLowerCase().replace('-', '');
  const pyAlg = alg === 'MD5' ? 'md5' : alg.toLowerCase().replace('-', '');
  const phpAlg = alg === 'MD5' ? 'md5' : alg.toLowerCase().replace('-', '');
  const nodeHash = alg === 'MD5' ? "'md5'" : `'${nodeAlg}'`;
  const keyExpr = opts.keyEncoding === 'utf8'
    ? "process.env.HMAC_SECRET"
    : `${opts.keyEncoding === 'hex' ? "Buffer.from(process.env.HMAC_SECRET, 'hex')" : "Buffer.from(process.env.HMAC_SECRET, 'base64')"}`;
  const msgExpr = opts.messageEncoding === 'utf8' ? 'body' : `Buffer.from(body, '${opts.messageEncoding}')`;
  return [
    {
      id: 'node',
      label: 'Node.js',
      code: `import crypto from 'node:crypto';\n\nconst signature = crypto\n  .createHmac(${nodeHash}, ${keyExpr})\n  .update(${msgExpr})\n  .digest('hex');`,
    },
    {
      id: 'python',
      label: 'Python',
      code: `import hmac, hashlib\n\nsignature = hmac.new(SECRET, body, hashlib.${pyAlg}).hexdigest()`,
    },
    {
      id: 'php',
      label: 'PHP',
      code: `<?php\n$signature = hash_hmac('${phpAlg}', $body, $secret);`,
    },
    {
      id: 'go',
      label: 'Go',
      code: `mac := hmac.New(${alg === 'MD5' ? 'md5.New' : alg === 'SHA-1' ? 'sha1.New' : alg === 'SHA-256' ? 'sha256.New' : alg === 'SHA-384' ? 'sha512.New384' : 'sha512.New'}, []byte(secret))\nmac.Write([]byte(body))\nsignature := hex.EncodeToString(mac.Sum(nil))`,
    },
    {
      id: 'java',
      label: 'Java',
      code: `Mac mac = Mac.getInstance("Hmac${alg.replace('-', '')}");\nmac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "Hmac${alg.replace('-', '')}"));\nString signature = HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));`,
    },
  ];
}
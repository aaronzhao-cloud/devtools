/**
 * Hash generator toolkit — pure functions shared by the browser component and Node tests.
 * Covers MD5, SHA-1, SHA-256/384/512, SHA3-256/512 (Keccak) and CRC32, plus HMAC,
 * streaming file hashing (Blob chunks), expected-hash detection, checksum-file
 * verification and terminal snippets. No DOM access here; nothing is uploaded.
 */

export type HashAlg = 'MD5' | 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512' | 'SHA3-256' | 'SHA3-512' | 'CRC32';
export type DigestFormat = 'hex' | 'HEX' | 'base64' | 'base64url';
export type LineEnding = 'as-is' | 'lf' | 'crlf';
export type TrailingNewline = 'keep' | 'add' | 'strip';
export type HmacKeyEncoding = 'utf8' | 'hex' | 'base64';

export interface HashAlgInfo {
  id: HashAlg;
  label: string;
  bits: number;
  hexLength: number;
  safety: 'legacy' | 'ok' | 'checksum';
  tag: string;
  note: string;
}

export const HASH_ALGS: HashAlgInfo[] = [
  { id: 'MD5', label: 'MD5', bits: 128, hexLength: 32, safety: 'legacy', tag: '128-bit', note: 'Legacy checksums only — MD5 collisions are trivial to construct, never use it for signatures or passwords.' },
  { id: 'SHA-1', label: 'SHA-1', bits: 160, hexLength: 40, safety: 'legacy', tag: '160-bit', note: 'Deprecated for security (chosen-prefix collisions since 2017) — still seen in old Git and checksum lists.' },
  { id: 'SHA-256', label: 'SHA-256', bits: 256, hexLength: 64, safety: 'ok', tag: '256-bit', note: 'The default for file integrity, code signing, TLS and most APIs.' },
  { id: 'SHA-384', label: 'SHA-384', bits: 384, hexLength: 96, safety: 'ok', tag: '384-bit', note: 'Truncated SHA-512 — used in TLS suites and some government profiles.' },
  { id: 'SHA-512', label: 'SHA-512', bits: 512, hexLength: 128, safety: 'ok', tag: '512-bit', note: 'Bigger security margin; often faster than SHA-256 on 64-bit CPUs.' },
  { id: 'SHA3-256', label: 'SHA3-256', bits: 256, hexLength: 64, safety: 'ok', tag: '256-bit', note: 'Keccak sponge design (FIPS 202) — a different family from SHA-2, same 256-bit output size.' },
  { id: 'SHA3-512', label: 'SHA3-512', bits: 512, hexLength: 128, safety: 'ok', tag: '512-bit', note: 'Keccak sponge design (FIPS 202) with a 512-bit output.' },
  { id: 'CRC32', label: 'CRC32', bits: 32, hexLength: 8, safety: 'checksum', tag: '32-bit', note: 'Fast error-detection checksum (ZIP, PNG, Ethernet) — not cryptographic, trivial to forge.' },
];

export const HASH_ALG_IDS: HashAlg[] = HASH_ALGS.map((a) => a.id);

export const HEX_LENGTH_TO_ALGS: Record<number, HashAlg[]> = {
  8: ['CRC32'],
  32: ['MD5'],
  40: ['SHA-1'],
  64: ['SHA-256', 'SHA3-256'],
  96: ['SHA-384'],
  128: ['SHA-512', 'SHA3-512'],
};

export const BYTE_LENGTH_TO_ALGS: Record<number, HashAlg[]> = {
  4: ['CRC32'],
  16: ['MD5'],
  20: ['SHA-1'],
  32: ['SHA-256', 'SHA3-256'],
  48: ['SHA-384'],
  64: ['SHA-512', 'SHA3-512'],
};

export interface HashExample {
  id: string;
  label: string;
  text: string;
  hint: string;
}

export const HASH_EXAMPLES: HashExample[] = [
  { id: 'hello', label: 'hello world', text: 'hello world', hint: 'Classic test string' },
  { id: 'empty', label: 'Empty string', text: '', hint: 'Hash of zero bytes' },
  { id: 'newline', label: 'Trailing newline', text: 'hello world\n', hint: 'What echo adds' },
  { id: 'utf8', label: '中文 + emoji', text: '你好，世界 👋', hint: 'UTF-8 multi-byte' },
];

/* ------------------------------------------------------------------ */
/* Byte helpers                                                        */
/* ------------------------------------------------------------------ */

export function utf8Bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[\s:-]/g, '').replace(/^0x/i, '');
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const has1 = i + 1 < bytes.length;
    const has2 = i + 2 < bytes.length;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;
    out += B64_CHARS[b0 >> 2];
    out += B64_CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    out += has1 ? B64_CHARS[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += has2 ? B64_CHARS[b2 & 63] : '=';
  }
  return out;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Strict-ish Base64 / Base64URL decoder (accepts missing padding and whitespace). */
export function base64ToBytes(input: string): { ok: true; bytes: Uint8Array } | { ok: false; error: string } {
  const cleaned = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!cleaned) return { ok: true, bytes: new Uint8Array() };
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned)) return { ok: false, error: 'Contains characters that are not valid Base64.' };
  const noPad = cleaned.replace(/=+$/, '');
  if (noPad.length % 4 === 1) return { ok: false, error: 'Invalid Base64 length (a group cannot have just 1 character).' };
  const out: number[] = [];
  for (let i = 0; i < noPad.length; i += 4) {
    const c0 = B64_CHARS.indexOf(noPad[i]);
    const c1 = B64_CHARS.indexOf(noPad[i + 1]);
    const c2 = i + 2 < noPad.length ? B64_CHARS.indexOf(noPad[i + 2]) : -1;
    const c3 = i + 3 < noPad.length ? B64_CHARS.indexOf(noPad[i + 3]) : -1;
    if (c0 < 0 || c1 < 0) return { ok: false, error: 'Contains characters that are not valid Base64.' };
    out.push((c0 << 2) | (c1 >> 4));
    if (c2 >= 0) out.push(((c1 & 15) << 4) | (c2 >> 2));
    if (c2 >= 0 && c3 >= 0) out.push(((c2 & 3) << 6) | c3);
  }
  return { ok: true, bytes: new Uint8Array(out) };
}

export function formatDigest(bytes: Uint8Array, format: DigestFormat): string {
  if (format === 'hex') return bytesToHex(bytes);
  if (format === 'HEX') return bytesToHex(bytes).toUpperCase();
  if (format === 'base64') return bytesToBase64(bytes);
  return bytesToBase64Url(bytes);
}

/* ------------------------------------------------------------------ */
/* Incremental hashers (streaming; shared by one-shot + file hashing)  */
/* ------------------------------------------------------------------ */

export interface Hasher {
  update(chunk: Uint8Array): void;
  digest(): Uint8Array;
}

const rotl32 = (x: number, c: number) => ((x << c) | (x >>> (32 - c))) >>> 0;
const rotr32 = (x: number, c: number) => ((x >>> c) | (x << (32 - c))) >>> 0;

function readU32BE(b: Uint8Array, p: number): number {
  return ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;
}
function readU32LE(b: Uint8Array, p: number): number {
  return (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0;
}
function writeU32BE(out: Uint8Array, p: number, v: number): void {
  out[p] = (v >>> 24) & 0xff;
  out[p + 1] = (v >>> 16) & 0xff;
  out[p + 2] = (v >>> 8) & 0xff;
  out[p + 3] = v & 0xff;
}
function writeU32LE(out: Uint8Array, p: number, v: number): void {
  out[p] = v & 0xff;
  out[p + 1] = (v >>> 8) & 0xff;
  out[p + 2] = (v >>> 16) & 0xff;
  out[p + 3] = (v >>> 24) & 0xff;
}

/** Shared buffered-block scaffolding for Merkle–Damgård hashes. */
abstract class BlockHasher implements Hasher {
  protected readonly blockSize: number;
  protected readonly buf: Uint8Array;
  protected bufLen = 0;
  protected total = 0;
  protected finished = false;

  constructor(blockSize: number) {
    this.blockSize = blockSize;
    this.buf = new Uint8Array(blockSize);
  }

  update(chunk: Uint8Array): void {
    if (this.finished) throw new Error('Hasher already finalized');
    if (!chunk || chunk.length === 0) return;
    this.total += chunk.length;
    let off = 0;
    if (this.bufLen > 0) {
      const need = this.blockSize - this.bufLen;
      if (chunk.length < need) {
        this.buf.set(chunk, this.bufLen);
        this.bufLen += chunk.length;
        return;
      }
      this.buf.set(chunk.subarray(0, need), this.bufLen);
      this.process(this.buf, 0);
      off = need;
      this.bufLen = 0;
    }
    while (off + this.blockSize <= chunk.length) {
      this.process(chunk, off);
      off += this.blockSize;
    }
    if (off < chunk.length) {
      this.buf.set(chunk.subarray(off), 0);
      this.bufLen = chunk.length - off;
    }
  }

  /** Append 0x80, zeros and a bit-length field (8 or 16 bytes), then flush. */
  protected padAndFlush(lengthFieldBytes: number, bigEndian = true): void {
    this.finished = true;
    const pad = new Uint8Array(this.blockSize * 2);
    pad.set(this.buf.subarray(0, this.bufLen));
    pad[this.bufLen] = 0x80;
    const padLen = this.bufLen + 1 <= this.blockSize - lengthFieldBytes ? this.blockSize : this.blockSize * 2;
    const bits = BigInt(this.total) * 8n;
    for (let i = 0; i < lengthFieldBytes; i++) {
      const byte = Number((bits >> BigInt(8 * i)) & 0xffn);
      pad[bigEndian ? padLen - 1 - i : padLen - lengthFieldBytes + i] = byte;
    }
    this.process(pad, 0);
    if (padLen === this.blockSize * 2) this.process(pad, this.blockSize);
  }

  protected abstract process(data: Uint8Array, off: number): void;
  abstract digest(): Uint8Array;
}

/* ---- MD5 ---- */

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

class Md5Hasher extends BlockHasher {
  private a0 = 0x67452301;
  private b0 = 0xefcdab89;
  private c0 = 0x98badcfe;
  private d0 = 0x10325476;
  private readonly M = new Uint32Array(16);

  constructor() {
    super(64);
  }

  protected process(data: Uint8Array, off: number): void {
    const M = this.M;
    for (let j = 0; j < 16; j++) M[j] = readU32LE(data, off + j * 4);
    let A = this.a0;
    let B = this.b0;
    let C = this.c0;
    let D = this.d0;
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
      B = (B + rotl32(F, MD5_S[i])) >>> 0;
    }
    this.a0 = (this.a0 + A) >>> 0;
    this.b0 = (this.b0 + B) >>> 0;
    this.c0 = (this.c0 + C) >>> 0;
    this.d0 = (this.d0 + D) >>> 0;
  }

  digest(): Uint8Array {
    this.padAndFlush(8, false);
    const out = new Uint8Array(16);
    writeU32LE(out, 0, this.a0);
    writeU32LE(out, 4, this.b0);
    writeU32LE(out, 8, this.c0);
    writeU32LE(out, 12, this.d0);
    return out;
  }
}

/* ---- SHA-1 ---- */

class Sha1Hasher extends BlockHasher {
  private h0 = 0x67452301;
  private h1 = 0xefcdab89;
  private h2 = 0x98badcfe;
  private h3 = 0x10325476;
  private h4 = 0xc3d2e1f0;
  private readonly w = new Uint32Array(80);

  constructor() {
    super(64);
  }

  protected process(data: Uint8Array, off: number): void {
    const w = this.w;
    for (let i = 0; i < 16; i++) w[i] = readU32BE(data, off + i * 4);
    for (let i = 16; i < 80; i++) w[i] = rotl32(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    let a = this.h0;
    let b = this.h1;
    let c = this.h2;
    let d = this.h3;
    let e = this.h4;
    for (let i = 0; i < 80; i++) {
      let f: number;
      let k: number;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const t = (rotl32(a, 5) + f + e + k + w[i]) >>> 0;
      e = d;
      d = c;
      c = rotl32(b, 30);
      b = a;
      a = t;
    }
    this.h0 = (this.h0 + a) >>> 0;
    this.h1 = (this.h1 + b) >>> 0;
    this.h2 = (this.h2 + c) >>> 0;
    this.h3 = (this.h3 + d) >>> 0;
    this.h4 = (this.h4 + e) >>> 0;
  }

  digest(): Uint8Array {
    this.padAndFlush(8);
    const out = new Uint8Array(20);
    writeU32BE(out, 0, this.h0);
    writeU32BE(out, 4, this.h1);
    writeU32BE(out, 8, this.h2);
    writeU32BE(out, 12, this.h3);
    writeU32BE(out, 16, this.h4);
    return out;
  }
}

/* ---- SHA-256 ---- */

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

class Sha256Hasher extends BlockHasher {
  private readonly h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  private readonly w = new Uint32Array(64);

  constructor() {
    super(64);
  }

  protected process(data: Uint8Array, off: number): void {
    const w = this.w;
    for (let i = 0; i < 16; i++) w[i] = readU32BE(data, off + i * 4);
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15];
      const y = w[i - 2];
      const s0 = rotr32(x, 7) ^ rotr32(x, 18) ^ (x >>> 3);
      const s1 = rotr32(y, 17) ^ rotr32(y, 19) ^ (y >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = this.h[0];
    let b = this.h[1];
    let c = this.h[2];
    let d = this.h[3];
    let e = this.h[4];
    let f = this.h[5];
    let g = this.h[6];
    let h = this.h[7];
    for (let i = 0; i < 64; i++) {
      const S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    this.h[0] = (this.h[0] + a) >>> 0;
    this.h[1] = (this.h[1] + b) >>> 0;
    this.h[2] = (this.h[2] + c) >>> 0;
    this.h[3] = (this.h[3] + d) >>> 0;
    this.h[4] = (this.h[4] + e) >>> 0;
    this.h[5] = (this.h[5] + f) >>> 0;
    this.h[6] = (this.h[6] + g) >>> 0;
    this.h[7] = (this.h[7] + h) >>> 0;
  }

  digest(): Uint8Array {
    this.padAndFlush(8);
    const out = new Uint8Array(32);
    for (let i = 0; i < 8; i++) writeU32BE(out, i * 4, this.h[i]);
    return out;
  }
}

/* ---- SHA-384 / SHA-512 (32-bit hi/lo pairs, no BigInt in the hot loop) ---- */

function rotrHi(h: number, l: number, n: number): number {
  if (n === 0) return h;
  return n < 32 ? ((h >>> n) | (l << (32 - n))) >>> 0 : ((l >>> (n - 32)) | (h << (64 - n))) >>> 0;
}
function rotrLo(h: number, l: number, n: number): number {
  if (n === 0) return l;
  return n < 32 ? ((l >>> n) | (h << (32 - n))) >>> 0 : ((h >>> (n - 32)) | (l << (64 - n))) >>> 0;
}
function shr64Hi(h: number, _l: number, n: number): number {
  return n < 32 ? (h >>> n) >>> 0 : 0;
}
function shr64Lo(h: number, l: number, n: number): number {
  return n < 32 ? ((l >>> n) | (h << (32 - n))) >>> 0 : (l >>> (n - 32)) >>> 0;
}
function rotl64Hi(h: number, l: number, n: number): number {
  if (n === 0) return h;
  return n < 32 ? ((h << n) | (l >>> (32 - n))) >>> 0 : ((l << (n - 32)) | (h >>> (64 - n))) >>> 0;
}
function rotl64Lo(h: number, l: number, n: number): number {
  if (n === 0) return l;
  return n < 32 ? ((l << n) | (h >>> (32 - n))) >>> 0 : ((h << (n - 32)) | (l >>> (64 - n))) >>> 0;
}

const SHA512_K_HEX = [
  '428a2f98d728ae22', '7137449123ef65cd', 'b5c0fbcfec4d3b2f', 'e9b5dba58189dbbc',
  '3956c25bf348b538', '59f111f1b605d019', '923f82a4af194f9b', 'ab1c5ed5da6d8118',
  'd807aa98a3030242', '12835b0145706fbe', '243185be4ee4b28c', '550c7dc3d5ffb4e2',
  '72be5d74f27b896f', '80deb1fe3b1696b1', '9bdc06a725c71235', 'c19bf174cf692694',
  'e49b69c19ef14ad2', 'efbe4786384f25e3', '0fc19dc68b8cd5b5', '240ca1cc77ac9c65',
  '2de92c6f592b0275', '4a7484aa6ea6e483', '5cb0a9dcbd41fbd4', '76f988da831153b5',
  '983e5152ee66dfab', 'a831c66d2db43210', 'b00327c898fb213f', 'bf597fc7beef0ee4',
  'c6e00bf33da88fc2', 'd5a79147930aa725', '06ca6351e003826f', '142929670a0e6e70',
  '27b70a8546d22ffc', '2e1b21385c26c926', '4d2c6dfc5ac42aed', '53380d139d95b3df',
  '650a73548baf63de', '766a0abb3c77b2a8', '81c2c92e47edaee6', '92722c851482353b',
  'a2bfe8a14cf10364', 'a81a664bbc423001', 'c24b8b70d0f89791', 'c76c51a30654be30',
  'd192e819d6ef5218', 'd69906245565a910', 'f40e35855771202a', '106aa07032bbd1b8',
  '19a4c116b8d2d0c8', '1e376c085141ab53', '2748774cdf8eeb99', '34b0bcb5e19b48a8',
  '391c0cb3c5c95a63', '4ed8aa4ae3418acb', '5b9cca4f7763e373', '682e6ff3d6b2b8a3',
  '748f82ee5defb2fc', '78a5636f43172f60', '84c87814a1f0ab72', '8cc702081a6439ec',
  '90befffa23631e28', 'a4506cebde82bde9', 'bef9a3f7b2c67915', 'c67178f2e372532b',
  'ca273eceea26619c', 'd186b8c721c0c207', 'eada7dd6cde0eb1e', 'f57d4f7fee6ed178',
  '06f067aa72176fba', '0a637dc5a2c898a6', '113f9804bef90dae', '1b710b35131c471b',
  '28db77f523047d84', '32caab7b40c72493', '3c9ebe0a15c9bebc', '431d67c49c100d4c',
  '4cc5d4becb3e42b6', '597f299cfc657e2a', '5fcb6fab3ad6faec', '6c44198c4a475817',
];
const SHA512_K_HI = new Uint32Array(80);
const SHA512_K_LO = new Uint32Array(80);
for (let i = 0; i < 80; i++) {
  const v = BigInt('0x' + SHA512_K_HEX[i]);
  SHA512_K_HI[i] = Number(v >> 32n) >>> 0;
  SHA512_K_LO[i] = Number(v & 0xffffffffn) >>> 0;
}

const SHA512_IV: Array<[string, string]> = [
  ['6a09e667', 'f3bcc908'], ['bb67ae85', '84caa73b'], ['3c6ef372', 'fe94f82b'], ['a54ff53a', '5f1d36f1'],
  ['510e527f', 'ade682d1'], ['9b05688c', '2b3e6c1f'], ['1f83d9ab', 'fb41bd6b'], ['5be0cd19', '137e2179'],
];
const SHA384_IV: Array<[string, string]> = [
  ['cbbb9d5d', 'c1059ed8'], ['629a292a', '367cd507'], ['9159015a', '3070dd17'], ['152fecd8', 'f70e5939'],
  ['67332667', 'ffc00b31'], ['8eb44a87', '68581511'], ['db0c2e0d', '64f98fa7'], ['47b5481d', 'befa4fa4'],
];

class Sha512Hasher extends BlockHasher {
  private readonly hh: Uint32Array;
  private readonly hl: Uint32Array;
  private readonly wh = new Uint32Array(80);
  private readonly wl = new Uint32Array(80);
  private readonly is384: boolean;

  constructor(is384: boolean) {
    super(128);
    this.is384 = is384;
    const iv = is384 ? SHA384_IV : SHA512_IV;
    this.hh = new Uint32Array(iv.map((p) => parseInt(p[0], 16) >>> 0));
    this.hl = new Uint32Array(iv.map((p) => parseInt(p[1], 16) >>> 0));
  }

  protected process(data: Uint8Array, off: number): void {
    const wh = this.wh;
    const wl = this.wl;
    for (let i = 0; i < 16; i++) {
      const p = off + i * 8;
      wh[i] = readU32BE(data, p);
      wl[i] = readU32BE(data, p + 4);
    }
    for (let i = 16; i < 80; i++) {
      const ai = i - 15;
      const ah = wh[ai];
      const al = wl[ai];
      const s0h = (rotrHi(ah, al, 1) ^ rotrHi(ah, al, 8) ^ shr64Hi(ah, al, 7)) >>> 0;
      const s0l = (rotrLo(ah, al, 1) ^ rotrLo(ah, al, 8) ^ shr64Lo(ah, al, 7)) >>> 0;
      const bi = i - 2;
      const bh = wh[bi];
      const bl = wl[bi];
      const s1h = (rotrHi(bh, bl, 19) ^ rotrHi(bh, bl, 61) ^ shr64Hi(bh, bl, 6)) >>> 0;
      const s1l = (rotrLo(bh, bl, 19) ^ rotrLo(bh, bl, 61) ^ shr64Lo(bh, bl, 6)) >>> 0;

      const w16l = wl[i - 16];
      const w16h = wh[i - 16];
      let l = (w16l + s0l) >>> 0;
      let h = (w16h + s0h + (l < w16l ? 1 : 0)) >>> 0;
      const w7l = wl[i - 7];
      const w7h = wh[i - 7];
      const l2 = (l + w7l) >>> 0;
      h = (h + w7h + (l2 < l ? 1 : 0)) >>> 0;
      l = l2;
      const l3 = (l + s1l) >>> 0;
      h = (h + s1h + (l3 < l ? 1 : 0)) >>> 0;
      wh[i] = h >>> 0;
      wl[i] = l3 >>> 0;
    }

    let ah = this.hh[0], al = this.hl[0];
    let bh = this.hh[1], bl = this.hl[1];
    let ch = this.hh[2], cl = this.hl[2];
    let dh = this.hh[3], dl = this.hl[3];
    let eh = this.hh[4], el = this.hl[4];
    let fh = this.hh[5], fl = this.hl[5];
    let gh = this.hh[6], gl = this.hl[6];
    let hh = this.hh[7], hl = this.hl[7];

    for (let i = 0; i < 80; i++) {
      const S1h = (rotrHi(eh, el, 14) ^ rotrHi(eh, el, 18) ^ rotrHi(eh, el, 41)) >>> 0;
      const S1l = (rotrLo(eh, el, 14) ^ rotrLo(eh, el, 18) ^ rotrLo(eh, el, 41)) >>> 0;
      const chh = ((eh & fh) ^ (~eh & gh)) >>> 0;
      const chl = ((el & fl) ^ (~el & gl)) >>> 0;

      let th = hh, tl = hl;
      let nl = (tl + S1l) >>> 0;
      th = (th + S1h + (nl < tl ? 1 : 0)) >>> 0;
      tl = nl;
      nl = (tl + chl) >>> 0;
      th = (th + chh + (nl < tl ? 1 : 0)) >>> 0;
      tl = nl;
      const khi = SHA512_K_HI[i];
      const klo = SHA512_K_LO[i];
      nl = (tl + klo) >>> 0;
      th = (th + khi + (nl < tl ? 1 : 0)) >>> 0;
      tl = nl;
      const wli = wl[i];
      nl = (tl + wli) >>> 0;
      th = (th + wh[i] + (nl < tl ? 1 : 0)) >>> 0;
      tl = nl;
      const t1h = th, t1l = tl;

      const S0h = (rotrHi(ah, al, 28) ^ rotrHi(ah, al, 34) ^ rotrHi(ah, al, 39)) >>> 0;
      const S0l = (rotrLo(ah, al, 28) ^ rotrLo(ah, al, 34) ^ rotrLo(ah, al, 39)) >>> 0;
      const majh = ((ah & bh) ^ (ah & ch) ^ (bh & ch)) >>> 0;
      const majl = ((al & bl) ^ (al & cl) ^ (bl & cl)) >>> 0;
      const t2l = (S0l + majl) >>> 0;
      const t2h = (S0h + majh + (t2l < S0l ? 1 : 0)) >>> 0;

      hh = gh; hl = gl;
      gh = fh; gl = fl;
      fh = eh; fl = el;
      const nel = (dl + t1l) >>> 0;
      const neh = (dh + t1h + (nel < dl ? 1 : 0)) >>> 0;
      eh = neh; el = nel;
      dh = ch; dl = cl;
      ch = bh; cl = bl;
      bh = ah; bl = al;
      const nal = (t1l + t2l) >>> 0;
      ah = (t1h + t2h + (nal < t1l ? 1 : 0)) >>> 0;
      al = nal;
    }

    const addState = (i: number, xh: number, xl: number) => {
      const old = this.hl[i];
      const lo = (old + xl) >>> 0;
      this.hh[i] = (this.hh[i] + xh + (lo < old ? 1 : 0)) >>> 0;
      this.hl[i] = lo;
    };
    addState(0, ah, al);
    addState(1, bh, bl);
    addState(2, ch, cl);
    addState(3, dh, dl);
    addState(4, eh, el);
    addState(5, fh, fl);
    addState(6, gh, gl);
    addState(7, hh, hl);
  }

  digest(): Uint8Array {
    this.padAndFlush(16);
    const out = new Uint8Array(this.is384 ? 48 : 64);
    const n = this.is384 ? 6 : 8;
    for (let i = 0; i < n; i++) {
      writeU32BE(out, i * 8, this.hh[i]);
      writeU32BE(out, i * 8 + 4, this.hl[i]);
    }
    return out;
  }
}

/* ---- SHA-3 (Keccak-f[1600], pad 0x06) — numeric 64-bit lane pairs ---- */

const KECCAK_RC_HEX = [
  '0000000000000001', '0000000000008082', '800000000000808a', '8000000080008000',
  '000000000000808b', '0000000080000001', '8000000080008081', '8000000000008009',
  '000000000000008a', '0000000000000088', '0000000080008009', '000000008000000a',
  '000000008000808b', '800000000000008b', '8000000000008089', '8000000000008003',
  '8000000000008002', '8000000000000080', '000000000000800a', '800000008000000a',
  '8000000080008081', '8000000000008080', '0000000080000001', '8000000080008008',
];
const KECCAK_RC_HI = new Uint32Array(24);
const KECCAK_RC_LO = new Uint32Array(24);
for (let i = 0; i < 24; i++) {
  const v = BigInt('0x' + KECCAK_RC_HEX[i]);
  KECCAK_RC_HI[i] = Number(v >> 32n) >>> 0;
  KECCAK_RC_LO[i] = Number(v & 0xffffffffn) >>> 0;
}

const KECCAK_ROT: number[][] = [
  [0, 36, 3, 41, 18],
  [1, 44, 10, 45, 2],
  [62, 6, 43, 15, 61],
  [28, 55, 25, 21, 56],
  [27, 20, 39, 8, 14],
];

const keccakC = new Uint32Array(10);
const keccakB = new Uint32Array(50);

function keccakF1600(st: Uint32Array): void {
  const C = keccakC;
  const B = keccakB;
  for (let round = 0; round < 24; round++) {
    for (let x = 0; x < 5; x++) {
      let hi = 0;
      let lo = 0;
      for (let y = 0; y < 5; y++) {
        const i = 2 * (x + 5 * y);
        hi ^= st[i];
        lo ^= st[i + 1];
      }
      C[2 * x] = hi >>> 0;
      C[2 * x + 1] = lo >>> 0;
    }
    for (let x = 0; x < 5; x++) {
      const c1 = (x + 1) % 5;
      const c4 = (x + 4) % 5;
      const r1h = C[2 * c1];
      const r1l = C[2 * c1 + 1];
      const dh = (C[2 * c4] ^ rotl64Hi(r1h, r1l, 1)) >>> 0;
      const dl = (C[2 * c4 + 1] ^ rotl64Lo(r1h, r1l, 1)) >>> 0;
      for (let y = 0; y < 5; y++) {
        const i = 2 * (x + 5 * y);
        st[i] = (st[i] ^ dh) >>> 0;
        st[i + 1] = (st[i + 1] ^ dl) >>> 0;
      }
    }
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        const i = 2 * (x + 5 * y);
        const h = st[i];
        const l = st[i + 1];
        const r = KECCAK_ROT[x][y];
        const rh = r === 0 ? h : rotl64Hi(h, l, r);
        const rl = r === 0 ? l : rotl64Lo(h, l, r);
        const j = 2 * (y + 5 * ((2 * x + 3 * y) % 5));
        B[j] = rh;
        B[j + 1] = rl;
      }
    }
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        const i = 2 * (x + 5 * y);
        const i1 = 2 * (((x + 1) % 5) + 5 * y);
        const i2 = 2 * (((x + 2) % 5) + 5 * y);
        st[i] = (B[i] ^ (~B[i1] & B[i2])) >>> 0;
        st[i + 1] = (B[i + 1] ^ (~B[i1 + 1] & B[i2 + 1])) >>> 0;
      }
    }
    st[0] = (st[0] ^ KECCAK_RC_HI[round]) >>> 0;
    st[1] = (st[1] ^ KECCAK_RC_LO[round]) >>> 0;
  }
}

class Sha3Hasher implements Hasher {
  private readonly rate: number;
  private readonly outBytes: number;
  private readonly st = new Uint32Array(50);
  private readonly buf: Uint8Array;
  private bufLen = 0;
  private finished = false;

  constructor(bits: 256 | 512) {
    this.rate = bits === 256 ? 136 : 72;
    this.outBytes = bits / 8;
    this.buf = new Uint8Array(this.rate);
  }

  private absorb(data: Uint8Array, off: number): void {
    const lanes = this.rate / 8;
    const st = this.st;
    for (let i = 0; i < lanes; i++) {
      const p = off + i * 8;
      const lo = (data[p] | (data[p + 1] << 8) | (data[p + 2] << 16) | (data[p + 3] << 24)) >>> 0;
      const hi = (data[p + 4] | (data[p + 5] << 8) | (data[p + 6] << 16) | (data[p + 7] << 24)) >>> 0;
      st[2 * i] = (st[2 * i] ^ hi) >>> 0;
      st[2 * i + 1] = (st[2 * i + 1] ^ lo) >>> 0;
    }
    keccakF1600(st);
  }

  update(chunk: Uint8Array): void {
    if (this.finished) throw new Error('Hasher already finalized');
    if (!chunk || chunk.length === 0) return;
    let off = 0;
    if (this.bufLen > 0) {
      const need = this.rate - this.bufLen;
      if (chunk.length < need) {
        this.buf.set(chunk, this.bufLen);
        this.bufLen += chunk.length;
        return;
      }
      this.buf.set(chunk.subarray(0, need), this.bufLen);
      this.absorb(this.buf, 0);
      off = need;
      this.bufLen = 0;
    }
    while (off + this.rate <= chunk.length) {
      this.absorb(chunk, off);
      off += this.rate;
    }
    if (off < chunk.length) {
      this.buf.set(chunk.subarray(off), 0);
      this.bufLen = chunk.length - off;
    }
  }

  digest(): Uint8Array {
    this.finished = true;
    const block = new Uint8Array(this.rate);
    block.set(this.buf.subarray(0, this.bufLen));
    block[this.bufLen] ^= 0x06;
    block[this.rate - 1] ^= 0x80;
    this.absorb(block, 0);
    const out = new Uint8Array(this.outBytes);
    const lanes = this.outBytes / 8;
    for (let i = 0; i < lanes; i++) {
      const hi = this.st[2 * i];
      const lo = this.st[2 * i + 1];
      out[i * 8] = lo & 0xff;
      out[i * 8 + 1] = (lo >>> 8) & 0xff;
      out[i * 8 + 2] = (lo >>> 16) & 0xff;
      out[i * 8 + 3] = (lo >>> 24) & 0xff;
      out[i * 8 + 4] = hi & 0xff;
      out[i * 8 + 5] = (hi >>> 8) & 0xff;
      out[i * 8 + 6] = (hi >>> 16) & 0xff;
      out[i * 8 + 7] = (hi >>> 24) & 0xff;
    }
    return out;
  }
}

/* ---- CRC32 (IEEE 802.3, reflected 0xEDB88320) ---- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

class Crc32Hasher implements Hasher {
  private crc = 0xffffffff;
  private finished = false;

  update(chunk: Uint8Array): void {
    if (this.finished) throw new Error('Hasher already finalized');
    if (!chunk || chunk.length === 0) return;
    const t = CRC_TABLE;
    let c = this.crc;
    for (let i = 0; i < chunk.length; i++) c = t[(c ^ chunk[i]) & 0xff] ^ (c >>> 8);
    this.crc = c >>> 0;
  }

  digest(): Uint8Array {
    this.finished = true;
    const v = (this.crc ^ 0xffffffff) >>> 0;
    const out = new Uint8Array(4);
    writeU32BE(out, 0, v);
    return out;
  }
}

/* ---- Factory + HMAC ---- */

export function createHasher(alg: HashAlg): Hasher {
  switch (alg) {
    case 'MD5':
      return new Md5Hasher();
    case 'SHA-1':
      return new Sha1Hasher();
    case 'SHA-256':
      return new Sha256Hasher();
    case 'SHA-384':
      return new Sha512Hasher(true);
    case 'SHA-512':
      return new Sha512Hasher(false);
    case 'SHA3-256':
      return new Sha3Hasher(256);
    case 'SHA3-512':
      return new Sha3Hasher(512);
    case 'CRC32':
      return new Crc32Hasher();
  }
}

/** HMAC block size in bytes (SHA-3 uses its sponge rate). */
export function hmacBlockSize(alg: HashAlg): number {
  switch (alg) {
    case 'MD5':
    case 'SHA-1':
    case 'SHA-256':
      return 64;
    case 'SHA-384':
    case 'SHA-512':
      return 128;
    case 'SHA3-256':
      return 136;
    case 'SHA3-512':
      return 72;
    case 'CRC32':
      return 0;
  }
}

export function supportsHmac(alg: HashAlg): boolean {
  return alg !== 'CRC32';
}

class HmacHasher implements Hasher {
  private readonly inner: Hasher;
  private readonly outer: Hasher;
  private finished = false;

  constructor(alg: HashAlg, key: Uint8Array) {
    if (!supportsHmac(alg)) throw new Error(`${alg} does not support HMAC`);
    const block = hmacBlockSize(alg);
    const k = key.length > block ? oneShot(alg, key) : key;
    const ipad = new Uint8Array(block);
    const opad = new Uint8Array(block);
    for (let i = 0; i < block; i++) {
      const kb = i < k.length ? k[i] : 0;
      ipad[i] = kb ^ 0x36;
      opad[i] = kb ^ 0x5c;
    }
    this.inner = createHasher(alg);
    this.inner.update(ipad);
    this.outer = createHasher(alg);
    this.outer.update(opad);
  }

  update(chunk: Uint8Array): void {
    if (this.finished) throw new Error('Hasher already finalized');
    this.inner.update(chunk);
  }

  digest(): Uint8Array {
    this.finished = true;
    const innerDigest = this.inner.digest();
    this.outer.update(innerDigest);
    return this.outer.digest();
  }
}

export function createHmac(alg: HashAlg, key: Uint8Array): Hasher {
  return new HmacHasher(alg, key);
}

function oneShot(alg: HashAlg, bytes: Uint8Array): Uint8Array {
  const h = createHasher(alg);
  h.update(bytes);
  return h.digest();
}

export function md5Bytes(bytes: Uint8Array): Uint8Array {
  return oneShot('MD5', bytes);
}

export function crc32Number(bytes: Uint8Array): number {
  const d = oneShot('CRC32', bytes);
  return readU32BE(d, 0);
}

export function crc32Bytes(bytes: Uint8Array): Uint8Array {
  return oneShot('CRC32', bytes);
}

export function sha3Bytes(bytes: Uint8Array, outBytes: 32 | 64): Uint8Array {
  return oneShot(outBytes === 32 ? 'SHA3-256' : 'SHA3-512', bytes);
}

/* ------------------------------------------------------------------ */
/* Digest computation                                                  */
/* ------------------------------------------------------------------ */

export class HashUnavailableError extends Error {}

export interface HmacOptions {
  /** When set, compute HMAC with this key instead of a plain digest. */
  hmacKey?: Uint8Array;
}

export async function computeDigestBytes(alg: HashAlg, bytes: Uint8Array, opts: HmacOptions = {}): Promise<Uint8Array> {
  if (opts.hmacKey) return (() => {
    const h = createHmac(alg, opts.hmacKey!);
    h.update(bytes);
    return h.digest();
  })();
  return oneShot(alg, bytes);
}

export interface DigestResult {
  alg: HashAlg;
  /** Lowercase hex digest. */
  hex: string;
}

export async function computeDigests(
  bytes: Uint8Array,
  algs: HashAlg[] = HASH_ALG_IDS,
  opts: HmacOptions = {},
): Promise<DigestResult[]> {
  const out: DigestResult[] = [];
  for (const alg of algs) {
    if (opts.hmacKey && !supportsHmac(alg)) continue;
    const digest = await computeDigestBytes(alg, bytes, opts);
    out.push({ alg, hex: bytesToHex(digest) });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Streaming file hashing                                              */
/* ------------------------------------------------------------------ */

export const HASH_FILE_CHUNK_SIZE = 2 * 1024 * 1024; // 2 MB per slice
export const HASH_MAX_FILE_BYTES = 200 * 1024 * 1024; // 200 MB per file

export interface HashBlobOptions extends HmacOptions {
  onProgress?: (loaded: number, total: number) => void;
  /** Flip cancelled.current = true to abort; the promise resolves with null. */
  cancelled?: { current: boolean };
  chunkSize?: number;
}

/**
 * Hash a Blob/File in slices, feeding every selected algorithm in one pass.
 * Returns null if cancelled. Throws if a file exceeds HASH_MAX_FILE_BYTES.
 */
export async function hashBlob(blob: Blob, algs: HashAlg[], opts: HashBlobOptions = {}): Promise<DigestResult[] | null> {
  const total = blob.size;
  if (total > HASH_MAX_FILE_BYTES) {
    throw new Error(`File is ${formatBytesHuman(total)} — the limit is ${formatBytesHuman(HASH_MAX_FILE_BYTES)} per file.`);
  }
  const useAlgs = opts.hmacKey ? algs.filter((a) => supportsHmac(a)) : algs;
  if (useAlgs.length === 0) return [];
  const hashers = useAlgs.map((alg) => (opts.hmacKey ? createHmac(alg, opts.hmacKey) : createHasher(alg)));
  const chunkSize = Math.max(64 * 1024, opts.chunkSize ?? HASH_FILE_CHUNK_SIZE);
  let off = 0;
  opts.onProgress?.(0, total);
  while (off < total) {
    if (opts.cancelled?.current) return null;
    const end = Math.min(total, off + chunkSize);
    const buf = new Uint8Array(await blob.slice(off, end).arrayBuffer());
    for (const h of hashers) h.update(buf);
    off = end;
    opts.onProgress?.(off, total);
    // Let the browser paint progress between chunks.
    await new Promise((r) => setTimeout(r, 0));
  }
  if (opts.cancelled?.current) return null;
  return useAlgs.map((alg, i) => ({ alg, hex: bytesToHex(hashers[i].digest()) }));
}

export function formatBytesHuman(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/* ------------------------------------------------------------------ */
/* HMAC key parsing                                                    */
/* ------------------------------------------------------------------ */

export type HmacKeyResult = { ok: true; bytes: Uint8Array } | { ok: false; error: string };

/** Parse an HMAC key supplied as UTF-8 text, hex or Base64. */
export function parseHmacKey(text: string, encoding: HmacKeyEncoding): HmacKeyResult {
  if (encoding === 'utf8') return { ok: true, bytes: utf8Bytes(text) };
  if (encoding === 'hex') {
    const cleaned = text.trim().replace(/\s+/g, '').replace(/^0x/i, '');
    if (!cleaned) return { ok: false, error: 'Enter the key as hex, e.g. 0a1b2c…' };
    const badAt = cleaned.search(/[^0-9a-fA-F]/);
    if (badAt >= 0) {
      return { ok: false, error: `Key is not valid hex: “${cleaned[badAt]}” at position ${badAt + 1}. Use only 0-9 and a-f.` };
    }
    if (cleaned.length % 2 !== 0) {
      return { ok: false, error: `Hex keys need an even number of digits — got ${cleaned.length}.` };
    }
    return { ok: true, bytes: hexToBytes(cleaned) };
  }
  const cleaned = text.trim().replace(/\s+/g, '');
  if (!cleaned) return { ok: false, error: 'Enter the key as Base64 — or switch the key format to UTF-8.' };
  const dec = base64ToBytes(cleaned);
  if (!dec.ok) return { ok: false, error: `Key is not valid Base64: ${dec.error}` };
  return { ok: true, bytes: dec.bytes };
}

/* ------------------------------------------------------------------ */
/* Text preparation (line endings / trailing newline)                  */
/* ------------------------------------------------------------------ */

export interface TextPrepOptions {
  lineEnding?: LineEnding;
  trailingNewline?: TrailingNewline;
}

/** Turn typed text into the exact byte sequence that will be hashed. */
export function prepareTextBytes(text: string, opts: TextPrepOptions = {}): Uint8Array {
  const lineEnding = opts.lineEnding ?? 'as-is';
  const trailing = opts.trailingNewline ?? 'keep';
  let s = text;
  if (trailing === 'strip') s = s.replace(/[\r\n]+$/, '');
  if (trailing === 'add' && !/[\r\n]$/.test(s)) s += '\n';
  if (lineEnding === 'lf') s = s.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (lineEnding === 'crlf') s = s.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n/g, '\r\n');
  return utf8Bytes(s);
}

export function textStats(text: string): { chars: number; bytes: number; lines: number } {
  return {
    chars: [...text].length,
    bytes: utf8Bytes(text).length,
    lines: text.length === 0 ? 0 : text.split(/\r\n|\r|\n/).length,
  };
}

/* ------------------------------------------------------------------ */
/* Expected-hash detection & comparison                                */
/* ------------------------------------------------------------------ */

export interface ExpectedHash {
  /** Normalized lowercase hex of the expected digest. */
  hex: string;
  /** What the user pasted looked like. */
  format: 'hex' | 'base64';
  byteLength: number;
  /** Algorithms whose digest length matches. */
  candidates: HashAlg[];
  /** The hash token we extracted (useful for checksum lines). */
  token: string;
  /** Optional filename parsed from an `sha256sum` style line. */
  fileName?: string;
}

function isGroupedHex(line: string): boolean {
  const parts = line.trim().split(/[\s:]+/).filter(Boolean);
  if (parts.length < 2) return false;
  if (!parts.every((p) => /^(?:0x)?[0-9a-fA-F]+$/.test(p))) return false;
  const total = parts.reduce((n, p) => n + p.replace(/^0x/i, '').length, 0);
  return total in HEX_LENGTH_TO_ALGS;
}

export type IdentifyResult = { ok: true; value: ExpectedHash } | { ok: false; error: string };

/**
 * Accepts a bare hash (hex / Base64 / Base64URL), a `0x` prefix, colon or space
 * separated hex, or a full checksum line like `e3b0c442…  file.txt` or
 * `SHA256 (file.txt) = e3b0c442…`.
 */
export function identifyExpectedHash(raw: string): IdentifyResult {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: 'Paste an expected hash or checksum line to compare.' };
  let line = trimmed.split(/\r?\n/).find((l) => l.trim().length > 0) ?? '';
  line = line.trim().replace(/^["']|["']$/g, '');
  let fileName: string | undefined;

  // BSD style: SHA256 (file.txt) = abc123…
  const bsd = line.match(/^[A-Za-z0-9-]+\s*\((.+)\)\s*=\s*(\S+)\s*$/);
  let token: string;
  if (bsd) {
    fileName = bsd[1];
    token = bsd[2];
  } else if (isGroupedHex(line)) {
    // "ba7816bf 8f01cfea 414140de …" — groups of hex, not "<hash> <filename>"
    token = line;
  } else {
    const parts = line.split(/\s+/);
    token = parts[0];
    if (parts.length > 1) {
      // GNU coreutils style: "<hash>  <filename>" or "<hash> *<filename>"
      let rest = line.slice(token.length).trim();
      if (rest.startsWith('*')) rest = rest.slice(1);
      if (rest) fileName = rest;
    }
  }
  token = token.replace(/^["']|["']$/g, '').replace(/^0x/i, '');

  // Hex (allow colon / dash separators between byte pairs)
  const hexCandidate = token.replace(/[:\-\s]/g, '');
  if (/^[0-9a-fA-F]+$/.test(hexCandidate) && HEX_LENGTH_TO_ALGS[hexCandidate.length]) {
    const hex = hexCandidate.toLowerCase();
    return {
      ok: true,
      value: {
        hex,
        format: 'hex',
        byteLength: hex.length / 2,
        candidates: HEX_LENGTH_TO_ALGS[hex.length],
        token,
        fileName,
      },
    };
  }

  // Base64 / Base64URL — but a token made only of hex letters that has the wrong
  // hex length is a mistyped/garbage hex digest, not a Base64-encoded CRC32.
  if (!/^[0-9a-fA-F]+$/.test(hexCandidate) && /^[A-Za-z0-9+/_-]+={0,2}$/.test(token)) {
    const dec = base64ToBytes(token);
    if (dec.ok && BYTE_LENGTH_TO_ALGS[dec.bytes.length]) {
      return {
        ok: true,
        value: {
          hex: bytesToHex(dec.bytes),
          format: 'base64',
          byteLength: dec.bytes.length,
          candidates: BYTE_LENGTH_TO_ALGS[dec.bytes.length],
          token,
          fileName,
        },
      };
    }
  }

  return {
    ok: false,
    error:
      `“${token.slice(0, 48)}${token.length > 48 ? '…' : ''}” is not a recognised hash. ` +
      'Supported: CRC32 (8 hex), MD5 (32), SHA-1 (40), SHA-256 / SHA3-256 (64), SHA-384 (96), SHA-512 / SHA3-512 (128) — or the same 4–64 bytes in Base64.',
  };
}

export interface VerifyOutcome {
  ok: boolean;
  /** How the comparison ended: useful for styling the result banner. */
  status: 'match' | 'mismatch' | 'unavailable' | 'invalid';
  /** 0 = no match, 1 = match */
  matches: number;
  matched: HashAlg[];
  candidates: HashAlg[];
  expectedHex: string;
  fileName?: string;
  message: string;
}

/** Compare an expected hash (or checksum line) against computed digest rows. */
export function verifyExpected(raw: string, computed: DigestResult[]): VerifyOutcome {
  const id = identifyExpectedHash(raw);
  if (!id.ok) {
    return { ok: false, status: 'invalid', matches: 0, matched: [], candidates: [], expectedHex: '', message: id.error };
  }
  const exp = id.value;
  const byAlg = new Map(computed.map((r) => [r.alg, r.hex]));
  const matched: HashAlg[] = [];
  const missing: HashAlg[] = [];
  for (const alg of exp.candidates) {
    const hex = byAlg.get(alg);
    if (hex === undefined) {
      missing.push(alg);
      continue;
    }
    if (hex.toLowerCase() === exp.hex) matched.push(alg);
  }
  const label = exp.candidates.join(' or ');
  if (matched.length) {
    const nameBit = exp.fileName ? ` for “${exp.fileName}”` : '';
    return {
      ok: true,
      status: 'match',
      matches: 1,
      matched,
      candidates: exp.candidates,
      expectedHex: exp.hex,
      fileName: exp.fileName,
      message: `Match${nameBit}: the digest equals ${matched.join(' / ')} (${exp.format === 'hex' ? 'hex' : 'Base64'} compared byte-for-byte).`,
    };
  }
  if (missing.length === exp.candidates.length) {
    return {
      ok: false,
      status: 'unavailable',
      matches: 0,
      matched: [],
      candidates: exp.candidates,
      expectedHex: exp.hex,
      fileName: exp.fileName,
      message: `That length fits ${label}, but ${label} is not in the computed results.`,
    };
  }
  return {
    ok: false,
    status: 'mismatch',
    matches: 0,
    matched: [],
    candidates: exp.candidates,
    expectedHex: exp.hex,
    fileName: exp.fileName,
    message: `No match — the value has the right length for ${label}, but the digest is different. Check for a trailing newline, CRLF vs LF, or a different character encoding.`,
  };
}

/* ------------------------------------------------------------------ */
/* Checksum files (multi-line sha256sum lists)                         */
/* ------------------------------------------------------------------ */

export interface ChecksumFileEntry {
  line: number;
  raw: string;
  parsed: IdentifyResult;
}

/** Parse every non-empty, non-comment line as a hash or checksum line. */
export function parseChecksumLines(text: string): ChecksumFileEntry[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out: ChecksumFileEntry[] = [];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith('#') || raw.startsWith(';')) continue;
    out.push({ line: i + 1, raw, parsed: identifyExpectedHash(raw) });
  }
  return out;
}

export type ChecksumStatus = 'matched' | 'mismatch' | 'missing' | 'unavailable' | 'invalid';

export interface ChecksumVerifyRow {
  line: number;
  fileName: string | null;
  expected: string;
  status: ChecksumStatus;
  alg: HashAlg | null;
  message: string;
}

function baseName(path: string): string {
  const p = path.replace(/\\/g, '/');
  const idx = p.lastIndexOf('/');
  return idx >= 0 ? p.slice(idx + 1) : p;
}

/** Verify checksum-file entries against a list of hashed files. */
export function verifyChecksumLines(entries: ChecksumFileEntry[], files: FileDigestBundle[]): ChecksumVerifyRow[] {
  const rows: ChecksumVerifyRow[] = [];
  for (const e of entries) {
    if (!e.parsed.ok) {
      rows.push({ line: e.line, fileName: null, expected: e.raw, status: 'invalid', alg: null, message: e.parsed.error });
      continue;
    }
    const exp = e.parsed.value;
    if (!exp.fileName) {
      rows.push({
        line: e.line,
        fileName: null,
        expected: exp.token,
        status: 'invalid',
        alg: null,
        message: 'This line has no file name — paste a bare hash in the single-hash box to compare it.',
      });
      continue;
    }
    const file = files.find((f) => f.name === exp.fileName) || files.find((f) => baseName(f.name) === baseName(exp.fileName!));
    if (!file) {
      rows.push({ line: e.line, fileName: exp.fileName, expected: exp.token, status: 'missing', alg: null, message: 'No hashed file matches this name.' });
      continue;
    }
    const byAlg = new Map(file.digests.map((d) => [d.alg, d.hex.toLowerCase()]));
    const checked = exp.candidates.filter((a) => byAlg.has(a));
    if (checked.length === 0) {
      rows.push({
        line: e.line,
        fileName: exp.fileName,
        expected: exp.token,
        status: 'unavailable',
        alg: null,
        message: `Turn on ${exp.candidates.join(' or ')} to check this line.`,
      });
      continue;
    }
    const hit = checked.find((a) => byAlg.get(a) === exp.hex);
    if (hit) {
      rows.push({ line: e.line, fileName: exp.fileName, expected: exp.token, status: 'matched', alg: hit, message: `Matched ${hit} for “${file.name}”.` });
    } else {
      rows.push({
        line: e.line,
        fileName: exp.fileName,
        expected: exp.token,
        status: 'mismatch',
        alg: null,
        message: `Doesn’t match the ${checked.join(' / ')} digest of “${file.name}”.`,
      });
    }
  }
  return rows;
}

/* ------------------------------------------------------------------ */
/* Checksum list export (sha256sum-compatible)                         */
/* ------------------------------------------------------------------ */

export interface FileDigestBundle {
  name: string;
  size: number;
  digests: DigestResult[];
}

export interface ChecksumExportOptions {
  alg?: HashAlg;
  format?: 'sha256sum' | 'json';
  /** How digests are rendered; checksum files are always lowercase hex. */
}

export function buildChecksumExport(files: FileDigestBundle[], opts: ChecksumExportOptions = {}): string {
  const alg = opts.alg ?? 'SHA-256';
  const format = opts.format ?? 'sha256sum';
  if (format === 'json') {
    return JSON.stringify(
      files.map((f) => ({
        file: f.name,
        size: f.size,
        hashes: Object.fromEntries(f.digests.map((d) => [d.alg, d.hex])),
      })),
      null,
      2,
    );
  }
  const lines: string[] = [];
  for (const f of files) {
    const d = f.digests.find((x) => x.alg === alg);
    if (d) lines.push(`${d.hex}  ${f.name}`);
  }
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* Terminal equivalents                                                */
/* ------------------------------------------------------------------ */

export interface TerminalSnippet {
  label: string;
  cmd: string;
}

const CLI: Record<
  HashAlg,
  { openssl: string | null; shasum: string | null; gnu: string | null; win: string | null; node: string | null }
> = {
  MD5: { openssl: '-md5', shasum: null, gnu: 'md5sum', win: 'MD5', node: 'md5' },
  'SHA-1': { openssl: '-sha1', shasum: 'shasum -a 1', gnu: 'sha1sum', win: 'SHA1', node: 'sha1' },
  'SHA-256': { openssl: '-sha256', shasum: 'shasum -a 256', gnu: 'sha256sum', win: 'SHA256', node: 'sha256' },
  'SHA-384': { openssl: '-sha384', shasum: 'shasum -a 384', gnu: 'sha384sum', win: 'SHA384', node: 'sha384' },
  'SHA-512': { openssl: '-sha512', shasum: 'shasum -a 512', gnu: 'sha512sum', win: 'SHA512', node: 'sha512' },
  'SHA3-256': { openssl: '-sha3-256', shasum: null, gnu: null, win: 'SHA3-256', node: 'sha3-256' },
  'SHA3-512': { openssl: '-sha3-512', shasum: null, gnu: null, win: 'SHA3-512', node: 'sha3-512' },
  CRC32: { openssl: null, shasum: null, gnu: null, win: null, node: null },
};

export function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

/**
 * Commands that reproduce the current digest in a terminal. For text, `printf`
 * is used (not `echo`) so no trailing newline is added — matching "as typed".
 * Pass hmac: true + key to get HMAC commands instead.
 */
export function terminalSnippets(opts: {
  kind: 'text' | 'file';
  alg: HashAlg;
  text?: string;
  fileName?: string;
  hmac?: boolean;
  key?: string;
}): TerminalSnippet[] {
  const c = CLI[opts.alg];
  const out: TerminalSnippet[] = [];
  if (opts.kind === 'text') {
    const raw = opts.text ?? '';
    const shown = raw.length > 120 ? '<paste your text>' : raw;
    const arg = shellQuote(shown);
    if (opts.hmac) {
      const keyShown = opts.key && opts.key.length > 0 ? opts.key : 'YOUR_SECRET';
      if (c.openssl) out.push({ label: 'OpenSSL (macOS / Linux / Git Bash)', cmd: `printf '%s' ${arg} | openssl dgst ${c.openssl} -hmac ${shellQuote(keyShown)}` });
      if (c.node) out.push({ label: 'Node.js', cmd: `node -e "console.log(require('crypto').createHmac('${c.node}',process.argv[2]).update(process.argv[1],'utf8').digest('hex'))" ${arg} ${shellQuote(keyShown)}` });
      if (opts.alg === 'SHA-256' || opts.alg === 'SHA-1') {
        out.push({ label: 'Python 3 (stdlib)', cmd: `python3 -c "import hmac,hashlib,sys;print(hmac.new(sys.argv[2].encode(),sys.argv[1].encode(),hashlib.${opts.alg === 'SHA-256' ? 'sha256' : 'sha1'}).hexdigest())" ${arg} ${shellQuote(keyShown)}` });
      }
      return out;
    }
    if (c.openssl) out.push({ label: 'OpenSSL (macOS / Linux / Git Bash)', cmd: `printf '%s' ${arg} | openssl dgst ${c.openssl}` });
    if (c.gnu) out.push({ label: 'Linux (coreutils)', cmd: `printf '%s' ${arg} | ${c.gnu}` });
    if (c.shasum) out.push({ label: 'macOS (perl shasum)', cmd: `printf '%s' ${arg} | ${c.shasum}` });
    if (c.node) out.push({ label: 'Node.js', cmd: `node -e "console.log(require('crypto').createHash('${c.node}').update(process.argv[1],'utf8').digest('hex'))" ${arg}` });
    if (opts.alg === 'CRC32') {
      out.push({
        label: 'Python 3',
        cmd: `python3 -c "import zlib,sys;print(format(zlib.crc32(sys.argv[1].encode('utf-8'))&0xffffffff,'08x'))" ${arg}`,
      });
    }
    return out;
  }

  const name = opts.fileName || 'file.bin';
  const q = shellQuote(name);
  if (opts.hmac) {
    const keyShown = opts.key && opts.key.length > 0 ? opts.key : 'YOUR_SECRET';
    if (c.openssl) out.push({ label: 'OpenSSL', cmd: `openssl dgst ${c.openssl} -hmac ${shellQuote(keyShown)} ${q}` });
    if (c.node) out.push({ label: 'Node.js', cmd: `node -e "const c=require('crypto'),f=require('fs');console.log(c.createHmac('${c.node}',process.argv[2]).update(f.readFileSync(process.argv[1])).digest('hex'))" ${q} ${shellQuote(keyShown)}` });
    if (opts.alg === 'SHA-256' || opts.alg === 'SHA-1') {
      out.push({ label: 'Python 3 (stdlib)', cmd: `python3 -c "import hmac,hashlib,sys;print(hmac.new(sys.argv[2].encode(),open(sys.argv[1],'rb').read(),hashlib.${opts.alg === 'SHA-256' ? 'sha256' : 'sha1'}).hexdigest())" ${q} ${shellQuote(keyShown)}` });
    }
    return out;
  }
  if (c.shasum) out.push({ label: 'macOS (perl shasum)', cmd: `${c.shasum} ${q}` });
  if (c.gnu) out.push({ label: 'Linux (coreutils)', cmd: `${c.gnu} ${q}` });
  if (c.openssl) out.push({ label: 'OpenSSL', cmd: `openssl dgst ${c.openssl} ${q}` });
  if (c.win) {
    out.push({ label: 'Windows PowerShell', cmd: `Get-FileHash -Algorithm ${c.win} ${q}` });
    out.push({ label: 'Windows cmd', cmd: `certutil -hashfile "${name.replace(/"/g, '""')}" ${c.win}` });
  }
  if (c.node) out.push({ label: 'Node.js', cmd: `node -e "const c=require('crypto'),f=require('fs');console.log(c.createHash('${c.node}').update(f.readFileSync(process.argv[1])).digest('hex'))" ${q}` });
  if (opts.alg === 'CRC32') {
    out.push({
      label: 'Python 3',
      cmd: `python3 -c "import zlib,sys;print(format(zlib.crc32(open(sys.argv[1],'rb').read())&0xffffffff,'08x'))" ${q}`,
    });
  }
  return out;
}
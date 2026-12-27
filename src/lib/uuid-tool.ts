/**
 * UUID generation, formatting, validation and inspection.
 * Pure functions — everything runs locally in the browser (Web Crypto) and in Node tests.
 * Covers RFC 4122 / RFC 9562 versions v1, v3, v4, v5, v6 and v7.
 */

export type UuidVersion = 'v1' | 'v3' | 'v4' | 'v5' | 'v6' | 'v7';
export type UuidFormat = 'standard' | 'simple' | 'braces' | 'urn';
export type ExportFormat = 'txt' | 'json' | 'csv' | 'sql';

export const VERSION_ORDER: UuidVersion[] = ['v4', 'v7', 'v1', 'v6', 'v5', 'v3'];

export const VERSION_INFO: Record<
  UuidVersion,
  { label: string; tag: string; blurb: string; sortable: boolean; time: boolean; deterministic: boolean; entropy: string }
> = {
  v4: {
    label: 'Random',
    tag: 'v4 · Random',
    blurb: '122 random bits from your browser’s secure random source. The default choice for record IDs, request IDs and file names.',
    sortable: false,
    time: false,
    deterministic: false,
    entropy: '122 random bits',
  },
  v7: {
    label: 'Time-ordered',
    tag: 'v7 · Time-ordered',
    blurb: '48-bit Unix millisecond timestamp first, then random bits. New IDs sort after older ones — the best pick for database primary keys.',
    sortable: true,
    time: true,
    deterministic: false,
    entropy: '74 random bits + 48-bit timestamp',
  },
  v1: {
    label: 'Time + node',
    tag: 'v1 · Time + node',
    blurb: 'Legacy RFC 4122 layout: 60-bit timestamp (100-ns ticks since 1582) plus clock sequence and a random 48-bit node. Keep it for systems that expect v1.',
    sortable: false,
    time: true,
    deterministic: false,
    entropy: '62 random bits (node + clock seq)',
  },
  v6: {
    label: 'Time-sorted',
    tag: 'v6 · Time-sorted',
    blurb: 'Same data as v1, reordered so the timestamp comes first and values sort by creation time.',
    sortable: true,
    time: true,
    deterministic: false,
    entropy: '62 random bits (node + clock seq)',
  },
  v5: {
    label: 'Name (SHA-1)',
    tag: 'v5 · Name-based (SHA-1)',
    blurb: 'SHA-1 hash of a namespace UUID plus a name. Same name and namespace always give the same UUID. Type one name per line for a batch.',
    sortable: false,
    time: false,
    deterministic: true,
    entropy: '0 random bits — deterministic',
  },
  v3: {
    label: 'Name (MD5)',
    tag: 'v3 · Name-based (MD5)',
    blurb: 'MD5 hash of a namespace UUID plus a name. Deterministic like v5; prefer v5 for new systems. One name per line for a batch.',
    sortable: false,
    time: false,
    deterministic: true,
    entropy: '0 random bits — deterministic',
  },
};

export const NAMESPACES: Record<string, { label: string; uuid: string }> = {
  DNS: { label: 'DNS (names & hostnames)', uuid: '6ba7b810-9dad-11d1-80b4-00c04fd430c8' },
  URL: { label: 'URL (web addresses)', uuid: '6ba7b811-9dad-11d1-80b4-00c04fd430c8' },
  OID: { label: 'OID (ISO object IDs)', uuid: '6ba7b812-9dad-11d1-80b4-00c04fd430c8' },
  X500: { label: 'X.500 (distinguished names)', uuid: '6ba7b814-9dad-11d1-80b4-00c04fd430c8' },
};

/** Milliseconds between the Gregorian calendar epoch (1582-10-15) and the Unix epoch (1970-01-01). */
const GREGORIAN_OFFSET_MS = 12219292800000n;
const MAX_COUNT = 1000;

export class UuidError extends Error {}

// ---------------------------------------------------------------------------
// Byte helpers
// ---------------------------------------------------------------------------

function cryptoApi(): Crypto {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (!c || typeof c.getRandomValues !== 'function') {
    throw new UuidError('This browser has no secure random generator (crypto.getRandomValues).');
  }
  return c;
}

export function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  cryptoApi().getRandomValues(out);
  return out;
}

const HEX = '0123456789abcdef';

export function bytesToHex(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += HEX[bytes[i] >> 4] + HEX[bytes[i] & 15];
  return s;
}

export function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function rawHexToUuid(hex32: string): string {
  return `${hex32.slice(0, 8)}-${hex32.slice(8, 12)}-${hex32.slice(12, 16)}-${hex32.slice(16, 20)}-${hex32.slice(20, 32)}`;
}

export function uuidToHex(uuid: string): string {
  return uuid.replace(/-/g, '').toLowerCase();
}

/** Remove braces, urn:uuid: prefix and hyphens. Returns lowercase 32-char hex. */
export function normalizeUuid(input: string): string | null {
  let s = input.trim();
  if (!s) return null;
  if (/^urn:uuid:/i.test(s)) s = s.slice(9);
  if (s.startsWith('{') && s.endsWith('}')) s = s.slice(1, -1).trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) s = s.slice(1, -1);
  const hex = s.replace(/-/g, '');
  if (!/^[0-9a-fA-F]{32}$/.test(hex)) return null;
  return hex.toLowerCase();
}

// ---------------------------------------------------------------------------
// MD5 (for UUID v3) — RFC 1321
// ---------------------------------------------------------------------------

const MD5_S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
const MD5_K = new Uint32Array(64).map((_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296));

export function md5(bytes: Uint8Array): Uint8Array {
  const len = bytes.length;
  const padLen = (((len + 8) >>> 6) + 1) << 6;
  const msg = new Uint8Array(padLen);
  msg.set(bytes);
  msg[len] = 0x80;
  const dv = new DataView(msg.buffer);
  const bitLen = len * 8;
  dv.setUint32(padLen - 8, bitLen >>> 0, true);
  dv.setUint32(padLen - 4, Math.floor(bitLen / 4294967296), true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  const M = new Uint32Array(16);

  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) M[i] = dv.getUint32(off + i * 4, true);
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
      const sum = (A + F + MD5_K[i] + M[g]) >>> 0;
      const rot = (sum << MD5_S[i]) | (sum >>> (32 - MD5_S[i]));
      const nextB = (B + rot) >>> 0;
      A = D;
      D = C;
      C = B;
      B = nextB;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const odv = new DataView(out.buffer);
  odv.setUint32(0, a0, true);
  odv.setUint32(4, b0, true);
  odv.setUint32(8, c0, true);
  odv.setUint32(12, d0, true);
  return out;
}

// ---------------------------------------------------------------------------
// SHA-1 (for UUID v5) — FIPS 180-4
// ---------------------------------------------------------------------------

export function sha1(bytes: Uint8Array): Uint8Array {
  const len = bytes.length;
  const padLen = ((len + 9 + 63) >> 6) << 6;
  const msg = new Uint8Array(padLen);
  msg.set(bytes);
  msg[len] = 0x80;
  const dv = new DataView(msg.buffer);
  const bitLen = len * 8;
  dv.setUint32(padLen - 8, Math.floor(bitLen / 4294967296), false);
  dv.setUint32(padLen - 4, bitLen >>> 0, false);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Uint32Array(80);
  const rotl = (x: number, n: number) => ((x << n) | (x >>> (32 - n))) >>> 0;

  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
    for (let i = 16; i < 80; i++) w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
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
      const temp = (rotl(a, 5) + f + e + k + w[i]) >>> 0;
      e = d;
      d = c;
      c = rotl(b, 30);
      b = a;
      a = temp;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }

  const out = new Uint8Array(20);
  const odv = new DataView(out.buffer);
  odv.setUint32(0, h0, false);
  odv.setUint32(4, h1, false);
  odv.setUint32(8, h2, false);
  odv.setUint32(12, h3, false);
  odv.setUint32(16, h4, false);
  return out;
}

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

function setVersionVariant(bytes: Uint8Array, version: number): void {
  bytes[6] = (bytes[6] & 0x0f) | (version << 4);
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
}

/** UUID v4 — 122 random bits. */
export function generateV4(): string {
  const b = randomBytes(16);
  setVersionVariant(b, 4);
  return rawHexToUuid(bytesToHex(b));
}

function randomNode(): string {
  const b = randomBytes(6);
  b[0] |= 0x01; // multicast bit: marks a randomly generated node (RFC 4122 §4.1.6)
  return bytesToHex(b);
}

function randomClockSeq(): number {
  const b = randomBytes(2);
  return ((b[0] << 8) | b[1]) & 0x3fff;
}

export interface TimeUuidOptions {
  /** Unix milliseconds to encode. Defaults to Date.now(). */
  timestampMs?: number;
  /** 14-bit clock sequence. Defaults to a random value. */
  clockSeq?: number;
  /** 48-bit node as 12 hex chars (e.g. "001122334455"). Defaults to a random node. */
  node?: string;
}

function v1Parts(opts: TimeUuidOptions = {}): { hex: string; ts: bigint } {
  const ms = opts.timestampMs ?? Date.now();
  const ticks = (BigInt(Math.floor(ms)) + GREGORIAN_OFFSET_MS) * 10000n;
  const low = Number(ticks & 0xffffffffn) >>> 0;
  const mid = Number((ticks >> 32n) & 0xffffn);
  const hi = Number((ticks >> 48n) & 0x0fffn);
  const clockSeq = (opts.clockSeq ?? randomClockSeq()) & 0x3fff;
  const node = (opts.node ?? randomNode()).toLowerCase();
  if (!/^[0-9a-f]{12}$/.test(node)) throw new UuidError('Node must be 12 hex characters (48 bits).');
  return { hex: `${low.toString(16).padStart(8, '0')}${mid.toString(16).padStart(4, '0')}${hi.toString(16).padStart(4, '0')}${clockSeq.toString(16).padStart(4, '0')}${node}`, ts: ticks };
}

/** UUID v1 — Gregorian timestamp (100-ns), clock sequence and node. */
export function generateV1(opts: TimeUuidOptions = {}): string {
  const p = v1Parts(opts);
  let hex = p.hex;
  // version nibble at position 12 → 1; variant bits in byte 8 (hex position 16) → 10xx
  hex = hex.slice(0, 12) + '1' + hex.slice(13);
  const variantByte = parseInt(hex.slice(16, 18), 16);
  hex = hex.slice(0, 16) + (((variantByte & 0x3f) | 0x80).toString(16).padStart(2, '0')) + hex.slice(18);
  return rawHexToUuid(hex);
}

/** UUID v6 — v1 fields reordered so the timestamp sorts first. */
export function generateV6(opts: TimeUuidOptions = {}): string {
  const ms = opts.timestampMs ?? Date.now();
  const ticks = (BigInt(Math.floor(ms)) + GREGORIAN_OFFSET_MS) * 10000n;
  const timeHigh = Number((ticks >> 28n) & 0xffffffffn) >>> 0;
  const timeMid = Number((ticks >> 12n) & 0xffffn);
  const timeLow = Number(ticks & 0x0fffn);
  const clockSeq = (opts.clockSeq ?? randomClockSeq()) & 0x3fff;
  const node = (opts.node ?? randomNode()).toLowerCase();
  if (!/^[0-9a-f]{12}$/.test(node)) throw new UuidError('Node must be 12 hex characters (48 bits).');
  const hex = `${timeHigh.toString(16).padStart(8, '0')}${timeMid.toString(16).padStart(4, '0')}${timeLow.toString(16).padStart(4, '0')}${clockSeq.toString(16).padStart(4, '0')}${node}`;
  return rawHexToUuid(hex.replace(/^(.{12})./, '$16').replace(/^(.{16})(..)/, (m, a, b) => a + ((parseInt(b, 16) & 0x3f) | 0x80).toString(16).padStart(2, '0')));
}

function nameBased(version: 3 | 5, namespaceUuid: string, name: string): string {
  const ns = normalizeUuid(namespaceUuid);
  if (!ns) throw new UuidError('Namespace must be a valid UUID.');
  const hash = version === 3 ? md5(concat(hexToBytes(ns), new TextEncoder().encode(name))) : sha1(concat(hexToBytes(ns), new TextEncoder().encode(name)));
  const bytes = hash.slice(0, 16);
  setVersionVariant(bytes, version);
  return rawHexToUuid(bytesToHex(bytes));
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}

/** UUID v3 — MD5(namespace + name). Deterministic. */
export function generateV3(namespaceUuid: string, name: string): string {
  return nameBased(3, namespaceUuid, name);
}

/** UUID v5 — SHA-1(namespace + name). Deterministic. */
export function generateV5(namespaceUuid: string, name: string): string {
  return nameBased(5, namespaceUuid, name);
}

export interface V7Generator {
  (timestampMs?: number): string;
}

/**
 * Monotonic UUID v7 generator. Passing the same millisecond twice bumps the 12-bit
 * sequence counter instead of repeating or going backwards, so batch output stays
 * strictly increasing when sorted as strings.
 */
export function createV7Generator(now: () => number = () => Date.now()): V7Generator {
  let lastMs = -1;
  let seq = 0;
  return (timestampMs?: number): string => {
    let ms = Math.floor(timestampMs ?? now());
    if (ms <= lastMs) {
      ms = lastMs;
      seq += 1;
      if (seq > 0x0fff) {
        seq = 0;
        ms = lastMs + 1;
        if (ms > 0xffffffffffff) ms = lastMs;
      }
    } else {
      seq = randomBytes(2)[0] << 4 | (randomBytes(1)[0] & 0x0f);
      seq &= 0x0fff;
    }
    lastMs = ms;
    const b = randomBytes(16);
    const ts = BigInt(ms);
    b[0] = Number((ts >> 40n) & 0xffn);
    b[1] = Number((ts >> 32n) & 0xffn);
    b[2] = Number((ts >> 24n) & 0xffn);
    b[3] = Number((ts >> 16n) & 0xffn);
    b[4] = Number((ts >> 8n) & 0xffn);
    b[5] = Number(ts & 0xffn);
    b[6] = 0x70 | ((seq >> 8) & 0x0f);
    b[7] = seq & 0xff;
    b[8] = (b[8] & 0x3f) | 0x80;
    return rawHexToUuid(bytesToHex(b));
  };
}

const defaultV7 = createV7Generator();
export function generateV7(timestampMs?: number): string {
  return defaultV7(timestampMs);
}

export interface GenerateOptions {
  version: UuidVersion;
  count: number;
  /** Namespace UUID for v3 / v5. */
  namespace?: string;
  /** Names for v3 / v5 — one UUID per line. Ignored for other versions. */
  names?: string;
  /** Fixed timestamp for v1 / v6 / v7 — defaults to now. */
  timestampMs?: number;
}

export interface GenerateResult {
  ids: string[];
  error?: string;
}

/** Generate ids for the chosen version. Throws UuidError on invalid inputs. */
export function generateUuids(opts: GenerateOptions): string[] {
  const count = Math.floor(Number(opts.count));
  if (!Number.isFinite(count) || count < 1) throw new UuidError('Count must be at least 1.');
  if (count > MAX_COUNT) throw new UuidError(`Count is capped at ${MAX_COUNT.toLocaleString()} per batch — run it again for more.`);

  if (opts.version === 'v3' || opts.version === 'v5') {
    const lines = (opts.names ?? '').split(/\r?\n/).map((s) => s.trim()).filter((s) => s.length > 0);
    if (!lines.length) throw new UuidError('Enter a name — v3 and v5 derive the UUID from a namespace plus a name.');
    if (lines.length > MAX_COUNT) throw new UuidError(`Too many names (${lines.length.toLocaleString()}). Keep it to ${MAX_COUNT.toLocaleString()} per batch.`);
    const ns = normalizeUuid(opts.namespace || NAMESPACES.DNS.uuid);
    if (!ns) throw new UuidError('Namespace must be a valid UUID.');
    const nsUuid = rawHexToUuid(ns);
    return lines.map((name) => (opts.version === 'v3' ? generateV3(nsUuid, name) : generateV5(nsUuid, name)));
  }

  const out: string[] = [];
  if (opts.version === 'v4') {
    for (let i = 0; i < count; i++) out.push(generateV4());
    return out;
  }

  const nowMs = opts.timestampMs ?? Date.now();
  if (opts.version === 'v7') {
    // One timestamp for the whole batch, sequence counter keeps them ordered.
    const gen = createV7Generator(() => nowMs);
    for (let i = 0; i < count; i++) out.push(gen(nowMs));
    return out;
  }

  // v1 and v6: share one node per batch; clock sequence increments so values stay distinct.
  const node = randomNode();
  const baseSeq = randomClockSeq();
  const genOne = opts.version === 'v1' ? generateV1 : generateV6;
  for (let i = 0; i < count; i++) {
    const seq = (baseSeq + i) & 0x3fff;
    out.push(genOne({ timestampMs: nowMs, node, clockSeq: seq }));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Formatting and export
// ---------------------------------------------------------------------------

export function formatUuid(uuid: string, format: UuidFormat = 'standard', uppercase = false): string {
  const hex = normalizeUuid(uuid) ?? uuidToHex(uuid);
  let out: string;
  switch (format) {
    case 'simple':
      out = hex;
      break;
    case 'braces':
      out = `{${rawHexToUuid(hex)}}`;
      break;
    case 'urn':
      out = `urn:uuid:${rawHexToUuid(hex)}`;
      break;
    default:
      out = rawHexToUuid(hex);
  }
  return uppercase ? out.toUpperCase() : out;
}

export function exportUuids(ids: string[], format: ExportFormat = 'txt'): string {
  switch (format) {
    case 'json':
      return JSON.stringify(ids, null, 2);
    case 'csv':
      return 'id\n' + ids.join('\n');
    case 'sql':
      return ids.map((id) => `INSERT INTO items (id) VALUES ('${id}');`).join('\n');
    default:
      return ids.join('\n');
  }
}

export const EXPORT_MIME: Record<ExportFormat, string> = {
  txt: 'text/plain',
  json: 'application/json',
  csv: 'text/csv',
  sql: 'application/sql',
};

// ---------------------------------------------------------------------------
// Validation and inspection
// ---------------------------------------------------------------------------

export interface UuidInspection {
  valid: boolean;
  error?: string;
  input?: string;
  /** Lowercase hyphenated UUID. */
  normalized?: string;
  version?: number;
  versionName?: string;
  variant?: string;
  variantCode?: 'ncs' | 'rfc' | 'microsoft' | 'future';
  /** Embedded timestamp (Unix ms) for v1 / v6 / v7. */
  timestampMs?: number;
  timestampIso?: string;
  /** v1 / v6 only. */
  node?: string;
  nodeIsRandom?: boolean;
  clockSeq?: number;
  entropyBits?: number | null;
  sortable?: boolean;
  note?: string;
}

const VERSION_NAMES: Record<number, string> = {
  1: 'v1 · Time + node',
  2: 'v2 · DCE security (obsolete)',
  3: 'v3 · Name-based (MD5)',
  4: 'v4 · Random',
  5: 'v5 · Name-based (SHA-1)',
  6: 'v6 · Time-sorted',
  7: 'v7 · Time-ordered',
  8: 'v8 · Custom (vendor-defined)',
};

/** Explain exactly why a string is not a UUID, or normalise it. */
export function parseUuidInput(input: string): { ok: true; hex: string; normalized: string } | { ok: false; error: string } {
  let s = input.trim();
  if (!s) return { ok: false, error: 'Paste a UUID to inspect — or copy one from the generator above.' };
  if (/^urn:uuid:/i.test(s)) s = s.slice(9);
  if (s.startsWith('{') && s.endsWith('}')) s = s.slice(1, -1).trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) s = s.slice(1, -1).trim();
  if (!s) return { ok: false, error: 'Paste a UUID to inspect.' };

  const badChar = /[^0-9a-fA-F-]/.exec(s);
  if (badChar) {
    return { ok: false, error: `Invalid character “${badChar[0]}” at position ${badChar.index + 1} — UUIDs only contain 0–9, a–f and hyphens.` };
  }

  if (s.includes('-')) {
    const parts = s.split('-');
    if (parts.length !== 5 || parts.some((p) => p.length === 0)) {
      return { ok: false, error: `Hyphens must split the UUID as 8-4-4-4-12 — got ${parts.map((p) => p.length).join('-') || 'none'}.` };
    }
    if (parts.map((p) => p.length).join('-') !== '8-4-4-4-12') {
      return { ok: false, error: `Hyphens must split the UUID as 8-4-4-4-12 — got ${parts.map((p) => p.length).join('-')}.` };
    }
  } else {
    if (s.length !== 32) return { ok: false, error: `A UUID needs 32 hex digits (36 with hyphens) — got ${s.length}.` };
  }

  const hex = s.replace(/-/g, '').toLowerCase();
  return { ok: true, hex, normalized: rawHexToUuid(hex) };
}

export function inspectUuid(input: string): UuidInspection {
  const parsed = parseUuidInput(input);
  if (!parsed.ok) return { valid: false, error: parsed.error, input };
  const { hex, normalized } = parsed;
  const version = parseInt(hex[12], 16);
  const variantNibble = parseInt(hex[16], 16);
  let variantCode: UuidInspection['variantCode'];
  let variant: string;
  if (variantNibble < 8) {
    variantCode = 'ncs';
    variant = 'NCS backward compatibility (0xxx) — not RFC 4122/9562';
  } else if (variantNibble < 12) {
    variantCode = 'rfc';
    variant = 'RFC 4122 / RFC 9562 (10xx)';
  } else if (variantNibble < 14) {
    variantCode = 'microsoft';
    variant = 'Microsoft GUID (110x) — byte order differs in COM';
  } else {
    variantCode = 'future';
    variant = 'Reserved for future definition (111x)';
  }

  const res: UuidInspection = {
    valid: true,
    input,
    normalized,
    version,
    versionName: VERSION_NAMES[version] ?? `Version ${version} (unassigned)`,
    variant,
    variantCode,
    entropyBits: null,
    sortable: false,
  };

  const allZero = hex === '0'.repeat(32);
  const allF = hex === 'f'.repeat(32);

  if (allZero) {
    res.versionName = 'Nil UUID';
    res.note = 'The nil UUID — all 128 bits are zero. Used as a placeholder, never as a real ID.';
    res.entropyBits = 0;
    res.sortable = false;
    return res;
  }
  if (allF) {
    res.versionName = 'Max UUID';
    res.note = 'The max UUID (RFC 9562) — all 128 bits are one. Used as an upper-bound sentinel.';
    res.entropyBits = 0;
    return res;
  }

  let ms: number | null = null;
  if (version === 1) {
    const timeLow = BigInt('0x' + hex.slice(0, 8));
    const timeMid = BigInt('0x' + hex.slice(8, 12));
    const timeHi = BigInt('0x' + hex.slice(13, 16));
    const ticks = (timeHi << 48n) | (timeMid << 32n) | timeLow;
    ms = Number(ticks / 10000n) - Number(GREGORIAN_OFFSET_MS);
    res.node = hex.slice(20, 32).replace(/(..)(?=.)/g, '$1:');
    res.nodeIsRandom = (parseInt(hex.slice(20, 22), 16) & 0x01) === 1;
    res.clockSeq = ((parseInt(hex.slice(16, 18), 16) & 0x3f) << 8) | parseInt(hex.slice(18, 20), 16);
  } else if (version === 6) {
    const timeHigh = BigInt('0x' + hex.slice(0, 8));
    const timeMid = BigInt('0x' + hex.slice(8, 12));
    const timeLow = BigInt('0x' + hex.slice(13, 16));
    const ticks = (timeHigh << 28n) | (timeMid << 12n) | timeLow;
    ms = Number(ticks / 10000n) - Number(GREGORIAN_OFFSET_MS);
    res.node = hex.slice(20, 32).replace(/(..)(?=.)/g, '$1:');
    res.nodeIsRandom = (parseInt(hex.slice(20, 22), 16) & 0x01) === 1;
    res.clockSeq = ((parseInt(hex.slice(16, 18), 16) & 0x3f) << 8) | parseInt(hex.slice(18, 20), 16);
  } else if (version === 7) {
    ms = parseInt(hex.slice(0, 12), 16);
  }

  if (ms !== null && Number.isFinite(ms)) {
    res.timestampMs = ms;
    res.timestampIso = new Date(ms).toISOString();
  }

  switch (version) {
    case 4:
      res.entropyBits = 122;
      res.note = '122 random bits. Reveals nothing about when or where it was made.';
      break;
    case 7:
      res.entropyBits = 74;
      res.sortable = true;
      res.note = 'Sorts by creation time. The first 48 bits are a Unix millisecond timestamp, so the creation time is readable by anyone.';
      break;
    case 1:
      res.entropyBits = 62;
      res.note = res.nodeIsRandom
        ? 'The node has its multicast bit set, which marks it as a random node rather than a real MAC address.'
        : 'The node looks like a real MAC address — a v1 UUID can leak the machine that made it.';
      break;
    case 6:
      res.entropyBits = 62;
      res.sortable = true;
      res.note = 'Same data as v1, reordered: sorts by creation time and still carries the node and clock sequence.';
      break;
    case 3:
      res.entropyBits = 0;
      res.note = 'Deterministic: MD5(namespace + name). The same inputs always produce this exact UUID.';
      break;
    case 5:
      res.entropyBits = 0;
      res.note = 'Deterministic: SHA-1(namespace + name). The same inputs always produce this exact UUID.';
      break;
    default:
      res.note = version >= 9 || version === 2
        ? 'This version number is not defined by RFC 9562 — the value is syntactically valid but non-standard.'
        : 'Custom or unassigned layout — version and variant bits are readable, the rest is vendor-defined.';
  }

  return res;
}

/** Ready-made reformatted versions of a valid UUID (for copy chips). */
export function uuidVariants(uuid: string): { label: string; value: string; copyLabel: string }[] {
  return [
    { label: 'Standard', value: formatUuid(uuid, 'standard', false), copyLabel: 'lowercase hyphenated' },
    { label: 'Uppercase', value: formatUuid(uuid, 'standard', true), copyLabel: 'uppercase hyphenated' },
    { label: 'No hyphens', value: formatUuid(uuid, 'simple', false), copyLabel: '32 hex digits' },
    { label: 'Braces', value: formatUuid(uuid, 'braces', false), copyLabel: 'GUID braces' },
    { label: 'URN', value: formatUuid(uuid, 'urn', false), copyLabel: 'RFC 4122 URN' },
  ];
}

export const EXAMPLE_UUID = '017f22e2-79b0-7cc3-98c4-dc0c0c07398f';
export const MAX_BATCH = MAX_COUNT;
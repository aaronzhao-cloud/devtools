// Password generation + AES-GCM encryption helpers. No DOM in this file.
// Works in both browsers (Web Crypto) and Node 22 (globalThis.crypto.subtle).

export type PasswordOptions = {
  length?: number;
  upper?: boolean;
  lower?: boolean;
  numbers?: boolean;
  symbols?: boolean;
  excludeAmbiguous?: boolean;
  noRepeat?: boolean;
};

export const CHAR_LOWER = 'abcdefghijklmnopqrstuvwxyz';
export const CHAR_UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const CHAR_NUMBERS = '0123456789';
export const CHAR_SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/';
export const AMBIGUOUS = '0Oo1lI|5S2Z8B';

const stripAmbiguous = (s: string) => [...s].filter((c) => !AMBIGUOUS.includes(c)).join('');

export type RngInt = (maxExclusive: number) => number;

/** Uniform integer in [0, max) backed by Web Crypto with rejection sampling. */
export function secureRandomInt(max: number): number {
  if (max <= 0) return 0;
  const c = (globalThis as any).crypto;
  if (!c || !c.getRandomValues) return Math.floor(Math.random() * max);
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  let v = 0;
  do {
    c.getRandomValues(buf);
    v = buf[0];
  } while (v >= limit);
  return v % max;
}

function pickChar(set: string, rng: RngInt): string {
  return set[rng(set.length)];
}

export function passwordAlphabet(opts: PasswordOptions): string {
  let pool = '';
  if (opts.lower !== false) pool += CHAR_LOWER;
  if (opts.upper !== false) pool += CHAR_UPPER;
  if (opts.numbers !== false) pool += CHAR_NUMBERS;
  if (opts.symbols) pool += CHAR_SYMBOLS;
  if (opts.excludeAmbiguous) pool = stripAmbiguous(pool);
  return pool;
}

/** Generate one password. Guarantees at least one character from each enabled class. */
export function generatePassword(opts: PasswordOptions = {}, rng: RngInt = secureRandomInt): string {
  const length = Math.min(128, Math.max(6, Math.floor(opts.length ?? 16)));
  const classes: string[] = [];
  let pool = '';
  const add = (set: string, on: boolean | undefined, def: boolean) => {
    if (on ?? def) {
      const s = opts.excludeAmbiguous ? stripAmbiguous(set) : set;
      if (s.length) {
        classes.push(s);
        pool += s;
      }
    }
  };
  add(CHAR_LOWER, opts.lower, true);
  add(CHAR_UPPER, opts.upper, true);
  add(CHAR_NUMBERS, opts.numbers, true);
  add(CHAR_SYMBOLS, opts.symbols, false);
  if (!pool) throw new Error('Select at least one character set.');

  const chars: string[] = [];
  if (opts.noRepeat) {
    const unique = [...new Set(pool.split(''))];
    pool = unique.join('');
    const take = Math.min(length, unique.length);
    const bag = unique.slice();
    // One from each class first (only if that class still has unused chars)
    for (const cls of classes) {
      if (chars.length >= take) break;
      const candidates = [...new Set(cls.split(''))].filter((c) => bag.includes(c));
      if (candidates.length) {
        const ch = pickChar(candidates.join(''), rng);
        chars.push(ch);
        bag.splice(bag.indexOf(ch), 1);
      }
    }
    while (chars.length < take && bag.length) {
      const ch = bag[rng(bag.length)];
      chars.push(ch);
      bag.splice(bag.indexOf(ch), 1);
    }
  } else {
    const need = Math.min(classes.length, length);
    for (let i = 0; i < need; i++) chars.push(pickChar(classes[i], rng));
    while (chars.length < length) chars.push(pickChar(pool, rng));
  }
  // Fisher-Yates shuffle so guaranteed characters are not stuck at the front.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export function generatePasswords(count: number, opts: PasswordOptions = {}, rng: RngInt = secureRandomInt): string[] {
  const n = Math.min(20, Math.max(1, Math.floor(count)));
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(generatePassword(opts, rng));
  return out;
}

/** Rough entropy in bits based on the character classes present in the password. */
export function passwordEntropyBits(password: string): number {
  if (!password) return 0;
  let pool = 0;
  if (/[a-z]/.test(password)) pool += 26;
  if (/[A-Z]/.test(password)) pool += 26;
  if (/[0-9]/.test(password)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(password)) pool += 33;
  return Math.round(password.length * Math.log2(Math.max(2, pool)));
}

export function passwordStrength(bits: number): { label: string; level: 0 | 1 | 2 | 3 | 4; pct: number } {
  if (bits < 40) return { label: 'Weak', level: 0, pct: Math.max(8, Math.round((bits / 40) * 25)) };
  if (bits < 60) return { label: 'Fair', level: 1, pct: 45 };
  if (bits < 80) return { label: 'Good', level: 2, pct: 65 };
  if (bits < 100) return { label: 'Strong', level: 3, pct: 82 };
  return { label: 'Excellent', level: 4, pct: 100 };
}

/* ======================= AES-GCM ======================= */

const te = new TextEncoder();
const td = new TextDecoder();
const AES_PREFIX = 'CT1:';
const PBKDF2_ITERATIONS = 150000;

function toB64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function fromB64(s: string): Uint8Array | null {
  try {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function subtle(): SubtleCrypto {
  const c = (globalThis as any).crypto;
  if (!c || !c.subtle) throw new Error('Web Crypto is not available in this browser.');
  return c.subtle;
}

async function deriveAesKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await subtle().importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Encrypt text with AES-256-GCM. Key = PBKDF2-SHA256(password, random salt). Output: CT1:base64(salt|iv|ciphertext). */
export async function aesEncrypt(text: string, password: string): Promise<{ ok: true; value: string } | { ok: false; message: string }> {
  if (!password) return { ok: false, message: 'Enter a passphrase to encrypt with.' };
  try {
    const salt = new Uint8Array(16);
    const iv = new Uint8Array(12);
    (globalThis as any).crypto.getRandomValues(salt);
    (globalThis as any).crypto.getRandomValues(iv);
    const key = await deriveAesKey(password, salt);
    const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, te.encode(text)));
    const payload = new Uint8Array(salt.length + iv.length + ct.length);
    payload.set(salt, 0);
    payload.set(iv, salt.length);
    payload.set(ct, salt.length + iv.length);
    return { ok: true, value: AES_PREFIX + toB64(payload) };
  } catch (err) {
    return { ok: false, message: 'Encryption failed: ' + (err instanceof Error ? err.message : 'unknown error') };
  }
}

/** Decrypt a CT1: payload produced by aesEncrypt. */
export async function aesDecrypt(payload: string, password: string): Promise<{ ok: true; value: string } | { ok: false; message: string }> {
  if (!password) return { ok: false, message: 'Enter the passphrase used to encrypt.' };
  const raw = payload.trim();
  if (!raw.startsWith(AES_PREFIX)) return { ok: false, message: 'Ciphertext must start with CT1: — paste the full encrypted text.' };
  const bytes = fromB64(raw.slice(AES_PREFIX.length).trim());
  if (!bytes || bytes.length < 16 + 12 + 16) return { ok: false, message: 'Ciphertext is not valid base64 or is truncated.' };
  try {
    const salt = bytes.slice(0, 16);
    const iv = bytes.slice(16, 28);
    const ct = bytes.slice(28);
    const key = await deriveAesKey(password, salt);
    const plain = await subtle().decrypt({ name: 'AES-GCM', iv }, key, ct);
    return { ok: true, value: td.decode(plain) };
  } catch {
    return { ok: false, message: 'Decryption failed — wrong passphrase or corrupted ciphertext.' };
  }
}
/* ======================= bcrypt ======================= */

import * as bcrypt from 'bcryptjs';

export const BCRYPT_MIN_ROUNDS = 4;
export const BCRYPT_MAX_ROUNDS = 15;

export async function bcryptHash(
  password: string,
  rounds = 10,
  salt?: string,
): Promise<{ ok: true; value: string } | { ok: false; message: string }> {
  if (!password) return { ok: false, message: 'Enter a password to hash.' };
  if (new TextEncoder().encode(password).length > 72) {
    return { ok: false, message: 'bcrypt only reads the first 72 bytes of a password — shorten it or pre-hash it.' };
  }
  if (!Number.isInteger(rounds) || rounds < BCRYPT_MIN_ROUNDS || rounds > BCRYPT_MAX_ROUNDS) {
    return { ok: false, message: `Cost factor must be a whole number from ${BCRYPT_MIN_ROUNDS} to ${BCRYPT_MAX_ROUNDS}.` };
  }
  try {
    const s = salt ?? (await bcrypt.genSalt(rounds));
    const hash = await bcrypt.hash(password, s);
    return { ok: true, value: hash };
  } catch (e: any) {
    return { ok: false, message: 'bcrypt failed: ' + (e && e.message ? e.message : 'unknown error') };
  }
}

export function bcryptLooksValid(hash: string): boolean {
  return /^\$2[aby]\$(\d{2})\$[./A-Za-z0-9]{53}$/.test(hash.trim());
}

export async function bcryptVerify(password: string, hash: string): Promise<boolean> {
  const h = hash.trim();
  if (!bcryptLooksValid(h) || !password) return false;
  try {
    return await bcrypt.compare(password, h);
  } catch {
    return false;
  }
}

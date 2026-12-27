/**
 * JWT decode, claim explanation and signature verification (Web Crypto, browser-local).
 * No dependencies: base64url handling, claim parsing and crypto are all implemented here.
 */

export class JwtError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'JwtError';
    this.code = code;
  }
}

export type JwtAlgFamily = 'hmac' | 'rsa' | 'pss' | 'ecdsa' | 'eddsa' | 'none' | 'unknown';

export interface JwtAlgInfo {
  alg: string;
  family: JwtAlgFamily;
  hash: 'SHA-256' | 'SHA-384' | 'SHA-512' | null;
  hashBits: 256 | 384 | 512 | null;
  /** Short human label, e.g. "HMAC-SHA256" */
  label: string;
  /** What kind of key verifies this algorithm. */
  keyHint: string;
  description: string;
}

const ALG_TABLE: Record<string, Omit<JwtAlgInfo, 'alg'>> = {
  HS256: {
    family: 'hmac',
    hash: 'SHA-256',
    hashBits: 256,
    label: 'HMAC-SHA256',
    keyHint: 'shared secret',
    description:
      'HMAC using SHA-256. One shared secret both signs and verifies the token — fast and simple, but every service that can verify it can also create tokens. Use a random secret of at least 32 bytes.',
  },
  HS384: {
    family: 'hmac',
    hash: 'SHA-384',
    hashBits: 384,
    label: 'HMAC-SHA384',
    keyHint: 'shared secret',
    description:
      'HMAC using SHA-384. A shared secret signs and verifies — stronger hash than HS256, same key model: keep the secret server-side only.',
  },
  HS512: {
    family: 'hmac',
    hash: 'SHA-512',
    hashBits: 512,
    label: 'HMAC-SHA512',
    keyHint: 'shared secret',
    description: 'HMAC using SHA-512. A shared secret signs and verifies. Use a random secret of at least 64 bytes.',
  },
  RS256: {
    family: 'rsa',
    hash: 'SHA-256',
    hashBits: 256,
    label: 'RSA PKCS#1 v1.5 · SHA-256',
    keyHint: 'RSA public key',
    description:
      'RSA (PKCS#1 v1.5 padding) with SHA-256. A private key signs; only the matching public key is needed to verify — the common choice for OpenID Connect ID tokens.',
  },
  RS384: {
    family: 'rsa',
    hash: 'SHA-384',
    hashBits: 384,
    label: 'RSA PKCS#1 v1.5 · SHA-384',
    keyHint: 'RSA public key',
    description: 'RSA (PKCS#1 v1.5 padding) with SHA-384. A private key signs; the matching public key verifies.',
  },
  RS512: {
    family: 'rsa',
    hash: 'SHA-512',
    hashBits: 512,
    label: 'RSA PKCS#1 v1.5 · SHA-512',
    keyHint: 'RSA public key',
    description: 'RSA (PKCS#1 v1.5 padding) with SHA-512. A private key signs; the matching public key verifies.',
  },
  PS256: {
    family: 'pss',
    hash: 'SHA-256',
    hashBits: 256,
    label: 'RSA-PSS · SHA-256',
    keyHint: 'RSA public key',
    description:
      'RSA-PSS with SHA-256. Like RS256 but with a randomised padding scheme that is considered more robust.',
  },
  PS384: {
    family: 'pss',
    hash: 'SHA-384',
    hashBits: 384,
    label: 'RSA-PSS · SHA-384',
    keyHint: 'RSA public key',
    description: 'RSA-PSS with SHA-384. A private key signs; the matching public key verifies.',
  },
  PS512: {
    family: 'pss',
    hash: 'SHA-512',
    hashBits: 512,
    label: 'RSA-PSS · SHA-512',
    keyHint: 'RSA public key',
    description: 'RSA-PSS with SHA-512. A private key signs; the matching public key verifies.',
  },
  ES256: {
    family: 'ecdsa',
    hash: 'SHA-256',
    hashBits: 256,
    label: 'ECDSA P-256 · SHA-256',
    keyHint: 'EC public key (P-256)',
    description:
      'ECDSA on the P-256 curve with SHA-256. Much shorter keys and signatures than RSA — widely used in OIDC, mobile and Apple/Google sign-in tokens.',
  },
  ES384: {
    family: 'ecdsa',
    hash: 'SHA-384',
    hashBits: 384,
    label: 'ECDSA P-384 · SHA-384',
    keyHint: 'EC public key (P-384)',
    description: 'ECDSA on the P-384 curve with SHA-384. A private key signs; the matching EC public key verifies.',
  },
  ES512: {
    family: 'ecdsa',
    hash: 'SHA-512',
    hashBits: 512,
    label: 'ECDSA P-521 · SHA-512',
    keyHint: 'EC public key (P-521)',
    description: 'ECDSA on the P-521 curve with SHA-512. A private key signs; the matching EC public key verifies.',
  },
  EdDSA: {
    family: 'eddsa',
    hash: null,
    hashBits: null,
    label: 'Ed25519',
    keyHint: 'Ed25519 public key',
    description:
      'Edwards-curve Ed25519. Modern, compact signatures with short keys. Requires a browser with Web Crypto Ed25519 support.',
  },
  none: {
    family: 'none',
    hash: null,
    hashBits: null,
    label: 'Unsecured (no signature)',
    keyHint: 'none',
    description: 'Unsigned token. The signature part is empty and anyone can create or edit it — never trust a token like this.',
  },
};

export function algInfo(alg: string): JwtAlgInfo {
  const known = ALG_TABLE[alg];
  if (known) return { alg, ...known };
  if (!alg) {
    return {
      alg: '',
      family: 'unknown',
      hash: null,
      hashBits: null,
      label: 'No algorithm',
      keyHint: 'key',
      description: 'The header has no “alg” field, so this token does not say how it was signed. Most libraries will reject it.',
    };
  }
  return {
    alg,
    family: 'unknown',
    hash: null,
    hashBits: null,
    label: alg,
    keyHint: 'key',
    description: `“${alg}” isn’t one of the commonly used JWT algorithms, so this page can’t verify it. Decoding still works.`,
  };
}

export const CLAIM_INFO: Record<string, { name: string; meaning: string }> = {
  iss: { name: 'Issuer', meaning: 'Who issued the token — usually the auth server URL.' },
  sub: { name: 'Subject', meaning: 'Who the token is about — usually the user ID.' },
  aud: { name: 'Audience', meaning: 'Who the token is meant for — the API or app that should accept it.' },
  exp: { name: 'Expiration time', meaning: 'The token must not be accepted after this moment.' },
  nbf: { name: 'Not before', meaning: 'The token must not be accepted before this moment.' },
  iat: { name: 'Issued at', meaning: 'When the token was created.' },
  jti: { name: 'JWT ID', meaning: 'Unique ID for this token — used to stop a token being replayed.' },
};

const HEADER_INFO: Record<string, string> = {
  alg: 'Algorithm used to sign the token.',
  typ: 'Token type — usually “JWT”.',
  kid: 'Key ID — tells the verifier which key to use.',
  cty: 'Content type (only for nested tokens).',
  jku: 'URL of a JWKS key set. Treat with suspicion — it can point anywhere.',
  x5u: 'URL of an X.509 certificate. Treat with suspicion.',
};

export interface JwtClaimRow {
  key: string;
  /** Printable value (strings unquoted, objects as compact JSON). */
  value: string;
  standard: boolean;
  title: string;
  meaning: string;
  /** Set for numeric NumericDate claims (exp, iat, nbf). */
  time?: { ms: number; utc: string; relative: string };
  /** Short status tag shown next to the claim. */
  tag?: { text: string; tone: 'ok' | 'bad' | 'warn' };
}

export interface JwtValidity {
  state: 'valid' | 'expired' | 'not-yet' | 'no-expiry';
  badge: string;
  message: string;
  tone: 'ok' | 'bad' | 'warn';
}

export interface JwtDecoded {
  /** Normalised token: whitespace, Bearer prefix and wrapping quotes removed. */
  token: string;
  parts: { header: string; payload: string; signature: string };
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  alg: string;
  typ: string;
  kid: string;
  algInfo: JwtAlgInfo;
  /** True when the signature part is empty. */
  unsigned: boolean;
  claims: JwtClaimRow[];
  validity: JwtValidity;
  warnings: string[];
  headerJson: string;
  payloadJson: string;
}

/* ---------------- base64url ---------------- */

const B64URL_RE = /^[A-Za-z0-9_-]*$/;

export function bytesToB64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function b64UrlToBytes(input: string): Uint8Array {
  if (!B64URL_RE.test(input)) {
    const m = /[^A-Za-z0-9_-]/.exec(input);
    const pos = m ? m.index + 1 : 1;
    throw new JwtError('b64', `illegal character “${m ? m[0] : '?'}” at position ${pos}`);
  }
  if (input.length % 4 === 1) throw new JwtError('b64', 'the length is one character too long for Base64URL');
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  let bin: string;
  try {
    bin = atob(b64);
  } catch {
    throw new JwtError('b64', 'it could not be decoded as Base64URL');
  }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function decodeSegmentToJson(segment: string, which: 'header' | 'payload'): Record<string, unknown> {
  const Label = which === 'header' ? 'Header' : 'Payload';
  if (!segment) throw new JwtError(which, `The ${which} part is empty — a JWT needs a Base64URL-encoded JSON object there.`);
  let bytes: Uint8Array;
  try {
    bytes = b64UrlToBytes(segment);
  } catch (e) {
    const reason = e instanceof JwtError ? e.message : 'it is not valid Base64URL';
    throw new JwtError(which, `${Label} isn’t valid Base64URL — ${reason}.`);
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new JwtError(which, `${Label} isn’t valid UTF-8 text once decoded — the token may be corrupted or truncated.`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    const preview = text.trim().slice(0, 40);
    throw new JwtError(
      which,
      `${Label} isn’t valid JSON — it decoded to ${preview ? `“${preview}${text.trim().length > 40 ? '…' : ''}”` : 'nothing'}. Check the token wasn’t cut off or edited.`,
    );
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new JwtError(which, `${Label} must be a JSON object (curly braces), not ${Array.isArray(parsed) ? 'an array' : `a ${parsed === null ? 'null' : typeof parsed}`}.`);
  }
  return parsed as Record<string, unknown>;
}

/* ---------------- time helpers ---------------- */

const UNITS: [number, string][] = [
  [31557600000, 'year'],
  [2592000000, 'month'],
  [86400000, 'day'],
  [3600000, 'hour'],
  [60000, 'minute'],
  [1000, 'second'],
];

function durationText(absMs: number): string {
  for (const [unitMs, name] of UNITS) {
    if (absMs >= unitMs) {
      const n = Math.round(absMs / unitMs);
      return `${n} ${name}${n === 1 ? '' : 's'}`;
    }
  }
  return 'less than a second';
}

export function formatUtc(ms: number): string {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return 'Invalid date';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} UTC`;
}

export function formatRelative(targetMs: number, nowMs: number): string {
  const diff = targetMs - nowMs;
  const abs = Math.abs(diff);
  if (abs < 1000) return diff >= 0 ? 'in a moment' : 'just now';
  const d = durationText(abs);
  return diff > 0 ? `in ${d}` : `${d} ago`;
}

/* ---------------- decode ---------------- */

export function normalizeToken(raw: string): string {
  let s = String(raw ?? '').trim();
  s = s.replace(/^Bearer\s+/i, '');
  s = s.replace(/^["'`]+|["'`]+$/g, '');
  s = s.replace(/\s+/g, '');
  return s;
}

function stringifyValue(v: unknown): string {
  if (typeof v === 'string') return v;
  if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return v.join(', ');
  if (v === undefined) return '';
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

function decodeJwe(token: string): never {
  const first = token.split('.')[0] || '';
  let detail = '';
  try {
    const h = decodeSegmentToJson(first, 'header');
    const bits: string[] = [];
    if (typeof h.alg === 'string') bits.push(`alg: ${h.alg}`);
    if (typeof h.enc === 'string') bits.push(`enc: ${h.enc}`);
    if (bits.length) detail = ` Its header says ${bits.join(', ')}.`;
  } catch {
    /* ignore */
  }
  throw new JwtError(
    'jwe',
    `This is a JWE (JSON Web Encryption) with 5 parts, not a plain JWT — the payload is encrypted and can’t be read without the decryption key.${detail}`,
  );
}

function computeValidity(payload: Record<string, unknown>, nowMs: number, warnings: string[]): JwtValidity {
  const exp = payload.exp;
  const nbf = payload.nbf;
  const expNum = typeof exp === 'number' && Number.isFinite(exp) ? exp : null;
  const nbfNum = typeof nbf === 'number' && Number.isFinite(nbf) ? nbf : null;

  if (exp !== undefined && expNum === null) {
    warnings.push('exp is not a number — RFC 7519 requires a NumericDate, and many libraries will ignore or reject it.');
  }
  if (nbf !== undefined && nbfNum === null) {
    warnings.push('nbf is not a number — RFC 7519 requires a NumericDate, and many libraries will ignore or reject it.');
  }

  if (expNum !== null) {
    const expMs = expNum * 1000;
    if (!Number.isFinite(expMs) || Math.abs(expMs) > 8.64e15) {
      warnings.push('exp is outside the range of representable dates.');
    } else {
      if (expMs <= nowMs) {
        const ago = durationText(nowMs - expMs);
        return {
          state: 'expired',
          badge: 'Expired',
          tone: 'bad',
          message: `Expired ${ago === 'less than a second' ? 'just now' : `${ago} ago`} (${formatUtc(expMs)}).`,
        };
      }
      if (nbfNum !== null && nbfNum * 1000 > nowMs) {
        const nbfMs = nbfNum * 1000;
        return {
          state: 'not-yet',
          badge: 'Not yet valid',
          tone: 'warn',
          message: `Well-formed, but not valid before ${formatUtc(nbfMs)} (${formatRelative(nbfMs, nowMs)}).`,
        };
      }
      const left = nowMs >= expMs - 1000 ? 'less than a second' : durationText(expMs - nowMs);
      return {
        state: 'valid',
        badge: 'Valid',
        tone: 'ok',
        message: `Expires ${formatRelative(expMs, nowMs)} (${formatUtc(expMs)}) — ${left} of lifetime left.`,
      };
    }
  }

  if (nbfNum !== null && nbfNum * 1000 > nowMs) {
    const nbfMs = nbfNum * 1000;
    return {
      state: 'not-yet',
      badge: 'Not yet valid',
      tone: 'warn',
      message: `Not valid before ${formatUtc(nbfMs)} (${formatRelative(nbfMs, nowMs)}).`,
    };
  }
  return {
    state: 'no-expiry',
    badge: 'No expiry',
    tone: 'warn',
    message: 'No exp claim in the payload — this token does not expire, which is risky for access tokens.',
  };
}

export function decodeJwtToken(rawToken: string, nowMs: number = Date.now()): JwtDecoded {
  const token = normalizeToken(rawToken);
  if (!token) throw new JwtError('empty', 'Paste a JWT first — it looks like header.payload.signature.');
  const parts = token.split('.');
  if (parts.length === 5) decodeJwe(token);
  if (parts.length !== 3) {
    if (parts.length === 1) {
      throw new JwtError(
        'parts',
        'That doesn’t look like a JWT — expected 3 dot-separated parts (header.payload.signature), found 1.',
      );
    }
    if (parts.length === 2) {
      throw new JwtError(
        'parts',
        'Only 2 of 3 parts found — the signature part is missing. A JWT looks like header.payload.signature.',
      );
    }
    throw new JwtError('parts', `Found ${parts.length} dot-separated parts — a JWT has exactly 3 (header.payload.signature).`);
  }

  const [hSeg, pSeg, sSeg] = parts;
  const header = decodeSegmentToJson(hSeg, 'header');
  const payload = decodeSegmentToJson(pSeg, 'payload');

  // Signature segment must at least be valid base64url when present.
  if (sSeg) {
    try {
      b64UrlToBytes(sSeg);
    } catch (e) {
      const reason = e instanceof JwtError ? e.message : 'it is not valid Base64URL';
      throw new JwtError('signature', `The signature part isn’t valid Base64URL — ${reason}.`);
    }
  }

  const alg = typeof header.alg === 'string' ? header.alg : '';
  const typ = typeof header.typ === 'string' ? header.typ : '';
  const kid = typeof header.kid === 'string' ? header.kid : '';
  const info = algInfo(alg);
  const unsigned = sSeg === '';
  const warnings: string[] = [];

  if (!('alg' in header)) warnings.push('The header has no “alg” field — most JWT libraries will reject this token.');
  else if (typeof header.alg !== 'string') warnings.push('The “alg” field in the header is not a string — libraries will reject it.');
  else if (alg.toLowerCase() === 'none') {
    warnings.push('alg is “none”: this token is unsigned. Anyone can create a token like this, so never trust its contents.');
  } else if (unsigned) {
    warnings.push('The signature part is empty — this token is unsigned and has not been verified by anyone.');
  }
  if (header.jku) warnings.push('The header contains “jku” (a remote key URL). Never fetch keys from an untrusted URL in the token itself.');
  if (header.jwk) warnings.push('The header embeds its own key (“jwk”). Verifying a token with a key it supplied proves nothing — use a key you trust.');

  const validity = computeValidity(payload, nowMs, warnings);

  if (payload.exp === undefined && !warnings.some((w) => w.startsWith('No exp'))) {
    // computeValidity already returned no-expiry; push the readable warning once.
    warnings.push('No exp claim — this token never expires. Most access tokens should expire within minutes or hours.');
  }

  const claims: JwtClaimRow[] = [];
  for (const [key, value] of Object.entries(payload)) {
    const std = CLAIM_INFO[key];
    const row: JwtClaimRow = {
      key,
      value: stringifyValue(value),
      standard: !!std,
      title: std ? std.name : 'Custom claim',
      meaning: std ? std.meaning : 'Application-defined claim — check your app’s documentation for what it means.',
    };
    if ((key === 'exp' || key === 'iat' || key === 'nbf') && typeof value === 'number' && Number.isFinite(value)) {
      const ms = value * 1000;
      if (Math.abs(ms) <= 8.64e15) {
        row.time = { ms, utc: formatUtc(ms), relative: formatRelative(ms, nowMs) };
        if (key === 'exp') {
          if (ms <= nowMs) row.tag = { text: 'expired', tone: 'bad' };
          else row.tag = { text: 'valid', tone: 'ok' };
        } else if (key === 'nbf') {
          if (ms > nowMs) row.tag = { text: 'not active yet', tone: 'warn' };
          else row.tag = { text: 'active', tone: 'ok' };
        } else {
          row.tag = { text: ms > nowMs ? 'future' : 'issued', tone: ms > nowMs ? 'warn' : 'ok' };
        }
      }
    }
    claims.push(row);
  }

  return {
    token,
    parts: { header: hSeg, payload: pSeg, signature: sSeg },
    header,
    payload,
    alg,
    typ,
    kid,
    algInfo: info,
    unsigned,
    claims,
    validity,
    warnings,
    headerJson: JSON.stringify(header, null, 2),
    payloadJson: JSON.stringify(payload, null, 2),
  };
}

export function headerNotes(header: Record<string, unknown>): { key: string; value: string; note: string }[] {
  const out: { key: string; value: string; note: string }[] = [];
  for (const [key, value] of Object.entries(header)) {
    out.push({
      key,
      value: stringifyValue(value),
      note: HEADER_INFO[key] || 'Additional header parameter.',
    });
  }
  return out;
}

/* ---------------- verification ---------------- */

export type SecretEncoding = 'utf8' | 'base64';

export interface VerifyResult {
  /** verified = signature matches; invalid = mismatch; unsigned = nothing to verify; error = could not check */
  status: 'verified' | 'invalid' | 'unsigned' | 'error';
  headline: string;
  detail: string;
  /** Extra caution (e.g. short HMAC secret) shown after a successful check. */
  warning?: string;
  alg?: string;
}

export interface VerifyOptions {
  /** How to read an HMAC secret: as plain text (default) or Base64 / Base64URL. */
  encoding?: SecretEncoding;
  nowMs?: number;
}

function decodeSecretBytes(key: string, encoding: SecretEncoding): Uint8Array {
  if (encoding === 'utf8') return new TextEncoder().encode(key);
  const cleaned = key.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(cleaned)) {
    throw new JwtError('secret', 'The secret isn’t valid Base64 — or it isn’t Base64-encoded at all. Untick “Secret is Base64-encoded” to use it as plain text.');
  }
  const std = cleaned.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/g, '');
  const pad = '='.repeat((4 - (std.length % 4)) % 4);
  let bin: string;
  try {
    bin = atob(std + pad);
  } catch {
    throw new JwtError('secret', 'The secret isn’t valid Base64 — check for missing or extra characters.');
  }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function pemToDer(pem: string): { label: string; der: Uint8Array } {
  const m = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/.exec(pem);
  if (!m) throw new JwtError('pem', 'The PEM block is incomplete — it should start with -----BEGIN ...----- and end with -----END ...-----.');
  const b64 = m[2].replace(/\s+/g, '');
  let bin: string;
  try {
    bin = atob(b64);
  } catch {
    throw new JwtError('pem', 'The PEM body isn’t valid Base64 — copy the key again from your key file.');
  }
  const der = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) der[i] = bin.charCodeAt(i);
  return { label: m[1].trim(), der };
}

function derLen(n: number): Uint8Array {
  if (n < 0x80) return Uint8Array.of(n);
  const bytes: number[] = [];
  let x = n;
  while (x > 0) {
    bytes.unshift(x & 0xff);
    x >>= 8;
  }
  return Uint8Array.of(0x80 | bytes.length, ...bytes);
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

/** Wrap an RSAPublicKey (PKCS#1) DER in a SubjectPublicKeyInfo (SPKI) DER so Web Crypto can import it. */
export function pkcs1ToSpki(pkcs1: Uint8Array): Uint8Array {
  // AlgorithmIdentifier for rsaEncryption (OID 1.2.840.113549.1.1.1) + NULL
  const algId = Uint8Array.of(0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00);
  const bitStr = concatBytes(Uint8Array.of(0x03), derLen(pkcs1.length + 1), Uint8Array.of(0x00), pkcs1);
  const body = concatBytes(algId, bitStr);
  return concatBytes(Uint8Array.of(0x30), derLen(body.length), body);
}

interface DerNode {
  tag: number;
  start: number; // offset of tag
  contentStart: number;
  end: number; // offset just past the value
}

function readDerNode(buf: Uint8Array, offset: number): DerNode {
  if (offset + 2 > buf.length) throw new JwtError('cert', 'The certificate data is truncated.');
  const tag = buf[offset];
  let len = buf[offset + 1];
  let p = offset + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 4 || p + n > buf.length) throw new JwtError('cert', 'The certificate has an unsupported length encoding.');
    len = 0;
    for (let i = 0; i < n; i++) len = (len << 8) | buf[p++];
  }
  if (p + len > buf.length) throw new JwtError('cert', 'The certificate data is truncated.');
  return { tag, start: offset, contentStart: p, end: p + len };
}

/** Pull the SubjectPublicKeyInfo out of an X.509 certificate DER. */
export function certificateToSpki(der: Uint8Array): Uint8Array {
  try {
    const cert = readDerNode(der, 0);
    if (cert.tag !== 0x30) throw new Error('not a sequence');
    const tbs = readDerNode(der, cert.contentStart);
    if (tbs.tag !== 0x30) throw new Error('no tbsCertificate');
    let p = tbs.contentStart;
    let node = readDerNode(der, p);
    if (node.tag === 0xa0) {
      // explicit [0] version
      p = node.end;
      node = readDerNode(der, p);
    }
    // serialNumber, signature, issuer, validity, subject → then subjectPublicKeyInfo
    for (let i = 0; i < 5; i++) {
      p = node.end;
      node = readDerNode(der, p);
    }
    if (node.tag !== 0x30) throw new Error('no subjectPublicKeyInfo');
    return der.slice(node.start, node.end);
  } catch (e) {
    if (e instanceof JwtError) throw e;
    throw new JwtError('cert', 'The PEM certificate couldn’t be parsed. Paste the public key instead (openssl x509 -pubkey -noout -in cert.pem).');
  }
}

function pemToSpki(pem: string): Uint8Array {
  const { label, der } = pemToDer(pem);
  if (label === 'PUBLIC KEY') return der;
  if (label === 'RSA PUBLIC KEY') return pkcs1ToSpki(der);
  if (label === 'CERTIFICATE') return certificateToSpki(der);
  if (/PRIVATE KEY/.test(label)) {
    throw new JwtError(
      'pem',
      'That’s a private key. Paste the public key instead — and never paste a private key into a website. Get the public half with: openssl pkey -in priv.pem -pubout',
    );
  }
  throw new JwtError('pem', `Unsupported PEM block “${label}”. Paste a public key (BEGIN PUBLIC KEY), an RSA public key or an X.509 certificate.`);
}

const KTY_FOR_FAMILY: Record<string, string[]> = {
  rsa: ['RSA'],
  pss: ['RSA'],
  ecdsa: ['EC'],
  eddsa: ['OKP'],
};

function pickJwk(text: string, kid: string, alg: string, family: JwtAlgFamily): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new JwtError('jwk', 'The key looks like JSON but isn’t valid JSON — check for missing quotes or brackets.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new JwtError('jwk', 'The key JSON must be a JWK object or a JWKS with a “keys” array.');
  }
  const obj = parsed as Record<string, unknown>;
  const ktyOk = KTY_FOR_FAMILY[family] || [];
  const compatible = (k: Record<string, unknown>) => {
    if (k.kty && ktyOk.length && !ktyOk.includes(String(k.kty))) return false;
    if (family === 'ecdsa' && k.crv) {
      const want = alg === 'ES256' ? 'P-256' : alg === 'ES384' ? 'P-384' : 'P-521';
      if (String(k.crv) !== want) return false;
    }
    if (family === 'eddsa' && k.crv && String(k.crv) !== 'Ed25519') return false;
    if (k.use && String(k.use) !== 'sig') return false;
    return true;
  };
  if (Array.isArray(obj.keys)) {
    const keys = (obj.keys as unknown[]).filter((k): k is Record<string, unknown> => !!k && typeof k === 'object');
    if (!keys.length) throw new JwtError('jwk', 'This JWKS has no keys in its “keys” array.');
    if (kid) {
      const byKid = keys.find((k) => k.kid === kid);
      if (!byKid) {
        const have = keys.map((k) => (k.kid ? `“${k.kid}”` : '(no kid)')).join(', ');
        throw new JwtError('jwk', `No key in this JWKS matches kid “${kid}”. Keys in the set: ${have}.`);
      }
      if (!compatible(byKid)) {
        throw new JwtError('jwk', `The JWKS key with kid “${kid}” doesn’t match ${alg} (found kty ${String(byKid.kty || '?')}).`);
      }
      return byKid;
    }
    const fit = keys.filter(compatible);
    if (fit.length === 1) return fit[0];
    if (fit.length === 0) throw new JwtError('jwk', `None of the ${keys.length} keys in this JWKS is compatible with ${alg}.`);
    throw new JwtError(
      'jwk',
      `This JWKS has ${fit.length} keys compatible with ${alg} and the token has no kid. Paste the single key you need or add the kid to the token header.`,
    );
  }
  if (obj.kty) {
    if (!compatible(obj)) {
      const what = family === 'ecdsa' ? `a ${alg === 'ES256' ? 'P-256' : alg === 'ES384' ? 'P-384' : 'P-521'} EC key` : `an ${family === 'eddsa' ? 'Ed25519' : 'RSA'} key`;
      throw new JwtError('jwk', `This JWK doesn’t match ${alg} — it needs to be ${what} (found kty ${String(obj.kty)}${obj.crv ? `, crv ${String(obj.crv)}` : ''}).`);
    }
    return obj;
  }
  throw new JwtError('jwk', 'The JSON doesn’t look like a JWK (no “kty” field and no “keys” array).');
}

const CRV_FOR_ES: Record<string, { namedCurve: string; label: string }> = {
  ES256: { namedCurve: 'P-256', label: 'P-256' },
  ES384: { namedCurve: 'P-384', label: 'P-384' },
  ES512: { namedCurve: 'P-521', label: 'P-521' },
};

export async function verifyJwtSignature(tokenOrDecoded: string | JwtDecoded, keyInput: string, opts: VerifyOptions = {}): Promise<VerifyResult> {
  const encoding = opts.encoding || 'utf8';
  let decoded: JwtDecoded;
  try {
    decoded = typeof tokenOrDecoded === 'string' ? decodeJwtToken(tokenOrDecoded, opts.nowMs ?? Date.now()) : tokenOrDecoded;
  } catch (e) {
    if (e instanceof JwtError) return { status: 'error', headline: 'Can’t verify this token', detail: e.message };
    throw e;
  }
  const info = decoded.algInfo;

  if (info.family === 'none' || (decoded.unsigned && info.family !== 'unknown')) {
    return {
      status: 'unsigned',
      alg: decoded.alg,
      headline: 'Unsigned token — nothing to verify',
      detail:
        'The signature part is empty (alg: none). Anyone can create a token like this, so its payload proves nothing. Never accept an unsigned token.',
    };
  }
  if (info.family === 'unknown') {
    return {
      status: 'error',
      alg: decoded.alg,
      headline: 'Unsupported algorithm',
      detail: decoded.alg
        ? `This page can verify HS256/384/512, RS256/384/512, PS256/384/512, ES256/384/512 and EdDSA tokens. “${decoded.alg}” isn’t supported.`
        : 'The header has no “alg” field, so there is no algorithm to verify with.',
    };
  }

  const key = keyInput.trim();
  if (!key) {
    return {
      status: 'error',
      alg: decoded.alg,
      headline: 'Enter a key first',
      detail:
        info.family === 'hmac'
          ? `Paste the shared secret that was used to sign this ${decoded.alg} token.`
          : `Paste the ${info.keyHint} that matches this ${decoded.alg} token — PEM, JWK or JWKS.`,
    };
  }
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    return { status: 'error', alg: decoded.alg, headline: 'Web Crypto unavailable', detail: 'This browser doesn’t expose crypto.subtle, so signatures can’t be checked here.' };
  }

  const signingInput = new TextEncoder().encode(`${decoded.parts.header}.${decoded.parts.payload}`);
  const sigBytes = b64UrlToBytes(decoded.parts.signature);

  if (info.family === 'hmac') {
    if (/-----BEGIN /.test(key)) {
      return {
        status: 'error',
        alg: decoded.alg,
        headline: `${decoded.alg} uses a shared secret, not a public key`,
        detail:
          'Paste the secret that was used to sign the token. If you expected an RSA/EC token, the “alg” header may have been changed — reject it and check with your issuer.',
      };
    }
    let secretBytes: Uint8Array;
    try {
      secretBytes = decodeSecretBytes(key, encoding);
    } catch (e) {
      return { status: 'error', alg: decoded.alg, headline: 'Can’t read the secret', detail: e instanceof JwtError ? e.message : String(e) };
    }
    try {
      const cryptoKey = await subtle.importKey('raw', secretBytes, { name: 'HMAC', hash: info.hash! }, false, ['verify']);
      const ok = await subtle.verify('HMAC', cryptoKey, sigBytes, signingInput);
      if (!ok) return invalidResult(decoded.alg, true);
      const res: VerifyResult = {
        status: 'verified',
        alg: decoded.alg,
        headline: 'Signature verified',
        detail: `This token was signed with this secret using ${decoded.alg}, and the header and payload have not been changed since.`,
      };
      if (secretBytes.length < 32) {
        res.warning = `This secret is only ${secretBytes.length} byte${secretBytes.length === 1 ? '' : 's'}. HS256 secrets should be at least 32 random bytes (HS384 48, HS512 64) to resist brute force.`;
      }
      return res;
    } catch (e) {
      return { status: 'error', alg: decoded.alg, headline: 'Verification failed', detail: `The browser couldn’t run the HMAC check: ${e instanceof Error ? e.message : String(e)}` };
    }
  }

  /* ---- asymmetric: RSA / RSA-PSS / ECDSA / EdDSA ---- */
  let format: 'spki' | 'jwk' = 'spki';
  let keyData: Uint8Array | Record<string, unknown>;
  if (key.includes('-----BEGIN ')) {
    try {
      keyData = pemToSpki(key) as unknown as Uint8Array;
    } catch (e) {
      return { status: 'error', alg: decoded.alg, headline: 'Can’t read the public key', detail: e instanceof JwtError ? e.message : String(e) };
    }
  } else if (key.startsWith('{')) {
    try {
      keyData = pickJwk(key, decoded.kid, decoded.alg, info.family);
      format = 'jwk';
    } catch (e) {
      return { status: 'error', alg: decoded.alg, headline: 'Can’t use this key', detail: e instanceof JwtError ? e.message : String(e) };
    }
  } else {
    return {
      status: 'error',
      alg: decoded.alg,
      headline: `${decoded.alg} needs a public key`,
      detail: `Paste the ${info.keyHint} as a PEM block (-----BEGIN PUBLIC KEY-----), a JWK ({"kty":…}) or a JWKS ({"keys":[…]}) — not a shared secret.`,
    };
  }

  try {
    let importAlg: RsaHashedImportParams | EcKeyImportParams | Algorithm;
    let verifyAlg: AlgorithmIdentifier | RsaPssParams | EcdsaParams;
    let expected = info.keyHint;
    if (info.family === 'rsa') {
      importAlg = { name: 'RSASSA-PKCS1-v1_5', hash: info.hash! };
      verifyAlg = { name: 'RSASSA-PKCS1-v1_5' };
      expected = 'RSA public key';
    } else if (info.family === 'pss') {
      importAlg = { name: 'RSA-PSS', hash: info.hash! };
      verifyAlg = { name: 'RSA-PSS', saltLength: info.hashBits! / 8 };
      expected = 'RSA public key';
    } else if (info.family === 'ecdsa') {
      const crv = CRV_FOR_ES[decoded.alg];
      importAlg = { name: 'ECDSA', namedCurve: crv.namedCurve };
      verifyAlg = { name: 'ECDSA', hash: info.hash! };
      expected = `EC public key on ${crv.label}`;
    } else {
      importAlg = { name: 'Ed25519' };
      verifyAlg = { name: 'Ed25519' };
      expected = 'Ed25519 public key';
    }
    let cryptoKey: CryptoKey;
    try {
      cryptoKey = await subtle.importKey(format, keyData as never, importAlg as never, false, ['verify']);
    } catch (e) {
      const lname = key.includes('-----BEGIN ') ? 'PEM key' : 'JWK';
      return {
        status: 'error',
        alg: decoded.alg,
        headline: `That ${lname} doesn’t fit ${decoded.alg}`,
        detail: `${decoded.alg} needs a ${expected}. ${e instanceof Error && e.message ? `(${e.message})` : ''}`.trim(),
      };
    }
    let ok = false;
    try {
      ok = await subtle.verify(verifyAlg as never, cryptoKey, sigBytes, signingInput);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/not supported|Ed25519|unsupported/i.test(msg)) {
        return { status: 'error', alg: decoded.alg, headline: 'This browser can’t check EdDSA', detail: 'Ed25519 verification needs Web Crypto Ed25519 support — use a current Chrome, Edge, Firefox or Safari.' };
      }
      return invalidResult(decoded.alg, false);
    }
    if (!ok) return invalidResult(decoded.alg, false);
    return {
      status: 'verified',
      alg: decoded.alg,
      headline: 'Signature verified',
      detail: `This token was signed with the private key that matches this public key using ${decoded.alg}, and the header and payload have not been changed since.`,
    };
  } catch (e) {
    return { status: 'error', alg: decoded.alg, headline: 'Verification failed', detail: e instanceof Error ? e.message : String(e) };
  }
}

function invalidResult(alg: string, hmac: boolean): VerifyResult {
  return {
    status: 'invalid',
    alg,
    headline: 'Invalid signature',
    detail: hmac
      ? 'This signature doesn’t match the secret you entered. The token was changed after signing, or it was signed with a different secret. Check for extra spaces and whether the secret is Base64-encoded.'
      : 'This signature doesn’t match the public key you entered. The token was changed after signing, or it was signed with a different private key. Check you pasted the right key for this token’s kid.',
  };
}

/* ---------------- samples ---------------- */

export interface JwtSample {
  id: string;
  label: string;
  token: string;
  /** Demo verification key that matches this sample, when one is provided. */
  key?: string;
  keyLabel?: string;
  note: string;
}

const DEMO_HS_SECRET = 'a-string-secret-at-least-256-bits-long';
const DEMO_RSA_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA4BbyTRYti9x3V7QN4eST
Wsk4Y3KBBAkk+x/GIi9lKbAiUde2IbisVn80y89LqU+Oo+gJ7DZgUKDQp/jGK/Oc
EqqbHz9+meozjF7GW3tqn8eg0RcLLkqG8jQWfj1ReSDBljWiE1eOSYUvffaAtlgb
rsJqs6zrRlh2FhwkhPg7thOYIgHXSXRNPwHRlOy2bV0LlcsUTiGn9M3/chDa/qo9
3s3BB7xqV5xtfYcFyIQCjiuWAWTt5Wq7CzI6xghwiXqs+wL19WPVcjLiurQeb2WH
H5zXdanBom2Jf9YCputOrBpFr8X+O9/ltjE7vU+ljDj84UnhVmuB+Rm4//ULU99i
XwIDAQAB
-----END PUBLIC KEY-----`;

export const JWT_SAMPLES: JwtSample[] = [
  {
    id: 'hs256',
    label: 'HS256',
    token:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsInJvbGUiOiJhZG1pbiIsImlzcyI6Imh0dHBzOi8vYXV0aC5leGFtcGxlLmNvbSIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoxODkzNDU2MDAwfQ.e_g7w2SH0Kt32n_LrF4fbRP5Huj2oid_1EvYB4365UY',
    key: DEMO_HS_SECRET,
    keyLabel: 'Fill demo secret',
    note: 'A valid HS256 token. Press “Fill demo secret” in the verify panel to check its signature.',
  },
  {
    id: 'expired',
    label: 'Expired',
    token:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsInJvbGUiOiJ1c2VyIiwiaWF0IjoxNjAwMDAwMDAwLCJleHAiOjE2MDAwMDM2MDB9.1_-TIDxxOasQRF9l93MQEEps861HLa-tzKLfqnuu-ng',
    key: DEMO_HS_SECRET,
    keyLabel: 'Fill demo secret',
    note: 'Signed correctly, but its exp claim is in 2020 — the signature can still be valid while the token is expired.',
  },
  {
    id: 'rs256',
    label: 'RS256',
    token:
      'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6ImRlbW8tMjAyNiJ9.eyJzdWIiOiJ1c2VyXzQyIiwibmFtZSI6IkdyYWNlIEhvcHBlciIsImlzcyI6Imh0dHBzOi8vYXV0aC5leGFtcGxlLmNvbSIsImF1ZCI6Imh0dHBzOi8vYXBpLmV4YW1wbGUuY29tIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjE4OTM0NTYwMDB9.ci9hjgj0hkwlJscstIEIh6JEzSvJUYB2hWVJBpYvg2so34WFJvERva99ZzaG_VrRyxI-aCkFSh1i1hfO-EVktYZu46u3zBaeHopwNE_CUIFBZqG3T9LLGeaHd11sJvsthQ-zMAKjrOPLE4_jGfLqBrSG4ucMufiGF0Ju4yHxs_qZaYgASdA46ZLNTKRCR6h6cuGXAYD_7xbiOrw3dq5jjTUoV245MOAEYaFfCmwnrYLhKotOYmJ8ljxCMdcheBmQFsIJyQRugqSPBTdCcZQBi8CPCgwohsWyMZ1az8d4dDg8MXe9A1KGrBZEEEE8-goJTS67-zWRhNugTlJ0zCj-hQ',
    key: DEMO_RSA_PUBLIC_KEY,
    keyLabel: 'Fill demo public key',
    note: 'An RS256 token with kid “demo-2026”. Press “Fill demo public key” to verify it with the matching RSA public key.',
  },
  {
    id: 'none',
    label: 'alg: none',
    token:
      'eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IlVudmVyaWZpZWQgVXNlciIsImFkbWluIjp0cnVlLCJleHAiOjE4OTM0NTYwMDB9.',
    note: 'An unsigned token (alg: none, empty signature). Every JWT library should reject it — notice the warning above.',
  },
];

/* ---------------- backend verification snippets ---------------- */

export interface CodeSnippet {
  id: string;
  label: string;
  code: string;
}

/**
 * Snippets showing how to verify the same algorithm on a server, pinning the algorithm.
 * Returns an empty array for unknown / unsigned algorithms.
 */
export function verificationSnippets(alg: string): CodeSnippet[] {
  const info = algInfo(alg);
  if (info.family === 'none' || info.family === 'unknown') return [];
  const a = info.alg;
  const fam = info.family;

  const node =
    fam === 'hmac'
      ? `import jwt from 'jsonwebtoken';

// Pin the algorithm — never trust the alg in the token header.
const payload = jwt.verify(token, process.env.JWT_SECRET, {
  algorithms: ['${a}'],
});`
      : `import jwt from 'jsonwebtoken';
import fs from 'node:fs';

const publicKey = fs.readFileSync('public.pem', 'utf8'); // or pick the key by kid from your JWKS
const payload = jwt.verify(token, publicKey, {
  algorithms: ['${a}'], // pin it — never trust the header's alg
});`;

  const py =
    fam === 'hmac'
      ? `import os, jwt

payload = jwt.decode(
    token,
    os.environ["JWT_SECRET"],
    algorithms=["${a}"],  # pin the algorithm
)`
      : `import jwt

with open("public.pem") as f:
    public_key = f.read()  # or pick the key by kid from your JWKS

payload = jwt.decode(
    token,
    public_key,
    algorithms=["${a}"],  # pin the algorithm
)`;

  let java: string;
  if (fam === 'hmac') {
    java = `// ${a} — pinned algorithm
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;

var key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
var claims = Jwts.parser()
    .verifyWith(key)
    .build()
    .parseSignedClaims(token)   // throws if the signature or alg is wrong
    .getPayload();`;
  } else {
    java = `// ${a} — pinned algorithm
import io.jsonwebtoken.Jwts;
import java.security.PublicKey;

// Load the public key from your PEM or JWKS (pick it by the token's kid).
PublicKey publicKey = loadPublicKey(publicKeyPem);

var claims = Jwts.parser()
    .verifyWith(publicKey)
    .build()
    .parseSignedClaims(token)   // throws if the signature or alg is wrong
    .getPayload();`;
  }

  const parseFn =
    fam === 'hmac'
      ? `[]byte(secret)`
      : fam === 'ecdsa'
        ? `ecKey /* *ecdsa.PublicKey from jwt.ParseECPublicKeyFromPEM */`
        : fam === 'eddsa'
          ? `edKey /* ed25519.PublicKey from jwt.ParseEdPublicKeyFromPEM */`
          : `rsaKey /* *rsa.PublicKey from jwt.ParseRSAPublicKeyFromPEM */`;
  const go = `import (
    "fmt"
    "github.com/golang-jwt/jwt/v5"
)

keyFunc := func(t *jwt.Token) (any, error) {
    if t.Method.Alg() != "${a}" { // pin the algorithm
        return nil, fmt.Errorf("unexpected alg %s", t.Method.Alg())
    }
    return ${parseFn}, nil
}
parsed, err := jwt.Parse(tokenStr, keyFunc)`;

  return [
    { id: 'node', label: 'Node.js', code: node },
    { id: 'python', label: 'Python', code: py },
    { id: 'java', label: 'Java', code: java },
    { id: 'go', label: 'Go', code: go },
  ];
}
// JWT secret generator + strength checker. Uses crypto.getRandomValues (Web Crypto) — works in
// browsers and in Node 19+ without extra dependencies.

export type SecretFormat = 'base64' | 'base64url' | 'hex' | 'ascii';

export type GeneratedSecret = {
  bits: number;
  bytes: number;
  format: SecretFormat;
  value: string;
  length: number;
  entropyBits: number;
};

const ASCII64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'; // 64 chars → 6 bits per char, no modulo bias

function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  const c: Crypto | undefined = (globalThis as any).crypto;
  if (!c || typeof c.getRandomValues !== 'function') throw new Error('This browser does not expose crypto.getRandomValues (needs HTTPS or localhost).');
  c.getRandomValues(out);
  return out;
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  if (typeof btoa === 'function') return btoa(bin);
  return Buffer.from(bytes).toString('base64');
}

export function encodeBase64Url(bytes: Uint8Array): string {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function encodeHex(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += bytes[i].toString(16).padStart(2, '0');
  return s;
}

function toAscii64(bytes: Uint8Array): string {
  const chars = Math.ceil((bytes.length * 8) / 6);
  let out = '';
  let acc = 0, bits = 0, idx = 0;
  while (out.length < chars) {
    while (bits < 6) { acc = ((acc << 8) | bytes[idx++ % bytes.length]) & 0xffffff; bits += 8; }
    out += ASCII64[(acc >> (bits - 6)) & 63];
    bits -= 6;
  }
  return out;
}

/** Generate a random secret of `bytes` bytes (e.g. 32 for HS256, 64 for HS512) in the chosen encoding. */
export function generateJwtSecret(bytes = 32, format: SecretFormat = 'base64'): GeneratedSecret {
  const size = Math.max(16, Math.min(128, Math.floor(bytes)));
  const raw = randomBytes(size);
  let value: string;
  switch (format) {
    case 'hex': value = encodeHex(raw); break;
    case 'base64url': value = encodeBase64Url(raw); break;
    case 'ascii': value = toAscii64(raw); break;
    default: value = toBase64(raw);
  }
  const entropyBits = format === 'ascii' ? value.length * 6 : size * 8;
  return { bits: size * 8, bytes: size, format, value, length: value.length, entropyBits };
}

export type StrengthReport = {
  length: number;
  charset: string;
  poolSize: number;
  entropyBits: number;
  weak: boolean;
  level: 'very weak' | 'weak' | 'okay' | 'strong' | 'very strong';
  notes: string[];
};

/** Rough strength estimate from the character set used and the length (not a crack-time prophecy). */
export function estimateSecretStrength(secret: string): StrengthReport {
  const s = secret || '';
  const notes: string[] = [];
  let poolSize = 0, charset = 'empty';
  if (!s.length) {
    return { length: 0, charset: 'empty', poolSize: 0, entropyBits: 0, weak: true, level: 'very weak', notes: ['Paste a secret to check it.'] };
  }
  const hasLower = /[a-z]/.test(s), hasUpper = /[A-Z]/.test(s), hasDigit = /[0-9]/.test(s), hasSpecial = /[^A-Za-z0-9]/.test(s);
  const unique = new Set(s).size;
  const looksBase64 = /^[A-Za-z0-9+/]+={0,2}$/.test(s) && s.length >= 16 && ((hasLower && hasUpper) || (hasDigit && (hasLower || hasUpper)));
  if (/^[0-9a-f]+$/i.test(s) && s.length >= 8) { charset = 'hex'; poolSize = 16; notes.push('Looks like hex — each character carries 4 bits of entropy.'); }
  else if (looksBase64) { charset = 'base64'; poolSize = 64; notes.push('Looks like base64 — each character carries 6 bits.'); }
  else if (/^[A-Za-z0-9_-]+$/.test(s)) {
    charset = 'letters, digits and - _';
    poolSize = (hasLower ? 26 : 0) + (hasUpper ? 26 : 0) + (hasDigit ? 10 : 0) + (/[_-]/.test(s) ? 2 : 0);
  } else {
    poolSize = (hasLower ? 26 : 0) + (hasUpper ? 26 : 0) + (hasDigit ? 10 : 0) + (hasSpecial ? 33 : 0) + 1;
    charset = 'mixed characters';
  }
  const entropyBits = Math.round(s.length * Math.log2(Math.max(2, poolSize)));
  if (unique < 8) notes.push('Few unique characters — generated random secrets look much more varied.');
  if (/^(secret|password|changeme|jwt|test|dev|123+)/i.test(s) || /^(.)\1+$/.test(s)) { notes.push('Looks like a predictable or repeated value — do not use it in production.'); }
  if (hasSpecial) notes.push('Special characters are fine in env files but need quoting — prefer base64/hex for JWT secrets.');
  let level: StrengthReport['level'];
  if (entropyBits < 64) level = 'very weak';
  else if (entropyBits < 100) level = 'weak';
  else if (entropyBits < 128) level = 'okay';
  else if (entropyBits < 200) level = 'strong';
  else level = 'very strong';
  return { length: s.length, charset, poolSize, entropyBits, weak: entropyBits < 128, level, notes };
}

/** Copy-paste snippets for common stacks — they read the secret from an env variable, never hard-coded. */
export function usageSnippets(_format: SecretFormat = 'base64'): { env: string; node: string; python: string; java: string } {
  return {
    env: 'JWT_SECRET=<paste the generated value>\nJWT_EXPIRES_IN=1h',
    node: `// npm i jsonwebtoken\nimport jwt from 'jsonwebtoken';\nconst token = jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });\n// HS256 needs at least 32 random bytes (256 bits); HS512 needs 64 bytes.`,
    python: `# pip install PyJWT\nimport os, jwt\ntoken = jwt.encode({"sub": user_id}, os.environ["JWT_SECRET"], algorithm="HS256")`,
    java: `// jjwt 0.12.x\nSecretKey key = Keys.hmacShaKeyFor(Decoders.BASE64.decode(System.getenv("JWT_SECRET")));\nString token = Jwts.builder().subject(userId).expiration(exp).signWith(key).compact();`,
  };
}

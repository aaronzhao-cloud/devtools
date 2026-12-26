// URL percent-encoding helpers for the URL Encoder / Decoder tool.
// Pure functions; runs in the browser and in Node tests.

export type EncodeScope = 'component' | 'uri' | 'form';

export interface EscapeItem {
  char: string;
  code: string;
  encoded: string;
  count: number;
}

export interface DecodeChange {
  token: string;
  decoded: string;
  count: number;
}

export type DecodeFailureCode = 'bad-hex' | 'truncated' | 'utf8';

export type UrlDecodeResult =
  | { ok: true; value: string; changes: DecodeChange[]; plusCount: number }
  | { ok: false; code: DecodeFailureCode; message: string; position?: number };

const HEX = /^[0-9A-Fa-f]$/;

/** encodeURIComponent leaves ! ' ( ) * alone; that is the browser standard, keep it. */
export function encodeUrl(input: string, scope: EncodeScope = 'component'): string {
  if (scope === 'uri') {
    try {
      return encodeURI(input);
    } catch {
      return input;
    }
  }
  let out: string;
  try {
    out = encodeURIComponent(input);
  } catch {
    // Lone surrogate: encode per code point so the rest still converts.
    out = '';
    for (const cp of Array.from(input)) {
      try {
        out += encodeURIComponent(cp);
      } catch {
        out += '%EF%BF%BD';
      }
    }
  }
  if (scope === 'form') out = out.replace(/%20/g, '+');
  return out;
}

/** Find the first malformed % escape (not followed by two hex digits). */
export function findBadPercent(input: string): { position: number; truncated: boolean } | null {
  for (let i = 0; i < input.length; i++) {
    if (input[i] !== '%') continue;
    const a = input[i + 1];
    const b = input[i + 2];
    if (a === undefined || b === undefined) return { position: i, truncated: true };
    if (!HEX.test(a) || !HEX.test(b)) return { position: i, truncated: false };
    i += 2;
  }
  return null;
}

function utf8SeqLen(b: number): number {
  if (b < 0x80) return 1;
  if (b >= 0xc0 && b <= 0xdf) return 2;
  if (b >= 0xe0 && b <= 0xef) return 3;
  if (b >= 0xf0 && b <= 0xf7) return 4;
  return 1;
}

/** Split one run of %XX bytes into per-character tokens (a CJK char = 3 bytes = one token). */
function splitPercentRun(run: string): string[] {
  const bytes: string[] = [];
  for (let i = 1; i < run.length; i += 3) bytes.push(run.slice(i, i + 2));
  const out: string[] = [];
  let i = 0;
  while (i < bytes.length) {
    const len = Math.min(utf8SeqLen(parseInt(bytes[i], 16)), bytes.length - i);
    out.push(bytes.slice(i, i + len).map((h) => '%' + h).join(''));
    i += len;
  }
  return out;
}

function collectChanges(input: string, plusAsSpace: boolean): { changes: DecodeChange[]; plusCount: number } {
  const map = new Map<string, number>();
  let plusCount = 0;
  if (plusAsSpace) {
    for (const ch of input) if (ch === '+') plusCount++;
  }
  const re = /(?:%[0-9A-Fa-f]{2})+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) {
    for (const token of splitPercentRun(m[0])) {
      map.set(token, (map.get(token) || 0) + 1);
    }
  }
  const changes: DecodeChange[] = [];
  if (plusCount) changes.push({ token: '+', decoded: ' ', count: plusCount });
  for (const [token, count] of map) {
    let decoded = token;
    try {
      decoded = decodeURIComponent(token);
    } catch {
      decoded = token;
    }
    changes.push({ token, decoded, count });
  }
  return { changes, plusCount };
}

export function decodeUrl(input: string, opts: { plusAsSpace?: boolean } = {}): UrlDecodeResult {
  const bad = findBadPercent(input);
  if (bad) {
    return {
      ok: false,
      code: bad.truncated ? 'truncated' : 'bad-hex',
      message: bad.truncated
        ? `Incomplete escape at position ${bad.position + 1}: "%" must be followed by two hex digits.`
        : `Invalid escape at position ${bad.position + 1}: "%${input.slice(bad.position + 1, bad.position + 3)}" is not valid hex.`,
      position: bad.position,
    };
  }
  const src = opts.plusAsSpace ? input.replace(/\+/g, ' ') : input;
  let value: string;
  try {
    value = decodeURIComponent(src);
  } catch {
    return {
      ok: false,
      code: 'utf8',
      message: 'These percent-encoded bytes are not valid UTF-8 — check for a cut-off or mixed-up sequence.',
    };
  }
  const { changes, plusCount } = collectChanges(input, !!opts.plusAsSpace);
  return { ok: true, value, changes, plusCount };
}

/** Characters that change when encoded (spaces counted once per occurrence, unique in order). */
export function escapedChars(input: string, scope: EncodeScope = 'component'): EscapeItem[] {
  const seen = new Map<string, EscapeItem & { count: number }>();
  for (const ch of Array.from(input)) {
    let enc: string;
    if (scope === 'uri') {
      try {
        enc = encodeURI(ch);
      } catch {
        enc = ch;
      }
    } else {
      try {
        enc = encodeURIComponent(ch);
      } catch {
        enc = ch;
      }
      if (scope === 'form') enc = enc.replace(/%20/g, '+');
    }
    if (enc === ch) continue;
    const code = Array.from(ch).map((c) => 'U+' + (c.codePointAt(0) || 0).toString(16).toUpperCase().padStart(4, '0')).join(' ');
    const prev = seen.get(ch);
    if (prev) prev.count++;
    else seen.set(ch, { char: ch, code, encoded: enc, count: 1 });
  }
  return Array.from(seen.values());
}

/** Human label for a character in the escape breakdown. */
export function charLabel(ch: string): string {
  if (ch === ' ') return 'space';
  if (ch === '\n') return 'newline';
  if (ch === '\t') return 'tab';
  if (ch === '\r') return 'CR';
  return ch;
}

export function visibleDecoded(decoded: string): string {
  if (decoded === ' ') return 'space';
  if (decoded === '\n') return 'newline';
  if (decoded === '\t') return 'tab';
  if (decoded === '\r') return 'CR';
  return decoded;
}
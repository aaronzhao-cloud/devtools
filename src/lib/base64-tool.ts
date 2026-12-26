// Base64 text / file helpers for the Base64 Encode / Decode tool.
// Pure functions; runs in the browser and in Node tests.

export interface EncodeOptions {
  urlSafe?: boolean;
  wrap?: boolean;
  dataUri?: boolean;
  mime?: string;
}

export interface DecodeMeta {
  urlSafe: boolean;
  hadDataUri: boolean;
  mime: string | null;
  removedWhitespace: boolean;
  addedPadding: boolean;
}

export type DecodeFailureCode =
  | 'empty'
  | 'invalid-char'
  | 'padding-position'
  | 'bad-length'
  | 'padding-count'
  | 'decode';

export interface DecodeFailure {
  ok: false;
  code: DecodeFailureCode;
  message: string;
  position?: number;
  clean?: string;
}

export type DecodeResult =
  | { ok: true; bytes: Uint8Array; meta: DecodeMeta }
  | DecodeFailure;

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

export function encodeTextToBase64(text: string, opts: EncodeOptions = {}): string {
  return encodeBytesToBase64(new TextEncoder().encode(text), {
    ...opts,
    mime: opts.mime || 'text/plain;charset=utf-8',
  });
}

export function encodeBytesToBase64(bytes: Uint8Array, opts: EncodeOptions = {}): string {
  if (opts.dataUri) {
    // A data URI must stay on one line and use the standard alphabet.
    return `data:${opts.mime || 'application/octet-stream'};base64,${bytesToBase64(bytes)}`;
  }
  let out = bytesToBase64(bytes);
  if (opts.urlSafe) out = out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  else if (opts.wrap) out = out.replace(/(.{76})/g, '$1\n').replace(/\n$/, '');
  return out;
}

function fail(code: DecodeFailureCode, message: string, position?: number, clean?: string): DecodeFailure {
  return { ok: false, code, message, position, clean };
}

export function decodeBase64Detailed(input: string): DecodeResult {
  let s = input.trim();
  if (!s) return fail('empty', 'Paste some Base64 first.');

  let mime: string | null = null;
  let hadDataUri = false;
  let body = s;

  const dataMatch = s.match(/^data:([^,]*),([\s\S]*)$/i);
  if (dataMatch) {
    const params = dataMatch[1].trim();
    if (/;base64$/i.test(params)) {
      hadDataUri = true;
      mime = params.split(';')[0].trim() || 'application/octet-stream';
      body = dataMatch[2];
    } else {
      return fail('invalid-char', 'That data: URI is not Base64 — expected data:<type>;base64,<data>.');
    }
  }

  // Base64 pasted from a URL may contain percent-escaped +, / and =.
  body = body.replace(/%2B/gi, '+').replace(/%2F/gi, '/').replace(/%3D/gi, '=');

  const hadWhitespace = /\s/.test(body);
  const clean = body.replace(/\s+/g, '');
  if (!clean) return fail('empty', 'Paste some Base64 first.');

  const urlSafe = /[-_]/.test(clean);
  const normalized = clean.replace(/-/g, '+').replace(/_/g, '/');

  const badIdx = normalized.search(/[^A-Za-z0-9+/=]/);
  if (badIdx >= 0) {
    const ch = clean[badIdx];
    return fail(
      'invalid-char',
      `Invalid Base64: unexpected character "${ch}" at position ${badIdx + 1}. Only A–Z, a–z, 0–9, +, / and = are allowed.`,
      badIdx + 1,
      clean,
    );
  }

  const firstPad = normalized.indexOf('=');
  if (firstPad >= 0) {
    const tail = normalized.slice(firstPad);
    if (!/^={1,2}$/.test(tail)) {
      if (/^=+$/.test(tail)) {
        return fail(
          'padding-count',
          `Invalid Base64: too many "=" padding characters at position ${firstPad + 1}. Use at most two, and only at the end.`,
          firstPad + 1,
          clean,
        );
      }
      return fail(
        'padding-position',
        `Invalid Base64: "=" appears before the end at position ${firstPad + 1}. Padding is only allowed at the end.`,
        firstPad + 1,
        clean,
      );
    }
    const coreLen = firstPad;
    if (coreLen % 4 === 1) {
      return fail(
        'bad-length',
        `Invalid Base64: the last group is incomplete at position ${Math.max(1, coreLen)}. A Base64 string cannot have exactly one character left over.`,
        Math.max(1, coreLen),
        clean,
      );
    }
    const need = (4 - (coreLen % 4)) % 4;
    if (tail.length !== need) {
      return fail(
        'padding-count',
        `Invalid Base64: expected ${need} "=" at the end but found ${tail.length} (position ${firstPad + 1}).`,
        firstPad + 1,
        clean,
      );
    }
  }

  if (normalized.length % 4 === 1) {
    return fail(
      'bad-length',
      `Invalid Base64: the last group is incomplete at position ${clean.length}. A Base64 string cannot have exactly one character left over.`,
      clean.length,
      clean,
    );
  }

  const addedPadding = normalized.length % 4 !== 0;
  let padded = normalized;
  while (padded.length % 4) padded += '=';

  let bin: string;
  try {
    bin = atob(padded);
  } catch {
    return fail('decode', 'Invalid Base64: this string could not be decoded. Check that it was copied completely.', undefined, clean);
  }
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

  return {
    ok: true,
    bytes,
    meta: { urlSafe, hadDataUri, mime, removedWhitespace: hadWhitespace, addedPadding },
  };
}

export interface DetectedFile {
  kind: 'text' | 'image' | 'pdf' | 'archive' | 'audio' | 'video' | 'binary';
  mime: string;
  ext: string;
  label: string;
  isImage: boolean;
}

const startsWith = (bytes: Uint8Array, sig: number[], offset = 0) =>
  bytes.length >= offset + sig.length && sig.every((b, i) => bytes[offset + i] === b);

const ascii = (bytes: Uint8Array, offset: number, len: number) =>
  String.fromCharCode(...bytes.subarray(offset, offset + len));

export function detectBytes(bytes: Uint8Array, mimeHint?: string | null): DetectedFile & { text: string | null } {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return { kind: 'image', mime: 'image/png', ext: 'png', label: 'PNG image', isImage: true, text: null };
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { kind: 'image', mime: 'image/jpeg', ext: 'jpg', label: 'JPEG image', isImage: true, text: null };
  if (ascii(bytes, 0, 4) === 'GIF8') return { kind: 'image', mime: 'image/gif', ext: 'gif', label: 'GIF image', isImage: true, text: null };
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return { kind: 'image', mime: 'image/webp', ext: 'webp', label: 'WebP image', isImage: true, text: null };
  if (startsWith(bytes, [0x42, 0x4d])) return { kind: 'image', mime: 'image/bmp', ext: 'bmp', label: 'BMP image', isImage: true, text: null };
  if (startsWith(bytes, [0x00, 0x00, 0x01, 0x00])) return { kind: 'image', mime: 'image/x-icon', ext: 'ico', label: 'ICO icon', isImage: true, text: null };
  if (ascii(bytes, 0, 4) === '%PDF') return { kind: 'pdf', mime: 'application/pdf', ext: 'pdf', label: 'PDF document', isImage: false, text: null };
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) || startsWith(bytes, [0x50, 0x4b, 0x05, 0x06])) return { kind: 'archive', mime: 'application/zip', ext: 'zip', label: 'ZIP archive', isImage: false, text: null };
  if (startsWith(bytes, [0x1f, 0x8b])) return { kind: 'archive', mime: 'application/gzip', ext: 'gz', label: 'GZIP archive', isImage: false, text: null };
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WAVE') return { kind: 'audio', mime: 'audio/wav', ext: 'wav', label: 'WAV audio', isImage: false, text: null };
  if (ascii(bytes, 0, 3) === 'ID3') return { kind: 'audio', mime: 'audio/mpeg', ext: 'mp3', label: 'MP3 audio', isImage: false, text: null };
  if (ascii(bytes, 4, 4) === 'ftyp') return { kind: 'video', mime: 'video/mp4', ext: 'mp4', label: 'MP4 video', isImage: false, text: null };

  // Text heuristic: valid UTF-8 with no binary control characters.
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const ctrl = (text.match(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g) || []).length;
    if (ctrl === 0 || bytes.length === 0) {
      return { kind: 'text', mime: 'text/plain;charset=utf-8', ext: 'txt', label: 'Plain text', isImage: false, text };
    }
  } catch {
    // Not valid UTF-8 → binary below.
  }

  const hint = (mimeHint || '').split(';')[0].trim().toLowerCase();
  const hintKnown = hint && hint !== 'application/octet-stream' && hint !== 'text/plain';
  const mime = hintKnown ? hint : 'application/octet-stream';
  const extMap: Record<string, string> = {
    'image/svg+xml': 'svg', 'image/tiff': 'tiff', 'image/avif': 'avif', 'image/heic': 'heic',
    'application/x-rar-compressed': 'rar', 'application/x-7z-compressed': '7z',
    'application/msword': 'doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
    'application/vnd.ms-excel': 'xls', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'application/octet-stream': 'bin',
  };
  const ext = extMap[mime] || (hintKnown ? hint.split('/')[1]?.replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin' : 'bin');
  const label = hintKnown
    ? `${mime.split('/')[0].charAt(0).toUpperCase()}${mime.split('/')[0].slice(1)} file (${mime.split('/')[1] || mime})`
    : 'Binary file';
  return { kind: 'binary', mime, ext, label, isImage: mime.startsWith('image/'), text: null };
}

export function hexPreview(bytes: Uint8Array, max = 40): string {
  const part = Array.from(bytes.subarray(0, max))
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join(' ');
  return bytes.length > max ? `${part} …` : part;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

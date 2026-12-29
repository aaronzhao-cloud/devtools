// Small pure helpers for the text / encoding tools. No DOM except xmlToJson (uses DOMParser in the browser).

const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => HTML_ENTITIES[c]);
}

const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
};

export function unescapeHtml(s: string): string {
  return s.replace(/&(#[xX]?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, body: string) => {
    if (body[0] === '#') {
      const hex = body[1] === 'x' || body[1] === 'X';
      const code = parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return NAMED[body] ?? m;
  });
}

/* ---------------- Base64 (UTF-8 safe) ---------------- */

export function encodeBase64(input: string, urlSafe = false): string {
  const bytes = new TextEncoder().encode(input);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  let out = btoa(bin);
  if (urlSafe) out = out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return out;
}

export function decodeBase64(input: string): { ok: true; value: string } | { ok: false; message: string } {
  try {
    let clean = input.trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    while (clean.length % 4) clean += '=';
    const bin = atob(clean);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return { ok: true, value: new TextDecoder('utf-8', { fatal: false }).decode(bytes) };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Invalid Base64 input' };
  }
}

/* ---------------- XML ↔ JSON ---------------- */

export type XmlResult = { ok: true; value: unknown } | { ok: false; message: string };

export function xmlToJson(xml: string): XmlResult {
  const raw = xml.trim();
  if (!raw) return { ok: false, message: 'Paste some XML first.' };
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(raw, 'application/xml');
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Could not parse XML' };
  }
  const err = doc.querySelector('parsererror');
  if (err) {
    return { ok: false, message: 'Invalid XML: ' + (err.textContent || 'parse error').trim().slice(0, 200) };
  }
  const root = doc.documentElement;
  if (!root) return { ok: false, message: 'No root element found.' };
  return { ok: true, value: { [root.nodeName]: elementToJson(root) } };
}

function elementToJson(el: Element): unknown {
  const obj: Record<string, unknown> = {};
  for (const attr of Array.from(el.attributes)) obj['@' + attr.name] = attr.value;

  const children = Array.from(el.children);
  const text = Array.from(el.childNodes)
    .filter((n) => n.nodeType === 3 || n.nodeType === 4)
    .map((n) => n.nodeValue || '')
    .join('')
    .trim();

  if (!children.length && !Object.keys(obj).length) return text;
  if (text && children.length) obj['#text'] = text;

  for (const child of children) {
    const key = child.nodeName;
    const val = elementToJson(child);
    const prev = obj[key];
    if (prev === undefined) obj[key] = val;
    else if (Array.isArray(prev)) prev.push(val);
    else obj[key] = [prev, val];
  }
  return obj;
}

const xmlEscape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const safeTag = (key: string) => {
  let k = key.replace(/[^A-Za-z0-9_.-]/g, '_');
  if (!k || /^[^A-Za-z_]/.test(k)) k = '_' + k;
  return k;
};

export function jsonToXml(value: unknown, rootName = 'root'): string {
  const root = safeTag(rootName || 'root');
  const lines: string[] = [];
  const emit = (tag: string, val: unknown, depth: number): void => {
    const pad = '  '.repeat(depth);
    if (val === null || val === undefined) {
      lines.push(`${pad}<${tag}/>`);
      return;
    }
    if (Array.isArray(val)) {
      if (!val.length) {
        lines.push(`${pad}<${tag}/>`);
        return;
      }
      for (const item of val) emit(tag, item, depth);
      return;
    }
    if (typeof val === 'object') {
      const entries = Object.entries(val as Record<string, unknown>);
      if (!entries.length) {
        lines.push(`${pad}<${tag}/>`);
        return;
      }
      lines.push(`${pad}<${tag}>`);
      for (const [k, v] of entries) emit(safeTag(k), v, depth + 1);
      lines.push(`${pad}</${tag}>`);
      return;
    }
    const text = typeof val === 'string' ? val : String(val);
    lines.push(`${pad}<${tag}>${xmlEscape(text)}</${tag}>`);
  };
  emit(root, value, 0);
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + lines.join('\n') + '\n';
}

/* ---------------- Timestamp helpers ---------------- */

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatLocalDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(
    d.getMinutes()
  )}:${pad2(d.getSeconds())}`;
}
/* ======================= Hex ⇄ Text ======================= */

export function textToHex(text: string, opts: { upper?: boolean; separator?: string } = {}): string {
  const bytes = new TextEncoder().encode(text);
  const sep = opts.separator ?? ' ';
  const parts = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
  return (opts.upper ? parts.map((p) => p.toUpperCase()) : parts).join(sep);
}

export function hexToText(
  input: string,
  opts: { latin1?: boolean } = {},
): { ok: true; value: string } | { ok: false; message: string } {
  const cleaned = input.replace(/0x/gi, ' ').replace(/\\x/gi, ' ').replace(/[\s,;:|-]+/g, '');
  if (!cleaned) return { ok: false, message: 'Paste some hex first — for example 48 65 6c 6c 6f.' };
  const bad = /[^0-9a-fA-F]/.exec(cleaned);
  if (bad) return { ok: false, message: `Not valid hex: unexpected character "${bad[0]}". Use digits 0-9 and letters A-F.` };
  if (cleaned.length % 2) return { ok: false, message: 'Hex needs an even number of digits — each byte is two hex digits.' };
  const bytes = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
  if (opts.latin1) return { ok: true, value: Array.from(bytes, (b) => String.fromCharCode(b)).join('') };
  try {
    return { ok: true, value: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
  } catch {
    return { ok: false, message: 'Those bytes are not valid UTF-8 — tick "Latin-1" to decode them as single bytes.' };
  }
}

/* ======================= Unicode escapes ======================= */

export type UnicodeFormat = 'js' | 'es6' | 'html' | 'uplus';

const hex4 = (cp: number) => cp.toString(16).toUpperCase().padStart(4, '0');

export function escapeUnicode(text: string, opts: { format?: UnicodeFormat; asciiOnly?: boolean } = {}): string {
  const format = opts.format ?? 'js';
  const asciiOnly = opts.asciiOnly ?? true;
  const cps = Array.from(text);
  if (format === 'uplus') {
    return cps
      .filter((ch) => (asciiOnly ? ch.codePointAt(0)! > 0x7f : true))
      .map((ch) => 'U+' + ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0'))
      .join(' ');
  }
  let out = '';
  for (const ch of cps) {
    const cp = ch.codePointAt(0)!;
    if (asciiOnly && cp <= 0x7f) {
      out += ch;
      continue;
    }
    if (format === 'html') out += '&#x' + cp.toString(16).toUpperCase() + ';';
    else if (format === 'es6') out += cp > 0xffff ? '\\u{' + cp.toString(16).toUpperCase() + '}' : '\\u' + hex4(cp);
    else if (cp > 0xffff) {
      // JS strings are UTF-16: encode as a surrogate pair
      const v = cp - 0x10000;
      out += '\\u' + hex4(0xd800 + (v >> 10)) + '\\u' + hex4(0xdc00 + (v & 0x3ff));
    } else out += '\\u' + hex4(cp);
  }
  return out;
}

export function unescapeUnicode(input: string): { ok: true; value: string } | { ok: false; message: string } {
  let bad = '';
  let out = '';
  let i = 0;
  const n = input.length;
  const fromCp = (cp: number, token: string): string | null => {
    if (!Number.isFinite(cp) || cp < 0 || cp > 0x10ffff) {
      bad = token;
      return null;
    }
    return String.fromCodePoint(cp);
  };
  // A pure "U+XXXX U+YYYY" list (e.g. pasted from a charmap): whitespace separates code points.
  if (/^\s*U\+[0-9A-Fa-f]{1,6}(?:[\s,;]+U\+[0-9A-Fa-f]{1,6})*\s*$/.test(input)) {
    const parts = input.trim().split(/[\s,;]+/);
    for (const part of parts) {
      const ch = fromCp(parseInt(part.slice(2), 16), part);
      if (ch === null) return { ok: false, message: `Invalid code point ${part} — must be between U+0000 and U+10FFFF.` };
      out += ch;
    }
    return { ok: true, value: out };
  }
  while (i < n) {
    const rest = input.slice(i);
    let m: RegExpExecArray | null;
    if ((m = /^\\u{([0-9a-fA-F]{1,6})\}/.exec(rest))) {
      const ch = fromCp(parseInt(m[1], 16), m[0]);
      if (ch === null) break;
      out += ch; i += m[0].length; continue;
    }
    if ((m = /^\\u([0-9a-fA-F]{4})/.exec(rest))) {
      out += String.fromCharCode(parseInt(m[1], 16)); i += 6; continue;
    }
    if ((m = /^\\x([0-9a-fA-F]{2})/.exec(rest))) {
      out += String.fromCharCode(parseInt(m[1], 16)); i += 4; continue;
    }
    if ((m = /^U\+([0-9a-fA-F]{4,6})\b/.exec(rest))) {
      const ch = fromCp(parseInt(m[1], 16), m[0]);
      if (ch === null) break;
      out += ch; i += m[0].length; continue;
    }
    if ((m = /^&#x([0-9a-fA-F]+);/.exec(rest))) {
      const ch = fromCp(parseInt(m[1], 16), m[0]);
      if (ch === null) break;
      out += ch; i += m[0].length; continue;
    }
    if ((m = /^&#(\d+);/.exec(rest))) {
      const ch = fromCp(parseInt(m[1], 10), m[0]);
      if (ch === null) break;
      out += ch; i += m[0].length; continue;
    }
    // Lone backslash pairs like \\ stay as-is.
    out += input[i];
    i++;
  }
  if (bad) return { ok: false, message: `Invalid code point ${bad} — must be between U+0000 and U+10FFFF.` };
  return { ok: true, value: out };
}

/* ---------------- HTML entities (extended) ---------------- */

export type HtmlEscapeMode = 'minimal' | 'named' | 'numeric';

export function escapeHtmlEntities(s: string, mode: HtmlEscapeMode = 'named'): string {
  if (mode === 'numeric') {
    return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  }
  if (mode === 'minimal') {
    return s.replace(/[&<>]/g, (c) => HTML_ENTITIES[c]);
  }
  return escapeHtml(s);
}

export function htmlEntityStats(s: string): { entities: number; numeric: number; named: number; remaining: number } {
  let entities = 0, numeric = 0, named = 0;
  const re = /&(#[xX]?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    entities++;
    if (m[1][0] === '#') numeric++;
    else named++;
  }
  return { entities, numeric, named, remaining: s.length - entities };
}

export function listHtmlEntities(s: string): Array<{ raw: string; decoded: string; code: string }> {
  const out: Array<{ raw: string; decoded: string; code: string }> = [];
  const re = /&(#[xX]?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) && out.length < 200) {
    const raw = m[0];
    const body = m[1];
    let cp = NaN;
    if (body[0] === '#') {
      const hex = body[1] === 'x' || body[1] === 'X';
      cp = parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
    } else if (NAMED[body] !== undefined) {
      cp = NAMED[body].codePointAt(0)!;
    }
    const decoded = unescapeHtml(raw);
    if (decoded !== raw || NAMED[body] !== undefined) {
      out.push({ raw, decoded, code: Number.isFinite(cp) ? 'U+' + cp.toString(16).toUpperCase().padStart(4, '0') : '—' });
    }
  }
  return out;
}

export function hexByteRows(input: string, opts: { latin1?: boolean } = {}): { ok: true; rows: Array<{ offset: string; hex: string; ascii: string }> } | { ok: false; message: string } {
  const cleaned = input.replace(/0x/gi, ' ').replace(/\\x/gi, ' ').replace(/[\s,;:|-]+/g, '');
  if (!cleaned) return { ok: false, message: 'Paste some hex first — for example 48 65 6c 6c 6f.' };
  const bad = /[^0-9a-fA-F]/.exec(cleaned);
  if (bad) return { ok: false, message: 'Not valid hex: unexpected character "' + bad[0] + '". Use digits 0-9 and letters A-F.' };
  if (cleaned.length % 2) return { ok: false, message: 'Hex needs an even number of digits — each byte is two hex digits.' };
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i += 2) bytes.push(parseInt(cleaned.slice(i, i + 2), 16));
  const rows: Array<{ offset: string; hex: string; ascii: string }> = [];
  for (let i = 0; i < bytes.length && rows.length < 512; i += 8) {
    const chunk = bytes.slice(i, i + 8);
    rows.push({
      offset: i.toString(16).toUpperCase().padStart(4, '0'),
      hex: chunk.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' '),
      ascii: chunk.map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.')).join(''),
    });
  }
  return { ok: true, rows };
}

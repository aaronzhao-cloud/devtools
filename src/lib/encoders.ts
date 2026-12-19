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
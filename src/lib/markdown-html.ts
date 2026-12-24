// Markdown → sanitized HTML with a strict allowlist sanitizer (XSS-safe preview + copyable source).
// Uses marked for GFM parsing (tables, task lists, fenced code) and then rebuilds the HTML from scratch,
// keeping only allowed tags/attributes so raw HTML, scripts, event handlers and javascript: URLs never survive.
import { marked } from 'marked';

export type MarkdownToHtmlResult = {
  ok: boolean;
  error?: string;
  html: string;
  words: number;
  headings: number;
  links: number;
  images: number;
  tables: number;
  codeBlocks: number;
  tasks: number;
  removed: { tags: number; attributes: number; unsafeUrls: number };
};

const ALLOWED_TAGS = new Set([
  'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'ul', 'ol', 'li',
  'pre', 'code', 'em', 'strong', 'del', 'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'input', 'sup', 'sub', 'kbd', 'mark', 'details', 'summary', 's',
]);
const VOID_TAGS = new Set(['br', 'hr', 'img', 'input']);
const DROP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template', 'noscript', 'textarea', 'select', 'title', 'link', 'meta', 'base', 'form', 'frame', 'frameset', 'applet']);
const TAG_ALIASES: Record<string, string> = { b: 'strong', i: 'em', strike: 'del' };
const DROP_VOID = new Set(['link', 'meta', 'base', 'embed', 'frame']);

function escapeAttr(v: string): string {
  return v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function decodeBasic(v: string): string {
  return v.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
function isSafeUrl(url: string, forImage = false): boolean {
  const compact = decodeBasic(url).replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase();
  if (!compact) return false;
  if (compact.startsWith('javascript:') || compact.startsWith('vbscript:')) return false;
  if (compact.startsWith('data:')) return forImage && /^data:image\/(png|jpe?g|gif|webp);/.test(compact);
  const scheme = /^([a-z][a-z0-9+.-]*):/.exec(compact);
  if (scheme && !['http', 'https', 'mailto', 'tel'].includes(scheme[1])) return false;
  return true;
}

type RawAttr = { name: string; value: string | null; raw: string };
function parseRawAttrs(src: string): RawAttr[] {
  const out: RawAttr[] = [];
  let i = 0;
  while (i < src.length) {
    while (i < src.length && /[\s/]/.test(src[i])) i++;
    if (i >= src.length) break;
    const m = /^[^\s=/>"']+/.exec(src.slice(i));
    if (!m) { i++; continue; }
    const name = m[0].toLowerCase();
    i += m[0].length;
    while (i < src.length && /\s/.test(src[i])) i++;
    let value: string | null = null;
    if (src[i] === '=') {
      i++;
      while (i < src.length && /\s/.test(src[i])) i++;
      if (src[i] === '"' || src[i] === "'") {
        const q = src[i]; i++;
        const end = src.indexOf(q, i);
        value = end < 0 ? src.slice(i) : src.slice(i, end);
        i = end < 0 ? src.length : end + 1;
      } else {
        const vm = /^[^\s>]*/.exec(src.slice(i));
        value = vm ? vm[0] : '';
        i += value.length;
      }
    }
    out.push({ name, value, raw: m[0] });
  }
  return out;
}

/** Sanitize arbitrary HTML down to a small, safe allowlist. Supports auto-closing and drops dangerous content. */
export function sanitizeMarkdownHtml(input: string): { html: string; removed: { tags: number; attributes: number; unsafeUrls: number } } {
  const html = String(input ?? '');
  const removed = { tags: 0, attributes: 0, unsafeUrls: 0 };
  const out: string[] = [];
  const stack: string[] = [];
  let i = 0;
  const len = html.length;

  const skipUntilClose = (tag: string, from: number): number => {
    const lower = html.toLowerCase();
    let depth = 1, pos = from;
    while (pos < len) {
      const next = lower.indexOf('<' + tag, pos);
      const close = lower.indexOf('</' + tag, pos);
      if (close < 0) return len;
      if (next >= 0 && next < close) {
        const after = lower[next + 1 + tag.length];
        if (after === '>' || after === '/' || /\s/.test(after || '')) { depth++; pos = next + 1 + tag.length; continue; }
      }
      depth--;
      const gt = html.indexOf('>', close);
      pos = gt < 0 ? len : gt + 1;
      if (depth === 0) return pos;
    }
    return len;
  };

  while (i < len) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { out.push(html.slice(i)); break; }
    if (lt > i) out.push(html.slice(i, lt));
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      removed.tags++;
      i = end < 0 ? len : end + 3;
      continue;
    }
    if (/^<[!?]/.test(html.slice(lt, lt + 2))) {
      const end = html.indexOf('>', lt + 2);
      i = end < 0 ? len : end + 1;
      continue;
    }
    // Find tag end, respecting quoted values
    let j = lt + 1, quote: string | null = null;
    while (j < len) {
      const ch = html[j];
      if (quote) { if (ch === quote) quote = null; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '>') break;
      j++;
    }
    if (j >= len) { out.push('&lt;'); i = lt + 1; continue; }
    let inner = html.slice(lt + 1, j);
    i = j + 1;
    const closing = inner.startsWith('/');
    if (closing) inner = inner.slice(1);
    const nameMatch = /^[a-zA-Z][a-zA-Z0-9-]*/.exec(inner.trimStart());
    if (!nameMatch) { out.push('&lt;'); i = lt + 1; continue; }
    let rawName = nameMatch[0].toLowerCase();
    const rest = inner.trimStart().slice(nameMatch[0].length);
    const selfClosing = /\/\s*$/.test(rest);
    const tag = TAG_ALIASES[rawName] ?? rawName;
    const attrSrc = rest.replace(/\/\s*$/, '');

    if (DROP_WITH_CONTENT.has(rawName) || DROP_WITH_CONTENT.has(tag)) {
      removed.tags++;
      if (!closing && !selfClosing && !DROP_VOID.has(rawName)) i = skipUntilClose(rawName, i);
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) {
      removed.tags++; // unwrap unknown tag, keep its children
      continue;
    }
    if (closing) {
      if (VOID_TAGS.has(tag)) continue;
      const idx = stack.lastIndexOf(tag);
      if (idx < 0) continue;
      while (stack.length > idx) out.push(`</${stack.pop()}>`);
      continue;
    }
    // Opening allowed tag: filter attributes
    const attrs = parseRawAttrs(attrSrc);
    const kept: string[] = [];
    for (const a of attrs) {
      const v = a.value ?? '';
      if (/^on/i.test(a.name)) { removed.attributes++; continue; }
      if (a.name === 'href' && tag === 'a') {
        if (isSafeUrl(v)) kept.push(`href="${escapeAttr(v)}"`); else { removed.unsafeUrls++; kept.push('href="#"'); }
      } else if (a.name === 'src' && tag === 'img') {
        if (isSafeUrl(v, true)) kept.push(`src="${escapeAttr(v)}"`); else removed.unsafeUrls++;
      } else if (a.name === 'alt' && tag === 'img') {
        kept.push(`alt="${escapeAttr(v)}"`);
      } else if (a.name === 'title' && (tag === 'a' || tag === 'img')) {
        kept.push(`title="${escapeAttr(v)}"`);
      } else if (a.name === 'align' && (tag === 'th' || tag === 'td')) {
        if (/^(left|center|right)$/i.test(v)) kept.push(`align="${v.toLowerCase()}"`);
        else removed.attributes++;
      } else if (a.name === 'start' && tag === 'ol') {
        if (/^-?\d+$/.test(v)) kept.push(`start="${v}"`);
      } else if (a.name === 'class' && tag === 'code') {
        if (/^language-[A-Za-z0-9_+#.-]+$/.test(v)) kept.push(`class="${v}"`);
      } else if (a.name === 'type' && tag === 'input') {
        // handled below
      } else if (a.name === 'checked' && tag === 'input') {
        // handled below
      } else if (a.name === 'disabled' && tag === 'input') {
        // handled below
      } else {
        removed.attributes++;
      }
    }
    if (tag === 'input') {
      const typeAttr = attrs.find((x) => x.name === 'type');
      if (!typeAttr || (typeAttr.value ?? '').toLowerCase() !== 'checkbox') { removed.attributes++; continue; }
      const checked = attrs.some((x) => x.name === 'checked');
      kept.length = 0;
      kept.push('type="checkbox"', 'disabled');
      if (checked) kept.push('checked');
    }
    if (tag === 'img' && !kept.some((x) => x.startsWith('src='))) continue;
    if (tag === 'a' && !kept.some((x) => x.startsWith('href='))) kept.push('href="#"');
    out.push(`<${tag}${kept.length ? ' ' + kept.join(' ') : ''}>`);
    if (!VOID_TAGS.has(tag)) stack.push(tag);
  }
  while (stack.length) out.push(`</${stack.pop()}>`);
  return { html: out.join(''), removed };
}

function plainTextFromHtml(html: string): string {
  return decodeBasic(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

/** Convert Markdown (GFM: tables, task lists, fenced code) into sanitized HTML. */
export function convertMarkdownToHtml(md: string): MarkdownToHtmlResult {
  const src = String(md ?? '');
  const empty = (error: string): MarkdownToHtmlResult => ({ ok: false, error, html: '', words: 0, headings: 0, links: 0, images: 0, tables: 0, codeBlocks: 0, tasks: 0, removed: { tags: 0, attributes: 0, unsafeUrls: 0 } });
  if (!src.trim()) return empty('Paste some Markdown first.');
  if (src.length > 2_000_000) return empty('This Markdown is larger than 2 MB — split it into smaller chunks.');
  let raw: string;
  try {
    raw = marked.parse(src, { async: false, gfm: true, breaks: false }) as string;
  } catch (e: any) {
    return empty('Could not parse this Markdown: ' + (e?.message || 'unknown error'));
  }
  const { html, removed } = sanitizeMarkdownHtml(raw);
  const plain = plainTextFromHtml(html);
  if (!plain && !/<(hr|img|input)\b/.test(html)) {
    return empty('Nothing left after sanitizing — the input contained only unsafe HTML.');
  }
  const count = (re: RegExp) => (html.match(re) || []).length;
  return {
    ok: true,
    html,
    words: plain ? plain.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0,
    headings: count(/<h[1-6]\b/g),
    links: count(/<a\b/g),
    images: count(/<img\b/g),
    tables: count(/<table\b/g),
    codeBlocks: count(/<pre\b/g),
    tasks: count(/<input type="checkbox"/g),
    removed,
  };
}

/** Wrap rendered HTML in a self-contained document for a sandboxed preview iframe. */
export function buildPreviewDocument(html: string, opts: { dark?: boolean } = {}): string {
  const dark = opts.dark !== false;
  const bg = dark ? '#0d1117' : '#ffffff';
  const fg = dark ? '#e6edf3' : '#1f2328';
  const muted = dark ? '#8b949e' : '#59636e';
  const border = dark ? '#30363d' : '#d1d9e0';
  const codeBg = dark ? '#161b22' : '#f6f8fa';
  const link = dark ? '#6cb6ff' : '#0969da';
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_blank"><style>
*{box-sizing:border-box}html,body{margin:0;background:${bg};color:${fg}}
body{padding:20px;font:15px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;word-wrap:break-word}
h1,h2,h3,h4,h5,h6{margin:1.2em 0 .5em;line-height:1.25;font-weight:650}h1{font-size:1.8em;border-bottom:1px solid ${border};padding-bottom:.3em}h2{font-size:1.4em;border-bottom:1px solid ${border};padding-bottom:.25em}h3{font-size:1.15em}
p,ul,ol,blockquote,pre,table{margin:0 0 1em}ul,ol{padding-left:1.6em}li+li{margin-top:.25em}
a{color:${link}}img{max-width:100%;height:auto;border-radius:6px}
code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.9em;background:${codeBg};padding:.15em .35em;border-radius:4px}
pre{background:${codeBg};border:1px solid ${border};border-radius:8px;padding:12px 14px;overflow:auto}pre code{background:none;padding:0;font-size:.88em}
blockquote{border-left:3px solid ${border};padding:.1em 0 .1em 1em;color:${muted};margin-left:0}
hr{border:none;border-top:1px solid ${border};margin:1.5em 0}
table{border-collapse:collapse;display:block;overflow:auto;max-width:100%}th,td{border:1px solid ${border};padding:6px 12px;text-align:left}thead th{background:${codeBg}}
input[type=checkbox]{margin:0 .4em 0 0;vertical-align:middle}del{color:${muted}}
kbd{border:1px solid ${border};border-bottom-width:2px;border-radius:4px;padding:1px 5px;font-size:.85em}
</style></head><body>${html}</body></html>`;
}

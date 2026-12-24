// HTML / CSS / JS minifier + formatter (pure functions, no DOM).
// HTML scanning understands comments, doctype, raw <script>/<style>/<pre>/<textarea>, inline
// <script type="application/ld+json"> and attribute quoting. JS minification is token-based
// (strings, template literals, regex literals and comments are respected; ASI-sensitive newlines kept).

import { minifyCss } from './markup.ts';

/* ======================= JS tokenizer ======================= */

export type JsToken = { t: 'word' | 'num' | 'str' | 'tpl' | 'regex' | 'punct' | 'comment' | 'nl'; v: string };

const REGEX_PREV_KEYWORDS = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);
const MULTI_OPS = ['>>>=', '===', '!==', '**=', '<<=', '>>=', '&&=', '||=', '??=', '...', '=>', '==', '!=', '<=', '>=', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '&&', '||', '??', '?.', '**', '<<', '>>'];

function readQuoted(s: string, start: number): { end: number; closed: boolean } {
  const q = s[start];
  let i = start + 1;
  while (i < s.length) {
    const c = s[i];
    if (c === '\\') { i += 2; continue; }
    if (c === q) return { end: i + 1, closed: true };
    i++;
  }
  return { end: s.length, closed: false };
}
function readTemplate(s: string, start: number): { end: number; closed: boolean } {
  let i = start + 1;
  while (i < s.length) {
    const c = s[i];
    if (c === '\\') { i += 2; continue; }
    if (c === '`') return { end: i + 1, closed: true };
    if (c === '$' && s[i + 1] === '{') { i = readBraced(s, i + 2); continue; }
    i++;
  }
  return { end: s.length, closed: false };
}
function readBraced(s: string, i: number): number {
  let depth = 1;
  while (i < s.length && depth > 0) {
    const c = s[i];
    if (c === '\\') { i += 2; continue; }
    if (c === '"' || c === "'") { i = readQuoted(s, i).end; continue; }
    if (c === '`') { i = readTemplate(s, i).end; continue; }
    if (c === '/' && s[i + 1] === '/') { const n = s.indexOf('\n', i); i = n < 0 ? s.length : n; continue; }
    if (c === '/' && s[i + 1] === '*') { const n = s.indexOf('*/', i + 2); i = n < 0 ? s.length : n + 2; continue; }
    if (c === '{') depth++;
    else if (c === '}') depth--;
    i++;
  }
  return i;
}

/** Tokenize JavaScript. Returns tokens including newline markers so minifiers can preserve ASI. */
export function tokenizeJs(input: string): { ok: true; tokens: JsToken[] } | { ok: false; error: string } {
  const s = String(input ?? '').replace(/\r\n?/g, '\n');
  const tokens: JsToken[] = [];
  let i = 0;
  const len = s.length;
  const isWordStart = (c: string) => /[A-Za-z_$\u00A0-\uFFFF]/.test(c);
  const isWordPart = (c: string) => /[A-Za-z0-9_$\u00A0-\uFFFF]/.test(c);
  const push = (t: JsToken['t'], v: string) => { tokens.push({ t, v }); };
  const lastSig = (): JsToken | undefined => {
    for (let k = tokens.length - 1; k >= 0; k--) if (tokens[k].t !== 'nl' && tokens[k].t !== 'comment') return tokens[k];
    return undefined;
  };
  let controlParenDepth: number[] = [];
  let closedControlParen = false;

  while (i < len) {
    const c = s[i];
    if (c === '\n') {
      let j = i + 1;
      while (j < len && /\s/.test(s[j])) j++;
      if (tokens.length && tokens[tokens.length - 1].t !== 'nl') push('nl', '\n');
      i = j;
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\f' || c === '\v' || c === '\u00A0' || c === '\uFEFF') { i++; continue; }
    if (c === '/' && s[i + 1] === '/') {
      let j = s.indexOf('\n', i);
      if (j < 0) j = len;
      push('comment', s.slice(i, j));
      i = j;
      continue;
    }
    if (c === '/' && s[i + 1] === '*') {
      const end = s.indexOf('*/', i + 2);
      if (end < 0) return { ok: false, error: 'Unclosed /* comment in the JavaScript — add the closing */.' };
      push('comment', s.slice(i, end + 2));
      i = end + 2;
      continue;
    }
    if (c === '"' || c === "'") {
      const r = readQuoted(s, i);
      if (!r.closed) return { ok: false, error: `Unterminated string literal starting with ${c} — add the closing quote.` };
      push('str', s.slice(i, r.end)); i = r.end; continue;
    }
    if (c === '`') {
      const r = readTemplate(s, i);
      if (!r.closed) return { ok: false, error: 'Unterminated template literal — add the closing backtick.' };
      push('tpl', s.slice(i, r.end)); i = r.end; continue;
    }
    if (c === '/' && s[i + 1] !== '/' && s[i + 1] !== '*') {
      const prev = lastSig();
      let regexAllowed = false;
      if (!prev) regexAllowed = true;
      else if (prev.t === 'word') regexAllowed = REGEX_PREV_KEYWORDS.has(prev.v);
      else if (prev.t === 'punct') regexAllowed = ![')', ']', '}', '++', '--'].includes(prev.v);
      if (closedControlParen) { regexAllowed = true; closedControlParen = false; }
      if (regexAllowed) {
        let j = i + 1, inClass = false, ok = false;
        while (j < len) {
          const ch = s[j];
          if (ch === '\\') { j += 2; continue; }
          if (ch === '\n') break;
          if (ch === '[') inClass = true;
          else if (ch === ']') inClass = false;
          else if (ch === '/' && !inClass) { j++; ok = true; break; }
          j++;
        }
        if (ok) {
          while (j < len && /[a-zA-Z]/.test(s[j])) j++;
          push('regex', s.slice(i, j));
          i = j;
          continue;
        }
      }
      // division operator
      push('punct', '/'); i++; continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(s[i + 1] ?? ''))) {
      const m = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?[\d_]+)?)n?/.exec(s.slice(i));
      if (m) { push('num', m[0]); i += m[0].length; continue; }
    }
    if (isWordStart(c)) {
      let j = i + 1;
      while (j < len && isWordPart(s[j])) j++;
      push('word', s.slice(i, j));
      i = j;
      continue;
    }
    // operators / punctuation
    if (c === '?' && s[i + 1] === '.' && !/[0-9]/.test(s[i + 2] ?? '')) { push('punct', '?.'); i += 2; continue; }
    let op = '';
    for (const cand of MULTI_OPS) { if (s.startsWith(cand, i)) { op = cand; break; } }
    if (!op) op = c;
    if (op === '(') {
      const prev = lastSig();
      const isControl = prev && prev.t === 'word' && ['if', 'while', 'for', 'with'].includes(prev.v);
      controlParenDepth.push(isControl ? 1 : 0);
      closedControlParen = false;
    } else if (op === ')') {
      const wasControl = controlParenDepth.pop();
      closedControlParen = Boolean(wasControl);
    } else {
      closedControlParen = false;
    }
    push('punct', op);
    i += op.length;
  }
  return { ok: true, tokens };
}

function isLicenseComment(v: string): boolean {
  return v.startsWith('/*!') || v.startsWith('//!') || /@license|@preserve/i.test(v.slice(0, 200));
}

function punctMerge(a: string, b: string): boolean {
  const x = a[a.length - 1], y = b[0];
  if (x === '+' && y === '+') return true;
  if (x === '-' && y === '-') return true;
  if (x === '/' && (y === '/' || y === '*')) return true;
  if (x === '<' && y === '!') return true;
  return false;
}

/** Minify JavaScript. Keeps ASI-significant newlines and string/template/regex contents intact. */
export function minifyJs(input: string, opts: { removeComments?: boolean; keepLicense?: boolean } = {}): { ok: true; value: string; before: number; after: number } | { ok: false; error: string } {
  const src = String(input ?? '');
  if (!src.trim()) return { ok: false, error: 'Paste some JavaScript to minify.' };
  const res = tokenizeJs(src);
  if (!res.ok) return res;
  const removeComments = opts.removeComments !== false;
  const keepLicense = opts.keepLicense !== false;
  let out = '';
  let prev: JsToken | null = null;
  let newlineSince = false;

  for (const tok of res.tokens) {
    if (tok.t === 'nl') { if (prev) newlineSince = true; continue; }
    if (tok.t === 'comment') {
      if (!removeComments || (keepLicense && isLicenseComment(tok.v))) {
        if (tok.v.startsWith('//')) {
          if (out && !out.endsWith('\n')) out += '\n';
          out += tok.v + '\n';
          prev = null;
          newlineSince = false;
        } else {
          if (out && !/\s$/.test(out)) out += ' ';
          out += tok.v;
          prev = null;
          newlineSince = false;
        }
      }
      continue;
    }
    if (!prev) { out += tok.v; prev = tok; newlineSince = false; continue; }
    let sep = '';
    const prevEndsStatement = prev.t === 'word' || prev.t === 'num' || prev.t === 'str' || prev.t === 'tpl' || prev.t === 'regex' || (prev.t === 'punct' && [')', ']', '}', '++', '--'].includes(prev.v));
    const curStartsStatement = tok.t === 'word' || tok.t === 'num' || tok.t === 'str' || tok.t === 'tpl' || tok.t === 'regex' || (tok.t === 'punct' && ['(', '[', '{', '!', '~', '++', '--'].includes(tok.v));
    if (newlineSince && prevEndsStatement && curStartsStatement) sep = '\n';
    else {
      const prevWordish = prev.t === 'word' || prev.t === 'num';
      const curWordish = tok.t === 'word' || tok.t === 'num';
      if (prevWordish && curWordish) sep = ' ';
      else if (prev.t === 'word' && tok.t === 'regex') sep = ' ';
      else if (prev.t === 'num' && tok.t === 'punct' && tok.v === '.') sep = ' ';
      else if ((prev.t === 'punct' || prev.t === 'regex') && punctMerge(prev.v, tok.v)) sep = ' ';
      else if (prev.t === 'punct' && prev.v.endsWith('/') && tok.t === 'punct' && (tok.v.startsWith('/') || tok.v.startsWith('*'))) sep = ' ';
    }
    out += sep + tok.v;
    prev = tok;
    newlineSince = false;
  }
  const value = out.trim();
  return { ok: true, value, before: src.length, after: value.length };
}

const JS_KEYWORDS_FOR_PAREN = new Set(['if', 'for', 'while', 'switch', 'catch', 'with', 'function', 'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await', 'import', 'export']);

function jsSpaceBetween(a: JsToken, b: JsToken): boolean {
  if (a.t === 'punct' && [',', ';'].includes(a.v)) return !(b.t === 'punct' && [',', ';', ')', ']', '.'].includes(b.v));
  if (a.t === 'punct' && ['.', '?.'].includes(a.v)) return false;
  if (a.t === 'punct' && [')', ']'].includes(a.v)) {
    if (b.t === 'punct' && ['(', ',', ';', ')', ']', '.', '?.'].includes(b.v)) return false;
    return true;
  }
  if (b.t === 'punct' && [',', ';', ')', ']', '.', '?.'].includes(b.v)) return false;
  if (b.t === 'punct' && b.v === '(') {
    if (a.t === 'word') return JS_KEYWORDS_FOR_PAREN.has(a.v);
    if (a.t === 'punct' && [')', ']'].includes(a.v)) return false;
    return true;
  }
  if (b.t === 'punct' && b.v === '[') {
    if (a.t === 'word') return JS_KEYWORDS_FOR_PAREN.has(a.v);
    if (a.t === 'punct' && [')', ']'].includes(a.v)) return false;
    return true;
  }
  if (a.t === 'punct' && ['(', '[', '!', '~', '...'].includes(a.v)) return false;
  if (b.t === 'punct' && ['++', '--'].includes(b.v) || a.t === 'punct' && ['++', '--'].includes(a.v)) return a.t === 'punct' && ['++', '--'].includes(a.v) ? false : false;
  if (a.t === 'punct' && a.v === '?.' ) return false;
  if (b.t === 'punct' && b.v === ':') return false;
  if (a.t === 'punct' && [':'].includes(a.v)) return true;
  if (b.t === 'punct' && b.v === '{') return true;
  if (a.t === 'punct' && ['{'].includes(a.v)) return true;
  if (a.t === 'punct' && ['='].includes(a.v) || b.t === 'punct' && ['='].includes(b.v)) return true;
  // default: space around operators/keywords
  return true;
}

/** Pretty-print JavaScript with 2-space indentation (good enough for reading minified code). */
export function formatJs(input: string, indentUnit = '  '): { ok: true; value: string } | { ok: false; error: string } {
  const src = String(input ?? '');
  if (!src.trim()) return { ok: false, error: 'Paste some JavaScript to format.' };
  const res = tokenizeJs(src);
  if (!res.ok) return res;
  // collapse newline markers + drop whitespace-only noise
  const toks = res.tokens.filter((t) => t.t !== 'nl');
  const lines: string[] = [];
  let cur = '', indent = 0, paren = 0;
  const flush = () => { if (cur.trim()) lines.push(indentUnit.repeat(indent) + cur.trim()); cur = ''; };
  const add = (text: string, space: boolean) => { if (cur && space && !cur.endsWith(' ') && !cur.endsWith('(') && !cur.endsWith('[')) cur += ' '; cur += text; };
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i];
    const prev = i > 0 ? toks[i - 1] : null;
    if (tok.t === 'comment') {
      if (tok.v.startsWith('//')) { add(tok.v, cur.length > 0); flush(); }
      else { add(tok.v, cur.length > 0); }
      continue;
    }
    if (tok.t === 'punct' && tok.v === '{') {
      const space = prev ? jsSpaceBetween(prev, tok) : false;
      add('{', space && !cur.endsWith('(') && !cur.endsWith('['));
      flush();
      indent++;
      continue;
    }
    if (tok.t === 'punct' && tok.v === '}') {
      flush();
      indent = Math.max(0, indent - 1);
      cur = '}';
      const next = toks[i + 1];
      const sameLineNext = next && ((next.t === 'punct' && [',', ';', ')', ']', '.'].includes(next.v)) || (next.t === 'word' && ['else', 'catch', 'finally', 'while'].includes(next.v)));
      if (!sameLineNext) flush();
      continue;
    }
    if (tok.t === 'punct' && tok.v === ';') {
      cur += ';';
      if (paren === 0) flush();
      continue;
    }
    if (tok.t === 'punct' && (tok.v === '(' || tok.v === '[')) { paren++; }
    if (tok.t === 'punct' && (tok.v === ')' || tok.v === ']')) { paren = Math.max(0, paren - 1); }
    if (tok.t === 'punct' && tok.v === ',') { cur += ','; cur += ' '; continue; }
    if (tok.t === 'punct' && tok.v === ':') {
      const inCase = prev && prev.t === 'word' && ['case', 'default'].includes(prev.v);
      cur += ':'; cur += ' ';
      if (inCase && paren === 0) flush();
      continue;
    }
    const space = prev ? jsSpaceBetween(prev, tok) : false;
    add(tok.v, space);
  }
  flush();
  return { ok: true, value: lines.join('\n') + '\n' };
}

/* ======================= HTML ======================= */

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const RAW_TAGS = new Set(['script', 'style', 'pre', 'textarea']);
const INLINE_TAGS = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'data', 'del', 'dfn', 'em', 'i', 'ins', 'kbd', 'mark', 'q', 'rp', 'rt', 'ruby', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr', 'img', 'br', 'button', 'input', 'label', 'select', 'textarea', 'output', 'svg']);
const BLOCK_TAGS = new Set(['html', 'head', 'body', 'address', 'article', 'aside', 'blockquote', 'details', 'dialog', 'dd', 'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul', 'caption', 'colgroup', 'col', 'meta', 'link', 'title', 'script', 'style', 'noscript', 'template', 'option', 'optgroup', 'base']);

type HtmlToken =
  | { kind: 'comment' | 'doctype' | 'text' | 'raw'; text: string; name?: string }
  | { kind: 'start' | 'end'; text: string; name: string; selfClosing?: boolean };

function normalizeTag(tag: string, opts: { removeAttributeQuotes?: boolean } = {}): string {
  // Collapse whitespace between attributes (outside quotes) and optionally drop unnecessary quotes.
  const m = /^<\s*([a-zA-Z][a-zA-Z0-9:-]*)([\s\S]*?)(\/?)>$/.exec(tag.trim());
  if (!m) return tag;
  const name = m[1];
  const attrSrc = m[2];
  const selfClose = m[3] === '/';
  const attrs: Array<{ name: string; value: string | null; quote: string }> = [];
  let i = 0;
  while (i < attrSrc.length) {
    while (i < attrSrc.length && /\s/.test(attrSrc[i])) i++;
    if (i >= attrSrc.length) break;
    let j = i;
    while (j < attrSrc.length && !/[\s=/>]/.test(attrSrc[j])) j++;
    const aname = attrSrc.slice(i, j);
    i = j;
    while (i < attrSrc.length && /\s/.test(attrSrc[i])) i++;
    if (attrSrc[i] !== '=') { attrs.push({ name: aname, value: null, quote: '' }); continue; }
    i++;
    while (i < attrSrc.length && /\s/.test(attrSrc[i])) i++;
    const q = attrSrc[i];
    let val = '';
    if (q === '"' || q === "'") {
      i++;
      const start = i;
      while (i < attrSrc.length && attrSrc[i] !== q) i++;
      val = attrSrc.slice(start, i);
      i++;
      attrs.push({ name: aname, value: val, quote: q });
    } else {
      const start = i;
      while (i < attrSrc.length && !/[\s>]/.test(attrSrc[i])) i++;
      val = attrSrc.slice(start, i);
      attrs.push({ name: aname, value: val, quote: '' });
    }
  }
  const parts: string[] = [];
  for (const a of attrs) {
    if (a.value === null) { parts.push(a.name); continue; }
    const canUnquote = opts.removeAttributeQuotes && a.value !== '' && !/[\s"'`=<>]/.test(a.value);
    parts.push(`${a.name}=${canUnquote ? a.value : `"${a.value.replace(/"/g, '&quot;')}"`}`);
  }
  return `<${name}${parts.length ? ' ' + parts.join(' ') : ''}${selfClose ? ' /' : ''}>`;
}

function htmlTokens(input: string): HtmlToken[] {
  const s = String(input ?? '');
  const out: HtmlToken[] = [];
  let i = 0;
  const len = s.length;
  while (i < len) {
    const lt = s.indexOf('<', i);
    if (lt < 0) { out.push({ kind: 'text', text: s.slice(i) }); break; }
    if (lt > i) out.push({ kind: 'text', text: s.slice(i, lt) });
    if (s.startsWith('<!--', lt)) {
      const end = s.indexOf('-->', lt + 4);
      if (end < 0) { out.push({ kind: 'text', text: s.slice(lt) }); break; }
      out.push({ kind: 'comment', text: s.slice(lt, end + 3) });
      i = end + 3;
      continue;
    }
    if (s[lt + 1] === '!' || s[lt + 1] === '?') {
      const end = s.indexOf('>', lt + 2);
      if (end < 0) { out.push({ kind: 'text', text: s.slice(lt) }); break; }
      if (!s.startsWith('<?', lt)) out.push({ kind: 'doctype', text: s.slice(lt, end + 1) });
      i = end + 1;
      continue;
    }
    // find tag end respecting quotes
    let j = lt + 1, q: string | null = null;
    while (j < len) {
      const c = s[j];
      if (q) { if (c === q) q = null; }
      else if (c === '"' || c === "'") q = c;
      else if (c === '>') break;
      j++;
    }
    if (j >= len) { out.push({ kind: 'text', text: s.slice(lt) }); break; }
    const raw = s.slice(lt, j + 1);
    i = j + 1;
    if (/^<\s*\//.test(raw)) {
      const name = (/^<\s*\/\s*([a-zA-Z][a-zA-Z0-9:-]*)/.exec(raw)?.[1] || '').toLowerCase();
      out.push({ kind: 'end', text: raw, name });
      continue;
    }
    const nm = /^<\s*([a-zA-Z][a-zA-Z0-9:-]*)/.exec(raw);
    if (!nm) { out.push({ kind: 'text', text: raw }); continue; }
    const name = nm[1].toLowerCase();
    const selfClosing = /\/\s*>$/.test(raw) || VOID_TAGS.has(name);
    out.push({ kind: 'start', text: raw, name, selfClosing });
    if (RAW_TAGS.has(name) && !selfClosing) {
      const lower = s.toLowerCase();
      const closeRe = new RegExp('<\\s*/\\s*' + name + '\\s*>', 'g');
      closeRe.lastIndex = i;
      const cm = closeRe.exec(lower);
      const contentEnd = cm ? cm.index : len;
      out.push({ kind: 'raw', text: s.slice(i, contentEnd), name });
      if (cm) {
        out.push({ kind: 'end', text: s.slice(cm.index, cm.index + cm[0].length), name });
        i = cm.index + cm[0].length;
      } else i = len;
    }
  }
  return out;
}

function minifyInlineScript(content: string, tag: string): string {
  const typeMatch = /\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
  const type = (typeMatch?.[1] ?? typeMatch?.[2] ?? typeMatch?.[3] ?? '').toLowerCase();
  if (!content.trim()) return '';
  if (type.includes('json')) {
    try { return JSON.stringify(JSON.parse(content)); } catch { return content; }
  }
  if (type && !/javascript|ecmascript|module|babel|jsx/.test(type)) return content;
  const r = minifyJs(content, { removeComments: true, keepLicense: true });
  return r.ok ? r.value : content;
}

export type HtmlMinifyOptions = { removeComments?: boolean; removeAttributeQuotes?: boolean; minifyInline?: boolean };

/** Minify HTML: collapses whitespace, removes comments and optionally trims inline CSS/JS and attribute quotes. */
export function minifyHtml(input: string, options: HtmlMinifyOptions = {}): { ok: true; value: string; before: number; after: number } | { ok: false; error: string } {
  const src = String(input ?? '');
  if (!src.trim()) return { ok: false, error: 'Paste some HTML first — for example <div class="card">  <h1>Hello</h1>  </div>.' };
  const removeComments = options.removeComments !== false;
  const removeQuotes = options.removeAttributeQuotes === true;
  const minifyInline = options.minifyInline !== false;
  const rawTokens = htmlTokens(src);
  const tokens: HtmlToken[] = [];
  for (const t of rawTokens) {
    if (t.kind === 'comment') {
      const conditional = /^<!--\s*\[if/i.test(t.text) || /^<!--\s*<!\[endif/i.test(t.text);
      if (removeComments && !conditional) continue;
      tokens.push(t);
    } else if (t.kind === 'start' || t.kind === 'end') {
      tokens.push({ ...t, text: t.kind === 'start' ? normalizeTag(t.text, { removeAttributeQuotes: removeQuotes }) : t.text.replace(/\s+/g, ' ').replace(/\s*>\s*$/, '>') });
    } else if (t.kind === 'raw') {
      const name = t.name || '';
      if (name === 'style' && minifyInline) {
        const r = minifyCss(t.text);
        tokens.push({ ...t, text: r.ok ? r.value : t.text });
      } else if (name === 'script' && minifyInline) {
        const startTok = tokens[tokens.length - 1];
        const openTag = startTok && startTok.kind === 'start' ? startTok.text : '';
        tokens.push({ ...t, text: minifyInlineScript(t.text, openTag) });
      } else {
        tokens.push(t);
      }
    } else {
      tokens.push(t);
    }
  }

  let out = '';
  for (let idx = 0; idx < tokens.length; idx++) {
    const t = tokens[idx];
    if (t.kind !== 'text') { out += t.text; continue; }
    const prev = tokens[idx - 1];
    const next = tokens[idx + 1];
    const isRawPrev = prev && prev.kind === 'start' && RAW_TAGS.has(prev.name || '');
    if (isRawPrev) {
      // textarea/pre raw content was already emitted as a raw token, so this shouldn't happen; keep safe.
      out += t.text; continue;
    }
    let text = t.text.replace(/[ \t\r\n\f]+/g, ' ');
    if (!text) continue;
    const wasWhitespaceOnly = text === ' ';
    const prevInline = prev && ((prev.kind === 'text') || (prev.kind === 'start' && (INLINE_TAGS.has(prev.name || '') && !prev.selfClosing)) || (prev.kind === 'end' && INLINE_TAGS.has(prev.name || '')) || prev.kind === 'start' && prev.name === 'img');
    const nextInline = next && ((next.kind === 'text') || (next.kind === 'start' && INLINE_TAGS.has(next.name || '')) || (next.kind === 'end' && INLINE_TAGS.has(next.name || '')));
    if (wasWhitespaceOnly) {
      if (inlineNeighbor(prev) && inlineNeighbor(next)) out += ' ';
      continue;
    }
    // Trim leading/trailing space next to block-level tags or document edges.
    if (!prev || !neighborIsInlineOrText(prev)) text = text.replace(/^ /, '');
    if (!next || !neighborIsInlineOrText(next)) text = text.replace(/ $/, '');
    // Preserve meaningful space between inline elements if text ends without space but source had it — already collapsed.
    out += text;
    void prevInline; void nextInline;
  }
  const value = out.trim();
  return { ok: true, value, before: src.length, after: value.length };
}
function inlineNeighbor(t?: HtmlToken): boolean {
  if (!t) return false;
  if (t.kind === 'text') return true;
  if (t.kind === 'start') return !BLOCK_TAGS.has(t.name) || t.name === 'img' || t.name === 'input' || t.name === 'button' || t.name === 'label';
  if (t.kind === 'end') return !BLOCK_TAGS.has(t.name);
  return false;
}
function neighborIsInlineOrText(t: HtmlToken): boolean {
  if (t.kind === 'text') return true;
  if (t.kind === 'comment' || t.kind === 'doctype') return false;
  const inline = !BLOCK_TAGS.has(t.name || '');
  return inline;
}

/** Minify CSS text (keeps /*! license comments). */
export function minifyCssText(css: string): { ok: true; value: string } | { ok: false; error: string } {
  if (!String(css ?? '').trim()) return { ok: false, error: 'Paste some CSS to minify.' };
  const r = minifyCss(String(css));
  return r.ok ? { ok: true, value: r.value } : { ok: false, error: r.message };
}

/** Pretty-print HTML with indentation. Inline elements stay on the same line as their text; pre/script/style keep raw content. */
export function formatHtml(input: string, indentUnit = '  '): { ok: true; value: string } | { ok: false; error: string } {
  const src = String(input ?? '');
  if (!src.trim()) return { ok: false, error: 'Paste some HTML first to format it.' };
  const tokens = htmlTokens(src);
  const lines: string[] = [];
  let cur = '';
  let level = 0;
  const pad = () => indentUnit.repeat(Math.max(0, level));
  const flushCur = () => { const t = cur.trim(); if (t) lines.push(pad() + t); cur = ''; };
  const pushLine = (s: string) => { flushCur(); lines.push(pad() + s); };
  const rawDepth = { in: false };

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.kind === 'doctype' || t.kind === 'comment') {
      if (cur.trim()) flushCur();
      lines.push(pad() + t.text);
      continue;
    }
    if (t.kind === 'text') {
      let text = t.text.replace(/\s+/g, ' ');
      if (!text.trim()) {
        // Space between inline elements only
        const prev = tokens[i - 1], next = tokens[i + 1];
        if (cur.trim() && prev && next && neighborIsInlineOrText(prev) && neighborIsInlineOrText(next)) cur += ' ';
        continue;
      }
      const prev = tokens[i - 1];
      if (prev && prev.kind === 'start' && prev.name === 'pre') { cur += ' '; }
      if (!cur.trim()) text = text.replace(/^ /, '');
      cur += text;
      continue;
    }
    if (t.kind === 'raw') {
      // Raw content for pre/script/style/textarea: keep verbatim on its own lines.
      flushCur();
      level++;
      const rawLines = t.text.replace(/^\n+|\n+$/g, '').split('\n');
      for (const rl of rawLines) lines.push(rl);
      level = Math.max(0, level - 1);
      continue;
    }
    const name = t.name || '';
    const isBlock = BLOCK_TAGS.has(name) || !INLINE_TAGS.has(name);
    if (t.kind === 'start') {
      if (isBlock) {
        pushLine(t.text);
        const next = tokens[i + 1];
        const rawNext = next && next.kind === 'raw';
        if (!t.selfClosing && !rawNext && !RAW_TAGS.has(name)) level++;
      } else {
        if (!cur.trim()) cur = '';
        cur += t.text;
      }
      continue;
    }
    // end tag
    if (isBlock) {
      // A block end tag that follows raw content already had its open tag's level.
      const prev = tokens[i - 1];
      if (prev && prev.kind === 'raw') {
        level = Math.max(0, level - 0);
        flushCur();
        level = Math.max(0, level - 1);
        lines.push(pad() + t.text);
      } else {
        flushCur();
        level = Math.max(0, level - 1);
        lines.push(pad() + t.text);
      }
    } else {
      cur += t.text;
      // flush a line once an inline element closes and the next token is a block tag or nothing
      const next = tokens[i + 1];
      const nextBlock = !next || next.kind === 'start' && (BLOCK_TAGS.has(next.name || '') || !INLINE_TAGS.has(next.name || '')) || next.kind === 'end' && (BLOCK_TAGS.has(next.name || ''));
      if (nextBlock && cur.trim()) flushCur();
    }
  }
  flushCur();
  return { ok: true, value: lines.join('\n') + '\n' };
}
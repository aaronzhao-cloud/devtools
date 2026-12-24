// HTML → Markdown converter (pure functions, no DOM dependency — works in the browser and in Node).
// Supports headings, paragraphs, inline formatting, links, images, nested lists, task lists,
// blockquotes, fenced code blocks, GFM tables, horizontal rules, entities and cleanup of full pages.

export type HtmlToMarkdownOptions = { keepImages?: boolean; keepLinks?: boolean };

export type HtmlToMarkdownResult = {
  ok: boolean;
  error?: string;
  markdown: string;
  words: number;
  links: number;
  images: number;
  tables: number;
  codeBlocks: number;
};

type ElNode = { type: 'element'; tag: string; attrs: Record<string, string>; children: HtmlNode[] };
type TextNode = { type: 'text'; text: string };
export type HtmlNode = ElNode | TextNode;

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const SKIP_CONTENT = new Set(['script', 'style', 'head', 'svg', 'noscript', 'template', 'iframe', 'object', 'canvas', 'select', 'option', 'textarea']);
const BLOCK_TAGS = new Set(['html', 'body', 'address', 'article', 'aside', 'div', 'dl', 'dt', 'dd', 'fieldset', 'figcaption', 'figure', 'footer', 'header', 'main', 'nav', 'section', 'details', 'summary', 'form', 'li', 'tr', 'td', 'th', 'thead', 'tbody', 'tfoot', 'caption', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'ol', 'p', 'pre', 'table', 'ul', 'blockquote']);
const AUTO_CLOSE = new Set(['p', 'li', 'dt', 'dd', 'tr', 'td', 'th', 'option', 'thead', 'tbody', 'tfoot']);

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', trade: '™',
  mdash: '—', ndash: '–', hellip: '…', laquo: '«', raquo: '»', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  bull: '•', middot: '·', times: '×', divide: '÷', deg: '°', euro: '€', pound: '£', yen: '¥', cent: '¢',
  larr: '←', rarr: '→', uarr: '↑', darr: '↓', harr: '↔', check: '✓', para: '¶', sect: '§', micro: 'µ',
};

export function decodeEntities(s: string): string {
  return String(s).replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g, (m, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return m;
      try { return String.fromCodePoint(code); } catch { return m; }
    }
    const named = NAMED[body] ?? NAMED[body.toLowerCase()];
    return named ?? m;
  });
}

function parseAttrs(src: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([^\s=\/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const name = m[1].toLowerCase();
    const raw = m[2] ?? m[3] ?? m[4] ?? '';
    attrs[name] = decodeEntities(raw);
  }
  return attrs;
}

/** Parse HTML into a lightweight node tree (tolerant of unclosed tags and stray closing tags). */
export function parseHtml(html: string): ElNode {
  const src = String(html ?? '').replace(/\r\n?/g, '\n');
  const root: ElNode = { type: 'element', tag: '#root', attrs: {}, children: [] };
  const stack: ElNode[] = [root];
  let i = 0;
  const len = src.length;
  const top = () => stack[stack.length - 1];
  const appendText = (text: string) => { if (text) top().children.push({ type: 'text', text }); };

  while (i < len) {
    const lt = src.indexOf('<', i);
    if (lt < 0) { appendText(decodeEntities(src.slice(i))); break; }
    if (lt > i) appendText(decodeEntities(src.slice(i, lt)));
    if (src.startsWith('<!--', lt)) {
      const end = src.indexOf('-->', lt + 4);
      i = end < 0 ? len : end + 3; continue;
    }
    if (src.startsWith('<![CDATA[', lt)) {
      const end = src.indexOf(']]>', lt + 9);
      appendText(src.slice(lt + 9, end < 0 ? len : end));
      i = end < 0 ? len : end + 3; continue;
    }
    if (src[lt + 1] === '!' || src[lt + 1] === '?') {
      const end = src.indexOf('>', lt + 2);
      i = end < 0 ? len : end + 1; continue;
    }
    // Find the closing '>' of the tag, respecting quoted attribute values.
    let j = lt + 1, quote: string | null = null;
    while (j < len) {
      const ch = src[j];
      if (quote) { if (ch === quote) quote = null; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '>') break;
      j++;
    }
    if (j >= len) { appendText(decodeEntities(src.slice(lt))); break; }
    const inner = src.slice(lt + 1, j);
    i = j + 1;
    if (inner.startsWith('/')) {
      const tag = inner.slice(1).trim().toLowerCase();
      for (let k = stack.length - 1; k >= 1; k--) {
        if (stack[k].tag === tag) { stack.length = k; break; }
      }
      continue;
    }
    const selfClose = /\/\s*$/.test(inner);
    const m = /^([a-zA-Z][a-zA-Z0-9:-]*)/.exec(inner);
    if (!m) continue;
    const tag = m[1].toLowerCase();
    if (tag === 'br' || tag === 'hr' || tag === 'img' || tag === 'input' || tag === 'meta' || tag === 'link') {
      const el: ElNode = { type: 'element', tag, attrs: parseAttrs(inner.slice(m[0].length)), children: [] };
      // Keep heading/paragraph context: <p> is closed by some block elements, but void tags stay nested.
      top().children.push(el);
      continue;
    }
    if (AUTO_CLOSE.has(tag)) {
      while (stack.length > 1 && top().tag === tag) stack.pop();
      if (tag === 'p') { while (stack.length > 1 && top().tag === 'p') stack.pop(); }
    }
    if (BLOCK_TAGS.has(tag)) {
      while (stack.length > 1 && !BLOCK_TAGS.has(top().tag)) stack.pop();
      if (stack.length > 1 && top().tag === 'p' && tag !== 'p') stack.pop();
    }
    if (SKIP_CONTENT.has(tag)) {
      // Raw text / ignorable block: skip to the matching closing tag (handle nesting for same tag).
      const lower = src.toLowerCase();
      let depth = 1; let pos = i;
      const openRe = new RegExp('<\\s*' + tag + '(?=[\\s>/])', 'g');
      const closeRe = new RegExp('<\\s*/\\s*' + tag + '\\s*>', 'g');
      while (depth > 0) {
        openRe.lastIndex = pos; closeRe.lastIndex = pos;
        const o = openRe.exec(lower); const c = closeRe.exec(lower);
        if (!c) { pos = len; break; }
        if (o && o.index < c.index && !selfClose) { depth++; pos = o.index + tag.length + 1; }
        else { depth--; pos = c.index + c[0].length; }
      }
      i = pos;
      continue;
    }
    const el: ElNode = { type: 'element', tag, attrs: parseAttrs(inner.slice(m[0].length)), children: [] };
    top().children.push(el);
    if (!selfClose && !VOID_TAGS.has(tag)) stack.push(el);
  }
  return root;
}

function isEl(n: HtmlNode, tag?: string): n is ElNode { return n.type === 'element' && (!tag || n.tag === tag); }
function rawText(n: HtmlNode): string {
  if (n.type === 'text') return n.text;
  return n.children.map(rawText).join('');
}
function attr(n: ElNode, name: string): string { return (n.attrs[name] ?? '').trim(); }

function escapeLinkUrl(url: string): string {
  const u = url.trim();
  if (!u) return '';
  return /[\s()<>]/.test(u) ? `<${u.replace(/>/g, '%3E')}>` : u;
}
function safeHref(href: string): boolean {
  const h = href.trim().toLowerCase().replace(/[\s\u0000-\u001f]+/g, '');
  if (!h) return true;
  return !/^(javascript|vbscript|data):/.test(h);
}
type Ctx = { keepLinks: boolean; keepImages: boolean; listDepth: number; inPre: boolean };
const HARD_BREAK = '\u0001';
const finishHardBreaks = (s: string) => s.replace(/ *\u0001 */g, '  \n').replace(/\u0001/g, '  \n');

function inlineChildren(node: ElNode, ctx: Ctx): string {
  return node.children.map((c) => inlineNode(c, ctx)).join('');
}

function inlineNode(node: HtmlNode, ctx: Ctx): string {
  if (node.type === 'text') {
    if (ctx.inPre) return node.text;
    return node.text.replace(/[ \t\n\r\f]+/g, ' ');
  }
  const tag = node.tag;
  switch (tag) {
    case 'br': return HARD_BREAK;
    case 'strong': case 'b': {
      const inner = inlineChildren(node, ctx).trim();
      return inner ? `**${inner}**` : '';
    }
    case 'em': case 'i': {
      const inner = inlineChildren(node, ctx).trim();
      return inner ? `*${inner}*` : '';
    }
    case 'del': case 's': case 'strike': {
      const inner = inlineChildren(node, ctx).trim();
      return inner ? `~~${inner}~~` : '';
    }
    case 'code': {
      const txt = rawText(node).replace(/\n/g, ' ');
      if (!txt) return '';
      let maxRun = 0;
      for (const run of txt.match(/`+/g) || []) maxRun = Math.max(maxRun, run.length);
      const fence = '`'.repeat(maxRun + 1);
      const pad = txt.startsWith('`') || txt.endsWith('`') || (txt.startsWith(' ') && txt.endsWith(' ') && txt.trim() !== '') ? ' ' : '';
      return `${fence}${pad}${txt}${pad}${fence}`;
    }
    case 'a': {
      let text = inlineChildren(node, ctx).replace(/\s+/g, ' ').trim();
      const href = attr(node, 'href');
      if (!ctx.keepLinks || !href || !safeHref(href)) return text;
      if (!text) text = href;
      const title = attr(node, 'title');
      const url = escapeLinkUrl(href);
      const titlePart = title ? ` "${title.replace(/"/g, '\\"')}"` : '';
      return `[${text.replace(/([\[\]])/g, '\\$1')}](${url}${titlePart})`;
    }
    case 'img': {
      if (!ctx.keepImages) return '';
      const src = attr(node, 'src');
      const alt = attr(node, 'alt') || attr(node, 'title') || '';
      if (!src) return '';
      const title = attr(node, 'title');
      return `![${alt.replace(/([\[\]])/g, '\\$1')}](${escapeLinkUrl(src)}${title ? ` "${title.replace(/"/g, '\\"')}"` : ''})`;
    }
    case 'input': {
      if (attr(node, 'type').toLowerCase() === 'checkbox') return ''; // handled at list-item level
      return '';
    }
    case 'hr': return '\n\n---\n\n';
    case 'script': case 'style': case 'head': case 'svg': case 'noscript': case 'template': case 'iframe':
      return '';
    default:
      if (BLOCK_TAGS.has(tag)) return `\n\n${renderBlocks(node.children, ctx)}`;
      return inlineChildren(node, ctx);
  }
}

function alignFromCell(cell: ElNode): string {
  const a = (attr(cell, 'align') || '').toLowerCase();
  if (a === 'center' || a === 'right' || a === 'left') return a;
  const style = attr(cell, 'style').toLowerCase();
  const m = /text-align\s*:\s*(left|center|right)/.exec(style);
  return m ? m[1] : '';
}

function renderTable(table: ElNode, ctx: Ctx): string {
  const rows: { cells: ElNode[]; header: boolean }[] = [];
  const collect = (n: HtmlNode) => {
    if (!isEl(n)) return;
    if (n.tag === 'tr') {
      const cells = n.children.filter((c): c is ElNode => isEl(c) && (c.tag === 'th' || c.tag === 'td'));
      if (cells.length) rows.push({ cells, header: cells.every((c) => c.tag === 'th') });
      return;
    }
    if (n.tag === 'thead' || n.tag === 'tbody' || n.tag === 'tfoot') { n.children.forEach(collect); return; }
    n.children.forEach(collect);
  };
  table.children.forEach(collect);
  if (!rows.length) return '';
  const width = rows.reduce((m, r) => Math.max(m, r.cells.length), 0);
  const cellMd = (c: ElNode) => {
    let s = inlineChildren(c, { ...ctx, listDepth: 0 }).replace(/\s+/g, ' ').trim();
    s = s.replace(/\|/g, '\\|');
    // line breaks inside cells are not allowed in GFM tables
    s = s.replace(/\s*\\?\n\s*/g, '<br>');
    return s;
  };
  const headerRow = rows[0];
  const bodyRows = rows.slice(1);
  const headerCells = headerRow.cells.map(cellMd);
  while (headerCells.length < width) headerCells.push('');
  const align = headerRow.cells.map((c) => alignFromCell(c));
  const sep = Array.from({ length: width }, (_, i) => (align[i] === 'center' ? ':---:' : align[i] === 'right' ? '---:' : align[i] === 'left' ? ':---' : '---'));
  const lines = [`| ${headerCells.join(' | ')} |`, `| ${sep.join(' | ')} |`];
  for (const r of bodyRows) {
    const cells = r.cells.map(cellMd);
    while (cells.length < width) cells.push('');
    lines.push(`| ${cells.slice(0, width).join(' | ')} |`);
  }
  return lines.join('\n') + '\n\n';
}

function renderList(list: ElNode, ctx: Ctx): string {
  const ordered = list.tag === 'ol';
  const startAttr = parseInt(attr(list, 'start'), 10);
  let n = ordered && Number.isFinite(startAttr) ? startAttr : 1;
  const out: string[] = [];
  for (const child of list.children) {
    if (!isEl(child) || child.tag !== 'li') continue;
    let prefix = ordered ? `${n++}. ` : '- ';
    // Task list checkbox
    let first = true;
    for (const c of child.children) {
      if (isEl(c) && c.tag === 'input' && attr(c, 'type').toLowerCase() === 'checkbox') {
        prefix += c.attrs.checked !== undefined || attr(c, 'checked') !== '' ? '[x] ' : '[ ] ';
        break;
      }
      if (isEl(c) && c.tag === 'p' && first) {
        const firstEl = c.children.find((x) => isEl(x));
        if (firstEl && isEl(firstEl) && firstEl.tag === 'input') break;
      }
      if (!(c.type === 'text' && !c.text.trim())) { first = false; break; }
    }
    const nested: ElNode[] = [];
    const bodyChildren: HtmlNode[] = [];
    for (const c of child.children) {
      if (isEl(c) && (c.tag === 'ul' || c.tag === 'ol')) nested.push(c);
      else bodyChildren.push(c);
    }
    let body = renderBlocks(bodyChildren, { ...ctx, listDepth: ctx.listDepth + 1 }).trim();
    // strip a leading task checkbox rendered as empty input
    body = body.replace(/\n{3,}/g, '\n\n').trim();
    const indent = ' '.repeat(prefix.length);
    const bodyLines = body ? body.split('\n') : [''];
    const itemLines = bodyLines.map((line, idx) => (idx === 0 ? prefix + line : (line ? indent + line : '')));
    let item = itemLines.join('\n');
    for (const sub of nested) {
      const subMd = renderList(sub, { ...ctx, listDepth: ctx.listDepth + 1 }).trimEnd();
      if (subMd) item += '\n' + subMd.split('\n').map((l) => (l ? indent + l : '')).join('\n');
    }
    out.push(item);
  }
  return out.join('\n') + '\n\n';
}

function renderBlocks(children: HtmlNode[], ctx: Ctx): string {
  // Inline runs inside a block context are grouped into paragraphs.
  const parts: string[] = [];
  let inlineBuf = '';
  const flush = () => {
    const t = inlineBuf.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').trim();
    if (t) parts.push(t);
    inlineBuf = '';
  };
  for (const node of children) {
    if (node.type === 'text') {
      const t = node.text.replace(/[ \t\n\r\f]+/g, ' ');
      inlineBuf += t;
      continue;
    }
    const tag = node.tag;
    if (!BLOCK_TAGS.has(tag) && tag !== 'table' && tag !== 'pre' && tag !== 'hr' && tag !== 'li') {
      inlineBuf += inlineNode(node, ctx);
      continue;
    }
    if (tag === 'p') {
      flush();
      const t = finishHardBreaks(inlineChildren(node, ctx).replace(/[ \t]*\n[ \t]*/g, '\n').trim());
      if (t) parts.push(t);
      continue;
    }
    flush();
    if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag[1]);
      const t = finishHardBreaks(inlineChildren(node, ctx).replace(/[ \t]*\n[ \t]*/g, '\n').replace(/[ \t]+/g, ' ').trim());
      if (t) parts.push(`${'#'.repeat(level)} ${t}`);
    } else if (tag === 'hr') {
      parts.push('---');
    } else if (tag === 'blockquote') {
      const inner = renderBlocks(node.children, ctx).trim();
      if (inner) parts.push(inner.split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n'));
    } else if (tag === 'pre') {
      const codeEl = node.children.find((c): c is ElNode => isEl(c, 'code'));
      const content = (codeEl ? rawText(codeEl) : rawText(node)).replace(/\n$/, '');
      const cls = (codeEl ? attr(codeEl, 'class') : '') + ' ' + attr(node, 'class');
      const langM = /(?:language|lang)-([A-Za-z0-9_+#.-]+)/.exec(cls);
      const lang = langM ? langM[1] : '';
      let maxRun = 2;
      for (const run of content.match(/`+/g) || []) maxRun = Math.max(maxRun, run.length);
      const fence = '`'.repeat(maxRun + 1);
      parts.push(`${fence}${lang}\n${content}\n${fence}`);
    } else if (tag === 'ul' || tag === 'ol') {
      const listMd = renderList(node, ctx).trim();
      if (listMd) parts.push(listMd);
    } else if (tag === 'table') {
      const t = renderTable(node, ctx).trim();
      if (t) parts.push(t);
    } else if (tag === 'dt') {
      const t = inlineChildren(node, ctx).replace(/\s+/g, ' ').trim();
      if (t) parts.push(`**${t}**`);
    } else if (tag === 'dd') {
      const t = renderBlocks(node.children, ctx).trim();
      if (t) parts.push(t);
    } else if (tag === 'summary') {
      const t = inlineChildren(node, ctx).replace(/\s+/g, ' ').trim();
      if (t) parts.push(`**${t}**`);
    } else {
      const inner = renderBlocks(node.children, ctx).trim();
      if (inner) parts.push(inner);
      // A <div>/<section> that only contained inline content is handled above; mixed inline runs were flushed.
    }
  }
  flush();
  return parts.join('\n\n');
}

function cleanupMarkdown(md: string): string {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let blanks = 0;
  for (const raw of lines) {
    const line = / {2}$/.test(raw) ? raw.replace(/[ \t]+$/, '  ') : raw.replace(/[ \t]+$/, '');
    if (!line.trim()) {
      blanks++;
      if (blanks <= 1 && out.length) out.push('');
    } else {
      blanks = 0;
      out.push(line);
    }
  }
  return out.join('\n').replace(/^\n+/, '').replace(/\n+$/, '') + '\n';
}

function countMatches(md: string, re: RegExp): number { return (md.match(re) || []).length; }

/** Convert an HTML fragment or full page into clean GitHub-flavoured Markdown. */
export function convertHtmlToMarkdown(html: string, opts: HtmlToMarkdownOptions = {}): HtmlToMarkdownResult {
  const src = String(html ?? '');
  const fail = (error: string): HtmlToMarkdownResult => ({ ok: false, error, markdown: '', words: 0, links: 0, images: 0, tables: 0, codeBlocks: 0 });
  if (!src.trim()) return fail('Paste some HTML or upload an .html file first.');
  if (src.length > 6_000_000) return fail('This HTML is larger than 6 MB — trim it to the section you need and try again.');
  const root = parseHtml(src);
  // If a full document was pasted, only the <body> matters; if there is no body, use everything.
  const findBody = (n: HtmlNode): ElNode | null => {
    if (!isEl(n)) return null;
    if (n.tag === 'body') return n;
    for (const c of n.children) { const b = findBody(c); if (b) return b; }
    return null;
  };
  const body = findBody(root) || root;
  const ctx: Ctx = { keepLinks: opts.keepLinks !== false, keepImages: opts.keepImages !== false, listDepth: 0, inPre: false };
  const markdown = cleanupMarkdown(renderBlocks(body.children, ctx));
  if (!markdown.trim()) return fail('No readable content found — the HTML only contained scripts, styles or empty tags.');
  const plain = markdown.replace(/```[\s\S]*?```/g, ' ').replace(/[#>*`_~\-|\[\]()!]/g, ' ');
  const words = plain.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return {
    ok: true,
    markdown,
    words,
    links: countMatches(markdown, /(^|[^!])\[[^\]]*\]\(/g),
    images: countMatches(markdown, /!\[[^\]]*\]\(/g),
    tables: countMatches(markdown, /^\|(?:[^\n]*\|\n)\| ?:?-{3,}/gm),
    codeBlocks: countMatches(markdown, /^(`{3,})[^\n]*\n[\s\S]*?\n\1[ \t]*$/gm),
  };
}

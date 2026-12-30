// Pure XML formatter / minifier used by the codetiny XML Formatter tool.
// No DOM APIs: every function is deterministic and unit-testable in Node.

export type XmlFormatMode = 'format' | 'min';
export type XmlIndent = '2' | '4' | 'tab';

export interface XmlFormatOptions {
  mode?: XmlFormatMode;
  indent?: XmlIndent;
  sortAttributes?: boolean;
  attrsPerLine?: boolean;
  stripComments?: boolean;
}

export interface XmlStats {
  elements: number;
  attributes: number;
  comments: number;
  cdata: number;
  maxDepth: number;
  root: string;
  inputBytes: number;
  outputBytes: number;
  inputLines: number;
  outputLines: number;
}

export interface XmlFormatSuccess {
  ok: true;
  output: string;
  stats: XmlStats;
  ms: number;
  root: string;
}

export interface XmlFormatFailure {
  ok: false;
  message: string;
  line: number;
  column: number;
  position: number;
  snippet: string;
}

export type XmlFormatResult = XmlFormatSuccess | XmlFormatFailure;

export interface XmlAttr {
  name: string;
  value: string;
  quote: '"' | "'";
  start: number;
}

type XmlTokenKind = 'open' | 'close' | 'self' | 'comment' | 'cdata' | 'pi' | 'doctype' | 'text';

interface XmlToken {
  kind: XmlTokenKind;
  raw: string;
  name: string;
  start: number;
  attrs: XmlAttr[];
}

export function xmlLineColumnAt(text: string, position: number): { line: number; column: number } {
  const pos = Math.max(0, Math.min(text.length, position));
  let line = 1;
  let last = 0;
  for (let i = 0; i < pos; i++) {
    if (text[i] === '\n') {
      line++;
      last = i + 1;
    }
  }
  return { line, column: pos - last + 1 };
}

export function xmlErrorSnippet(text: string, position: number, radius = 2): string {
  const { line, column } = xmlLineColumnAt(text, position);
  const all = text.split(/\r?\n/);
  const from = Math.max(0, line - 1 - radius);
  const to = Math.min(all.length, line + radius);
  const width = String(to).length;
  const out: string[] = [];
  for (let i = from; i < to; i++) {
    const no = String(i + 1).padStart(width, ' ');
    out.push(`${i + 1 === line ? '>' : ' '} ${no} | ${all[i]}`);
    if (i + 1 === line) {
      out.push(`  ${' '.repeat(width)} | ${' '.repeat(Math.max(0, column - 1))}^`);
    }
  }
  return out.join('\n');
}

function fail(text: string, position: number, message: string): XmlFormatFailure {
  const { line, column } = xmlLineColumnAt(text, position);
  return { ok: false, message, line, column, position, snippet: xmlErrorSnippet(text, position) };
}

function byteLength(s: string): number {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
  return unescape(encodeURIComponent(s)).length;
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && performance.now) return performance.now();
  return Date.now();
}

function countLines(s: string): number {
  if (!s) return 0;
  return s.split(/\r?\n/).length;
}

function findBareAmp(raw: string): number {
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] !== '&') continue;
    const rest = raw.slice(i);
    if (!/^&(?:[A-Za-z_][\w.-]*|#\d+|#x[0-9a-fA-F]+);/.test(rest)) return i;
  }
  return -1;
}

function scanTagEnd(xml: string, start: number): number {
  let quote = '';
  for (let i = start; i < xml.length; i++) {
    const c = xml[i];
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '>') {
      return i;
    }
  }
  return -1;
}

function scanDeclarationEnd(xml: string, start: number): number {
  let quote = '';
  let bracket = 0;
  for (let i = start; i < xml.length; i++) {
    const c = xml[i];
    if (quote) {
      if (c === quote) quote = '';
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    else if (c === '[') bracket++;
    else if (c === ']') bracket = Math.max(0, bracket - 1);
    else if (c === '>' && bracket === 0) return i;
  }
  return -1;
}

function parseTag(
  xml: string,
  start: number,
  end: number,
): { ok: true; name: string; attrs: XmlAttr[]; self: boolean } | { ok: false; position: number; message: string } {
  const raw = xml.slice(start, end + 1);
  const self = /\/\s*>$/.test(raw);
  let inner = raw.slice(1, -1);
  if (self) inner = inner.replace(/\/\s*$/, '');
  const nameMatch = /^\s*([^\s/>]+)/.exec(inner);
  if (!nameMatch) return { ok: false, position: start, message: 'Malformed tag: missing a tag name.' };
  const name = nameMatch[1];
  if (name.includes('<') || name.includes('&') || name.startsWith('!') || name.startsWith('?')) {
    return { ok: false, position: start, message: `Malformed tag name <${name}>.` };
  }
  const attrs: XmlAttr[] = [];
  const seen = new Set<string>();
  let i = nameMatch[0].length;
  while (i < inner.length) {
    let spaces = 0;
    while (i < inner.length && /\s/.test(inner[i])) {
      i++;
      spaces++;
    }
    if (i >= inner.length) break;
    if (spaces === 0) {
      return { ok: false, position: start + 1 + i, message: `Malformed tag <${name}>: put a space between attributes.` };
    }
    const attrStart = start + 1 + i;
    const nm = /^[^\s=/>]+/.exec(inner.slice(i));
    if (!nm) return { ok: false, position: attrStart, message: `Malformed attribute on <${name}>.` };
    const attrName = nm[0];
    if (attrName.includes('<') || attrName.includes('&') || attrName.includes('"') || attrName.includes("'")) {
      return { ok: false, position: attrStart, message: `Malformed attribute name "${attrName}" on <${name}>.` };
    }
    if (seen.has(attrName)) {
      return { ok: false, position: attrStart, message: `Duplicate attribute "${attrName}" on <${name}>.` };
    }
    seen.add(attrName);
    i += nm[0].length;
    while (i < inner.length && /\s/.test(inner[i])) i++;
    if (inner[i] !== '=') {
      return { ok: false, position: attrStart, message: `Attribute "${attrName}" on <${name}> needs a quoted value, e.g. ${attrName}="…".` };
    }
    i++;
    while (i < inner.length && /\s/.test(inner[i])) i++;
    const quote = inner[i];
    if (quote !== '"' && quote !== "'") {
      return { ok: false, position: attrStart, message: `Attribute "${attrName}" on <${name}> must use quotes around its value.` };
    }
    const valStart = i + 1;
    let j = valStart;
    while (j < inner.length && inner[j] !== quote) j++;
    if (j >= inner.length) {
      return { ok: false, position: attrStart, message: `Unclosed quote for attribute "${attrName}" on <${name}>.` };
    }
    const value = inner.slice(valStart, j);
    if (value.includes('<')) {
      return { ok: false, position: attrStart, message: `Attribute "${attrName}" on <${name}> contains an unescaped <. Use &lt; instead.` };
    }
    const amp = findBareAmp(value);
    if (amp >= 0) {
      return { ok: false, position: start + 1 + valStart + amp, message: `Bare & in attribute "${attrName}" must be escaped as &amp;.` };
    }
    attrs.push({ name: attrName, value, quote, start: attrStart });
    i = j + 1;
  }
  return { ok: true, name, attrs, self };
}

function tokenizeXml(xml: string): { ok: true; tokens: XmlToken[] } | { ok: false; failure: XmlFormatFailure } {
  const tokens: XmlToken[] = [];
  let i = 0;
  const n = xml.length;
  while (i < n) {
    if (xml[i] !== '<') {
      const next = xml.indexOf('<', i);
      const end = next === -1 ? n : next;
      const raw = xml.slice(i, end);
      const amp = findBareAmp(raw);
      if (amp >= 0) return { ok: false, failure: fail(xml, i + amp, 'Bare & in text must be escaped as &amp;.') };
      tokens.push({ kind: 'text', raw, name: '', start: i, attrs: [] });
      i = end;
      continue;
    }
    if (xml.startsWith('<!--', i)) {
      const end = xml.indexOf('-->', i + 4);
      if (end === -1) return { ok: false, failure: fail(xml, i, 'Unclosed comment: missing -->.') };
      tokens.push({ kind: 'comment', raw: xml.slice(i, end + 3), name: '', start: i, attrs: [] });
      i = end + 3;
      continue;
    }
    if (xml.startsWith('<![CDATA[', i)) {
      const end = xml.indexOf(']]>', i + 9);
      if (end === -1) return { ok: false, failure: fail(xml, i, 'Unclosed CDATA section: missing ]]>.') };
      tokens.push({ kind: 'cdata', raw: xml.slice(i, end + 3), name: '', start: i, attrs: [] });
      i = end + 3;
      continue;
    }
    if (xml.startsWith('<?', i)) {
      const end = xml.indexOf('?>', i + 2);
      if (end === -1) return { ok: false, failure: fail(xml, i, 'Unclosed processing instruction: missing ?>.') };
      tokens.push({ kind: 'pi', raw: xml.slice(i, end + 2), name: '', start: i, attrs: [] });
      i = end + 2;
      continue;
    }
    if (xml.startsWith('<!', i)) {
      const end = scanDeclarationEnd(xml, i + 2);
      if (end === -1) return { ok: false, failure: fail(xml, i, 'Unclosed declaration: missing >.') };
      tokens.push({ kind: 'doctype', raw: xml.slice(i, end + 1), name: '', start: i, attrs: [] });
      i = end + 1;
      continue;
    }
    if (xml.startsWith('</', i)) {
      const end = scanTagEnd(xml, i + 2);
      if (end === -1) return { ok: false, failure: fail(xml, i, 'Unclosed closing tag: missing >.') };
      const raw = xml.slice(i, end + 1);
      const m = /^<\/\s*([^\s>]+)\s*>$/.exec(raw);
      if (!m) return { ok: false, failure: fail(xml, i, `Malformed closing tag: ${raw}`) };
      tokens.push({ kind: 'close', raw, name: m[1], start: i, attrs: [] });
      i = end + 1;
      continue;
    }
    const end = scanTagEnd(xml, i + 1);
    if (end === -1) return { ok: false, failure: fail(xml, i, 'Unclosed tag: missing >.') };
    const parsed = parseTag(xml, i, end);
    if (!parsed.ok) return { ok: false, failure: fail(xml, parsed.position, parsed.message) };
    tokens.push({ kind: parsed.self ? 'self' : 'open', raw: xml.slice(i, end + 1), name: parsed.name, start: i, attrs: parsed.attrs });
    i = end + 1;
  }
  return { ok: true, tokens };
}

function validateTokens(xml: string, tokens: XmlToken[]): XmlFormatFailure | null {
  const stack: { name: string; start: number }[] = [];
  let roots = 0;
  for (const t of tokens) {
    if (t.kind === 'open' || t.kind === 'self') {
      if (stack.length === 0) {
        roots++;
        if (roots > 1) {
          return fail(xml, t.start, `Multiple root elements found (second root <${t.name}>). A well-formed XML document can only have one root element.`);
        }
      }
      if (t.kind === 'open') stack.push({ name: t.name, start: t.start });
    } else if (t.kind === 'close') {
      if (!stack.length) return fail(xml, t.start, `Unexpected closing tag </${t.name}>: no element is open.`);
      const open = stack.pop()!;
      if (open.name !== t.name) {
        const at = xmlLineColumnAt(xml, open.start);
        return fail(xml, t.start, `Mismatched closing tag </${t.name}>: expected </${open.name}> for <${open.name}> opened at line ${at.line}, column ${at.column}.`);
      }
    }
  }
  if (stack.length) {
    const open = stack[stack.length - 1];
    const at = xmlLineColumnAt(xml, open.start);
    return fail(xml, open.start, `Unclosed tag <${open.name}> opened at line ${at.line}, column ${at.column}. Add </${open.name}> before the end of the document.`);
  }
  if (roots === 0) {
    return fail(xml, 0, 'No root element found. Add one top-level element such as <root>…</root>.');
  }
  return null;
}

function indentUnit(indent: XmlIndent): string {
  if (indent === '4') return '    ';
  if (indent === 'tab') return '\t';
  return '  ';
}

function sortedAttrs(attrs: XmlAttr[], sort: boolean): XmlAttr[] {
  if (!sort) return attrs.slice();
  return attrs.slice().sort((a, b) => {
    const al = a.name.toLowerCase();
    const bl = b.name.toLowerCase();
    if (al < bl) return -1;
    if (al > bl) return 1;
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });
}

function attrText(a: XmlAttr): string {
  return `${a.name}=${a.quote}${a.value}${a.quote}`;
}

function openTagLines(t: XmlToken, opts: Required<Pick<XmlFormatOptions, 'sortAttributes' | 'attrsPerLine'>>, unit: string, depth: number): string[] {
  const pad = unit.repeat(depth);
  const attrs = sortedAttrs(t.attrs, opts.sortAttributes);
  const close = t.kind === 'self' ? '/>' : '>';
  if (!attrs.length) return [pad + `<${t.name}${close}`];
  if (!opts.attrsPerLine) {
    return [pad + `<${t.name} ${attrs.map(attrText).join(' ')}${close}`];
  }
  const attrPad = pad + unit;
  const lines = [pad + `<${t.name}`];
  attrs.forEach((a, idx) => {
    const tail = idx === attrs.length - 1 ? close : '';
    lines.push(attrPad + attrText(a) + tail);
  });
  return lines;
}

function minTag(t: XmlToken, sortAttributes: boolean): string {
  const attrs = sortedAttrs(t.attrs, sortAttributes);
  const close = t.kind === 'self' ? '/>' : '>';
  return `<${t.name}${attrs.length ? ' ' + attrs.map(attrText).join(' ') : ''}${close}`;
}

export function xmlFormatDownloadName(fileName: string | undefined, mode: XmlFormatMode): string {
  const clean = (fileName || '').trim().replace(/^.*[\\/]/, '');
  const base = clean.replace(/\.(xml|xsd|xsl|xslt|svg|rss|atom|plist|config)$/i, '') || '';
  if (!base) return mode === 'min' ? 'minified.xml' : 'formatted.xml';
  return mode === 'min' ? `${base}.minified.xml` : `${base}.formatted.xml`;
}

export function formatXmlDocument(xml: string, options: XmlFormatOptions = {}): XmlFormatResult {
  const t0 = nowMs();
  const mode: XmlFormatMode = options.mode === 'min' ? 'min' : 'format';
  const indent: XmlIndent = options.indent === '4' ? '4' : options.indent === 'tab' ? 'tab' : '2';
  const sortAttributes = !!options.sortAttributes;
  const attrsPerLine = !!options.attrsPerLine;
  const stripComments = !!options.stripComments;
  const source = String(xml ?? '').replace(/^\ufeff/, '');
  if (!source.trim()) return fail(source, 0, 'Paste some XML first.');
  const tok = tokenizeXml(source);
  if (!tok.ok) return tok.failure;
  const invalid = validateTokens(source, tok.tokens);
  if (invalid) return invalid;

  const unit = indentUnit(indent);
  const lines: string[] = [];
  let out = '';
  let depth = 0;
  let maxDepth = 0;
  let elements = 0;
  let attributes = 0;
  let comments = 0;
  let cdata = 0;
  let root = '';

  if (mode === 'min') {
    for (const t of tok.tokens) {
      if (t.kind === 'comment') {
        if (stripComments) continue;
        comments++;
        out += t.raw;
        continue;
      }
      if (t.kind === 'text') {
        const text = t.raw.trim();
        if (text) out += text;
        continue;
      }
      if (t.kind === 'cdata') cdata++;
      if (t.kind === 'open' || t.kind === 'self') {
        elements++;
        attributes += t.attrs.length;
        if (!root) root = t.name;
        out += minTag(t, sortAttributes);
        continue;
      }
      if (t.kind === 'close') {
        out += `</${t.name}>`;
        continue;
      }
      out += t.raw;
    }
  } else {
    const tokens = tok.tokens;
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.kind === 'text') {
        const text = t.raw.trim();
        if (!text) continue;
        text.split(/\r?\n/).forEach((ln) => {
          const s = ln.trim();
          if (s) lines.push(unit.repeat(Math.max(depth, 0)) + s);
        });
        continue;
      }
      if (t.kind === 'comment') {
        if (stripComments) continue;
        comments++;
        lines.push(unit.repeat(Math.max(depth, 0)) + t.raw);
        continue;
      }
      if (t.kind === 'cdata') {
        cdata++;
        lines.push(unit.repeat(Math.max(depth, 0)) + t.raw);
        continue;
      }
      if (t.kind === 'open') {
        const next = tokens[i + 1];
        const after = tokens[i + 2];
        const inlineText = next && next.kind === 'text' ? next.raw.trim() : '';
        if (
          !attrsPerLine &&
          next && next.kind === 'text' &&
          after && after.kind === 'close' && after.name === t.name &&
          inlineText && !inlineText.includes('\n')
        ) {
          elements++;
          attributes += t.attrs.length;
          if (!root) root = t.name;
          if (depth + 1 > maxDepth) maxDepth = depth + 1;
          lines.push(openTagLines(t, { sortAttributes, attrsPerLine: false }, unit, depth)[0] + inlineText + `</${t.name}>`);
          i += 2;
          continue;
        }
        elements++;
        attributes += t.attrs.length;
        if (!root) root = t.name;
        lines.push(...openTagLines(t, { sortAttributes, attrsPerLine }, unit, depth));
        depth++;
        if (depth > maxDepth) maxDepth = depth;
        continue;
      }
      if (t.kind === 'close') {
        depth = Math.max(0, depth - 1);
        lines.push(unit.repeat(depth) + `</${t.name}>`);
        continue;
      }
      if (t.kind === 'self') {
        elements++;
        attributes += t.attrs.length;
        if (!root) root = t.name;
        if (depth + 1 > maxDepth) maxDepth = depth + 1;
        lines.push(...openTagLines(t, { sortAttributes, attrsPerLine }, unit, depth));
        continue;
      }
      lines.push(unit.repeat(Math.max(depth, 0)) + t.raw);
    }
    out = lines.join('\n');
  }

  return {
    ok: true,
    output: out,
    root,
    ms: Math.max(0, Math.round((nowMs() - t0) * 10) / 10),
    stats: {
      elements,
      attributes,
      comments,
      cdata,
      maxDepth,
      root,
      inputBytes: byteLength(source),
      outputBytes: byteLength(out),
      inputLines: countLines(source),
      outputLines: countLines(out),
    },
  };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

type HighlightSeg = { cls: string; text: string };

function pushTagSegments(raw: string, segs: HighlightSeg[]): void {
  let i = 0;
  const n = raw.length;
  const push = (cls: string, text: string) => {
    if (text) segs.push({ cls, text });
  };
  if (raw.startsWith('</')) {
    push('xfm-punct', '</');
    i = 2;
    const m = /^[^\s>]+/.exec(raw.slice(i));
    if (m) {
      push('xfm-tag', m[0]);
      i += m[0].length;
    }
    push('xfm-punct', raw.slice(i));
    return;
  }
  push('xfm-punct', '<');
  i = 1;
  const nm = /^[^\s/>]+/.exec(raw.slice(i));
  if (nm) {
    push('xfm-tag', nm[0]);
    i += nm[0].length;
  }
  while (i < n) {
    if (/\s/.test(raw[i])) {
      let j = i;
      while (j < n && /\s/.test(raw[j])) j++;
      push('xfm-text', raw.slice(i, j));
      i = j;
      continue;
    }
    if (raw.startsWith('/>', i) || raw[i] === '>') {
      push('xfm-punct', raw.startsWith('/>', i) ? '/>' : '>');
      i += raw.startsWith('/>', i) ? 2 : 1;
      continue;
    }
    const an = /^[^\s=/>]+/.exec(raw.slice(i));
    if (an) {
      push('xfm-attr', an[0]);
      i += an[0].length;
      if (raw[i] === '=') {
        push('xfm-punct', '=');
        i++;
        if (raw[i] === '"' || raw[i] === "'") {
          const q = raw[i];
          let j = i + 1;
          while (j < n && raw[j] !== q) j++;
          if (j < n) j++;
          push('xfm-str', raw.slice(i, j));
          i = j;
          continue;
        }
      }
      continue;
    }
    push('xfm-text', raw[i]);
    i++;
  }
}

export function xmlHighlightSegments(xml: string): HighlightSeg[] {
  const segs: HighlightSeg[] = [];
  let i = 0;
  const n = xml.length;
  while (i < n) {
    if (xml.startsWith('<!--', i)) {
      const end = xml.indexOf('-->', i + 4);
      const stop = end === -1 ? n : end + 3;
      segs.push({ cls: 'xfm-comment', text: xml.slice(i, stop) });
      i = stop;
      continue;
    }
    if (xml.startsWith('<![CDATA[', i)) {
      const end = xml.indexOf(']]>', i + 9);
      const stop = end === -1 ? n : end + 3;
      segs.push({ cls: 'xfm-cdata', text: xml.slice(i, stop) });
      i = stop;
      continue;
    }
    if (xml.startsWith('<?', i)) {
      const end = xml.indexOf('?>', i + 2);
      const stop = end === -1 ? n : end + 2;
      segs.push({ cls: 'xfm-pi', text: xml.slice(i, stop) });
      i = stop;
      continue;
    }
    if (xml.startsWith('<!', i)) {
      const end = scanDeclarationEnd(xml, i + 2);
      const stop = end === -1 ? n : end + 1;
      segs.push({ cls: 'xfm-doctype', text: xml.slice(i, stop) });
      i = stop;
      continue;
    }
    if (xml[i] === '<') {
      const end = scanTagEnd(xml, i + 1);
      if (end === -1) {
        segs.push({ cls: 'xfm-text', text: xml.slice(i) });
        break;
      }
      pushTagSegments(xml.slice(i, end + 1), segs);
      i = end + 1;
      continue;
    }
    const next = xml.indexOf('<', i);
    const stop = next === -1 ? n : next;
    segs.push({ cls: 'xfm-text', text: xml.slice(i, stop) });
    i = stop;
  }
  return segs;
}

export function highlightXmlLines(xml: string): string[] {
  const segs = xmlHighlightSegments(xml);
  const lines: string[] = [];
  let line = '';
  let curCls = '';
  const closeSpan = () => {
    if (curCls) {
      line += '</span>';
      curCls = '';
    }
  };
  const openSpan = (cls: string) => {
    if (curCls !== cls) {
      closeSpan();
      if (cls) {
        line += `<span class="${cls}">`;
        curCls = cls;
      }
    }
  };
  const appendText = (cls: string, text: string) => {
    const parts = text.split('\n');
    parts.forEach((part, idx) => {
      if (idx > 0) {
        closeSpan();
        lines.push(line);
        line = '';
      }
      if (!part) return;
      openSpan(cls);
      line += escapeHtml(part.replace(/\r$/, ''));
    });
  };
  for (const s of segs) appendText(s.cls, s.text);
  closeSpan();
  if (line || !lines.length) lines.push(line);
  return lines;
}

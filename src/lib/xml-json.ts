// Pure XML ⇄ JSON conversion helpers (no DOM, works in Node for tests).

export type XmlNode = {
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
};

export type XmlError = {
  message: string;
  line?: number;
  column?: number;
  snippet?: string;
};

export type XmlParseResult = { ok: true; root: XmlNode; stats: { elements: number; attributes: number; depth: number } } | ({ ok: false } & XmlError);

export type XmlJsonOptions = {
  attrPrefix?: string; // default '@' — set to '' to drop attributes
  textKey?: string; // default '#text'
  alwaysArray?: boolean;
  convertTypes?: boolean;
  sortKeys?: boolean;
  indent?: number; // spaces for JSON output, 2 or 4
};

export type XmlToJsonResult =
  | { ok: true; value: unknown; json: string; stats: { elements: number; attributes: number; depth: number } }
  | ({ ok: false } & XmlError);

function locate(src: string, index: number): { line: number; column: number; snippet: string } {
  const safe = Math.max(0, Math.min(index, src.length));
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < safe; i++) {
    if (src[i] === '\n') {
      line++;
      lineStart = i + 1;
    }
  }
  const column = safe - lineStart + 1;
  const lines = src.split('\n');
  const from = Math.max(0, line - 2);
  const to = Math.min(lines.length, line + 1);
  const width = String(to).length;
  const snippetLines: string[] = [];
  for (let i = from; i < to; i++) {
    const marker = i === line - 1 ? '>' : ' ';
    snippetLines.push(`${marker} ${String(i + 1).padStart(width)} | ${lines[i] ?? ''}`);
    if (i === line - 1) snippetLines.push(`  ${' '.repeat(width)} | ${' '.repeat(column - 1)}^`);
  }
  return { line, column, snippet: snippetLines.join('\n') };
}

function xmlFail(src: string, index: number, message: string): { ok: false } & XmlError {
  return { ok: false, message, ...locate(src, index) };
}

export function decodeXmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z][a-zA-Z0-9]*);/g, (m, body: string) => {
    if (body[0] === '#') {
      const hex = body[1] === 'x' || body[1] === 'X';
      const code = parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return m;
      try {
        return String.fromCodePoint(code);
      } catch {
        return m;
      }
    }
    switch (body) {
      case 'amp':
        return '&';
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      default:
        return m;
    }
  });
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escapeXmlText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const NAME_START = /[A-Za-z_:]/;
const NAME_CHAR = /[A-Za-z0-9_.:-]/;

/** Parse an XML document into a small element tree with line/column errors. */
export function parseXml(xml: string): XmlParseResult {
  const src = xml.replace(/^\uFEFF/, '');
  if (!src.trim()) return xmlFail(src, 0, 'Paste some XML first.');

  let i = 0;
  const len = src.length;
  const stack: XmlNode[] = [];
  let root: XmlNode | null = null;
  let elements = 0;
  let attributes = 0;
  let depth = 0;

  const skipWs = () => {
    while (i < len && /\s/.test(src[i])) i++;
  };

  const readName = (): string | null => {
    if (i >= len || !NAME_START.test(src[i])) return null;
    const start = i;
    i++;
    while (i < len && NAME_CHAR.test(src[i])) i++;
    return src.slice(start, i);
  };

  const appendText = (text: string) => {
    if (!text) return;
    const top = stack[stack.length - 1];
    if (!top) {
      if (text.trim()) {
        // Text outside the root element is a well-formedness error.
        if (root) throw { at: i - text.length, msg: 'Found text after the root element closed.' };
        throw { at: i - text.length, msg: 'Found text before the root element. XML must have a single root element.' };
      }
      return;
    }
    top.text += text;
  };

  try {
    while (i < len) {
      const lt = src.indexOf('<', i);
      if (lt === -1) {
        appendText(decodeXmlEntities(src.slice(i)));
        i = len;
        break;
      }
      if (lt > i) {
        appendText(decodeXmlEntities(src.slice(i, lt)));
        i = lt;
      }

      // Comments, CDATA, DOCTYPE, processing instructions.
      if (src.startsWith('<!--', i)) {
        const end = src.indexOf('-->', i + 4);
        if (end === -1) return xmlFail(src, i, 'Unclosed comment — add --> to close it.');
        i = end + 3;
        continue;
      }
      if (src.startsWith('<![CDATA[', i)) {
        const end = src.indexOf(']]>', i + 9);
        if (end === -1) return xmlFail(src, i, 'Unclosed CDATA section — add ]]> to close it.');
        appendText(src.slice(i + 9, end));
        i = end + 3;
        continue;
      }
      if (src.startsWith('<?', i)) {
        const end = src.indexOf('?>', i + 2);
        if (end === -1) return xmlFail(src, i, 'Unclosed processing instruction — add ?> to close it.');
        i = end + 2;
        continue;
      }
      if (src.startsWith('<!DOCTYPE', i) || src.startsWith('<!doctype', i)) {
        // Skip the declaration, including an optional internal subset [...].
        let j = i + 9;
        let bracket = 0;
        while (j < len) {
          const c = src[j];
          if (c === '[') bracket++;
          else if (c === ']') bracket = Math.max(0, bracket - 1);
          else if (c === '>' && bracket === 0) break;
          j++;
        }
        if (j >= len) return xmlFail(src, i, 'Unclosed DOCTYPE declaration.');
        i = j + 1;
        continue;
      }

      if (src.startsWith('</', i)) {
        const start = i;
        i += 2;
        const name = readName();
        if (!name) return xmlFail(src, start, 'Invalid closing tag — expected a tag name after </.');
        skipWs();
        if (src[i] !== '>') return xmlFail(src, i, `Expected > to close </${name}>.`);
        i++;
        const top = stack.pop();
        if (!top) return xmlFail(src, start, `Unexpected closing tag </${name}> — no element is open.`);
        if (top.name !== name) {
          return xmlFail(src, start, `Mismatched closing tag </${name}> — expected </${top.name}>.`);
        }
        depth = Math.max(depth, stack.length + 1);
        if (!stack.length) root = top;
        continue;
      }

      // Opening tag.
      const start = i;
      i++;
      const name = readName();
      if (!name) return xmlFail(src, start, 'Invalid tag — tag names must start with a letter, _ or :.');
      const attrs: Record<string, string> = {};
      let selfClosing = false;
      while (i < len) {
        skipWs();
        if (src.startsWith('/>', i)) {
          selfClosing = true;
          i += 2;
          break;
        }
        if (src[i] === '>') {
          i++;
          break;
        }
        if (i >= len) return xmlFail(src, start, `Unclosed opening tag <${name}>.`);
        const attrStart = i;
        const attrName = readName();
        if (!attrName) return xmlFail(src, i, `Invalid attribute in <${name}> — expected name="value".`);
        skipWs();
        if (src[i] !== '=') return xmlFail(src, i, `Attribute ${attrName} in <${name}> is missing "=".`);
        i++;
        skipWs();
        const quote = src[i];
        if (quote !== '"' && quote !== "'") {
          return xmlFail(src, i, `Attribute ${attrName} in <${name}> must be wrapped in quotes.`);
        }
        const valStart = i + 1;
        const valEnd = src.indexOf(quote, valStart);
        if (valEnd === -1) return xmlFail(src, attrStart, `Unclosed quote for attribute ${attrName}.`);
        const value = decodeXmlEntities(src.slice(valStart, valEnd));
        i = valEnd + 1;
        if (Object.prototype.hasOwnProperty.call(attrs, attrName)) {
          return xmlFail(src, attrStart, `Duplicate attribute ${attrName} on <${name}>.`);
        }
        attrs[attrName] = value;
        attributes++;
      }
      if (!stack.length && root) {
        return xmlFail(src, start, 'Found more than one root element. XML must have a single root element.');
      }
      const node: XmlNode = { name, attrs, children: [], text: '' };
      elements++;
      if (stack.length) stack[stack.length - 1].children.push(node);
      if (selfClosing) {
        depth = Math.max(depth, stack.length + 1);
        if (!stack.length) root = node;
      } else {
        stack.push(node);
        depth = Math.max(depth, stack.length);
      }
    }
  } catch (e) {
    const err = e as { at?: number; msg?: string };
    if (err && typeof err.msg === 'string') return xmlFail(src, err.at ?? i, err.msg);
    return xmlFail(src, i, e instanceof Error ? e.message : 'Could not parse XML');
  }

  if (stack.length) {
    const open = stack[stack.length - 1];
    return xmlFail(src, len, `Unclosed element <${open.name}> — add </${open.name}>.`);
  }
  if (!root) return xmlFail(src, 0, 'No root element found.');
  return { ok: true, root, stats: { elements, attributes, depth } };
}

function maybeConvert(text: string, convertTypes: boolean): unknown {
  if (!convertTypes) return text;
  const t = text.trim();
  if (t === '') return text;
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(t)) {
    const n = Number(t);
    if (Number.isFinite(n)) return n;
  }
  return text;
}

function sortObject(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortObject);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortObject((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

function elementToValue(node: XmlNode, opts: Required<XmlJsonOptions>): unknown {
  const attrs = opts.attrPrefix ? Object.entries(node.attrs) : [];
  const text = node.text.trim();
  const hasAttrs = attrs.length > 0;
  const hasChildren = node.children.length > 0;

  if (!hasAttrs && !hasChildren) {
    const val = maybeConvert(text, opts.convertTypes);
    return opts.alwaysArray ? [val] : val;
  }

  const obj: Record<string, unknown> = {};
  for (const [k, v] of attrs) obj[opts.attrPrefix + k] = v;
  if (text && hasChildren) obj[opts.textKey] = maybeConvert(text, opts.convertTypes);
  else if (text && hasAttrs) obj[opts.textKey] = maybeConvert(text, opts.convertTypes);

  for (const child of node.children) {
    const key = child.name;
    const val = elementToValue(child, opts);
    const prev = obj[key];
    if (prev === undefined) obj[key] = val;
    else if (Array.isArray(prev)) prev.push(val);
    else obj[key] = [prev, val];
  }

  const result = opts.sortKeys ? sortObject(obj) : obj;
  return opts.alwaysArray ? [result] : result;
}

export function xmlToJsonValue(xml: string, options: XmlJsonOptions = {}): XmlToJsonResult {
  const parsed = parseXml(xml);
  if (!parsed.ok) return parsed;
  const opts: Required<XmlJsonOptions> = {
    attrPrefix: options.attrPrefix ?? '@',
    textKey: options.textKey || '#text',
    alwaysArray: options.alwaysArray ?? false,
    convertTypes: options.convertTypes ?? false,
    sortKeys: options.sortKeys ?? false,
    indent: options.indent === 4 ? 4 : 2,
  };
  const rootValue = elementToValue(parsed.root, opts);
  const value = { [parsed.root.name]: rootValue };
  const json = JSON.stringify(value, null, opts.indent);
  return { ok: true, value, json, stats: parsed.stats };
}

/** Backwards-compatible wrapper used by older code/tests. */
export function xmlToJsonSimple(xml: string): { ok: true; value: unknown } | { ok: false; message: string } {
  const res = xmlToJsonValue(xml);
  return res.ok ? { ok: true, value: res.value } : { ok: false, message: res.message };
}

/* ---------------- JSON → XML ---------------- */

export type JsonXmlOptions = {
  rootName?: string;
  indent?: number; // 2 or 4 spaces, 0 = compact
  declaration?: boolean;
  selfClosing?: boolean;
  useAttributes?: boolean; // @key → attributes, #text → text content
  sortKeys?: boolean;
};

export type JsonToXmlResult = { ok: true; xml: string; elements: number; depth: number } | ({ ok: false } & XmlError);

const safeTag = (key: string) => {
  let k = key.replace(/[^A-Za-z0-9_.-]/g, '_');
  if (!k || /^[^A-Za-z_]/.test(k)) k = '_' + k;
  return k;
};

export function jsonToXmlDoc(value: unknown, options: JsonXmlOptions = {}): JsonToXmlResult {
  const rootName = safeTag(options.rootName?.trim() || 'root');
  const indentSize = options.indent === 0 ? 0 : options.indent === 4 ? 4 : 2;
  const declaration = options.declaration ?? true;
  const selfClosing = options.selfClosing ?? true;
  const useAttributes = options.useAttributes ?? true;
  const sortKeys = options.sortKeys ?? false;
  let elements = 0;
  let maxDepth = 0;

  const pad = (depth: number) => (indentSize ? ' '.repeat(depth * indentSize) : '');
  const lines: string[] = [];

  const emit = (tag: string, val: unknown, depth: number): void => {
    maxDepth = Math.max(maxDepth, depth + 1);
    elements++;
    const ind = pad(depth);
    if (val === null || val === undefined) {
      lines.push(selfClosing ? `${ind}<${tag}/>` : `${ind}<${tag}></${tag}>`);
      return;
    }
    if (Array.isArray(val)) {
      if (!val.length) {
        lines.push(selfClosing ? `${ind}<${tag}/>` : `${ind}<${tag}></${tag}>`);
        return;
      }
      for (const item of val) {
        if (Array.isArray(item)) emit(tag, item, depth);
        else emit(tag, item, depth);
      }
      return;
    }
    if (typeof val === 'object') {
      const entries = Object.entries(val as Record<string, unknown>);
      let attrs: [string, unknown][] = [];
      const children: [string, unknown][] = [];
      let text: string | null = null;
      for (const [k, v] of entries) {
        if (useAttributes && k.startsWith('@') && k.length > 1) attrs.push([k.slice(1), v]);
        else if (useAttributes && (k === '#text' || k === '_text')) {
          if (v !== null && v !== undefined) text = String(v);
        } else children.push([k, v]);
      }
      if (sortKeys) {
        attrs = attrs.sort((a, b) => a[0].localeCompare(b[0]));
        children.sort((a, b) => a[0].localeCompare(b[0]));
      }
      const attrText = attrs.map(([k, v]) => ` ${safeTag(k)}="${escapeAttr(v === null || v === undefined ? '' : String(v))}"`).join('');
      if (!children.length) {
        if (text !== null && text !== '') {
          lines.push(`${ind}<${tag}${attrText}>${escapeXmlText(text)}</${tag}>`);
        } else {
          lines.push(selfClosing ? `${ind}<${tag}${attrText}/>` : `${ind}<${tag}${attrText}></${tag}>`);
        }
        return;
      }
      lines.push(`${ind}<${tag}${attrText}>`);
      if (text !== null && text !== '') {
        lines.push(`${pad(depth + 1)}${escapeXmlText(text)}`);
      }
      for (const [k, v] of children) emit(safeTag(k), v, depth + 1);
      lines.push(`${ind}</${tag}>`);
      return;
    }
    const raw = typeof val === 'string' ? val : String(val);
    if (raw === '') {
      lines.push(selfClosing ? `${ind}<${tag}/>` : `${ind}<${tag}></${tag}>`);
      return;
    }
    lines.push(`${ind}<${tag}>${escapeXmlText(raw)}</${tag}>`);
  };

  // Root arrays are wrapped under the root name once per item is invalid XML;
  // keep the value inside the root element instead.
  if (Array.isArray(value)) {
    elements++;
    maxDepth = Math.max(maxDepth, 1);
    const ind = pad(0);
    const childIndent = pad(1);
    lines.push(`${ind}<${rootName}>`);
    for (const item of value) emit('item', item, 1);
    lines.push(`${ind}</${rootName}>`);
  } else {
    emit(rootName, value, 0);
  }

  const xml = (declaration ? '<?xml version="1.0" encoding="UTF-8"?>\n' : '') + lines.join('\n') + '\n';
  return { ok: true, xml, elements, depth: maxDepth };
}

/** Backwards-compatible wrapper. */
export function jsonToXmlSimple(value: unknown, rootName = 'root'): string {
  const res = jsonToXmlDoc(value, { rootName });
  return res.ok ? res.xml : '<?xml version="1.0" encoding="UTF-8"?>\n';
}

/* ---------------- Error snippets + download metadata ---------------- */

export function jsonErrorSnippet(raw: string, err: unknown): { message: string; line?: number; column?: number; snippet?: string } {
  const message = err instanceof Error ? err.message : String(err);
  // V8 / Node include position; modern engines also include line and column.
  let index = -1;
  const posMatch = /position (\d+)/i.exec(message);
  if (posMatch) index = Number(posMatch[1]);
  if (index < 0) {
    const lineCol = /line (\d+) column (\d+)/i.exec(message);
    if (lineCol) {
      const line = Number(lineCol[1]);
      const column = Number(lineCol[2]);
      const lines = raw.split('\n');
      let at = 0;
      for (let i = 0; i < line - 1 && i < lines.length; i++) at += lines[i].length + 1;
      return { message, line, column, snippet: locate(raw, at + column - 1).snippet };
    }
    return { message };
  }
  const loc = locate(raw, index);
  return { message, line: loc.line, column: loc.column, snippet: loc.snippet };
}

export function xmlJsonDownloadMeta(mode: 'xml2json' | 'json2xml'): { fileName: string; mime: string } {
  return mode === 'xml2json'
    ? { fileName: 'converted.json', mime: 'application/json' }
    : { fileName: 'converted.xml', mime: 'application/xml' };
}
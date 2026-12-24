// XML well-formedness validator. A small hand-written scanner (no DOM, no
// external parser) that pinpoints errors with line and column numbers and works
// the same in the browser and in node tests.

export type XmlIssue = { line: number; col: number; message: string };

export type XmlStats = {
  elements: number;
  attributes: number;
  maxDepth: number;
  root: string;
  namespaces: string[];
  size: number;
};

export type XmlValidateResult = {
  ok: boolean;
  errors: XmlIssue[];
  warnings: XmlIssue[];
  stats: XmlStats;
};

const NAME_START = /[A-Za-z_:\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD]/;
const NAME_CHAR = /[A-Za-z0-9_:.\-\u00B7\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD]/;
const PREDEFINED = new Set(['amp', 'lt', 'gt', 'quot', 'apos']);

function makePos(text: string) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
  return (idx: number): { line: number; col: number } => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= idx) lo = mid; else hi = mid - 1;
    }
    return { line: lo + 1, col: idx - starts[lo] + 1 };
  };
}

export function validateXml(input: string): XmlValidateResult {
  const errors: XmlIssue[] = [];
  const warnings: XmlIssue[] = [];
  let text = typeof input === 'string' ? input : '';
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const posOf = makePos(text);
  const err = (idx: number, message: string) => { const p = posOf(Math.min(idx, text.length)); errors.push({ ...p, message }); };
  const warn = (idx: number, message: string) => { const p = posOf(Math.min(idx, text.length)); warnings.push({ ...p, message }); };

  const stats: XmlStats = { elements: 0, attributes: 0, maxDepth: 0, root: '', namespaces: [], size: new TextEncoder().encode(text).length };
  const nsSet = new Set<string>();
  const n = text.length;
  let i = 0;

  type Frame = { name: string; idx: number; ns: Map<string, string> };
  const stack: Frame[] = [];
  let rootSeen = false;
  let rootClosed = false;
  let sawDoctype = false;
  let sawAnyMarkup = false;

  const readName = (at: number): string => {
    if (at >= n || !NAME_START.test(text[at])) return '';
    let j = at + 1;
    while (j < n && NAME_CHAR.test(text[j])) j++;
    return text.slice(at, j);
  };

  /** Scan `&…;` entities inside text or attribute values; returns index after last checked char. */
  const checkEntities = (from: number, to: number) => {
    let k = from;
    while (k < to) {
      const amp = text.indexOf('&', k);
      if (amp < 0 || amp >= to) break;
      const nextCh = text[amp + 1] ?? '';
      const semi = text.indexOf(';', amp + 1);
      if (semi < 0 || semi >= to || semi - amp > 40 || /[\s&<>]/.test(nextCh)) {
        err(amp, "Unescaped '&' — write &amp; instead");
        k = amp + 1;
        continue;
      }
      const body = text.slice(amp + 1, semi);
      if (/[\s&<>]/.test(body)) {
        err(amp, "Unescaped '&' — write &amp; instead");
        k = amp + 1;
        continue;
      }
      if (body.startsWith('#')) {
        const hex = body[1] === 'x' || body[1] === 'X';
        const digits = body.slice(hex ? 2 : 1);
        const valid = hex ? /^[0-9A-Fa-f]+$/.test(digits) : /^[0-9]+$/.test(digits);
        const code = valid ? parseInt(digits, hex ? 16 : 10) : NaN;
        if (!valid || Number.isNaN(code)) {
          err(amp, `Invalid character reference &${body};`);
        } else if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) || (code < 0x20 && code !== 0x9 && code !== 0xa && code !== 0xd)) {
          err(amp, `Character reference &${body}; is not allowed in XML`);
        }
      } else if (/^[A-Za-z_:][A-Za-z0-9_:.\-]*$/.test(body)) {
        if (!PREDEFINED.has(body)) err(amp, `Undefined entity &${body}; — XML only predefines amp, lt, gt, quot and apos`);
      } else {
        err(amp, `Malformed entity reference &${body};`);
      }
      k = semi + 1;
    }
  };

  while (i < n) {
    const lt = text.indexOf('<', i);
    if (lt < 0) {
      // trailing text
      const chunk = text.slice(i);
      if (chunk.trim()) {
        if (!rootSeen) err(i + chunk.search(/\S/), 'Text is not allowed before the root element');
        else if (rootClosed) err(i + chunk.search(/\S/), 'Text is not allowed after the root element closes');
        else checkEntities(i, n);
      }
      break;
    }
    if (lt > i) {
      const chunk = text.slice(i, lt);
      if (chunk.trim()) {
        const firstNonWs = i + chunk.search(/\S/);
        if (!rootSeen) err(firstNonWs, 'Text is not allowed before the root element');
        else if (rootClosed) err(firstNonWs, 'Text is not allowed after the root element closes');
        else {
          if (chunk.includes(']]>')) err(i + chunk.indexOf(']]>'), "']]>' is not allowed in character data — escape it as ]]&gt;");
          checkEntities(i, lt);
        }
      }
      i = lt;
      continue;
    }

    sawAnyMarkup = true;
    // Comment
    if (text.startsWith('<!--', i)) {
      const end = text.indexOf('-->', i + 4);
      if (end < 0) { err(i, 'Unclosed comment — expected -->'); break; }
      const inner = text.slice(i + 4, end);
      if (inner.includes('--')) err(i + 4 + inner.indexOf('--'), "Comment must not contain '--'");
      if (inner.endsWith('-')) err(end - 1, "Comment must not end with '--->'");
      i = end + 3;
      continue;
    }
    // CDATA
    if (text.startsWith('<![CDATA[', i)) {
      const end = text.indexOf(']]>', i + 9);
      if (end < 0) { err(i, 'Unclosed CDATA section — expected ]]>'); break; }
      if (stack.length === 0) err(i, 'CDATA sections are only allowed inside an element');
      i = end + 3;
      continue;
    }
    // DOCTYPE
    if (/^<!DOCTYPE\b/i.test(text.slice(i, i + 10))) {
      if (rootSeen || stack.length) err(i, 'DOCTYPE must appear before the root element');
      if (sawDoctype) err(i, 'Only one DOCTYPE declaration is allowed');
      sawDoctype = true;
      let j = i + 9;
      let inSubset = false;
      let quote = '';
      let closed = false;
      while (j < n) {
        const ch = text[j];
        if (quote) { if (ch === quote) quote = ''; j++; continue; }
        if (ch === '"' || ch === "'") { quote = ch; j++; continue; }
        if (ch === '[') { inSubset = true; j++; continue; }
        if (ch === ']') { inSubset = false; j++; continue; }
        if (ch === '>' && !inSubset) { closed = true; j++; break; }
        j++;
      }
      if (!closed) { err(i, 'Unclosed DOCTYPE declaration'); break; }
      i = j;
      continue;
    }
    // Declaration / processing instruction
    if (text.startsWith('<?', i)) {
      const end = text.indexOf('?>', i + 2);
      if (end < 0) { err(i, 'Unclosed processing instruction — expected ?>'); break; }
      const target = readName(i + 2);
      if (!target) err(i + 2, 'Processing instruction is missing a target name');
      else if (target.toLowerCase() === 'xml') {
        if (target !== 'xml') err(i + 2, 'XML declaration must be written in lowercase: <?xml');
        if (i !== 0) err(i, 'The XML declaration must be the very first thing in the document');
        else if (stack.length || rootSeen) err(i, 'The XML declaration must come before the root element');
      }
      i = end + 2;
      continue;
    }
    // Other markup declaration (<!ENTITY etc. outside DOCTYPE)
    if (text.startsWith('<!', i)) {
      const end = text.indexOf('>', i + 2);
      err(i, 'Markup declaration is not allowed here — declarations such as <!ENTITY> belong inside a DOCTYPE');
      i = end < 0 ? n : end + 1;
      continue;
    }
    // Closing tag
    if (text[i + 1] === '/') {
      const name = readName(i + 2);
      if (!name) { err(i, 'Malformed closing tag'); i += 2; continue; }
      let j = i + 2 + name.length;
      while (j < n && /\s/.test(text[j])) j++;
      if (text[j] !== '>') {
        err(j, `Expected '>' after </${name}>`);
        const gt = text.indexOf('>', j);
        j = gt < 0 ? n : gt;
      }
      i = j + 1;
      if (stack.length === 0) {
        err(i - 1, `Unexpected closing tag </${name}> — no element is open`);
        continue;
      }
      const top = stack[stack.length - 1];
      if (top.name !== name) {
        err(i - 1 - (name.length + 2), `Mismatched closing tag: expected </${top.name}> but found </${name}>`);
        // Try to recover: pop until we find a matching open tag, else pop one.
        const at = stack.map((f) => f.name).lastIndexOf(name);
        if (at >= 0) stack.length = at; else stack.pop();
      } else {
        stack.pop();
      }
      if (stack.length === 0 && rootSeen) rootClosed = true;
      continue;
    }
    // Opening tag
    const name = readName(i + 1);
    if (!name) {
      err(i + 1, `Unexpected '<' — a tag name must start with a letter or underscore`);
      i++;
      continue;
    }
    if (stack.length === 0) {
      if (rootClosed) {
        err(i, `Multiple root elements: <${name}> appears after the root element <${stats.root}> already closed`);
      } else if (rootSeen) {
        err(i, `Multiple root elements: <${name}> appears after <${stats.root}>`);
      } else {
        stats.root = name;
      }
      rootSeen = true;
    }
    let j = i + 1 + name.length;
    const attrs: Array<{ name: string; value: string; idx: number }> = [];
    const seenAttrs = new Set<string>();
    let selfClose = false;
    let tagClosed = false;
    while (j < n) {
      while (j < n && /\s/.test(text[j])) j++;
      if (j >= n) break;
      if (text[j] === '>') { tagClosed = true; j++; break; }
      if (text[j] === '/' && text[j + 1] === '>') { selfClose = true; tagClosed = true; j += 2; break; }
      if (text[j] === '/') { err(j, `Unexpected '/' in <${name}>`); j++; continue; }
      if (text[j] === '<') { err(j, `Unexpected '<' inside <${name}> — close the tag with '>' first`); break; }
      const attrName = readName(j);
      if (!attrName) {
        err(j, `Unexpected character '${text[j]}' in <${name}> — attribute names must start with a letter or underscore`);
        j++;
        continue;
      }
      const attrIdx = j;
      j += attrName.length;
      while (j < n && /\s/.test(text[j])) j++;
      if (text[j] !== '=') {
        err(j, `Attribute ${attrName} is missing '= \"value\"' in <${name}>`);
        continue;
      }
      j++;
      while (j < n && /\s/.test(text[j])) j++;
      const q = text[j];
      if (q !== '"' && q !== "'") {
        err(j, `Attribute ${attrName} value must be quoted with " or ' in <${name}>`);
        // skip until whitespace or tag end
        while (j < n && !/[\s>]/.test(text[j])) j++;
        continue;
      }
      const valStart = j + 1;
      const valEnd = text.indexOf(q, valStart);
      if (valEnd < 0) {
        err(valStart, `Unclosed attribute value for ${attrName} in <${name}>`);
        j = n;
        break;
      }
      const value = text.slice(valStart, valEnd);
      if (value.includes('<')) err(valStart + value.indexOf('<'), `'<' is not allowed in attribute ${attrName} — use &lt;`);
      checkEntities(valStart, valEnd);
      if (seenAttrs.has(attrName)) err(attrIdx, `Duplicate attribute ${attrName} on <${name}>`);
      seenAttrs.add(attrName);
      attrs.push({ name: attrName, value, idx: attrIdx });
      j = valEnd + 1;
    }
    if (!tagClosed) {
      err(i, `Unclosed start tag <${name}> — missing '>'`);
      break;
    }
    i = j;

    stats.elements++;
    stats.attributes += attrs.length;

    // Namespace frame
    const parentNs = stack.length ? stack[stack.length - 1].ns : new Map<string, string>();
    const ns = new Map(parentNs);
    for (const a of attrs) {
      if (a.name === 'xmlns') {
        ns.set('', a.value);
        if (a.value) nsSet.add(a.value);
      } else if (a.name.startsWith('xmlns:')) {
        const prefix = a.name.slice(6);
        if (!prefix) err(a.idx, 'xmlns: prefix must not be empty');
        else {
          if (prefix === 'xml' && a.value !== 'http://www.w3.org/XML/1998/namespace') err(a.idx, 'The xml prefix is reserved and cannot be rebound');
          if (prefix === 'xmlns') err(a.idx, 'The xmlns prefix cannot be declared');
          ns.set(prefix, a.value);
          if (a.value) nsSet.add(a.value);
        }
      }
    }
    // Prefix checks (warnings — namespace-aware parsers would reject, but many
    // real-world files just forget the declaration)
    const elemPrefix = name.includes(':') ? name.slice(0, name.indexOf(':')) : '';
    if (elemPrefix && elemPrefix !== 'xml' && elemPrefix !== 'xmlns' && !ns.has(elemPrefix)) {
      warn(i - 1, `<${name}> uses prefix '${elemPrefix}' without an xmlns:${elemPrefix} declaration`);
    }
    for (const a of attrs) {
      if (a.name === 'xmlns' || a.name.startsWith('xmlns:') || !a.name.includes(':')) continue;
      const p = a.name.slice(0, a.name.indexOf(':'));
      if (p !== 'xml' && !ns.has(p)) warn(a.idx, `Attribute ${a.name} uses prefix '${p}' without an xmlns:${p} declaration`);
    }

    if (!selfClose) {
      stack.push({ name, idx: i - name.length - 1, ns });
      if (stack.length > stats.maxDepth) stats.maxDepth = stack.length;
    } else if (stack.length === 0) {
      rootClosed = true;
    }
  }

  if (stack.length) {
    for (let k = stack.length - 1; k >= 0; k--) {
      const f = stack[k];
      err(f.idx, `Unclosed element <${f.name}> — expected </${f.name}> before the end of the document`);
    }
    if (stack.length > 1) warnings.push({ ...posOf(stack[stack.length - 1].idx), message: `${stack.length - 1} child element(s) are still open at the end of the document` });
  }
  if (!rootSeen && !errors.some((e) => /root element/.test(e.message))) {
    err(Math.max(0, text.length - 1), 'No root element found — an XML document needs one top-level element');
  }
  if (!text.trim()) errors.splice(0, errors.length, { line: 1, col: 1, message: 'Paste some XML first' });

  stats.namespaces = [...nsSet].sort();
  return { ok: errors.length === 0, errors, warnings, stats };
}

/** Quick well-formedness check for other tools. */
export function isWellFormedXml(input: string): boolean {
  return validateXml(input).ok;
}

/** Count of tags by name — used for the element summary in the UI. */
export function xmlElementCounts(input: string): Array<{ name: string; count: number }> {
  const counts = new Map<string, number>();
  const re = /<([A-Za-z_][\w:.\-]*)(?=[\s/>])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) {
    if (m[1].toLowerCase() === 'xml') continue;
    counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
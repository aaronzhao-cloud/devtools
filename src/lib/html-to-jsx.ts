// HTML -> JSX converter (pure string processing, no DOM).
// Handles attribute renaming (class -> className, for -> htmlFor, ...), inline style string -> object,
// event handler attributes -> arrow functions, void elements / empty elements self-closing, raw
// <script>/<style> -> dangerouslySetInnerHTML, brace escaping in text and an optional function component wrapper.

export type HtmlToJsxOptions = {
  wrapper?: boolean;
  componentName?: string;
  indent?: string | number;
};

export type HtmlToJsxResult =
  | { ok: true; code: string; warnings: string[]; stats: { elements: number; attributes: number; renamed: number; events: number; styles: number } }
  | { ok: false; error: string };

const VOID_ELEMENTS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const INLINE_ELEMENTS = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'data', 'del', 'dfn', 'em', 'i', 'ins', 'kbd', 'mark', 'q', 'rp', 'rt', 'ruby', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr', 'img', 'br', 'button', 'input', 'label', 'select', 'textarea', 'output', 'svg', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'g', 'text', 'tspan']);
const PHRASING_ELEMENTS = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'data', 'del', 'dfn', 'em', 'i', 'ins', 'kbd', 'mark', 'q', 'rp', 'rt', 'ruby', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var']);
const BOOLEAN_ATTRS = new Set(['allowfullscreen', 'async', 'autofocus', 'autoplay', 'checked', 'controls', 'default', 'defer', 'disabled', 'formnovalidate', 'hidden', 'inert', 'ismap', 'itemscope', 'loop', 'multiple', 'muted', 'nomodule', 'novalidate', 'open', 'playsinline', 'readonly', 'required', 'reversed', 'selected']);
const ATTR_MAP: Record<string, string> = {
  'accept-charset': 'acceptCharset', 'accesskey': 'accessKey', 'allowfullscreen': 'allowFullScreen', 'autocapitalize': 'autoCapitalize',
  'autocomplete': 'autoComplete', 'autofocus': 'autoFocus', 'autoplay': 'autoPlay', 'cellpadding': 'cellPadding', 'cellspacing': 'cellSpacing',
  'charset': 'charSet', 'class': 'className', 'colspan': 'colSpan', 'contenteditable': 'contentEditable', 'contextmenu': 'contextMenu',
  'crossorigin': 'crossOrigin', 'datetime': 'dateTime', 'enctype': 'encType', 'enterkeyhint': 'enterKeyHint', 'fetchpriority': 'fetchPriority',
  'for': 'htmlFor', 'formaction': 'formAction', 'formmethod': 'formMethod', 'formnovalidate': 'formNoValidate', 'formtarget': 'formTarget',
  'frameborder': 'frameBorder', 'hreflang': 'hrefLang', 'http-equiv': 'httpEquiv', 'imagesizes': 'imageSizes', 'imagesrcset': 'imageSrcSet',
  'inputmode': 'inputMode', 'ismap': 'isMap', 'itemid': 'itemID', 'itemprop': 'itemProp', 'itemref': 'itemRef', 'itemscope': 'itemScope',
  'itemtype': 'itemType', 'maxlength': 'maxLength', 'mediagroup': 'mediaGroup', 'minlength': 'minLength', 'nomodule': 'noModule',
  'novalidate': 'noValidate', 'playsinline': 'playsInline', 'readonly': 'readOnly', 'referrerpolicy': 'referrerPolicy', 'rowspan': 'rowSpan',
  'spellcheck': 'spellCheck', 'srcdoc': 'srcDoc', 'srclang': 'srcLang', 'srcset': 'srcSet', 'tabindex': 'tabIndex', 'usemap': 'useMap',
  'colspan ': 'colSpan', 'classname': 'className', 'stroke-width': 'strokeWidth', 'stroke-linecap': 'strokeLinecap', 'stroke-linejoin': 'strokeLinejoin',
  'stroke-dasharray': 'strokeDasharray', 'stroke-dashoffset': 'strokeDashoffset', 'stroke-miterlimit': 'strokeMiterlimit', 'stroke-opacity': 'strokeOpacity',
  'fill-rule': 'fillRule', 'fill-opacity': 'fillOpacity', 'clip-rule': 'clipRule', 'clip-path': 'clipPath', 'stop-color': 'stopColor',
  'stop-opacity': 'stopOpacity', 'font-family': 'fontFamily', 'font-size': 'fontSize', 'text-anchor': 'textAnchor', 'dominant-baseline': 'dominantBaseline',
  'xlink:href': 'xlinkHref', 'xml:space': 'xmlSpace', 'xmlns:xlink': 'xmlnsXlink',
};
const EVENT_SUFFIX: Record<string, string> = {
  click: 'Click', dblclick: 'DoubleClick', change: 'Change', input: 'Input', submit: 'Submit', reset: 'Reset', focus: 'Focus', blur: 'Blur',
  keydown: 'KeyDown', keyup: 'KeyUp', keypress: 'KeyPress', mousedown: 'MouseDown', mouseup: 'MouseUp', mousemove: 'MouseMove', mouseover: 'MouseOver',
  mouseout: 'MouseOut', mouseenter: 'MouseEnter', mouseleave: 'MouseLeave', wheel: 'Wheel', scroll: 'Scroll', load: 'Load', error: 'Error',
  resize: 'Resize', contextmenu: 'ContextMenu', touchstart: 'TouchStart', touchmove: 'TouchMove', touchend: 'TouchEnd', touchcancel: 'TouchCancel',
  pointerdown: 'PointerDown', pointerup: 'PointerUp', pointermove: 'PointerMove', pointercancel: 'PointerCancel', dragover: 'DragOver',
  dragstart: 'DragStart', dragend: 'DragEnd', dragenter: 'DragEnter', dragleave: 'DragLeave', drop: 'Drop', copy: 'Copy', cut: 'Cut', paste: 'Paste',
  play: 'Play', pause: 'Pause', ended: 'Ended', animationend: 'AnimationEnd', transitionend: 'TransitionEnd',
};

export function toJsxAttrName(raw: string): string {
  const lower = raw.toLowerCase();
  if (/^(data|aria)-/.test(lower)) return lower;
  if (ATTR_MAP[lower]) return ATTR_MAP[lower];
  if (lower.startsWith('on')) {
    const suffix = lower.slice(2);
    if (EVENT_SUFFIX[suffix]) return 'on' + EVENT_SUFFIX[suffix];
    if (/^[a-z]+$/.test(suffix)) return 'on' + suffix.charAt(0).toUpperCase() + suffix.slice(1);
  }
  if (raw.includes('-')) {
    const parts = raw.split('-').filter(Boolean);
    return parts.map((p, idx) => {
      const lp = p.toLowerCase();
      if (idx === 0) return lp === 'ms' ? 'ms' : lp.charAt(0).toUpperCase() + lp.slice(1);
      return lp.charAt(0).toUpperCase() + lp.slice(1);
    }).join('');
  }
  return raw;
}

function cssPropToJs(prop: string): string {
  const p = prop.trim();
  if (p.startsWith('--')) return p;
  const lower = p.toLowerCase();
  if (lower.startsWith('-ms-')) {
    const parts = lower.slice(4).split('-');
    return 'ms' + parts.map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join('');
  }
  const vendor = /^-(webkit|moz|o)-/.exec(lower);
  if (vendor) {
    const prefix = vendor[1] === 'webkit' ? 'Webkit' : vendor[1] === 'moz' ? 'Moz' : 'O';
    const rest = lower.slice(vendor[0].length).split('-').filter(Boolean);
    return prefix + rest.map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join('');
  }
  const parts = lower.split('-').filter(Boolean);
  return parts.map((x, i) => (i === 0 ? x : x.charAt(0).toUpperCase() + x.slice(1))).join('');
}

function splitCssDecls(style: string): string[] {
  const out: string[] = [];
  let cur = '', depth = 0, q: string | null = null;
  for (const ch of style) {
    if (q) { cur += ch; if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ';' && depth === 0) { if (cur.trim()) out.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function jsSingleQuote(value: string): string {
  return "'" + value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'";
}

/** Convert an inline CSS declaration string to a JSX style object string (without outer braces). */
export function cssStyleToJsxObject(style: string): { object: string; count: number } {
  const entries: string[] = [];
  for (const decl of splitCssDecls(style)) {
    const idx = decl.indexOf(':');
    if (idx < 0) continue;
    const prop = decl.slice(0, idx).trim();
    const val = decl.slice(idx + 1).trim();
    if (!prop || !val) continue;
    const jsProp = cssPropToJs(prop);
    const key = jsProp.startsWith('--') ? jsSingleQuote(jsProp) : jsProp;
    entries.push(`${key}: ${jsSingleQuote(val)}`);
  }
  return { object: `{ ${entries.join(', ')} }`, count: entries.length };
}

function decodeAttrEntities(v: string): string {
  return v
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, '\u00A0')
    .replace(/&amp;/g, '&');
}

type ParsedAttr = { name: string; value: string | null; hasValue: boolean };

function parseStartTag(raw: string): { name: string; attrs: ParsedAttr[]; selfClosing: boolean } | null {
  const m = /^<\s*([a-zA-Z][a-zA-Z0-9:-]*)/.exec(raw);
  if (!m) return null;
  const name = m[1];
  let i = m[0].length;
  const attrs: ParsedAttr[] = [];
  const len = raw.length;
  while (i < len) {
    while (i < len && /\s/.test(raw[i])) i++;
    if (i >= len || raw[i] === '>') break;
    if (raw[i] === '/' && raw[i + 1] === '>') break;
    let j = i;
    while (j < len && !/[\s=/>]/.test(raw[j])) j++;
    const aname = raw.slice(i, j);
    if (!aname) { i++; continue; }
    i = j;
    while (i < len && /\s/.test(raw[i])) i++;
    if (raw[i] !== '=') { attrs.push({ name: aname, value: null, hasValue: false }); continue; }
    i++;
    while (i < len && /\s/.test(raw[i])) i++;
    let val = '';
    const q = raw[i];
    if (q === '"' || q === "'") {
      i++;
      const start = i;
      while (i < len && raw[i] !== q) i++;
      val = raw.slice(start, i);
      i++;
    } else {
      const start = i;
      while (i < len && !/[\s>]/.test(raw[i])) i++;
      val = raw.slice(start, i);
    }
    attrs.push({ name: aname, value: val, hasValue: true });
  }
  return { name, attrs, selfClosing: /\/\s*>$/.test(raw) };
}

type JsxNode =
  | { kind: 'text'; text: string }
  | { kind: 'expr'; text: string }
  | { kind: 'comment'; text: string }
  | { kind: 'element'; tag: string; attrs: string[]; children: JsxNode[]; selfClosing: boolean };

type RawTok =
  | { kind: 'start'; raw: string; name: string; selfClosing: boolean }
  | { kind: 'end'; raw: string; name: string }
  | { kind: 'text'; raw: string }
  | { kind: 'comment'; raw: string }
  | { kind: 'doctype'; raw: string }
  | { kind: 'raw'; raw: string; name: string };

function tokenizeHtml(input: string): RawTok[] {
  const s = input;
  const out: RawTok[] = [];
  let i = 0;
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    if (lt < 0) { out.push({ kind: 'text', raw: s.slice(i) }); break; }
    if (lt > i) out.push({ kind: 'text', raw: s.slice(i, lt) });
    if (s.startsWith('<!--', lt)) {
      const end = s.indexOf('-->', lt + 4);
      if (end < 0) { out.push({ kind: 'text', raw: s.slice(lt) }); break; }
      out.push({ kind: 'comment', raw: s.slice(lt + 4, end) });
      i = end + 3;
      continue;
    }
    if (s[lt + 1] === '!') {
      const end = s.indexOf('>', lt + 2);
      if (end < 0) { out.push({ kind: 'text', raw: s.slice(lt) }); break; }
      out.push({ kind: 'doctype', raw: s.slice(lt, end + 1) });
      i = end + 1;
      continue;
    }
    let j = lt + 1, q: string | null = null;
    while (j < s.length) {
      const c = s[j];
      if (q) { if (c === q) q = null; }
      else if (c === '"' || c === "'") q = c;
      else if (c === '>') break;
      j++;
    }
    if (j >= s.length) { out.push({ kind: 'text', raw: s.slice(lt) }); break; }
    const raw = s.slice(lt, j + 1);
    i = j + 1;
    if (/^<\s*\//.test(raw)) {
      const nm = /^<\s*\/\s*([a-zA-Z][a-zA-Z0-9:-]*)/.exec(raw);
      out.push({ kind: 'end', raw, name: nm ? nm[1] : '' });
      continue;
    }
    const parsed = parseStartTag(raw);
    if (!parsed) { out.push({ kind: 'text', raw }); continue; }
    const lower = parsed.name.toLowerCase();
    const selfClosing = parsed.selfClosing || VOID_ELEMENTS.has(lower);
    out.push({ kind: 'start', raw, name: parsed.name, selfClosing });
    if ((lower === 'script' || lower === 'style' || lower === 'textarea' || lower === 'pre') && !selfClosing) {
      const lowerSrc = s.toLowerCase();
      const re = new RegExp('<\\s*/\\s*' + lower + '\\s*>', 'g');
      re.lastIndex = i;
      const cm = re.exec(lowerSrc);
      const contentEnd = cm ? cm.index : s.length;
      out.push({ kind: 'raw', raw: s.slice(i, contentEnd), name: lower });
      if (cm) {
        out.push({ kind: 'end', raw: s.slice(cm.index, cm.index + cm[0].length), name: lower });
        i = cm.index + cm[0].length;
      } else i = s.length;
    }
  }
  return out;
}

function escapeJsxText(text: string): string {
  return text
    .replace(/\{/g, '&#123;')
    .replace(/\}/g, '&#125;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeTemplateLiteral(code: string): string {
  return code.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
}

function attrValueToJsx(name: string, value: string): string {
  if (/[{}]/.test(value)) return `{${jsSingleQuote(value)}}`;
  if (value.includes('"')) {
    if (!value.includes("'")) return `{${jsSingleQuote(value)}}`;
    return `{"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"}`;
  }
  return `"${value}"`;
}

function isEventAttr(lowerName: string): boolean {
  return /^on[a-z]+$/.test(lowerName) && lowerName !== 'once';
}

export function htmlToJsx(input: string, options: HtmlToJsxOptions = {}): HtmlToJsxResult {
  const src = String(input ?? '');
  if (!src.trim()) return { ok: false, error: 'Paste some HTML first — for example <div class="card"><h1>Hello</h1></div>.' };
  const indentUnit = typeof options.indent === 'number' ? ' '.repeat(Math.max(1, options.indent)) : (options.indent || '  ');
  const warnings: string[] = [];
  const stats = { elements: 0, attributes: 0, renamed: 0, events: 0, styles: 0 };

  const toks = tokenizeHtml(src);
  const roots: JsxNode[] = [];
  const stack: Array<{ tag: string; lower: string; attrs: string[]; children: JsxNode[]; selfClosing: boolean }> = [];
  let elementCount = 0;
  const pushNode = (node: JsxNode) => {
    if (stack.length) stack[stack.length - 1].children.push(node);
    else roots.push(node);
  };
  const autoCloseFor = (lower: string) => {
    if (!stack.length) return;
    const top = stack[stack.length - 1].lower;
    if (top === 'p' && ['p', 'div', 'section', 'article', 'ul', 'ol', 'table', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'hr', 'form'].includes(lower)) {
      const popped = stack.pop()!;
      pushNode({ kind: 'element', tag: popped.tag, attrs: popped.attrs, children: popped.children, selfClosing: popped.selfClosing });
    }
    if (top === 'li' && lower === 'li') {
      const popped = stack.pop()!;
      pushNode({ kind: 'element', tag: popped.tag, attrs: popped.attrs, children: popped.children, selfClosing: popped.selfClosing });
    }
    if ((top === 'td' || top === 'th') && (lower === 'td' || lower === 'th' || lower === 'tr')) {
      const popped = stack.pop()!;
      pushNode({ kind: 'element', tag: popped.tag, attrs: popped.attrs, children: popped.children, selfClosing: popped.selfClosing });
    }
    if (top === 'tr' && lower === 'tr') {
      const popped = stack.pop()!;
      pushNode({ kind: 'element', tag: popped.tag, attrs: popped.attrs, children: popped.children, selfClosing: popped.selfClosing });
    }
    if (top === 'option' && (lower === 'option' || lower === 'optgroup')) {
      const popped = stack.pop()!;
      pushNode({ kind: 'element', tag: popped.tag, attrs: popped.attrs, children: popped.children, selfClosing: popped.selfClosing });
    }
  };

  let skipRawFor: string | null = null;
  let pendingRawFor: string | null = null;
  for (let ti = 0; ti < toks.length; ti++) {
    const tok = toks[ti];
    if (tok.kind === 'doctype') { warnings.push('Removed <!DOCTYPE> — JSX does not use a doctype declaration.'); continue; }
    if (tok.kind === 'comment') {
      const clean = tok.raw.replace(/\*\//g, '* /').trim();
      pushNode({ kind: 'comment', text: clean });
      continue;
    }
    if (tok.kind === 'text') {
      let raw = tok.raw;
      const collapsed = raw.replace(/\s+/g, ' ');
      if (!collapsed.trim()) {
        if (collapsed === ' ' || collapsed.includes(' ')) {
          if (stack.length) {
            // Keep a single space only when it separates inline content; handled at render time via marker.
            const parent = stack[stack.length - 1];
            parent.children.push({ kind: 'text', text: ' ' });
          }
        }
        continue;
      }
      pushNode({ kind: 'text', text: escapeJsxText(collapsed) });
      continue;
    }
    if (tok.kind === 'raw') {
      // Handled below by the start-tag element; store for the parent element currently being built.
      pendingRawFor = tok.name;
      if (stack.length) {
        const parent = stack[stack.length - 1];
        if (tok.name === 'script' || tok.name === 'style') {
          const code = tok.raw.replace(/<\/script\s*>/gi, '<\\/script>');
          parent.children.push({ kind: 'expr', text: `dangerouslySetInnerHTML={{ __html: \`${escapeTemplateLiteral(code)}\` }}` });
          warnings.push(`Converted inline <${tok.name}> content to dangerouslySetInnerHTML — review it or move the code to an external file.`);
        } else if (tok.name === 'textarea') {
          if (tok.raw.trim()) parent.children.push({ kind: 'text', text: escapeJsxText(tok.raw.replace(/\s+/g, ' ').trim()) });
          warnings.push('<textarea> content becomes JSX children — in React use defaultValue or value instead.');
        } else {
          parent.children.push({ kind: 'text', text: escapeJsxText(tok.raw) });
        }
      }
      void skipRawFor; void pendingRawFor; skipRawFor = null; pendingRawFor = null;
      continue;
    }
    if (tok.kind === 'start') {
      autoCloseFor(tok.name.toLowerCase());
      const parsed = parseStartTag(tok.raw);
      if (!parsed) continue;
      elementCount++;
      const lowerTag = parsed.name.toLowerCase();
      const attrs: string[] = [];
      let sawDanger = false;
      for (const a of parsed.attrs) {
        stats.attributes++;
        const lowerName = a.name.toLowerCase();
        if (lowerTag === 'script' || lowerTag === 'style') {
          if (lowerName === 'type' && a.value && /javascript|css|module/i.test(a.value)) continue;
          if (lowerName === 'language') continue;
        }
        if (lowerName === 'xmlns' && lowerTag !== 'svg') continue;
        if (lowerName === 'dangerouslysetinnerhtml') continue;
        const jsxName = toJsxAttrName(a.name);
        if (jsxName !== a.name) stats.renamed++;
        if (a.name !== jsxName && jsxName.toLowerCase() === 'classname') stats.renamed = stats.renamed; // already counted
        if (lowerName === 'style' && a.hasValue && a.value) {
          const { object, count } = cssStyleToJsxObject(a.value);
          stats.styles++;
          attrs.push(`${jsxName}={${object}}`);
          continue;
        }
        if (isEventAttr(lowerName)) {
          stats.events++;
          const handler = (a.value ?? '').trim();
          if (jsxName === 'onDoubleClick') attrs.push(`onDoubleClick={${handler ? `() => { ${handler} }` : 'undefined'}}`);
          else attrs.push(`${jsxName}={${handler ? `() => { ${handler} }` : 'undefined'}}`);
          continue;
        }
        if (!a.hasValue || a.value === null) {
          if (BOOLEAN_ATTRS.has(lowerName)) attrs.push(jsxName);
          else if (/^(data|aria)-/.test(lowerName)) attrs.push(`${jsxName}=""`);
          else attrs.push(jsxName);
          continue;
        }
        let val = a.value;
        if (val === a.name && BOOLEAN_ATTRS.has(lowerName)) { attrs.push(jsxName); continue; }
        if (BOOLEAN_ATTRS.has(lowerName) && val === '') { attrs.push(jsxName); continue; }
        if (lowerTag === 'input' && lowerName === 'value' && !parsed.attrs.some((x) => x.name.toLowerCase() === 'onchange' || x.name.toLowerCase() === 'oninput')) {
          attrs.push(`defaultValue=${attrValueToJsx(jsxName, decodeAttrEntities(val))}`);
          warnings.push('Renamed <input value> to defaultValue because no onChange handler was present — add onChange to make it controlled.');
          continue;
        }
        attrs.push(`${jsxName}=${attrValueToJsx(jsxName, decodeAttrEntities(val))}`);
      }
      if (parsed.selfClosing || VOID_ELEMENTS.has(lowerTag)) {
        pushNode({ kind: 'element', tag: parsed.name, attrs, children: [], selfClosing: true });
      } else {
        stack.push({ tag: parsed.name, lower: lowerTag, attrs, children: [], selfClosing: false });
      }
      continue;
    }
    if (tok.kind === 'end') {
      const lower = tok.name.toLowerCase();
      const openIdx = [...stack].reverse().findIndex((x) => x.lower === lower);
      if (openIdx < 0) {
        if (lower && !['html', 'head', 'body'].includes(lower)) warnings.push(`Ignored a stray closing tag </${tok.name}>.`);
        continue;
      }
      let popped: (typeof stack)[number] | null = null;
      for (let k = 0; k <= openIdx; k++) {
        const p = stack.pop()!;
        if (k === openIdx) popped = p;
        else {
          warnings.push(`Auto-closed <${p.lower}> before </${tok.name}>.`);
          pushNode({ kind: 'element', tag: p.tag, attrs: p.attrs, children: p.children, selfClosing: false });
        }
      }
      if (popped) pushNode({ kind: 'element', tag: popped.tag, attrs: popped.attrs, children: popped.children, selfClosing: false });
      continue;
    }
  }
  while (stack.length) {
    const p = stack.pop()!;
    if (!['html', 'head', 'body'].includes(p.lower)) warnings.push(`Auto-closed unclosed <${p.lower}> at the end of the input.`);
    pushNode({ kind: 'element', tag: p.tag, attrs: p.attrs, children: p.children, selfClosing: p.selfClosing });
  }
  if (!elementCount) return { ok: false, error: 'No HTML elements found — paste markup such as <div class="card">...</div>.' };
  stats.elements = elementCount;

  // Normalize child lists: drop whitespace-only text at boundaries, convert inner whitespace-only text to {' '}.
  const normalizeChildren = (children: JsxNode[]): JsxNode[] => {
    const kept: JsxNode[] = [];
    for (let i = 0; i < children.length; i++) {
      const c = children[i];
      if (c.kind === 'element') c.children = normalizeChildren(c.children);
      if (c.kind === 'text') {
        if (c.text === ' ') {
          const prev = kept[kept.length - 1];
          const next = children[i + 1];
          if (!prev || !next) continue;
          const textual = (n: JsxNode): boolean => n.kind === 'text' || (n.kind === 'element' && PHRASING_ELEMENTS.has(n.tag.toLowerCase()));
          if (textual(prev) && textual(next)) kept.push({ kind: 'expr', text: "' '" });
          continue;
        }
        kept.push(c);
      } else kept.push(c);
    }
    return kept;
  };
  const normRoots = normalizeChildren(roots);
  const firstElem = normRoots.find((n) => n.kind !== 'text' || n.text.trim());
  if (!firstElem) return { ok: false, error: 'No HTML elements found — paste markup such as <div class="card">...</div>.' };

  const isInlineOnly = (node: JsxNode): boolean => {
    if (node.kind === 'text' || node.kind === 'expr') return true;
    if (node.kind === 'comment') return false;
    if (!INLINE_ELEMENTS.has(node.tag.toLowerCase())) return false;
    return true;
  };

  const renderAttrs = (attrs: string[]): string => (attrs.length ? ' ' + attrs.join(' ') : '');

  const renderInline = (node: JsxNode): string => {
    if (node.kind === 'text') return node.text;
    if (node.kind === 'expr') return node.text === "' '" ? "{' '}" : node.text.startsWith('dangerously') ? '' : `{${node.text}}`;
    if (node.kind === 'comment') return `{/* ${node.text} */}`;
    const open = `<${node.tag}${renderAttrs(node.attrs)}`;
    if (node.selfClosing || node.children.length === 0) return `${open} />`;
    return `${open}>${node.children.map(renderInline).join('')}</${node.tag}>`;
  };

  const render = (node: JsxNode, depth: number): string[] => {
    const pad = indentUnit.repeat(depth);
    if (node.kind === 'text') return [pad + node.text.trim()];
    if (node.kind === 'comment') return [pad + `{/* ${node.text} */}`];
    if (node.kind === 'expr') return [pad + (node.text === "' '" ? "{' '}" : node.text)];
    const open = `<${node.tag}${renderAttrs(node.attrs)}`;
    if (node.selfClosing) return [pad + open + ' />'];
    // dangerouslySetInnerHTML is stored as a single expr child: render as attributes on the tag.
    const onlyDanger = node.children.length === 1 && node.children[0].kind === 'expr' && node.children[0].text.startsWith('dangerously');
    if (onlyDanger) {
      return [pad + open + ' ' + node.children[0].text + ' />'];
    }
    if (node.children.length === 0) return [pad + open + `></${node.tag}>`];
    const allInline = node.children.every(isInlineOnly);
    const inlineText = allInline ? node.children.map(renderInline).join('') : '';
    if (allInline && inlineText.length + pad.length + open.length + node.tag.length + 4 <= 110 && !inlineText.includes('\n')) {
      return [pad + open + '>' + inlineText + `</${node.tag}>`];
    }
    const lines: string[] = [pad + open + '>'];
    for (const c of node.children) lines.push(...render(c, depth + 1));
    lines.push(pad + `</${node.tag}>`);
    return lines;
  };

  let bodyLines: string[] = [];
  const elemRoots = normRoots.filter((n) => !(n.kind === 'text' && !n.text.trim()));
  if (elemRoots.length === 1 && elemRoots[0].kind === 'element') {
    bodyLines = render(elemRoots[0], 0);
  } else {
    bodyLines.push('<>');
    for (const n of elemRoots) bodyLines.push(...render(n, 1));
    bodyLines.push('</>');
    warnings.push('The input has multiple top-level nodes — wrapped them in a JSX fragment (<> ... </>).');
  }

  let code = bodyLines.join('\n') + '\n';
  if (options.wrapper) {
    let name = options.componentName?.trim() || 'Component';
    if (!/^[A-Z][A-Za-z0-9]*$/.test(name)) {
      warnings.push(`Component name "${name}" is not a valid PascalCase identifier — used "Component" instead.`);
      name = 'Component';
    }
    const inner = bodyLines.map((l) => indentUnit + indentUnit + l).join('\n');
    code = `export default function ${name}() {\n${indentUnit}return (\n${inner}\n${indentUnit});\n}\n`;
  }
  return { ok: true, code, warnings, stats };
}
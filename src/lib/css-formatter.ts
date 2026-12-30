// Pure structures CSS formatter / minifier used by the codetiny CSS Formatter.
// No DOM APIs: deterministic, unit-testable in Node. The older exports in
// src/lib/markup.ts stay untouched for the HTML minifier and legacy tests.

export type CssMode = 'format' | 'min';
export type CssIndent = '2' | '4' | 'tab';

export interface CssFormatOptions {
  mode?: CssMode;
  indent?: CssIndent;
  selectorPerLine?: boolean;
  blankLineBetweenRules?: boolean;
  sortProperties?: boolean;
  stripComments?: boolean;
  keepLicenseComments?: boolean;
}

export interface CssProblem {
  message: string;
  line: number;
  column: number;
  position: number;
  length: number;
}

export interface CssStats {
  rules: number;
  declarations: number;
  selectors: number;
  atRules: number;
  comments: number;
  inputBytes: number;
  outputBytes: number;
  inputLines: number;
  outputLines: number;
  savedPercent: number;
}

export interface CssFormatSuccess {
  ok: true;
  output: string;
  stats: CssStats;
  ms: number;
}

export interface CssFormatFailure {
  ok: false;
  message: string;
  line: number;
  column: number;
  position: number;
  snippet: string;
  problems: CssProblem[];
}

export type CssFormatResult = CssFormatSuccess | CssFormatFailure;

type TokenType = 'comment' | 'string' | 'punct' | 'word';

interface Token {
  type: TokenType;
  value: string;
  start: number;
  spaceBefore: boolean;
}

type Item =
  | { type: 'comment'; token: Token }
  | { type: 'statement'; tokens: Token[] }
  | { type: 'block'; prelude: Token[]; children: Item[]; open: Token };

const PUNCT = new Set('{};:,()[]>~+*|^$=!'.split(''));
const WRAPPER_AT = /^@(media|supports|keyframes|-webkit-keyframes|layer|container|document|scope|starting-style)\b/i;
const DECL_AT = /^@(font-face|page|property|counter-style|viewport|-ms-viewport)\b/i;

export function cssLineColumnAt(text: string, position: number): { line: number; column: number } {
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

export function cssErrorSnippet(text: string, position: number, radius = 2): string {
  const { line, column } = cssLineColumnAt(text, position);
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

function byteLength(s: string): number {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
  return unescape(encodeURIComponent(s)).length;
}

function countLines(s: string): number {
  if (!s) return 0;
  return s.split(/\r?\n/).length;
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && performance.now) return performance.now();
  return Date.now();
}

function makeProblem(text: string, position: number, message: string, length = 1): CssProblem {
  const { line, column } = cssLineColumnAt(text, position);
  return { message, line, column, position, length };
}

interface TokenizeResult {
  tokens: Token[];
  problems: CssProblem[];
}

function tokenize(css: string): TokenizeResult {
  const tokens: Token[] = [];
  const problems: CssProblem[] = [];
  let i = 0;
  const n = css.length;
  let pendingWs = false;

  while (i < n) {
    const c = css[i];
    if (/\s/.test(c)) {
      pendingWs = true;
      i++;
      continue;
    }
    if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      if (end === -1) {
        problems.push(makeProblem(css, i, 'Unclosed comment: missing */.', Math.max(2, n - i)));
        tokens.push({ type: 'comment', value: css.slice(i), start: i, spaceBefore: pendingWs });
        pendingWs = false;
        i = n;
        break;
      }
      tokens.push({ type: 'comment', value: css.slice(i, end + 2), start: i, spaceBefore: pendingWs });
      pendingWs = false;
      i = end + 2;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let closed = false;
      while (j < n) {
        if (css[j] === '\\') {
          j += 2;
          continue;
        }
        if (css[j] === c) {
          closed = true;
          j++;
          break;
        }
        if (css[j] === '\n' || css[j] === '\r') break;
        j++;
      }
      if (!closed) {
        problems.push(makeProblem(css, i, 'Unclosed string: missing closing ' + c + '.', Math.max(1, j - i)));
        // Consume the rest of the line only, so later braces still get checked.
        tokens.push({ type: 'string', value: css.slice(i, j), start: i, spaceBefore: pendingWs });
        pendingWs = false;
        i = j;
        continue;
      }
      tokens.push({ type: 'string', value: css.slice(i, j), start: i, spaceBefore: pendingWs });
      pendingWs = false;
      i = j;
      continue;
    }
    if (PUNCT.has(c)) {
      tokens.push({ type: 'punct', value: c, start: i, spaceBefore: pendingWs });
      pendingWs = false;
      i++;
      continue;
    }
    let j = i;
    while (
      j < n &&
      !/\s/.test(css[j]) &&
      !PUNCT.has(css[j]) &&
      !(css[j] === '/' && css[j + 1] === '*')
    ) {
      j++;
    }
    if (j === i) j++;
    tokens.push({ type: 'word', value: css.slice(i, j), start: i, spaceBefore: pendingWs });
    pendingWs = false;
    i = j;
  }
  return { tokens, problems };
}

function validate(tokens: Token[], css: string, lexical: CssProblem[]): CssProblem[] {
  const problems = [...lexical];
  const stack: Array<{ char: ')' | ']' | '}'; token: Token }> = [];
  const pairs: Record<string, ')' | ']' | '}'> = { '(': ')', '[': ']', '{': '}' };
  const names: Record<string, string> = { ')': 'parenthesis', ']': 'bracket', '}': 'brace' };
  for (const t of tokens) {
    if (t.type !== 'punct') continue;
    if (t.value === '(' || t.value === '[' || t.value === '{') {
      stack.push({ char: pairs[t.value], token: t });
      continue;
    }
    if (t.value === ')' || t.value === ']' || t.value === '}') {
      if (!stack.length) {
        const label = names[t.value];
        const msg = t.value === '}'
          ? 'Unexpected closing brace }: nothing is open.'
          : `Unexpected closing ${label} ${t.value}: nothing is open.`;
        problems.push(makeProblem(css, t.start, msg));
        continue;
      }
      const top = stack[stack.length - 1];
      if (top.char === t.value) {
        stack.pop();
        continue;
      }
      const label = names[t.value];
      const msg = t.value === '}'
        ? 'Unexpected closing brace }: check the braces above it.'
        : `Unexpected closing ${label} ${t.value}: check the brackets above it.`;
      problems.push(makeProblem(css, t.start, msg));
      // If a matching opener exists deeper in the stack, unwind to it so the
      // remaining checks do not cascade into noise.
      let match = -1;
      for (let k = stack.length - 1; k >= 0; k--) {
        if (stack[k].char === t.value) {
          match = k;
          break;
        }
      }
      if (match >= 0) stack.length = match;
    }
  }
  for (const open of stack) {
    const char = open.token.value;
    let msg: string;
    if (char === '{') msg = 'Unbalanced braces: this { has no matching }.';
    else if (char === '(') msg = 'Unclosed parenthesis: this ( has no matching ).';
    else msg = 'Unclosed bracket: this [ has no matching ].';
    problems.push(makeProblem(css, open.token.start, msg));
  }
  const lexicalKeys = new Set(lexical.map((p) => `${p.position}:${p.message}`));
  // Report lexical problems (unclosed string/comment) first, then structural
  // problems in source order, so `"oops }` explains the missing quote instead
  // of only complaining about the brace the quote swallowed.
  const ordered = [
    ...problems.filter((p) => lexicalKeys.has(`${p.position}:${p.message}`)),
    ...problems
      .filter((p) => !lexicalKeys.has(`${p.position}:${p.message}`))
      .sort((a, b) => a.position - b.position || a.message.localeCompare(b.message)),
  ];
  const seen = new Set<string>();
  return ordered.filter((p) => {
    const key = `${p.position}:${p.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function parseItems(tokens: Token[]): Item[] {
  let idx = 0;
  const parseBlock = (stopAtBrace: boolean): Item[] => {
    const items: Item[] = [];
    let buf: Token[] = [];
    while (idx < tokens.length) {
      const t = tokens[idx];
      if (t.type === 'comment' && buf.length === 0) {
        items.push({ type: 'comment', token: t });
        idx++;
        continue;
      }
      if (t.type === 'punct' && t.value === '{') {
        idx++;
        const children = parseBlock(true);
        items.push({ type: 'block', prelude: buf, children, open: t });
        buf = [];
        continue;
      }
      if (t.type === 'punct' && t.value === '}') {
        idx++;
        if (buf.length) {
          items.push({ type: 'statement', tokens: buf });
          buf = [];
        }
        if (stopAtBrace) return items;
        continue;
      }
      if (t.type === 'punct' && t.value === ';') {
        idx++;
        if (buf.length) {
          items.push({ type: 'statement', tokens: buf });
          buf = [];
        }
        continue;
      }
      buf.push(t);
      idx++;
    }
    if (buf.length) items.push({ type: 'statement', tokens: buf });
    return items;
  };
  return parseBlock(false);
}

function firstTopLevelColon(tokens: Token[]): number {
  let paren = 0;
  let bracket = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === 'comment') continue;
    if (t.type === 'punct') {
      if (t.value === '(') paren++;
      else if (t.value === ')') paren = Math.max(0, paren - 1);
      else if (t.value === '[') bracket++;
      else if (t.value === ']') bracket = Math.max(0, bracket - 1);
      else if (t.value === ':' && paren === 0 && bracket === 0) return i;
    }
  }
  return -1;
}

function startsWithAt(tokens: Token[]): boolean {
  const first = tokens.find((t) => t.type !== 'comment');
  return !!first && first.type === 'word' && first.value.startsWith('@');
}

function stripLeadingComments(tokens: Token[]): Token[] {
  let i = 0;
  while (i < tokens.length && tokens[i].type === 'comment') i++;
  return tokens.slice(i);
}

function isDeclarationTokens(tokens: Token[]): boolean {
  const clean = stripLeadingComments(tokens);
  if (!clean.length || startsWithAt(clean)) return false;
  return firstTopLevelColon(clean) > 0;
}

function needsSpace(
  prev: Token | null,
  cur: Token,
  next: Token | null,
  parenDepth: number,
): boolean {
  if (!prev) return false;
  if (cur.type === 'comment' || prev.type === 'comment') return true;
  if (cur.type === 'punct') {
    switch (cur.value) {
      case ',':
      case ')':
      case ']':
      case ';':
      case '.':
        return false;
      case ':':
        return false;
      case '!':
        return prev.value !== '(' && prev.value !== '[';
      case '>':
      case '~':
      case '+':
      case '*':
        return prev.value !== '(' && prev.value !== '[';
      case '(':
        if (prev.type === 'word') {
          if (prev.value.startsWith('@')) return true;
          if (/^(and|or|not|only)$/i.test(prev.value)) return true;
        }
        return false;
      case '[':
        return false;
      default:
        return false;
    }
  }
  // cur is word or string
  if (prev.type === 'punct') {
    switch (prev.value) {
      case '(':
      case '[':
      case ':':
      case '!':
        return false;
      case ',':
      case ';':
      case '>':
      case '~':
      case '+':
      case '*':
      case ')':
      case ']':
        return true;
      default:
        return false;
    }
  }
  return true;
}

function formatTokens(tokens: Token[], mode: 'prelude' | 'value'): string {
  let out = '';
  let prev: Token | null = null;
  let parenDepth = 0;
  let spaceAfterColon = false;
  for (let i = 0; i < tokens.length; i++) {
    const cur = tokens[i];
    const next = i + 1 < tokens.length ? tokens[i + 1] : null;
    if (cur.type === 'comment') {
      if (out && !out.endsWith(' ')) out += ' ';
      out += cur.value.trim();
      prev = cur;
      continue;
    }
    let space = needsSpace(prev, cur, next, parenDepth);
    if (spaceAfterColon && cur.type !== 'punct') {
      space = true;
    }
    // Preserve the descendant-selector space in `a :hover` while keeping
    // padded declaration colons tight.
    if (cur.type === 'punct' && cur.value === ':' && mode === 'prelude' && cur.spaceBefore && prev) {
      space = true;
    }
    if (space && out && !out.endsWith(' ') && !out.endsWith('\n')) out += ' ';
    out += cur.value;

    if (cur.type === 'punct') {
      if (cur.value === '(') parenDepth++;
      else if (cur.value === ')') parenDepth = Math.max(0, parenDepth - 1);
      if (cur.value === ':') {
        const prevWord = prev && prev.type === 'word';
        const nextFollowedByParen = next && next.type === 'punct' && next.value === '(';
        spaceAfterColon = mode === 'prelude' && parenDepth > 0 && !!prevWord && !nextFollowedByParen && !!next;
      } else {
        spaceAfterColon = false;
      }
    } else {
      spaceAfterColon = false;
    }
    prev = cur;
  }
  return out.trim();
}

function splitTopCommas(tokens: Token[]): Token[][] {
  const parts: Token[][] = [];
  let buf: Token[] = [];
  let paren = 0;
  let bracket = 0;
  for (const t of tokens) {
    if (t.type === 'punct') {
      if (t.value === '(') paren++;
      else if (t.value === ')') paren = Math.max(0, paren - 1);
      else if (t.value === '[') bracket++;
      else if (t.value === ']') bracket = Math.max(0, bracket - 1);
      else if (t.value === ',' && paren === 0 && bracket === 0) {
        if (buf.length) parts.push(buf);
        buf = [];
        continue;
      }
    }
    buf.push(t);
  }
  if (buf.length) parts.push(buf);
  return parts;
}

function isNestedPseudo(tokens: Token[]): boolean {
  const colon = firstTopLevelColon(tokens);
  if (colon < 0) return false;
  const before = tokens.slice(0, colon).map((t) => t.value).join('');
  if (!/^[a-zA-Z][\w-]*$/.test(before)) return true;
  const after = tokens.slice(colon + 1).map((t) => t.value).join('').trim();
  if (!/^[a-zA-Z-]+/.test(after)) return true;
  const name = after.match(/^[a-zA-Z-]+/)![0].toLowerCase();
  return /^(hover|focus|focus-visible|focus-within|active|visited|link|target|disabled|enabled|checked|indeterminate|required|optional|valid|invalid|first-child|last-child|only-child|first-of-type|last-of-type|nth-child|nth-last-child|nth-of-type|nth-last-of-type|empty|root|not|is|where|has|before|after|first-line|first-letter|placeholder|selection|marker|backdrop|part|slotted|defined|lang|dir|any-link|placeholder-shown|read-only|read-write|autofill|user-invalid|user-valid|open|modal|popover-open)$/.test(name);
}

function blockKind(prelude: Token[], parent: 'root' | 'rule' | 'wrapper' | 'decl'): 'wrapper' | 'decl' | 'rule' {
  const clean = stripLeadingComments(prelude);
  const head = formatTokens(clean, 'prelude');
  if (head.startsWith('@')) {
    if (DECL_AT.test(head)) return 'decl';
    if (WRAPPER_AT.test(head)) return 'wrapper';
    return 'wrapper';
  }
  if (parent === 'rule' || parent === 'decl') {
    if (head.startsWith('--') && firstTopLevelColon(clean) >= 0) return 'decl';
    if (head.startsWith('--')) return 'decl';
    if (isDeclarationTokens(clean) && !isNestedPseudo(clean)) return 'decl';
    return 'rule';
  }
  return 'rule';
}

function sortDeclarationRuns(children: Item[]): Item[] {
  const out: Item[] = [];
  let run: Array<{ item: Item; key: string }> = [];
  const flush = () => {
    if (!run.length) return;
    if (run.length > 1) {
      run.sort((a, b) => a.key.localeCompare(b.key));
      for (const r of run) out.push(r.item);
    } else {
      out.push(run[0].item);
    }
    run = [];
  };
  for (const item of children) {
    if (item.type === 'statement' && isDeclarationTokens(item.tokens)) {
      const clean = stripLeadingComments(item.tokens);
      const colon = firstTopLevelColon(clean);
      const key = clean.slice(0, colon).map((t) => t.value).join('').trim().toLowerCase();
      run.push({ item, key });
      continue;
    }
    flush();
    out.push(item);
  }
  flush();
  return out;
}

interface RenderContext {
  indent: string;
  selectorPerLine: boolean;
  blankLineBetweenRules: boolean;
  sortProperties: boolean;
  stripComments: boolean;
}

function renderFormat(items: Item[], ctx: RenderContext, depth: number, parent: 'root' | 'rule' | 'wrapper' | 'decl'): string {
  const pad = ctx.indent.repeat(Math.max(0, depth));
  const parts: Array<{ text: string; isBlock: boolean }> = [];
  for (const item of items) {
    if (item.type === 'comment') {
      if (ctx.stripComments) continue;
      parts.push({ text: `${pad}${item.token.value.trim()}\n`, isBlock: false });
      continue;
    }
    if (item.type === 'statement') {
      const commentOnly = item.tokens.every((t) => t.type === 'comment');
      if (commentOnly) {
        if (!ctx.stripComments) parts.push({ text: `${pad}${item.tokens.map((t) => t.value).join(' ').trim()}\n`, isBlock: false });
        continue;
      }
      if (isDeclarationTokens(item.tokens)) {
        const clean = stripLeadingComments(item.tokens);
        const colon = firstTopLevelColon(clean);
        const prop = formatTokens(clean.slice(0, colon), 'value');
        const value = formatTokens(clean.slice(colon + 1), 'value');
        parts.push({ text: `${pad}${prop}: ${value};\n`, isBlock: false });
        continue;
      }
      parts.push({ text: `${pad}${formatTokens(item.tokens, 'prelude')};\n`, isBlock: false });
      continue;
    }
    // block
    const kind = blockKind(item.prelude, parent);
    const preludeClean = stripLeadingComments(item.prelude);
    const preludeHead = formatTokens(preludeClean, 'prelude');
    const preludeComments = item.prelude.length - preludeClean.length;
    let head: string;
    if (kind === 'rule' && ctx.selectorPerLine && preludeClean.length && !preludeHead.startsWith('@')) {
      const selectors = splitTopCommas(preludeClean).map((s) => formatTokens(s, 'prelude'));
      if (selectors.length > 1) {
        head = selectors.join(',\n' + pad);
      } else {
        head = preludeHead;
      }
    } else {
      head = preludeHead;
    }
    const children = ctx.sortProperties && (kind === 'rule' || kind === 'decl')
      ? sortDeclarationRuns(item.children)
      : item.children;
    const childText = renderFormat(children, ctx, depth + 1, kind);
    const hasRenderable = childText.length > 0;
    if (hasRenderable) {
      parts.push({ text: `${pad}${head} {\n${childText}${pad}}\n`, isBlock: true });
    } else {
      parts.push({ text: `${pad}${head} {}\n`, isBlock: true });
    }
    void preludeComments;
  }
  if (!ctx.blankLineBetweenRules) return parts.map((p) => p.text).join('');
  // Blank line between consecutive blocks at this level, never after the last item.
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    out.push(parts[i].text);
    if (parts[i].isBlock && parts[i + 1]) out.push('\n');
  }
  return out.join('');
}

function minifyTokens(tokens: Token[], mode: 'prelude' | 'value'): string {
  const kept = tokens.filter((t) => t.type !== 'comment' || t.value.startsWith('/*!'));
  let out = '';
  let prev: Token | null = null;
  for (let i = 0; i < kept.length; i++) {
    const cur = kept[i];
    let space = false;
    if (prev) {
      if (cur.type === 'comment' || prev.type === 'comment') space = false;
      else if (cur.type === 'punct' && cur.value === ':' && mode === 'prelude' && cur.spaceBefore) space = true;
      else if (
        (prev.type === 'word' || prev.type === 'string') &&
        (cur.type === 'word' || cur.type === 'string')
      ) space = true;
      else if (
        (prev.type === 'punct' && (prev.value === ')' || prev.value === ']')) &&
        (cur.type === 'word' || cur.type === 'string')
      ) space = true;
      else if (
        prev.type === 'punct' && prev.value === ')' &&
        cur.type === 'punct' && cur.value === '('
      ) space = false;
      else if (
        prev.type === 'word' && /^(and|or|not|only)$/i.test(prev.value) &&
        cur.type === 'punct' && cur.value === '('
      ) space = true;
      else if (
        cur.type === 'punct' && cur.value === '(' &&
        prev.type === 'word' && /^(and|or|not|only)$/i.test(prev.value)
      ) space = true;
    }
    if (space) out += ' ';
    out += cur.type === 'comment' ? cur.value : cur.value;
    prev = cur;
  }
  return out.trim();
}

function renderMin(items: Item[], parent: 'root' | 'rule' | 'wrapper' | 'decl', keepLicense: boolean): string {
  const rendered: Array<{ text: string; type: 'block' | 'statement' | 'comment'; atRule?: boolean }> = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.type === 'comment') {
      if (keepLicense && item.token.value.startsWith('/*!')) {
        rendered.push({ text: item.token.value.trim(), type: 'comment' });
      }
      continue;
    }
    if (item.type === 'statement') {
      const kept = item.tokens.filter((t) => keepLicense || t.type !== 'comment' || !t.value.startsWith('/*!'));
      const clean = kept.filter((t) => t.type !== 'comment' || t.value.startsWith('/*!'));
      if (!clean.some((t) => t.type !== 'comment')) {
        if (clean.length && keepLicense) {
          rendered.push({ text: clean.map((t) => t.value).join(''), type: 'comment' });
        }
        continue;
      }
      if (isDeclarationTokens(clean)) {
        const c = stripLeadingComments(clean);
        const colon = firstTopLevelColon(c);
        const prop = minifyTokens(c.slice(0, colon), 'value');
        const val = minifyTokens(c.slice(colon + 1), 'value');
        rendered.push({ text: `${prop}:${val}`, type: 'statement' });
      } else {
        rendered.push({
          text: minifyTokens(clean, 'prelude'),
          type: 'statement',
          atRule: startsWithAt(clean),
        });
      }
      continue;
    }
    const kind = blockKind(item.prelude, parent);
    const head = minifyTokens(stripLeadingComments(item.prelude), 'prelude');
    const children = renderMin(item.children, kind, keepLicense);
    rendered.push({ text: `${head}{${children}}`, type: 'block' });
  }
  let out = '';
  for (let i = 0; i < rendered.length; i++) {
    const r = rendered[i];
    out += r.text;
    if (r.type === 'statement') {
      const atRule = r.atRule;
      if (atRule) {
        out += ';';
      } else {
        let hasLater = false;
        for (let j = i + 1; j < rendered.length; j++) {
          if (rendered[j].type !== 'comment') {
            hasLater = true;
            break;
          }
        }
        if (hasLater) out += ';';
      }
    }
  }
  return out;
}

function countTopCommas(tokens: Token[]): number {
  let n = 0;
  let paren = 0;
  let bracket = 0;
  for (const t of tokens) {
    if (t.type !== 'punct') continue;
    if (t.value === '(') paren++;
    else if (t.value === ')') paren = Math.max(0, paren - 1);
    else if (t.value === '[') bracket++;
    else if (t.value === ']') bracket = Math.max(0, bracket - 1);
    else if (t.value === ',' && paren === 0 && bracket === 0) n++;
  }
  return n;
}

function computeStats(items: Item[], parent: 'root' | 'rule' | 'wrapper' | 'decl'): {
  rules: number;
  declarations: number;
  selectors: number;
  atRules: number;
  comments: number;
} {
  let rules = 0;
  let declarations = 0;
  let selectors = 0;
  let atRules = 0;
  let comments = 0;
  for (const item of items) {
    if (item.type === 'comment') {
      comments++;
      continue;
    }
    if (item.type === 'statement') {
      if (isDeclarationTokens(item.tokens)) declarations++;
      else if (startsWithAt(stripLeadingComments(item.tokens))) atRules++;
      continue;
    }
    const clean = stripLeadingComments(item.prelude);
    if (startsWithAt(clean)) {
      atRules++;
    } else {
      rules++;
      selectors += countTopCommas(clean) + 1;
    }
    const kind = blockKind(item.prelude, parent);
    const sub = computeStats(item.children, kind);
    rules += sub.rules;
    declarations += sub.declarations;
    selectors += sub.selectors;
    atRules += sub.atRules;
    comments += sub.comments;
  }
  return { rules, declarations, selectors, atRules, comments };
}

export function formatCssDocument(css: string, options: CssFormatOptions = {}): CssFormatResult {
  const started = nowMs();
  const text = String(css ?? '');
  if (!text.trim()) {
    const problem = makeProblem(text, 0, 'Paste some CSS first.');
    return {
      ok: false,
      message: problem.message,
      line: 1,
      column: 1,
      position: 0,
      snippet: '',
      problems: [problem],
    };
  }
  const tok = tokenize(text);
  const problems = validate(tok.tokens, text, tok.problems);
  if (problems.length) {
    const first = problems[0];
    return {
      ok: false,
      message: first.message,
      line: first.line,
      column: first.column,
      position: first.position,
      snippet: cssErrorSnippet(text, first.position),
      problems,
    };
  }
  const items = parseItems(tok.tokens);
  const mode = options.mode === 'min' ? 'min' : 'format';
  const indent = options.indent === '4' ? '    ' : options.indent === 'tab' ? '\t' : '  ';
  const selectorPerLine = options.selectorPerLine !== false;
  const blankLineBetweenRules = options.blankLineBetweenRules !== false;
  const sortProperties = options.sortProperties === true;
  const stripComments = options.stripComments === true;
  const keepLicenseComments = options.keepLicenseComments !== false;

  const dropComments = (list: Item[]): Item[] => {
    const result: Item[] = [];
    for (const item of list) {
      if (item.type === 'comment') continue;
      if (item.type === 'statement') {
        const tokens = item.tokens.filter((t) => t.type !== 'comment');
        if (tokens.length) result.push({ type: 'statement', tokens });
        continue;
      }
      result.push({
        type: 'block',
        prelude: item.prelude.filter((t) => t.type !== 'comment'),
        children: dropComments(item.children),
        open: item.open,
      });
    }
    return result;
  };
  const formatItems = stripComments ? dropComments(items) : items;

  let output: string;
  if (mode === 'min') {
    output = renderMin(items, 'root', keepLicenseComments).trim();
  } else {
    output = renderFormat(
      formatItems,
      { indent, selectorPerLine, blankLineBetweenRules, sortProperties, stripComments: false },
      0,
      'root',
    ).replace(/\n{3,}/g, '\n\n').trimEnd();
    if (output) output += '\n';
  }
  const raw = computeStats(items, 'root');
  const inputBytes = byteLength(text);
  const outputBytes = byteLength(output);
  const stats: CssStats = {
    ...raw,
    inputBytes,
    outputBytes,
    inputLines: countLines(text.trim()),
    outputLines: countLines(output.trim()),
    savedPercent: inputBytes > 0 ? Math.round((1 - outputBytes / inputBytes) * 100) : 0,
  };
  const ms = Math.max(0, nowMs() - started);
  return { ok: true, output, stats, ms };
}

export function cssFormatDownloadName(fileName: string, mode: CssMode): string {
  const raw = (fileName || '').split(/[\\/]/).pop()?.trim() || '';
  const fallback = mode === 'min' ? 'styles.min.css' : 'styles.formatted.css';
  if (!raw) return fallback;
  const lower = raw.toLowerCase();
  if (mode === 'min') {
    if (lower.endsWith('.min.css')) return raw;
    if (lower.endsWith('.css')) return raw.slice(0, -4) + '.min.css';
    return raw + '.min.css';
  }
  if (lower.endsWith('.min.css')) return raw.slice(0, -8) + '.css';
  if (lower.endsWith('.css')) return raw.slice(0, -4) + '.formatted.css';
  return raw + '.formatted.css';
}

export type CssHighlightKind = 'comment' | 'string' | 'at' | 'property' | 'selector' | 'punct' | 'value';

/** Lightweight line highlighter for the CSS preview (HTML-escaped output). */
export function highlightCssLines(code: string): string[] {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let depth = 0;
  const inline = (line: string, baseClass: string): string => {
    let out = '';
    let i = 0;
    const n = line.length;
    while (i < n) {
      const c = line[i];
      if (c === '/' && line[i + 1] === '*') {
        const end = line.indexOf('*/', i + 2);
        const j = end === -1 ? n : end + 2;
        out += `<span class="cfm-t-comment">${esc(line.slice(i, j))}</span>`;
        i = j;
        continue;
      }
      if (c === '"' || c === "'") {
        let j = i + 1;
        while (j < n) {
          if (line[j] === '\\') { j += 2; continue; }
          if (line[j] === c) { j++; break; }
          j++;
        }
        out += `<span class="cfm-t-string">${esc(line.slice(i, j))}</span>`;
        i = j;
        continue;
      }
      if ('{}:;,()[]<>+~*'.includes(c)) {
        out += `<span class="cfm-t-punct">${esc(c)}</span>`;
        i++;
        continue;
      }
      let j = i + 1;
      while (j < n && !'{}:;,()[]<>+~*"\'/'.includes(line[j])) j++;
      const chunk = line.slice(i, j);
      if (chunk.startsWith('@')) out += `<span class="cfm-t-at">${esc(chunk)}</span>`;
      else out += `<span class="${baseClass}">${esc(chunk)}</span>`;
      i = j;
    }
    return out;
  };
  return code.split('\n').map((line) => {
    const opens = (line.match(/(^|[^\\])\{/g) || []).length;
    const closes = (line.match(/\}/g) || []).length;
    const before = depth;
    depth = Math.max(0, depth + opens - closes);
    const trimmed = line.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('/*')) {
      return `<span class="cfm-t-comment">${esc(line)}</span>`;
    }
    const hasOpenBrace = opens > 0 && !trimmed.startsWith('--');
    if (hasOpenBrace || before === 0) {
      // Selector or at-rule prelude line.
      const idx = line.indexOf('{');
      if (idx >= 0) {
        return inline(line.slice(0, idx), 'cfm-t-selector') + `<span class="cfm-t-punct">{</span>` + inline(line.slice(idx + 1), 'cfm-t-punct');
      }
      return inline(line, 'cfm-t-selector');
    }
    // Declaration inside a block.
    const m = /^([ \t]*)(--[\w-]+|[a-zA-Z-]+)(\s*:\s*)(.*)$/.exec(line);
    if (m) {
      const rest = m[4];
      const semi = rest.endsWith(';');
      const val = semi ? rest.slice(0, -1) : rest;
      return `${esc(m[1])}<span class="cfm-t-property">${esc(m[2])}</span><span class="cfm-t-punct">${esc(m[3])}</span>${inline(val, 'cfm-t-value')}${semi ? '<span class="cfm-t-punct">;</span>' : ''}`;
    }
    return inline(line, 'cfm-t-punct');
  });
}

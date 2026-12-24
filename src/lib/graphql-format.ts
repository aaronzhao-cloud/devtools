// GraphQL formatter, minifier and syntax checker — dependency-free tokenizer + pretty printer.

export type GqlTokenType = 'name' | 'number' | 'string' | 'punct' | 'comment' | 'eof';
export type GqlToken = { type: GqlTokenType; value: string; line: number; col: number };

export type GqlIssue = { message: string; line: number; col: number; severity: 'error' | 'warning' };

export type GqlFormatResult =
  | { ok: true; code: string; warnings: string[]; stats: { operations: number; fragments: number; fields: number; depth: number; tokens: number } }
  | { ok: false; error: string; line: number; col: number; errors: GqlIssue[] };

export type GqlValidateResult = {
  ok: boolean;
  errors: GqlIssue[];
  warnings: GqlIssue[];
  stats: { operations: number; fragments: number; fields: number; depth: number; tokens: number };
};

const PUNCT_3 = new Set(['...']);
const PUNCT_1 = new Set(['{', '}', '(', ')', '[', ']', ':', '=', '!', '$', '@', '|', '&', ',']);
const OPERATIONS = new Set(['query', 'mutation', 'subscription']);
const FRAGMENT = 'fragment';

export function tokenizeGraphql(input: string): { ok: true; tokens: GqlToken[] } | { ok: false; error: string; line: number; col: number } {
  const s = String(input ?? '');
  const tokens: GqlToken[] = [];
  let i = 0, line = 1, col = 1;
  const advance = (n = 1) => {
    for (let k = 0; k < n && i < s.length; k++) {
      if (s[i] === '\n') { line++; col = 1; } else col++;
      i++;
    }
  };
  while (i < s.length) {
    const c = s[i];
    if (c === '\ufeff' || c === ' ' || c === '\t' || c === '\r' || c === '\n') { advance(); continue; }
    if (c === '#') {
      const sl = line, sc = col;
      let j = i;
      while (j < s.length && s[j] !== '\n' && s[j] !== '\r') j++;
      tokens.push({ type: 'comment', value: s.slice(i, j).replace(/\s+$/, ''), line: sl, col: sc });
      advance(j - i);
      continue;
    }
    if (c === '"') {
      const sl = line, sc = col;
      if (s.startsWith('"""', i)) {
        let j = i + 3, closed = false;
        while (j < s.length) {
          if (s.startsWith('"""', j)) { closed = true; j += 3; break; }
          if (s.startsWith('\\"""', j)) { j += 4; continue; }
          j++;
        }
        if (!closed) return { ok: false, error: 'Unterminated block string — add the closing """.', line: sl, col: sc };
        tokens.push({ type: 'string', value: s.slice(i, j), line: sl, col: sc });
        advance(j - i);
        continue;
      }
      let j = i + 1, closed = false;
      while (j < s.length) {
        const ch = s[j];
        if (ch === '\n' || ch === '\r') break;
        if (ch === '\\') { j += 2; continue; }
        if (ch === '"') { closed = true; j++; break; }
        j++;
      }
      if (!closed) return { ok: false, error: 'Unterminated string — add the closing ".', line: sl, col: sc };
      tokens.push({ type: 'string', value: s.slice(i, j), line: sl, col: sc });
      advance(j - i);
      continue;
    }
    if (/[_A-Za-z]/.test(c)) {
      const sl = line, sc = col;
      let j = i + 1;
      while (j < s.length && /[_0-9A-Za-z]/.test(s[j])) j++;
      tokens.push({ type: 'name', value: s.slice(i, j), line: sl, col: sc });
      advance(j - i);
      continue;
    }
    if (/[0-9-]/.test(c)) {
      const rest = s.slice(i);
      const m = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/.exec(rest);
      if (m && !(c === '-' && !/[0-9]/.test(s[i + 1] || ''))) {
        tokens.push({ type: 'number', value: m[0], line, col });
        advance(m[0].length);
        continue;
      }
      return { ok: false, error: `Unexpected character “${c}” — numbers cannot start with a leading zero or a bare minus.`, line, col };
    }
    if (s.startsWith('...', i)) {
      tokens.push({ type: 'punct', value: '...', line, col });
      advance(3);
      continue;
    }
    if (PUNCT_1.has(c)) {
      tokens.push({ type: 'punct', value: c, line, col });
      advance();
      continue;
    }
    void PUNCT_3;
    return { ok: false, error: `Unexpected character “${c}”.`, line, col };
  }
  tokens.push({ type: 'eof', value: '', line, col });
  return { ok: true, tokens };
}

type RealToken = GqlToken;

function realTokens(tokens: GqlToken[]): RealToken[] {
  return tokens.filter((t) => t.type !== 'comment');
}

// ---------- inline formatting (values, arguments, variable definitions) ----------

export function formatInlineTokens(tokens: GqlToken[]): string {
  const toks = tokens.filter((t) => t.type !== 'comment');
  let out = '';
  let prevEnd = false;
  const ctx: string[] = [];
  const trimEnd = () => { out = out.replace(/[ \t]+$/, ''); };
  const appendNameLike = (v: string) => {
    if (out && !out.endsWith(' ') && !out.endsWith('(') && !out.endsWith('[') && !out.endsWith('$') && !out.endsWith('@') && !out.endsWith('...')) out += ' ';
    out += v;
  };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.type === 'name' || t.type === 'number' || t.type === 'string') {
      const top = ctx[ctx.length - 1];
      if (prevEnd) {
        const nextIsColon = toks[i + 1] && toks[i + 1].type === 'punct' && toks[i + 1].value === ':';
        if ((top === '{' && nextIsColon) || top === '[' || top === '(') { trimEnd(); out += ', '; }
      }
      appendNameLike(t.value);
      prevEnd = true;
      continue;
    }
    const v = t.value;
    if (v === ';' || v === ',') { trimEnd(); out += ', '; prevEnd = false; continue; }
    if (v === ':') { trimEnd(); out += ': '; prevEnd = false; continue; }
    if (v === '=') { trimEnd(); out += ' = '; prevEnd = false; continue; }
    if (v === '!') { out += '!'; prevEnd = false; continue; }
    if (v === '$') { out += '$'; prevEnd = false; continue; }
    if (v === '@') { trimEnd(); if (out && !out.endsWith('(') && !out.endsWith('[')) out += ' '; out += '@'; prevEnd = false; continue; }
    if (v === '{') {
      trimEnd();
      if (out && !out.endsWith(' ') && !out.endsWith('(') && !out.endsWith('[') && !out.endsWith('$')) out += ' ';
      out += '{ ';
      if (toks[i + 1] && toks[i + 1].value === '}') { out = out.replace(/\{ $/, '{'); }
      ctx.push('{');
      prevEnd = false;
      continue;
    }
    if (v === '}') { trimEnd(); if (!out.endsWith('{')) out += ' '; out += '}'; ctx.pop(); prevEnd = true; continue; }
    if (v === '[') { out += '['; ctx.push('['); prevEnd = false; continue; }
    if (v === ']') { trimEnd(); out += ']'; ctx.pop(); prevEnd = true; continue; }
    if (v === '(') { out += '('; ctx.push('('); prevEnd = false; continue; }
    if (v === ')') { trimEnd(); out += ')'; ctx.pop(); prevEnd = true; continue; }
    if (v === '...') {
      const nx = toks[i + 1];
      if (nx && nx.type === 'name' && nx.value === 'on') { appendNameLike('... on'); i++; }
      else { out += '...'; }
      prevEnd = false;
      continue;
    }
    if (v === '|' || v === '&') { trimEnd(); out += ` ${v} `; prevEnd = false; continue; }
    out += v;
    prevEnd = false;
  }
  return out.replace(/[ \t]+$/g, '');
}

// ---------- find matching closer ----------

function findMatch(tokens: GqlToken[], openIdx: number, open: string, close: string): number {
  let depth = 0;
  for (let i = openIdx; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type !== 'punct') continue;
    if (t.value === open) depth++;
    else if (t.value === close) { depth--; if (depth === 0) return i; }
  }
  return -1;
}

// ---------- stats + validation ----------

function analyze(tokens: GqlToken[]): { stats: { operations: number; fragments: number; fields: number; depth: number; tokens: number }; issues: GqlIssue[] } {
  const toks = realTokens(tokens);
  const issues: GqlIssue[] = [];
  const err = (t: GqlToken, message: string) => issues.push({ message, line: t.line, col: t.col, severity: 'error' });
  const warn = (t: GqlToken, message: string) => issues.push({ message, line: t.line, col: t.col, severity: 'warning' });

  const stack: Array<{ kind: 'selection' | 'value' | 'paren' | 'bracket'; token: GqlToken }> = [];
  const opNames = new Map<string, GqlToken>();
  const fragNames = new Map<string, GqlToken>();
  const spreads: Array<{ name: string; token: GqlToken }> = [];
  let operations = 0, fragments = 0, fields = 0, maxDepth = 0;
  let anonymousOps = 0;

  const isValueContext = () => {
    const top = stack[stack.length - 1];
    return !!top && (top.kind === 'paren' || top.kind === 'value' || top.kind === 'bracket');
  };
  const prev = (i: number): GqlToken | undefined => (i > 0 ? toks[i - 1] : undefined);
  const next = (i: number): GqlToken | undefined => toks[i + 1];

  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.type === 'eof') break;

    if (t.type === 'punct') {
      const v = t.value;
      if (v === '{') {
        const p = prev(i);
        const isValueBrace = !!p && p.type === 'punct' && [':', '=', '[', ','].includes(p.value);
        if (isValueBrace) { stack.push({ kind: 'value', token: t }); continue; }
        if (stack.length === 0 && (!p || (p.type === 'punct' && p.value === '}'))) { operations++; anonymousOps++; }
        if (isValueContext()) {
          // a selection set cannot start inside arguments / values
          err(t, 'Unexpected “{” inside arguments — a selection set can only appear after a field or operation.');
          stack.push({ kind: 'value', token: t });
          continue;
        }
        const nx = next(i);
        if (nx && nx.type === 'punct' && nx.value === '}') err(t, 'Empty selection set “{}” — add at least one field.');
        stack.push({ kind: 'selection', token: t });
        const depth = stack.filter((s) => s.kind === 'selection').length;
        if (depth > maxDepth) maxDepth = depth;
        continue;
      }
      if (v === '}') {
        const top = stack[stack.length - 1];
        if (!top || (top.kind !== 'selection' && top.kind !== 'value')) { err(t, 'Unexpected “}” — no matching “{”.'); continue; }
        stack.pop();
        continue;
      }
      if (v === '(') { stack.push({ kind: 'paren', token: t }); continue; }
      if (v === ')') {
        const top = stack[stack.length - 1];
        if (!top || top.kind !== 'paren') err(t, 'Unexpected “)” — no matching “(”.');
        else stack.pop();
        continue;
      }
      if (v === '[') { stack.push({ kind: 'bracket', token: t }); continue; }
      if (v === ']') {
        const top = stack[stack.length - 1];
        if (!top || top.kind !== 'bracket') err(t, 'Unexpected “]” — no matching “[”.');
        else stack.pop();
        continue;
      }
      if (v === ':') {
        const p = prev(i);
        if (!p || p.type !== 'name') err(t, 'Unexpected “:” — a colon must follow a field, argument or input key name.');
        const nx = next(i);
        if (!nx || nx.type === 'eof' || (nx.type === 'punct' && ['}', ')', ']', ',', ':'].includes(nx.value))) err(t, 'Missing value after “:”.');
        continue;
      }
      if (v === '$') {
        const nx = next(i);
        if (!nx || nx.type !== 'name') err(t, '“$” must be followed by a variable name, e.g. $id.');
        continue;
      }
      if (v === '@') {
        const nx = next(i);
        if (!nx || nx.type !== 'name') err(t, '“@” must be followed by a directive name, e.g. @include.');
        continue;
      }
      if (v === '=') {
        const p = prev(i);
        const nx = next(i);
        if (!p || p.type !== 'punct' || p.value !== ':') {
          // allow default value inside variable definitions: `$id: ID = "1"` → prev is type name
          if (!p || p.type !== 'name') err(t, 'Unexpected “=” — default values look like $limit: Int = 10.');
        }
        if (!nx || nx.type === 'eof') err(t, 'Missing value after “=”.');
        continue;
      }
      if (v === '|' || v === '&') {
        const p = prev(i), nx = next(i);
        if (!p || !nx || p.type === 'eof' || nx.type === 'eof') err(t, `Unexpected “${v}” — unions need a type on both sides.`);
        continue;
      }
      if (v === '...') {
        const nx = next(i);
        if (!nx || nx.type !== 'name') { err(t, '“...” must be followed by a fragment name or “on Type”.'); continue; }
        if (nx.value === 'on') {
          const ty = toks[i + 2];
          if (!ty || ty.type !== 'name') err(t, 'Inline fragment needs a type after “... on”, e.g. ... on User.');
          i++; // skip 'on'
        } else {
          spreads.push({ name: nx.value, token: nx });
        }
        continue;
      }
      if (v === ',') { continue; }
    }

    if (t.type === 'name') {
      const p = prev(i);
      const nx = next(i);
      const atTop = stack.length === 0;
      if (atTop) {
        if (OPERATIONS.has(t.value)) {
          operations++;
          const nameTok = nx && nx.type === 'name' ? nx : null;
          if (nameTok) {
            if (opNames.has(nameTok.value)) warn(nameTok, `Duplicate operation name “${nameTok.value}” — operation names must be unique.`);
            else opNames.set(nameTok.value, nameTok);
            i++; // consume the name
          } else {
            anonymousOps++;
            if (nx && nx.type === 'punct' && nx.value === '(') {
              // anonymous operation with variables — allowed only if it has no name
            }
          }
          // optional variable definitions
          let j = i + 1;
          let afterVars = i;
          if (toks[j] && toks[j].type === 'punct' && toks[j].value === '(') {
            const close = findMatch(toks, j, '(', ')');
            if (close < 0) { err(toks[j], 'Unclosed “(” in variable definitions.'); continue; }
            for (let k = j + 1; k < close; k++) {
              const tk = toks[k];
              if (tk.type !== 'punct') continue;
              const nx = toks[k + 1];
              if (tk.value === '$' && (!nx || nx.type !== 'name')) err(tk, '“$” must be followed by a variable name, e.g. $id.');
              if (tk.value === ':' && (!nx || (nx.type !== 'name' && !(nx.type === 'punct' && nx.value === '[')))) err(tk, 'Variable needs a type after “:”, e.g. $id: ID!.');
              if (tk.value === '=' && (!nx || nx.type === 'eof' || nx.value === ')')) err(tk, 'Missing default value after “=”.');
            }
            afterVars = close;
            j = close + 1;
          }
          // optional directives
          while (toks[j] && toks[j].type === 'punct' && toks[j].value === '@') { j += 2; if (toks[j] && toks[j].value === '(') { const c2 = findMatch(toks, j, '(', ')'); if (c2 > 0) j = c2 + 1; } }
          const brace = toks[j];
          if (!brace || brace.type !== 'punct' || brace.value !== '{') {
            err(t, `Operation “${t.value}${nameTok ? ' ' + nameTok.value : ''}” has no selection set — add “{ ... }”.`);
          }
          i = afterVars;
          continue;
        }
        if (t.value === FRAGMENT) {
          fragments++;
          const nameTok = nx && nx.type === 'name' ? nx : null;
          if (!nameTok) { err(t, 'Fragment needs a name: fragment UserFields on User { ... }.'); continue; }
          if (fragNames.has(nameTok.value)) warn(nameTok, `Duplicate fragment name “${nameTok.value}”.`);
          else fragNames.set(nameTok.value, nameTok);
          const onTok = toks[i + 2];
          const typeTok = toks[i + 3];
          if (!onTok || onTok.type !== 'name' || onTok.value !== 'on') { err(nameTok, `Fragment “${nameTok.value}” must specify a type: fragment ${nameTok.value} on Type { ... }.`); continue; }
          if (!typeTok || typeTok.type !== 'name') { err(onTok, 'Fragment needs a type name after “on”.'); continue; }
          let j = i + 4;
          while (toks[j] && toks[j].type === 'punct' && toks[j].value === '@') { j += 2; if (toks[j] && toks[j].value === '(') { const c2 = findMatch(toks, j, '(', ')'); if (c2 > 0) j = c2 + 1; } }
          if (!toks[j] || toks[j].type !== 'punct' || toks[j].value !== '{') err(typeTok, `Fragment “${nameTok.value}” has no selection set — add “{ ... }”.`);
          i += 3;
          continue;
        }
        if (t.value === 'on') { err(t, 'Unexpected “on” at the top level.'); continue; }
        // anonymous shorthand query starting with a name? not valid
        if (!(p && p.type === 'punct' && p.value === '}')) {
          err(t, `Unexpected “${t.value}” at the top level — start with query, mutation, subscription, fragment or {.`);
        }
        continue;
      }
      const top = stack[stack.length - 1];
      if (top.kind === 'selection') {
        const prevIsPunct = p && p.type === 'punct';
        const startsField = !p || p.type === 'name' || p.type === 'number' || p.type === 'string' || (prevIsPunct && ['{', '}', ')', ']'].includes((p as GqlToken).value));
        if (startsField) {
          const isAliasTarget = nx && nx.type === 'punct' && nx.value === ':';
          // `alias: field` — alias name is followed by ':', the real field name comes after ':'
          if (!isAliasTarget) fields++;
          else if (!(p && p.type === 'punct' && p.value === ':')) fields++;
        }
      }
      continue;
    }
  }

  if (stack.length) {
    const top = stack[stack.length - 1];
    const closeFor = top.kind === 'selection' || top.kind === 'value' ? '}' : top.kind === 'paren' ? ')' : ']';
    err(top.token, `Unclosed “${top.token.value}” — expected a matching “${closeFor}” before the end of the query.`);
  }
  for (const sp of spreads) {
    if (sp.name !== 'on' && !fragNames.has(sp.name)) err(sp.token, `Unknown fragment “...${sp.name}” — define fragment ${sp.name} on Type { ... } or fix the name.`);
  }
  if (operations + fragments === 0 && issues.length === 0) err(toks[0], 'No GraphQL operations or fragments found.');
  if (operations > 1 && anonymousOps > 0) warn(toks[0], 'Anonymous operation mixed with named operations — give every operation a name.');
  if (!operations && !fragments && issues.length === 0) warn(toks[0], 'No query/mutation found.');
  return { stats: { operations, fragments, fields, depth: maxDepth, tokens: toks.length - 1 }, issues };
}

export function validateGraphql(input: string): GqlValidateResult {
  const tk = tokenizeGraphql(input);
  if (!tk.ok) {
    const e: GqlIssue = { message: tk.error, line: tk.line, col: tk.col, severity: 'error' };
    return { ok: false, errors: [e], warnings: [], stats: { operations: 0, fragments: 0, fields: 0, depth: 0, tokens: 0 } };
  }
  const { stats, issues } = analyze(tk.tokens);
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  return { ok: errors.length === 0, errors, warnings, stats };
}

// ---------- formatter ----------

export function formatGraphql(input: string, options: { indent?: number | string } = {}): GqlFormatResult {
  const text = String(input ?? '');
  if (!text.trim()) return { ok: false, error: 'Paste a GraphQL query, mutation, subscription or fragment first.', line: 1, col: 1, errors: [] };
  const tk = tokenizeGraphql(text);
  if (!tk.ok) {
    const e: GqlIssue = { message: tk.error, line: tk.line, col: tk.col, severity: 'error' };
    return { ok: false, error: tk.error, line: tk.line, col: tk.col, errors: [e] };
  }
  const validation = validateGraphql(text);
  const blocking = validation.errors[0];
  if (blocking) {
    return { ok: false, error: `${blocking.message} (line ${blocking.line}, column ${blocking.col})`, line: blocking.line, col: blocking.col, errors: validation.errors };
  }
  const indentUnit = typeof options.indent === 'number' ? ' '.repeat(Math.max(1, options.indent)) : (options.indent || '  ');
  const tokens = tk.tokens;
  let out = '';
  let indent = 0;
  let lineHasContent = false;
  const ind = () => indentUnit.repeat(indent);
  const trimOut = () => { out = out.replace(/[ \t]+$/, ''); };
  const nl = (blank = false) => {
    trimOut();
    if (!out.endsWith('\n')) out += '\n';
    if (blank && !out.endsWith('\n\n')) out += '\n';
    lineHasContent = false;
  };
  const append = (s: string) => { out += s; lineHasContent = true; };
  const ensureLine = () => { if (!out.endsWith('\n') && out.length) nl(); if (!lineHasContent) { append(ind()); } };
  const stack: Array<'selection' | 'value' | 'paren' | 'bracket'> = [];

  // prev emitted significant token
  let prev: GqlToken | undefined;

  const emitFieldStart = () => {
    if (stack[stack.length - 1] === 'selection' && lineHasContent) nl();
    if (!lineHasContent) append(ind());
  };

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === 'comment') {
      if (lineHasContent) nl();
      append(ind() + t.value);
      nl();
      continue;
    }
    if (t.type === 'eof') break;
    const v = t.value;

    if (t.type === 'punct') {
      if (v === '{') {
        const isValue = !!prev && prev.type === 'punct' && [':', '=', '[', ','].includes(prev.value);
        if (isValue) {
          const close = findMatch(tokens, i, '{', '}');
          if (close < 0) return failAt(t, tokens);
          const inner = tokens.slice(i, close + 1);
          const hasComment = inner.some((x) => x.type === 'comment');
          const inline = formatInlineTokens(inner);
          if (!hasComment && inline.length <= 72 && out.length - out.lastIndexOf('\n') + inline.length <= 90) {
            append(inline);
            i = close;
            prev = tokens[close];
            continue;
          }
          append('{');
          nl();
          indent++;
          emitObjectEntries(tokens, i + 1, close);
          indent--;
          append(ind() + '}');
          lineHasContent = true;
          i = close;
          prev = tokens[close];
          continue;
        }
        // selection set
        if (stack.length === 0 && out.trim() && !out.endsWith('\n\n') && !lineHasContent) nl(true);
        if (tokens[i + 1] && tokens[i + 1].type === 'punct' && tokens[i + 1].value === '}') {
          if (lineHasContent) append(' {}'); else append('{}');
          stack.push('selection'); stack.pop();
          i++;
          prev = tokens[i];
          continue;
        }
        if (lineHasContent) append(' {');
        else { ensureLine(); append('{'); }
        nl();
        stack.push('selection');
        indent++;
        prev = t;
        continue;
      }
      if (v === '}') {
        const top = stack.pop();
        if (top === 'selection') {
          if (lineHasContent) nl();
          indent = Math.max(0, indent - 1);
          append(ind() + '}');
          if (stack.length === 0) {
            // end of a top-level definition: blank line before the next one
            const rest = tokens.slice(i + 1).some((x) => x.type !== 'eof' && x.type !== 'comment');
            nl(rest);
          }
        } else {
          trimOut(); out += '}';
        }
        prev = t;
        continue;
      }
      if (v === '(') {
        const close = findMatch(tokens, i, '(', ')');
        if (close < 0) return failAt(t, tokens);
        const inner = tokens.slice(i, close + 1);
        const hasComment = inner.some((x) => x.type === 'comment');
        const inline = formatInlineTokens(inner);
        const lineLen = out.length - out.lastIndexOf('\n');
        if (!hasComment && inline.length <= 90 && lineLen + inline.length <= 100) {
          append(inline);
          i = close;
          prev = tokens[close];
          continue;
        }
        append('(');
        nl();
        indent++;
        const argChunks = splitTopLevelCommas(tokens.slice(i + 1, close));
        argChunks.forEach((chunk, ci) => {
          append(ind() + formatInlineTokens(chunk) + (ci < argChunks.length - 1 ? ',' : ''));
          nl();
        });
        indent--;
        append(ind() + ')');
        i = close;
        prev = tokens[close];
        continue;
      }
      if (v === '[') {
        const close = findMatch(tokens, i, '[', ']');
        if (close < 0) return failAt(t, tokens);
        const inner = tokens.slice(i, close + 1);
        const hasComment = inner.some((x) => x.type === 'comment');
        const inline = formatInlineTokens(inner);
        if (!hasComment && inline.length <= 80) { append(inline); i = close; prev = tokens[close]; continue; }
        append('[');
        nl();
        indent++;
        for (const chunk of splitTopLevelCommas(tokens.slice(i + 1, close))) {
          append(ind() + formatInlineTokens(chunk));
          nl();
        }
        indent--;
        append(ind() + ']');
        i = close;
        prev = tokens[close];
        continue;
      }
      if (v === ',') { prev = t; continue; } // commas are optional in GraphQL
      if (v === ':') { trimOut(); append(': '); prev = t; continue; }
      if (v === '=') { trimOut(); append(' = '); prev = t; continue; }
      if (v === '!') { append('!'); prev = t; continue; }
      if (v === '$') { append('$'); prev = t; continue; }
      if (v === '@') { trimOut(); if (out && !out.endsWith('\n') && !out.endsWith(ind()) && !out.endsWith('(') && !out.endsWith('[')) append(' '); append('@'); prev = t; continue; }
      if (v === '|' || v === '&') { trimOut(); append(` ${v} `); prev = t; continue; }
      if (v === '...') {
        const nextTok = nextReal(tokens, i);
        if (nextTok && nextTok.type === 'name' && nextTok.value === 'on') {
          emitFieldStart();
          if (lineHasContent && !out.endsWith('\n') && !out.endsWith(ind()) && !out.endsWith(' ') && !out.endsWith('(')) append(' ');
          append('... on');
          // skip the 'on' token
          i++;
          // find next real
          let k = i + 1;
          while (tokens[k] && tokens[k].type === 'comment') k++;
          if (tokens[k]) {
            if (tokens[k].type === 'name') { append(' ' + tokens[k].value); prev = tokens[k]; i = k; }
          }
          continue;
        }
        emitFieldStart();
        append('...');
        prev = t;
        continue;
      }
      if (v === ')') { trimOut(); append(')'); prev = t; continue; }
      if (v === ']') { trimOut(); append(']'); prev = t; continue; }
      // fallback
      append(v);
      prev = t;
      continue;
    }

    // names, numbers, strings (only reached at top level or inside a selection set;
    // arguments, variable definitions and list literals are emitted via formatInlineTokens)
    const top = stack[stack.length - 1];
    if (top === 'selection') {
      const pv = prev && prev.type === 'punct' ? prev.value : '';
      const attach = pv === ':' || pv === '@' || pv === '...';
      if (attach) {
        if (out && !out.endsWith(' ') && !out.endsWith('\n') && !out.endsWith('@') && !out.endsWith('...')) append(' ');
      } else {
        // a new field / alias / operation name
        if (lineHasContent) nl();
        if (!lineHasContent) append(ind());
        if (out && !out.endsWith(' ') && !out.endsWith('\n') && !out.endsWith('(') && !out.endsWith('[')) append(' ');
      }
    } else {
      if (!lineHasContent) {
        const trimmed = out.replace(/\n+$/, '');
        const lastLine = trimmed.split('\n').pop() || '';
        if (trimmed && !trimmed.endsWith('\n') && !lastLine.trim().startsWith('#') && !out.endsWith('\n\n')) nl(true);
      }
      if (!lineHasContent) append(ind());
      if (out && !out.endsWith(' ') && !out.endsWith('\n') && !out.endsWith('(') && !out.endsWith('[') && !out.endsWith('$') && !out.endsWith('@') && !out.endsWith('...') && !out.endsWith('=')) append(' ');
    }
    append(t.value);
    prev = t;
  }

  const code = out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '').trimEnd() + '\n';

  function emitObjectEntries(toks: GqlToken[], start: number, end: number) {
    const chunks = splitTopLevelCommas(toks.slice(start, end));
    for (const ch of chunks) {
      if (!ch.length) continue;
      append(ind() + formatInlineTokens(ch));
      nl();
    }
  }

  return { ok: true, code, warnings: validation.warnings.map((w) => `Line ${w.line}: ${w.message}`), stats: validation.stats };
}

function failAt(t: GqlToken, _tokens: GqlToken[]): { ok: false; error: string; line: number; col: number; errors: GqlIssue[] } {
  const message = `Unclosed “${t.value}” — add the matching closing bracket.`;
  return { ok: false, error: message, line: t.line, col: t.col, errors: [{ message, line: t.line, col: t.col, severity: 'error' }] };
}

function nextReal(tokens: GqlToken[], i: number): GqlToken | undefined {
  let k = i + 1;
  while (tokens[k] && tokens[k].type === 'comment') k++;
  return tokens[k];
}

function splitTopLevelCommas(tokens: GqlToken[]): GqlToken[][] {
  const out: GqlToken[][] = [];
  let cur: GqlToken[] = [];
  let depth = 0;
  for (const t of tokens) {
    if (t.type === 'punct') {
      if (['(', '[', '{'].includes(t.value)) depth++;
      else if ([')', ']', '}'].includes(t.value)) depth = Math.max(0, depth - 1);
      if (t.value === ',' && depth === 0) { if (cur.length) out.push(cur); cur = []; continue; }
    }
    cur.push(t);
  }
  if (cur.length) out.push(cur);
  return out;
}

/** One-line GraphQL (comments and commas removed). */
export function minifyGraphql(input: string): { ok: true; code: string } | { ok: false; error: string } {
  const tk = tokenizeGraphql(input);
  if (!tk.ok) return { ok: false, error: tk.error };
  const toks = realTokens(tk.tokens).filter((t) => t.type !== 'eof' && !(t.type === 'punct' && t.value === ','));
  const v = validateGraphql(input);
  if (!v.ok) return { ok: false, error: `${v.errors[0].message} (line ${v.errors[0].line}, column ${v.errors[0].col})` };
  let out = '';
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const p = toks[i - 1];
    if (p && needsSpace(toks, i)) out += ' ';
    out += t.value;
  }
  return { ok: true, code: out };
}

function needsSpace(toks: GqlToken[], i: number): boolean {
  const cur = toks[i], prev = toks[i - 1];
  const noSpaceAfter = prev.type === 'punct' && ['$', '@', '...', '(', '['].includes(prev.value);
  const noSpaceBefore = cur.type === 'punct' && [')', ']', '!', ':', '(', '['].includes(cur.value);
  if (noSpaceAfter || noSpaceBefore) return false;
  if (cur.type === 'punct' && cur.value === '...' && prev && (prev.type === 'punct' && ['{', '(', '[', ':'].includes(prev.value))) return false;
  if (prev.type === 'punct' && prev.value === '$') return false;
  if (prev.value === '...') {
    if (cur.type === 'name' && cur.value === 'on') return true;
    return false;
  }
  return true;
}
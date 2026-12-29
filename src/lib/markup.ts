// Pure helpers for XML formatting/minifying, SQL formatting/minifying and text statistics.
// No DOM — unit-testable in Node.

/* ======================= XML ======================= */

type XmlTok = { kind: 'open' | 'close' | 'self' | 'comment' | 'cdata' | 'pi' | 'doctype' | 'text'; raw: string; name: string };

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

function tokenizeXml(xml: string): { ok: true; tokens: XmlTok[] } | { ok: false; message: string } {
  const tokens: XmlTok[] = [];
  let i = 0;
  const n = xml.length;
  while (i < n) {
    if (xml[i] !== '<') {
      const next = xml.indexOf('<', i);
      const end = next === -1 ? n : next;
      tokens.push({ kind: 'text', raw: xml.slice(i, end), name: '' });
      i = end;
      continue;
    }
    if (xml.startsWith('<!--', i)) {
      const end = xml.indexOf('-->', i + 4);
      if (end === -1) return { ok: false, message: 'Unclosed comment: missing -->.' };
      tokens.push({ kind: 'comment', raw: xml.slice(i, end + 3), name: '' });
      i = end + 3;
      continue;
    }
    if (xml.startsWith('<![CDATA[', i)) {
      const end = xml.indexOf(']]>', i + 9);
      if (end === -1) return { ok: false, message: 'Unclosed CDATA section: missing ]]>. ' };
      tokens.push({ kind: 'cdata', raw: xml.slice(i, end + 3), name: '' });
      i = end + 3;
      continue;
    }
    if (xml.startsWith('<?', i)) {
      const end = xml.indexOf('?>', i + 2);
      if (end === -1) return { ok: false, message: 'Unclosed processing instruction: missing ?>.' };
      tokens.push({ kind: 'pi', raw: xml.slice(i, end + 2), name: '' });
      i = end + 2;
      continue;
    }
    if (xml.startsWith('<!', i)) {
      const end = scanTagEnd(xml, i + 2);
      if (end === -1) return { ok: false, message: 'Unclosed declaration: missing >.' };
      tokens.push({ kind: 'doctype', raw: xml.slice(i, end + 1), name: '' });
      i = end + 1;
      continue;
    }
    if (xml.startsWith('</', i)) {
      const end = scanTagEnd(xml, i + 2);
      if (end === -1) return { ok: false, message: 'Unclosed closing tag: missing >.' };
      const raw = xml.slice(i, end + 1);
      const m = /^<\/\s*([^\s>]+)\s*>$/.exec(raw);
      if (!m) return { ok: false, message: 'Malformed closing tag: ' + raw };
      tokens.push({ kind: 'close', raw, name: m[1] });
      i = end + 1;
      continue;
    }
    const end = scanTagEnd(xml, i + 1);
    if (end === -1) return { ok: false, message: 'Unclosed tag: missing >.' };
    const raw = xml.slice(i, end + 1);
    const m = /^<\s*([^\s/>]+)/.exec(raw);
    if (!m) return { ok: false, message: 'Malformed tag: ' + raw };
    const self = /\/\s*>$/.test(raw);
    tokens.push({ kind: self ? 'self' : 'open', raw, name: m[1] });
    i = end + 1;
  }
  return { ok: true, tokens };
}

function checkedXmlTokens(xml: string): { ok: true; tokens: XmlTok[] } | { ok: false; message: string } {
  if (!xml.trim()) return { ok: false, message: 'Paste some XML first.' };
  const res = tokenizeXml(xml);
  if (!res.ok) return res;
  const stack: string[] = [];
  for (const t of res.tokens) {
    if (t.kind === 'open') stack.push(t.name);
    else if (t.kind === 'close') {
      if (!stack.length) return { ok: false, message: `Unexpected closing tag </${t.name}>: nothing is open.` };
      const open = stack.pop()!;
      if (open !== t.name) return { ok: false, message: `Mismatched closing tag </${t.name}>: expected </${open}>.` };
    }
  }
  if (stack.length) return { ok: false, message: `Unclosed tag <${stack[stack.length - 1]}>.` };
  return res;
}

export function formatXml(xml: string, indent = '  '): { ok: true; value: string } | { ok: false; message: string } {
  const res = checkedXmlTokens(xml);
  if (!res.ok) return res;
  const tokens = res.tokens;
  const lines: string[] = [];
  let depth = 0;
  const pad = () => indent.repeat(Math.max(depth, 0));
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.kind === 'text') {
      const text = t.raw.trim();
      if (text) lines.push(pad() + text);
      continue;
    }
    if (t.kind === 'open') {
      const next = tokens[i + 1];
      const after = tokens[i + 2];
      if (next && next.kind === 'text' && after && after.kind === 'close' && after.name === t.name) {
        const text = next.raw.trim();
        // Keep mixed line breaks readable; only inline single-line text.
        if (text && !text.includes('\n')) {
          lines.push(pad() + t.raw + text + after.raw);
          i += 2;
          continue;
        }
      }
      lines.push(pad() + t.raw);
      depth++;
      continue;
    }
    if (t.kind === 'close') {
      depth--;
      lines.push(pad() + t.raw);
      continue;
    }
    lines.push(pad() + t.raw);
  }
  return { ok: true, value: lines.join('\n') };
}

export function minifyXml(xml: string): { ok: true; value: string } | { ok: false; message: string } {
  const res = checkedXmlTokens(xml);
  if (!res.ok) return res;
  let out = '';
  for (const t of res.tokens) {
    if (t.kind === 'text') {
      const text = t.raw.trim();
      if (text) out += text;
    } else {
      out += t.raw;
    }
  }
  return { ok: true, value: out };
}

/* ======================= SQL ======================= */

type SqlTok = { type: 'word' | 'number' | 'string' | 'quoted' | 'comment' | 'punct'; value: string };

const SQL_KEYWORDS = new Set(
  (
    'SELECT FROM WHERE GROUP BY HAVING ORDER LIMIT OFFSET JOIN INNER LEFT RIGHT FULL OUTER CROSS ON USING UNION ALL INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE INDEX VIEW DROP ALTER ADD COLUMN PRIMARY KEY FOREIGN REFERENCES DEFAULT NOT NULL AND OR IN IS LIKE ILIKE BETWEEN EXISTS CASE WHEN THEN ELSE END AS DISTINCT RETURNING WITH ASC DESC TRUE FALSE CONSTRAINT UNIQUE CHECK TRUNCATE DISTINCT REPLACE EXCEPT INTERSECT TOP EXISTS OVER PARTITION WINDOW NATURAL LATERAL'
  ).split(' '),
);

// Multi-word clause starters (matched longest first).
const CLAUSE_SEQS: string[][] = [
  ['LEFT', 'OUTER', 'JOIN'],
  ['RIGHT', 'OUTER', 'JOIN'],
  ['FULL', 'OUTER', 'JOIN'],
  ['LEFT', 'JOIN'],
  ['RIGHT', 'JOIN'],
  ['FULL', 'JOIN'],
  ['INNER', 'JOIN'],
  ['CROSS', 'JOIN'],
  ['NATURAL', 'JOIN'],
  ['GROUP', 'BY'],
  ['ORDER', 'BY'],
  ['UNION', 'ALL'],
  ['INSERT', 'INTO'],
  ['DELETE', 'FROM'],
  ['CREATE', 'TABLE'],
  ['CREATE', 'INDEX'],
  ['CREATE', 'VIEW'],
  ['ALTER', 'TABLE'],
  ['DROP', 'TABLE'],
  ['ADD', 'COLUMN'],
  ['PRIMARY', 'KEY'],
  ['FOREIGN', 'KEY'],
];

const CLAUSE_SINGLE = new Set(['SELECT', 'FROM', 'WHERE', 'HAVING', 'LIMIT', 'OFFSET', 'UNION', 'VALUES', 'UPDATE', 'SET', 'RETURNING', 'JOIN', 'WITH']);

function tokenizeSql(sql: string): SqlTok[] {
  const tokens: SqlTok[] = [];
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const c = sql[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '-' && sql[i + 1] === '-') {
      let end = sql.indexOf('\n', i);
      if (end === -1) end = n;
      tokens.push({ type: 'comment', value: sql.slice(i, end) });
      i = end;
      continue;
    }
    if (c === '/' && sql[i + 1] === '*') {
      const end = sql.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      tokens.push({ type: 'comment', value: sql.slice(i, stop) });
      i = stop;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      let val = c;
      while (j < n) {
        const ch = sql[j];
        val += ch;
        if (ch === c) {
          if (sql[j + 1] === c) {
            val += c;
            j += 2;
            continue;
          }
          break;
        }
        j++;
      }
      tokens.push({ type: c === "'" ? 'string' : 'quoted', value: val });
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_@]/.test(c)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$@#]/.test(sql[j])) j++;
      tokens.push({ type: 'word', value: sql.slice(i, j) });
      i = j;
      continue;
    }
    if (/[0-9]/.test(c)) {
      let j = i + 1;
      while (j < n && /[0-9.]/.test(sql[j])) j++;
      tokens.push({ type: 'number', value: sql.slice(i, j) });
      i = j;
      continue;
    }
    const two = sql.slice(i, i + 2);
    if (['<=', '>=', '<>', '!=', '||', '::', '->'].includes(two)) {
      tokens.push({ type: 'punct', value: two });
      i += 2;
      continue;
    }
    tokens.push({ type: 'punct', value: c });
    i++;
  }
  return tokens;
}

function matchClause(tokens: SqlTok[], i: number): { words: string[]; len: number } | null {
  if (tokens[i].type !== 'word') return null;
  const up = tokens[i].value.toUpperCase();
  for (const seq of CLAUSE_SEQS) {
    if (seq[0] !== up) continue;
    let ok = true;
    for (let k = 1; k < seq.length; k++) {
      const t = tokens[i + k];
      if (!t || t.type !== 'word' || t.value.toUpperCase() !== seq[k]) {
        ok = false;
        break;
      }
    }
    if (ok) return { words: seq.map((_, k) => tokens[i + k].value), len: seq.length };
  }
  if (CLAUSE_SINGLE.has(up)) return { words: [tokens[i].value], len: 1 };
  return null;
}

export function formatSql(sql: string, opts: { uppercase?: boolean; indent?: string; caseMode?: 'upper' | 'lower' | 'preserve' } = {}): { ok: true; value: string } | { ok: false; message: string } {
  const tokens = tokenizeSql(sql);
  if (!tokens.length) return { ok: false, message: 'Paste some SQL first.' };
  const upper = opts.uppercase !== false;
  const caseMode = opts.caseMode ?? (upper ? 'upper' : 'lower');
  const kwCase = (w: string) => (caseMode === 'upper' ? w.toUpperCase() : caseMode === 'lower' ? w.toLowerCase() : w);
  const ind = opts.indent ?? '  ';
  let out = '';
  let depth = 0;
  let clause = '';
  const stripTrail = () => {
    const m = /[ \t]+$/.exec(out);
    if (!m) return;
    const before = out.slice(0, out.length - m[0].length);
    if (before === '' || before.endsWith('\n')) return; // keep line indentation
    out = before;
  };
  const newline = (extra = '') => {
    stripTrail();
    if (out && !out.endsWith('\n')) out += '\n';
    out += extra;
  };
  const space = () => {
    if (out && !/[\s(.]$/.test(out)) out += ' ';
  };
  let i = 0;
  let prevType = '';
  let prevWord = '';
  while (i < tokens.length) {
    const t = tokens[i];
    // Clause detection at top level only.
    if (depth === 0 && t.type === 'word' && prevType !== '.') {
      const m = matchClause(tokens, i);
      if (m) {
        const words = m.words.map((w) => kwCase(w));
        const text = words.join(' ');
        if (out.trim()) newline();
        out += text + '\n' + ind;
        clause = m.words.map((w) => w.toUpperCase()).join(' ');
        prevWord = m.words[m.words.length - 1];
        prevType = 'word';
        i += m.len;
        continue;
      }
    }
    if (t.type === 'word' && depth === 0 && (t.value.toUpperCase() === 'AND' || t.value.toUpperCase() === 'OR') && out.trim()) {
      newline(ind);
      out += kwCase(t.value);
      prevWord = t.value;
      prevType = 'word';
      i++;
      continue;
    }
    if (t.type === 'comment') {
      if (t.value.startsWith('--')) {
        if (out && !out.endsWith('\n')) newline();
        out += t.value + '\n';
      } else {
        space();
        out += t.value;
      }
      i++;
      prevType = 'comment';
      continue;
    }
    if (t.type === 'string' || t.type === 'quoted' || t.type === 'number' || t.type === 'word') {
      let val = t.value;
      if (t.type === 'word' && caseMode !== 'preserve' && SQL_KEYWORDS.has(val.toUpperCase()) && prevType !== '.') val = kwCase(val);
      if (prevType === 'word' || prevType === 'number' || prevType === 'string' || prevType === 'quoted' || prevType === 'close') space();
      else if (/[\s(.\n]$/.test(out) || out === '') {
        // no space needed
      } else if (!out.endsWith('\n' + ind)) space();
      out += val;
      prevWord = t.type === 'word' ? t.value : '';
      prevType = 'word';
      i++;
      continue;
    }
    const p = t.value;
    if (p === '(') {
      const kw = prevType === 'word' && SQL_KEYWORDS.has(prevWord.toUpperCase());
      if (kw) space();
      else stripTrail();
      out += '(';
      depth++;
      prevType = 'open';
      i++;
      continue;
    }
    if (p === ')') {
      stripTrail();
      out += ')';
      depth = Math.max(0, depth - 1);
      prevType = 'close';
      i++;
      continue;
    }
    if (p === ',') {
      stripTrail();
      out += ',';
      const listClause = ['SELECT', 'GROUP BY', 'ORDER BY', 'SET', 'VALUES', 'RETURNING', 'INSERT INTO'].includes(clause);
      if (depth === 0 && listClause) newline(ind);
      else out += ' ';
      prevType = 'punct';
      i++;
      continue;
    }
    if (p === '.') {
      stripTrail();
      out += '.';
      prevType = '.';
      i++;
      continue;
    }
    if (p === ';') {
      stripTrail();
      out += ';';
      prevType = 'punct';
      i++;
      if (i < tokens.length) newline();
      continue;
    }
    if (p === '*' && prevType === '.') {
      out += '*';
      prevType = 'close';
      i++;
      continue;
    }
    // General operator / punctuation: single space on both sides.
    if (out && !/[\s(.]$/.test(out)) out += ' ';
    out += p + ' ';
    prevType = 'punct';
    i++;
  }
  const result = out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return { ok: true, value: result };
}

/** Lightweight SQL syntax highlighting for a read-only preview; returns safe HTML. */
export function highlightSqlHtml(sql: string): string {
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const re = /(--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|\\.|[^'])*'|"(?:""|[^"])*"|`[^`]*`|[A-Za-z_@][A-Za-z0-9_$@#]*|\d+(?:\.\d+)?|\s+|.)/g;
  let out = '';
  let m: RegExpExecArray | null;
  while ((m = re.exec(sql)) !== null) {
    const v = m[0];
    const e = esc(v);
    if (v.startsWith('--') || v.startsWith('/*')) out += `<span class="sql-c">${e}</span>`;
    else if (v.startsWith("'")) out += `<span class="sql-s">${e}</span>`;
    else if (v.startsWith('"') || v.startsWith('`')) out += `<span class="sql-q">${e}</span>`;
    else if (/^\d/.test(v)) out += `<span class="sql-n">${e}</span>`;
    else if (/^[A-Za-z_@]/.test(v) && SQL_KEYWORDS.has(v.toUpperCase())) out += `<span class="sql-k">${e}</span>`;
    else out += e;
  }
  return out;
}

export function minifySql(sql: string): { ok: true; value: string } | { ok: false; message: string } {
  const tokens = tokenizeSql(sql);
  if (!tokens.length) return { ok: false, message: 'Paste some SQL first.' };
  let out = '';
  for (const t of tokens) {
    if (t.type === 'comment') {
      if (t.value.startsWith('--')) continue;
      out += (out && !out.endsWith(' ') ? ' ' : '') + t.value;
      continue;
    }
    let val = t.value;
    if (val === ',') {
      out = out.replace(/ +$/, '') + ', ';
      continue;
    }
    if (val === '(') {
      out = out.replace(/ +$/, '') + '(';
      continue;
    }
    if (val === ')') {
      out = out.replace(/ +$/, '') + ')';
      continue;
    }
    if (val === ';') {
      out = out.replace(/ +$/, '') + '; ';
      continue;
    }
    if (val === '.') {
      out = out.replace(/ +$/, '') + '.';
      continue;
    }
    if (!out || out.endsWith(' ') || out.endsWith('(') || out.endsWith('.')) out += val;
    else out += ' ' + val;
  }
  return { ok: true, value: out.trim() };
}

/* ======================= Text statistics ======================= */

export type TextStats = {
  chars: number;
  charsNoSpaces: number;
  words: number;
  sentences: number;
  paragraphs: number;
  lines: number;
  bytes: number;
  readingMinutes: number;
};

export function textStats(text: string): TextStats {
  const chars = Array.from(text).length;
  const charsNoSpaces = Array.from(text.replace(/\s+/g, '')).length;
  const wordMatches = text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) ?? [];
  const words = wordMatches.length;
  const sentenceParts = text.split(/[.!?。！？]+/).map((s) => s.trim()).filter(Boolean);
  const sentences = words === 0 ? 0 : Math.max(sentenceParts.length, 1);
  const paragraphs = text.trim() ? text.trim().split(/\n\s*\n/).filter((p) => p.trim()).length : 0;
  const lines = text ? text.split(/\r\n|\r|\n/).length : 0;
  const bytes = new TextEncoder().encode(text).length;
  const readingMinutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));
  return { chars, charsNoSpaces, words, sentences, paragraphs, lines, bytes, readingMinutes };
}
/* ======================= CSS ======================= */

type CssTok = { type: 'ws' | 'comment' | 'string' | 'punct' | 'word'; value: string };

function tokenizeCss(css: string): { ok: true; tokens: CssTok[] } | { ok: false; message: string } {
  const tokens: CssTok[] = [];
  let i = 0;
  const n = css.length;
  while (i < n) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      if (end === -1) return { ok: false, message: 'Unclosed comment: missing */.' };
      tokens.push({ type: 'comment', value: css.slice(i, end + 2) });
      i = end + 2;
      continue;
    }
    if (/\s/.test(c)) {
      let j = i;
      while (j < n && /\s/.test(css[j])) j++;
      tokens.push({ type: 'ws', value: css.slice(i, j) });
      i = j;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let closed = false;
      while (j < n) {
        if (css[j] === '\\') { j += 2; continue; }
        if (css[j] === c) { closed = true; j++; break; }
        j++;
      }
      if (!closed) return { ok: false, message: 'Unclosed string: missing closing ' + c + '.' };
      tokens.push({ type: 'string', value: css.slice(i, j) });
      i = j;
      continue;
    }
    if ('{};:,()[]>~+*|^$=!'.includes(c)) {
      tokens.push({ type: 'punct', value: c });
      i++;
      continue;
    }
    let j = i;
    while (j < n && !/\s/.test(css[j]) && !'{};:,()[]>~+*|^$=!'.includes(css[j]) && !(css[j] === '/' && css[j + 1] === '*')) j++;
    tokens.push({ type: 'word', value: css.slice(i, j) });
    i = j;
  }
  return { ok: true, tokens };
}

function cssTokenizeChecked(css: string): { ok: true; tokens: CssTok[] } | { ok: false; message: string } {
  if (!css.trim()) return { ok: false, message: 'Paste some CSS first.' };
  const res = tokenizeCss(css);
  if (!res.ok) return res;
  let depth = 0;
  for (const t of res.tokens) {
    if (t.type !== 'punct') continue;
    if (t.value === '{') depth++;
    else if (t.value === '}') {
      depth--;
      if (depth < 0) return { ok: false, message: 'Unexpected closing brace }: nothing is open.' };
    }
  }
  if (depth > 0) return { ok: false, message: 'Unbalanced braces: ' + depth + ' { without a matching }.' };
  return res;
}

const CSS_WRAPPER_AT = /^@(media|supports|keyframes|-webkit-keyframes|layer|container|document|scope|starting-style)\b/i;

export function formatCss(css: string, indent = '  '): { ok: true; value: string } | { ok: false; message: string } {
  const res = cssTokenizeChecked(css);
  if (!res.ok) return res;
  const tokens = res.tokens.filter((t) => t.type !== 'ws');

  let out = '';
  let line = '';
  let depth = 0;
  let parens = 0;
  const stack: Array<'wrapper' | 'decl'> = ['wrapper'];
  const pad = (d = depth) => indent.repeat(Math.max(d, 0));
  const flush = () => {
    out += line.replace(/[ \t]+$/, '') + '\n';
    line = '';
  };

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const ctx = stack[stack.length - 1];
    const prev = i > 0 ? tokens[i - 1] : null;

    if (t.type === 'comment') {
      if (line.trim()) line += ' ';
      line += t.value;
      continue;
    }

    if (t.type === 'punct') {
      const p = t.value;
      if (p === '{') {
        const prelude = line.trim();
        const kind: 'wrapper' | 'decl' = prelude.startsWith('@') && CSS_WRAPPER_AT.test(prelude) ? 'wrapper' : 'decl';
        out += pad() + prelude + ' {\n';
        line = '';
        depth++;
        stack.push(kind);
        continue;
      }
      if (p === '}') {
        if (line.trim()) {
          if (ctx === 'decl' && !line.trimEnd().endsWith(';')) line += ';';
          flush();
        }
        depth = Math.max(0, depth - 1);
        stack.pop();
        out += pad() + '}\n';
        if (depth === 0) out += '\n';
        continue;
      }
      if (p === ';') {
        line = line.replace(/[ \t]+$/, '') + ';';
        flush();
        continue;
      }
      if (p === '(') {
        const prevWord = prev && prev.type === 'word' ? prev.value.toLowerCase() : '';
        const atKeywordAlone = /^@[a-z-]+$/i.test(line.trim());
        const wantSpace = ctx === 'wrapper' && prevWord && (/^(and|or|not|only)$/.test(prevWord) || atKeywordAlone);
        if (wantSpace && line && !line.endsWith(' ')) line += ' ';
        line += '(';
        parens++;
        continue;
      }
      if (p === ')') {
        line += ')';
        parens = Math.max(0, parens - 1);
        continue;
      }
      if (p === ':') {
        if (ctx === 'decl' && parens === 0) line += ': ';
        else if (parens > 0) line += ': ';
        else line += ':';
        continue;
      }
      if (p === ',') {
        line += ', ';
        continue;
      }
      if (p === '>') {
        line = line.replace(/ +$/, '') + ' > ';
        continue;
      }
      if (p === '+' || p === '~') {
        line += parens > 0 ? ' ' + p + ' ' : p + ' ';
        continue;
      }
      // other punctuation ([ ] * | ^ $ = !)
      line += p;
      continue;
    }

    // word or string
    if (line && !line.endsWith(' ') && !line.endsWith('(') && !line.endsWith('[')) {
      const prevP = prev && prev.type === 'punct' ? prev.value : '';
      if (!['(', '[', '>', ',', ':', '+', '~', '*', '|', '^', '$', '='].includes(prevP)) line += ' ';
    }
    if (!line.trim()) line = pad() + t.value;
    else line += t.value;
  }
  if (line.trim()) flush();
  return { ok: true, value: out.replace(/\n{3,}/g, '\n\n').trimEnd() + '\n' };
}

export function minifyCss(css: string): { ok: true; value: string } | { ok: false; message: string } {
  const res = cssTokenizeChecked(css);
  if (!res.ok) return res;
  let out = '';
  let prevType = '';
  let prevVal = '';
  const tokens = res.tokens.filter((t) => t.type !== 'ws' && (t.type !== 'comment' || /^\/\*!/.test(t.value)));
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === 'comment') {
      out += t.value;
      prevType = 'comment';
      prevVal = t.value;
      continue;
    }
    if (t.type === 'punct' && t.value === ';') {
      // drop the semicolon right before a closing brace
      const next = tokens[i + 1];
      if (next && next.type === 'punct' && next.value === '}') continue;
      out += ';';
      prevType = 'punct';
      prevVal = ';';
      continue;
    }
    const needSpace =
      (prevType === 'word' && t.type === 'word') ||
      (prevType === 'word' && t.type === 'punct' && t.value === '(' && /^(and|or|not|only)$/i.test(prevVal)) ||
      (prevType === 'punct' && [')', ']'].includes(prevVal) && t.type === 'word') ||
      (prevType === 'string' && t.type === 'word') ||
      (prevType === 'word' && t.type === 'string');
    if (needSpace) out += ' ';
    out += t.value;
    prevType = t.type;
    prevVal = t.value;
  }
  return { ok: true, value: out.trim() };
}

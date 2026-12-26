// Regex testing helpers: flags, matches with indices, highlight segments, replace, pattern explanation,
// code snippets, examples / cheat sheet data, share links. Pure, no DOM.

export const VALID_FLAGS = ['g', 'i', 'm', 's', 'u', 'v', 'y', 'd'] as const;
export type RegexFlag = (typeof VALID_FLAGS)[number];

export type FlagInfo = { flag: string; name: string; desc: string };
export const FLAG_INFO: FlagInfo[] = [
  { flag: 'g', name: 'global', desc: 'Find all matches, not just the first one.' },
  { flag: 'i', name: 'ignore case', desc: 'Match letters regardless of case: A = a.' },
  { flag: 'm', name: 'multiline', desc: '^ and $ match the start and end of each line.' },
  { flag: 's', name: 'dotAll', desc: 'The dot . also matches line breaks.' },
  { flag: 'u', name: 'unicode', desc: 'Full Unicode mode: code points, \\p{…} escapes.' },
  { flag: 'v', name: 'unicodeSets', desc: 'Unicode sets mode (newer, supports [\\p{L}--[A-Z]]).' },
  { flag: 'y', name: 'sticky', desc: 'Match only at the current position (lastIndex).' },
  { flag: 'd', name: 'indices', desc: 'Expose start/end positions of every group.' },
];

export const MAX_TEXT_LENGTH = 200000;
export const MAX_MATCHES = 5000;

/** Keep only valid flag letters, drop duplicates. Order is preserved as typed. */
export function normalizeFlags(input: string): string {
  const out: string[] = [];
  for (const ch of input) {
    if ((VALID_FLAGS as readonly string[]).includes(ch) && !out.includes(ch)) out.push(ch);
  }
  return out.join('');
}

export function isHexString(s: string): boolean {
  return /^[0-9a-fA-F]+$/.test(s);
}

export type CompileOk = { ok: true; re: RegExp; source: string; flags: string };
export type CompileFail = { ok: false; message: string };
export type CompileResult = CompileOk | CompileFail;

/** Compile a pattern. Always adds the `d` (indices) flag so the match info can show positions. */
export function compileRegex(pattern: string, flags: string): CompileResult {
  const clean = normalizeFlags(flags);
  const forRun = clean.includes('d') ? clean : clean + 'd';
  try {
    const re = new RegExp(pattern, forRun);
    return { ok: true, re, source: pattern, flags: clean };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

export type GroupInfo = {
  n: number;
  name?: string;
  value: string | undefined;
  start: number | null;
  end: number | null;
};

export type MatchInfo = {
  index: number;
  end: number;
  length: number;
  match: string;
  groups: GroupInfo[];
};

export type FindOk = {
  ok: true;
  matches: MatchInfo[];
  truncated: boolean;
  tooLong?: boolean;
};
export type FindFail = { ok: false; message: string };
export type FindResult = FindOk | FindFail;

/** Run a regex over text and return every match with its groups and their exact positions. */
export function findMatches(pattern: string, text: string, flags: string): FindResult {
  if (text.length > MAX_TEXT_LENGTH) {
    return { ok: true, matches: [], truncated: false, tooLong: true };
  }
  const compiled = compileRegex(pattern, flags);
  if (!compiled.ok) return { ok: false, message: compiled.message };
  const re = compiled.re;
  // We need to see every match even when the user did not tick "g".
  if (!re.global) {
    const withG = compileRegex(pattern, normalizeFlags(flags + 'g'));
    if (!withG.ok) return { ok: false, message: withG.message };
    return run(withG.re, text, pattern);
  }
  return run(re, text, pattern);
}

type HasIndicesMatch = RegExpExecArray & {
  indices?: Array<[number, number] | undefined>;
  indicesGroups?: Record<string, [number, number] | undefined>;
};

/** Map capturing-group number -> name for named groups, in order of opening parentheses. */
export function captureGroupNames(pattern: string): Record<number, string> {
  const names: Record<number, string> = {};
  let i = 0;
  let groupNo = 0;
  while (i < pattern.length) {
    const c = pattern[i];
    if (c === '\\') {
      i += 2;
      continue;
    }
    if (c === '[') {
      let j = i + 1;
      if (pattern[j] === '^') j++;
      if (pattern[j] === ']') j++;
      while (j < pattern.length && pattern[j] !== ']') {
        if (pattern[j] === '\\') j++;
        j++;
      }
      i = j + 1;
      continue;
    }
    if (c === '(') {
      if (pattern.startsWith('(?:', i) || pattern.startsWith('(?=', i) || pattern.startsWith('(?!', i)) {
        i += 3;
        continue;
      }
      if (pattern.startsWith('(?<=', i) || pattern.startsWith('(?<!', i)) {
        i += 4;
        continue;
      }
      if (pattern.startsWith('(?<', i)) {
        const close = pattern.indexOf('>', i + 3);
        if (close > -1) {
          groupNo++;
          names[groupNo] = pattern.slice(i + 3, close);
          i = close + 1;
          continue;
        }
      }
      if (pattern.startsWith('(?', i)) {
        const cp = pattern.indexOf(':', i);
        const gt = pattern.indexOf('>', i);
        if (cp > -1 && (gt === -1 || cp < gt) && cp - i <= 6) {
          i = cp + 1;
          continue;
        }
      }
      groupNo++;
      i++;
      continue;
    }
    i++;
  }
  return names;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function run(re: RegExp, text: string, pattern: string): FindOk {
  const matches: MatchInfo[] = [];
  let truncated = false;
  const groupNames = captureGroupNames(pattern);
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const mm = m as HasIndicesMatch;
    const idx = mm.indices;
    const start = idx && idx[0] ? idx[0][0] : m.index;
    const end = idx && idx[0] ? idx[0][1] : m.index + m[0].length;
    const groups: GroupInfo[] = [];
    for (let i = 1; i < m.length; i++) {
      const gs = idx && idx[i] ? idx[i]![0] : null;
      const ge = idx && idx[i] ? idx[i]![1] : null;
      groups.push({ n: i, name: groupNames[i], value: m[i], start: gs, end: ge });
    }
    matches.push({ index: start, end, length: end - start, match: m[0], groups });
    if (m[0] === '') re.lastIndex++;
    if (matches.length >= MAX_MATCHES) {
      // peek: is there anything after the cap?
      const before = re.lastIndex;
      if (re.exec(text) !== null) truncated = true;
      re.lastIndex = before;
      break;
    }
  }
  return { ok: true, matches, truncated };
}

export type Segment = { text: string; match: number | null };

/** Split text into plain runs and match runs (for highlighting). Overlapping or zero-length matches are skipped. */
export function highlightSegments(text: string, matches: MatchInfo[]): Segment[] {
  const segs: Segment[] = [];
  let last = 0;
  matches.forEach((m, i) => {
    if (m.length === 0 || m.index < last) return;
    if (m.index > last) segs.push({ text: text.slice(last, m.index), match: null });
    segs.push({ text: text.slice(m.index, m.end), match: i });
    last = m.end;
  });
  if (last < text.length) segs.push({ text: text.slice(last), match: null });
  return segs;
}

export type ReplaceResult =
  | { ok: true; result: string; count: number }
  | { ok: false; message: string };

/** Replace all matches. Supports $&, $1, $<name>, $$ like JavaScript String.replace. */
export function replaceMatches(pattern: string, text: string, flags: string, replacement: string): ReplaceResult {
  if (text.length > MAX_TEXT_LENGTH) return { ok: false, message: 'Test string is too long to replace safely (max 200k characters).' };
  const clean = normalizeFlags(flags);
  const withG = clean.includes('g') ? clean : clean + 'g';
  let re: RegExp;
  try {
    re = new RegExp(pattern, withG);
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
  let count = 0;
  let result: string;
  try {
    result = text.replace(re, (...args) => {
      count++;
      // Replace with the user's pattern string so $&, $1, $<name>, $$ behave like String.replace.
      return expandReplacement(replacement, args);
    });
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
  if (result.length > MAX_TEXT_LENGTH * 2) return { ok: false, message: 'Replacement result is too large to display.' };
  return { ok: true, result, count };
}

function expandReplacement(replacement: string, args: unknown[]): string {
  // args: [match, p1, p2, ..., offset, string, groups?]
  const match = args[0] as string;
  let lastGroupIdx = args.length - 1;
  let groups: Record<string, string | undefined> | undefined;
  if (typeof args[lastGroupIdx] === 'object' && args[lastGroupIdx] !== null) {
    groups = args[lastGroupIdx] as Record<string, string | undefined>;
    lastGroupIdx--;
  }
  // lastGroupIdx = offset, lastGroupIdx - 1 = whole string
  const groupCount = lastGroupIdx - 2;
  return replacement.replace(/\$(\$|&|`|'|<([^>]*)>|(\d{1,2}))/g, (whole, tok: string, name: string | undefined, num: string | undefined) => {
    if (tok === '$') return '$';
    if (tok === '&') return match;
    if (tok === '`') {
      const offset = args[lastGroupIdx - 1] as number;
      return (args[lastGroupIdx] as string).slice(0, offset);
    }
    if (tok === "'") {
      const offset = args[lastGroupIdx - 1] as number;
      return (args[lastGroupIdx] as string).slice(offset + match.length);
    }
    if (name !== undefined) {
      if (!groups) return '';
      return groups[name] ?? '';
    }
    if (num !== undefined) {
      const n = Number(num);
      if (n >= 1 && n <= groupCount) return (args[n] as string | undefined) ?? '';
      if (num.length === 2) {
        const n1 = Number(num[0]);
        if (n1 >= 1 && n1 <= groupCount) return ((args[n1] as string | undefined) ?? '') + num[1];
      }
      return whole;
    }
    return whole;
  });
}

/* ======================= Pattern explanation ======================= */

export type TokenKind =
  | 'literal'
  | 'escape'
  | 'dot'
  | 'class'
  | 'anchor'
  | 'group'
  | 'lookaround'
  | 'backref'
  | 'quantifier'
  | 'alternation';

export type RegexToken = { text: string; kind: TokenKind; desc: string; depth: number };

const ESCAPE_DESC: Record<string, string> = {
  d: 'Any digit 0–9',
  D: 'Any character that is not a digit',
  w: 'Any word character: letter, digit or underscore (A–Z, a–z, 0–9, _)',
  W: 'Any character that is not a word character',
  s: 'Any whitespace: space, tab, line break',
  S: 'Any character that is not whitespace',
  b: 'Word boundary (between a word character and a non-word character)',
  B: 'Not a word boundary',
  n: 'Line feed (newline, U+000A)',
  r: 'Carriage return (U+000D)',
  t: 'Tab (U+0009)',
  f: 'Form feed (U+000C)',
  v: 'Vertical tab (U+000B)',
  '0': 'Null character (U+0000)',
};

function describeEscapeChar(ch: string): string {
  if (ch === ' ') return 'Literal space';
  if (ch === '/') return 'Literal "/" (escaped so it can live inside /…/)';
  if (/[.*+?^${}()|[\]\\/]/.test(ch)) return `Literal "${ch}"`;
  return `Literal "${ch}" (escaped)`;
}

function describeClass(raw: string): string {
  const neg = raw.startsWith('^');
  const body = neg ? raw.slice(1) : raw;
  const parts: string[] = [];
  let i = 0;
  while (i < body.length) {
    const c = body[i];
    if (c === '\\' && i + 1 < body.length) {
      const n = body[i + 1];
      if (n === 'd') parts.push('digit 0–9');
      else if (n === 'w') parts.push('word char (letter, digit, _)');
      else if (n === 's') parts.push('whitespace');
      else if (n === 'n') parts.push('newline');
      else if (n === 't') parts.push('tab');
      else parts.push(`"${n}"`);
      i += 2;
      continue;
    }
    if (i + 2 < body.length && body[i + 1] === '-') {
      parts.push(`${c}–${body[i + 2]}`);
      i += 3;
      continue;
    }
    parts.push(c === ' ' ? 'space' : c === '-' ? '"-"' : c);
    i++;
  }
  const list = parts.join(', ');
  return neg ? `Any character except: ${list || '(none)'}` : `Any one character: ${list || '(empty)'}`;
}

/** Turn a regex source into a flat list of human-readable tokens (regex101-style explanation). */
export function explainPattern(pattern: string): RegexToken[] {
  const tokens: RegexToken[] = [];
  let i = 0;
  let depth = 0;
  let groupNo = 0;
  const push = (text: string, kind: TokenKind, desc: string, d = depth) => tokens.push({ text, kind, desc, depth: d });

  const quantifierDesc = (q: string, lazy: boolean): string => {
    let base: string;
    if (q === '*') base = 'Repeat 0 or more times';
    else if (q === '+') base = 'Repeat 1 or more times';
    else if (q === '?') base = 'Optional — 0 or 1 time';
    else {
      const m = /^\{(\d+)(,(\d*))?\}$/.exec(q);
      if (!m) base = 'Repeat';
      else if (m[2] === undefined) base = `Repeat exactly ${m[1]} time${m[1] === '1' ? '' : 's'}`;
      else if (m[3] === '') base = `Repeat ${m[1]} or more times`;
      else base = `Repeat ${m[1]} to ${m[3]} times`;
    }
    return lazy ? `${base} (lazy — as few as possible)` : `${base} (greedy — as many as possible)`;
  };

  while (i < pattern.length) {
    const c = pattern[i];

    // Escape sequence
    if (c === '\\') {
      if (i + 1 >= pattern.length) {
        push('\\', 'escape', 'Trailing backslash (incomplete escape)');
        i++;
        continue;
      }
      const n = pattern[i + 1];
      if (ESCAPE_DESC[n] !== undefined) {
        push('\\' + n, 'escape', ESCAPE_DESC[n]);
        i += 2;
        continue;
      }
      if (/[1-9]/.test(n)) {
        let j = i + 1;
        while (j < pattern.length && /\d/.test(pattern[j])) j++;
        push(pattern.slice(i, j), 'backref', `Backreference — the same text that group ${pattern.slice(i + 1, j)} matched`);
        i = j;
        continue;
      }
      if (n === 'k' && pattern[i + 2] === '<') {
        const close = pattern.indexOf('>', i + 3);
        if (close > -1) {
          push(pattern.slice(i, close + 1), 'backref', `Backreference — the same text that group "${pattern.slice(i + 3, close)}" matched`);
          i = close + 1;
          continue;
        }
      }
      if ((n === 'p' || n === 'P') && pattern[i + 2] === '{') {
        const close = pattern.indexOf('}', i + 3);
        if (close > -1) {
          const prop = pattern.slice(i + 3, close);
          push(pattern.slice(i, close + 1), 'escape', `${n === 'p' ? 'A character in' : 'A character not in'} Unicode property ${prop} (needs the u flag)`);
          i = close + 1;
          continue;
        }
      }
      if (n === 'x' && isHexString(pattern.slice(i + 2, i + 4)) && pattern.slice(i + 2, i + 4).length === 2) {
        const cp = parseInt(pattern.slice(i + 2, i + 4), 16);
        push(pattern.slice(i, i + 4), 'escape', `Character U+${cp.toString(16).toUpperCase().padStart(4, '0')}`);
        i += 4;
        continue;
      }
      if (n === 'u') {
        if (pattern[i + 2] === '{') {
          const close = pattern.indexOf('}', i + 3);
          if (close > -1) {
            const hex = pattern.slice(i + 3, close);
            const cp = parseInt(hex, 16);
            push(pattern.slice(i, close + 1), 'escape', Number.isFinite(cp) ? `Character U+${cp.toString(16).toUpperCase().padStart(4, '0')} (${String.fromCodePoint(cp)})` : 'Unicode code point escape');
            i = close + 1;
            continue;
          }
        } else {
          const hex = pattern.slice(i + 2, i + 6);
          if (hex.length === 4 && isHexString(hex)) {
            const cp = parseInt(hex, 16);
            push(pattern.slice(i, i + 6), 'escape', `Character U+${hex.toUpperCase()}${cp >= 32 ? ` (${String.fromCharCode(cp)})` : ''}`);
            i += 6;
            continue;
          }
        }
      }
      if (n === 'c' && /[A-Za-z]/.test(pattern[i + 2] ?? '')) {
        push(pattern.slice(i, i + 3), 'escape', `Control character Ctrl+${pattern[i + 2]}`);
        i += 3;
        continue;
      }
      push('\\' + n, 'escape', describeEscapeChar(n));
      i += 2;
      continue;
    }

    // Character class
    if (c === '[') {
      let j = i + 1;
      let closed = false;
      if (pattern[j] === '^') j++;
      if (pattern[j] === ']') j++; // literal ] as first char
      while (j < pattern.length) {
        if (pattern[j] === '\\') {
          j += 2;
          continue;
        }
        if (pattern[j] === ']') {
          closed = true;
          j++;
          break;
        }
        j++;
      }
      const raw = pattern.slice(i, closed ? j : pattern.length);
      const inner = raw.slice(1, closed ? -1 : undefined);
      push(raw, 'class', closed ? describeClass(inner) : 'Unclosed character class — missing "]"');
      i = closed ? j : pattern.length;
      continue;
    }

    // Groups
    if (c === '(') {
      if (pattern.startsWith('(?:', i)) {
        push('(?:', 'group', 'Start of a non-capturing group — groups without storing the result');
        depth++;
        i += 3;
        continue;
      }
      if (pattern.startsWith('(?=', i)) {
        push('(?=', 'lookaround', 'Positive lookahead — the text after this position must match, but is not consumed');
        depth++;
        i += 3;
        continue;
      }
      if (pattern.startsWith('(?!', i)) {
        push('(?!', 'lookaround', 'Negative lookahead — the text after this position must not match');
        depth++;
        i += 3;
        continue;
      }
      if (pattern.startsWith('(?<=', i)) {
        push('(?<=', 'lookaround', 'Positive lookbehind — the text before this position must match');
        depth++;
        i += 4;
        continue;
      }
      if (pattern.startsWith('(?<!', i)) {
        push('(?<!', 'lookaround', 'Negative lookbehind — the text before this position must not match');
        depth++;
        i += 4;
        continue;
      }
      if (pattern.startsWith('(?<', i)) {
        const close = pattern.indexOf('>', i + 3);
        if (close > -1) {
          groupNo++;
          const name = pattern.slice(i + 3, close);
          push(pattern.slice(i, close + 1), 'group', `Start of named capturing group #${groupNo} "${name}" — stored as $${groupNo} and $<${name}>`);
          depth++;
          i = close + 1;
          continue;
        }
      }
      if (pattern.startsWith('(?', i)) {
        // inline modifiers like (?i:...) or (?<name> handled above
        const closeParen = pattern.indexOf(':', i);
        const gt = pattern.indexOf('>', i);
        if (closeParen > -1 && (gt === -1 || closeParen < gt) && closeParen - i <= 6) {
          const mods = pattern.slice(i + 2, closeParen);
          push(pattern.slice(i, closeParen + 1), 'group', `Start of group with inline flags "${mods}"`);
          depth++;
          i = closeParen + 1;
          continue;
        }
      }
      groupNo++;
      push('(', 'group', `Start of capturing group #${groupNo} — stored as $${groupNo}`);
      depth++;
      i++;
      continue;
    }
    if (c === ')') {
      depth = Math.max(0, depth - 1);
      push(')', 'group', 'End of group', depth);
      i++;
      continue;
    }

    if (c === '^') {
      push('^', 'anchor', 'Start of the string — or of a line with the m flag');
      i++;
      continue;
    }
    if (c === '$') {
      push('$', 'anchor', 'End of the string — or of a line with the m flag');
      i++;
      continue;
    }
    if (c === '.') {
      push('.', 'dot', 'Any character except a line break (any character at all with the s flag)');
      i++;
      continue;
    }
    if (c === '|') {
      push('|', 'alternation', 'Alternation — match either the expression before or after this bar');
      i++;
      continue;
    }
    if (c === '*' || c === '+' || c === '?') {
      const prev = tokens[tokens.length - 1];
      if (c === '?' && prev && prev.kind === 'quantifier') {
        push('?', 'quantifier', 'Lazy modifier — the previous quantifier matches as few times as possible');
        i++;
        continue;
      }
      const lazy = pattern[i + 1] === '?';
      push(c + (lazy ? '?' : ''), 'quantifier', quantifierDesc(c, lazy));
      i += lazy ? 2 : 1;
      continue;
    }
    if (c === '{') {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(pattern.slice(i));
      if (m) {
        const lazy = pattern[i + m[0].length] === '?';
        push(m[0] + (lazy ? '?' : ''), 'quantifier', quantifierDesc(m[0], lazy));
        i += m[0].length + (lazy ? 1 : 0);
        continue;
      }
    }

    // Run of plain literal characters
    let j = i;
    while (j < pattern.length && !'\\[(|)*+?{}^$.'.includes(pattern[j])) j++;
    const lit = pattern.slice(i, j);
    push(lit, 'literal', lit.length === 1 ? `Literal character "${lit}"` : `Literal text "${lit}"`);
    i = j;
  }
  return tokens;
}

/** True when the first matching atom of a group body is followed by a quantifier (* + ? {n}). */
function firstAtomQuantified(inner: string): boolean {
  let j = 0;
  while (j < inner.length && (inner[j] === '^' || inner[j] === '$')) j++;
  if (j >= inner.length) return false;
  const c = inner[j];
  if (c === '\\') {
    j += 2;
    while (inner[j] === '{' || inner[j] === '?') {
      if (inner[j] === '{') {
        const cl = inner.indexOf('}', j);
        j = cl > -1 ? cl + 1 : j + 1;
      } else break;
    }
  } else if (c === '[') {
    j++;
    if (inner[j] === '^') j++;
    if (inner[j] === ']') j++;
    while (j < inner.length && inner[j] !== ']') {
      if (inner[j] === '\\') j++;
      j++;
    }
    j++;
  } else if (c === '(') {
    let depth = 0;
    while (j < inner.length) {
      const ch = inner[j];
      if (ch === '\\') {
        j += 2;
        continue;
      }
      if (ch === '[') {
        j++;
        while (j < inner.length && inner[j] !== ']') {
          if (inner[j] === '\\') j++;
          j++;
        }
      } else if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) {
          j++;
          break;
        }
      }
      j++;
    }
  } else {
    j++;
  }
  const next = inner[j];
  return next === '*' || next === '+' || next === '{' || next === '?';
}

/** Rough check for nested quantifiers that can cause catastrophic backtracking (e.g. (a+)+). */
export function backtrackingRisk(pattern: string): boolean {
  let i = 0;
  const stack: number[] = []; // index where each group's body starts
  while (i < pattern.length) {
    const c = pattern[i];
    if (c === '\\') {
      i += 2;
      continue;
    }
    if (c === '[') {
      let j = i + 1;
      if (pattern[j] === '^') j++;
      if (pattern[j] === ']') j++;
      while (j < pattern.length && pattern[j] !== ']') {
        if (pattern[j] === '\\') j++;
        j++;
      }
      i = j + 1;
      continue;
    }
    if (c === '(') {
      let bodyStart = i + 1;
      if (pattern[bodyStart] === '?') {
        const n = pattern[bodyStart + 1];
        if (n === ':' || n === '=' || n === '!') bodyStart += 2;
        else if (n === '<') {
          if (pattern[bodyStart + 2] === '=' || pattern[bodyStart + 2] === '!') bodyStart += 3;
          else {
            const close = pattern.indexOf('>', bodyStart + 2);
            bodyStart = close > -1 ? close + 1 : bodyStart + 2;
          }
        } else {
          const cp = pattern.indexOf(':', bodyStart);
          bodyStart = cp > -1 && cp - bodyStart <= 6 ? cp + 1 : bodyStart + 1;
        }
      }
      stack.push(bodyStart);
      i++;
      continue;
    }
    if (c === ')') {
      const bodyStart = stack.pop();
      if (bodyStart !== undefined) {
        const inner = pattern.slice(bodyStart, i);
        const next = pattern[i + 1];
        const quantNext = next === '*' || next === '+' || next === '{';
        if (quantNext && inner.length > 0) {
          const innerHasAlt = /(?:^|[^\\])\|/.test(inner);
          // Repeating a group whose first atom is itself repeated — like (\w+)+ or (\w+\s?)+.
          // A mandatory literal first (e.g. (?:\.[\w-]+)+) anchors each repetition and is fine.
          if (innerHasAlt || firstAtomQuantified(inner)) return true;
        }
      }
      i++;
      continue;
    }
    i++;
  }
  return false;
}

/* ======================= Code snippets ======================= */

export type CodeSnippet = { lang: string; code: string };

function escapeRegExpLiteral(p: string): string {
  // Escape unescaped "/" so the pattern can be embedded in /…/flags.
  let out = '';
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === '\\' && i + 1 < p.length) {
      out += c + p[i + 1];
      i++;
      continue;
    }
    if (c === '/') out += '\\/';
    else out += c;
  }
  return out;
}

function jsStringDouble(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t');
}

function pythonPatternLiteral(s: string): string {
  // Prefer a raw string r"..." so backslashes stay as written; fall back to a normal string when it ends with a backslash.
  if (/(^|[^\\])(\\\\)*\\$/.test(s)) return JSON.stringify(s);
  return `r"${s.replace(/"/g, '\\"')}"`;
}

export function codeSnippets(pattern: string, flags: string): CodeSnippet[] {
  const clean = normalizeFlags(flags);
  const literal = `/${escapeRegExpLiteral(pattern)}/${clean}`;
  const pyFlags: string[] = [];
  if (clean.includes('i')) pyFlags.push('re.IGNORECASE');
  if (clean.includes('m')) pyFlags.push('re.MULTILINE');
  if (clean.includes('s')) pyFlags.push('re.DOTALL');
  if (clean.includes('u')) pyFlags.push('re.UNICODE');
  const pyFlagStr = pyFlags.length ? `, ${pyFlags.join(' | ')}` : '';

  const javaFlags: string[] = [];
  if (clean.includes('i')) javaFlags.push('Pattern.CASE_INSENSITIVE');
  if (clean.includes('m')) javaFlags.push('Pattern.MULTILINE');
  if (clean.includes('s')) javaFlags.push('Pattern.DOTALL');
  if (clean.includes('u')) javaFlags.push('Pattern.UNICODE_CASE');
  const javaFlagStr = javaFlags.length ? `, ${javaFlags.join(' | ')}` : '';

  const goInline = (clean.includes('i') ? 'i' : '') + (clean.includes('m') ? 'm' : '') + (clean.includes('s') ? 's' : '');
  const goPattern = goInline ? `(?${goInline})${pattern}` : pattern;

  const phpMods = (clean.includes('i') ? 'i' : '') + (clean.includes('m') ? 'm' : '') + (clean.includes('s') ? 's' : '') + (clean.includes('u') ? 'u' : '');

  const grepFlags = '-P' + (clean.includes('i') ? 'i' : '') + (clean.includes('o') ? '' : '');

  return [
    {
      lang: 'JavaScript',
      code: `const re = ${literal};\nconst matches = [...text.matchAll(re)];`,
    },
    {
      lang: 'Python',
      code: `import re\npattern = re.compile(${pythonPatternLiteral(pattern)}${pyFlagStr})\nmatches = pattern.findall(text)`,
    },
    {
      lang: 'PHP',
      code: `preg_match_all('/${escapeRegExpLiteral(pattern)}/${phpMods}', $text, $matches);`,
    },
    {
      lang: 'Java',
      code: `Pattern pattern = Pattern.compile("${jsStringDouble(pattern)}"${javaFlagStr});\nMatcher m = pattern.matcher(text);\nwhile (m.find()) { /* m.group() */ }`,
    },
    {
      lang: 'Go',
      code: `re := regexp.MustCompile(\`${goPattern.replace(/`/g, '` + "`" + `')}\`)\nmatches := re.FindAllString(text, -1)`,
    },
    {
      lang: 'grep',
      code: `grep ${grepFlags} '${pattern.replace(/'/g, `'\\''`)}' file.txt`,
    },
  ];
}

/* ======================= Examples + cheat sheet ======================= */

export type RegexExample = { name: string; pattern: string; flags: string; text: string };

export const EXAMPLES: RegexExample[] = [
  {
    name: 'Email addresses',
    pattern: '[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+',
    flags: 'g',
    text: 'Contact ada@example.com or grace@navy.mil for details.\nNot an email: hello@localhost.',
  },
  {
    name: 'URLs',
    pattern: 'https?:\\/\\/[^\\s"\'<>]+',
    flags: 'g',
    text: 'Docs: https://codetiny.org/url-encode-decode/ and http://example.com/a?b=1.\nBroken: http://',
  },
  {
    name: 'Dates with named groups (YYYY-MM-DD)',
    pattern: '(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})',
    flags: 'g',
    text: 'Release 2026-12-26 · Previous 2025-01-09 · Draft 2026-13-40',
  },
  {
    name: 'IPv4 addresses',
    pattern: '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b',
    flags: 'g',
    text: 'Server 192.168.1.24, gateway 10.0.0.1; version 1.2.3 has only three parts.',
  },
  {
    name: 'Hex colors',
    pattern: '#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\\b',
    flags: 'g',
    text: 'Primary #2563eb, accent #f59e0b, ink #111, not a color #12345.',
  },
  {
    name: 'US phone numbers',
    pattern: '\\(?(\\d{3})\\)?[-.\\s]?(\\d{3})[-.\\s]?(\\d{4})',
    flags: 'g',
    text: 'Call (555) 123-4567 or 555.987.6543 — desk: 555 123 4567.',
  },
  {
    name: 'Log lines (named groups + m flag)',
    pattern: '^(?<level>INFO|WARN|ERROR)\\s+(?<ts>[\\d:T-]+)\\s+(?<msg>.*)$',
    flags: 'gm',
    text: 'INFO 2026-12-26T09:12:44 server started\nWARN 2026-12-26T09:13:02 slow query 1.2s\nERROR 2026-12-26T09:13:05 connection reset',
  },
  {
    name: 'Duplicate words (backreference)',
    pattern: '\\b(\\w+)\\s+\\1\\b',
    flags: 'gi',
    text: 'This is is a test test of duplicate words.',
  },
  {
    name: 'Trailing whitespace',
    pattern: '[ \\t]+$',
    flags: 'gm',
    text: 'clean line\nline with spaces   \ntab here\t\nlast line',
  },
];

export type CheatGroup = { title: string; items: Array<{ token: string; desc: string }> };

export const CHEATSHEET: CheatGroup[] = [
  {
    title: 'Character classes',
    items: [
      { token: '\\d', desc: 'Any digit 0–9' },
      { token: '\\w', desc: 'Word character: letter, digit, _' },
      { token: '\\s', desc: 'Whitespace: space, tab, newline' },
      { token: '.', desc: 'Any character except newline' },
      { token: '[abc]', desc: 'Any one of a, b or c' },
      { token: '[^abc]', desc: 'Any character except a, b, c' },
      { token: '[a-z0-9]', desc: 'Any char in the range a–z or 0–9' },
    ],
  },
  {
    title: 'Anchors',
    items: [
      { token: '^', desc: 'Start of the string or line (m flag)' },
      { token: '$', desc: 'End of the string or line (m flag)' },
      { token: '\\b', desc: 'Word boundary' },
      { token: '\\B', desc: 'Not a word boundary' },
    ],
  },
  {
    title: 'Quantifiers',
    items: [
      { token: '*', desc: '0 or more times' },
      { token: '+', desc: '1 or more times' },
      { token: '?', desc: '0 or 1 time (optional)' },
      { token: '{3}', desc: 'Exactly 3 times' },
      { token: '{2,}', desc: '2 or more times' },
      { token: '{2,4}', desc: 'Between 2 and 4 times' },
      { token: '+?', desc: 'Lazy: as few as possible' },
    ],
  },
  {
    title: 'Groups & references',
    items: [
      { token: '(...)', desc: 'Capturing group — stored as $1, $2…' },
      { token: '(?:...)', desc: 'Non-capturing group' },
      { token: '(?<name>...)', desc: 'Named capturing group' },
      { token: '|', desc: 'Alternation: this or that' },
      { token: '\\1', desc: 'Backreference to group 1' },
      { token: '\\k<name>', desc: 'Backreference to a named group' },
    ],
  },
  {
    title: 'Lookaround',
    items: [
      { token: '(?=...)', desc: 'Positive lookahead — must be followed by' },
      { token: '(?!...)', desc: 'Negative lookahead — must not be followed by' },
      { token: '(?<=...)', desc: 'Positive lookbehind — must be preceded by' },
      { token: '(?<!...)', desc: 'Negative lookbehind — must not be preceded by' },
    ],
  },
  {
    title: 'Escapes',
    items: [
      { token: '\\.', desc: 'Literal dot (also \\* \\+ \\? \\( \\) \\[ \\] \\{ \\} \\\\ \\/ \\|)' },
      { token: '\\n', desc: 'Newline' },
      { token: '\\t', desc: 'Tab' },
      { token: '\\u{1F600}', desc: 'Unicode code point (u flag)' },
      { token: '\\p{L}', desc: 'Unicode letter (u flag)' },
    ],
  },
];

/* ======================= Share links ======================= */

export type ShareState = { pattern: string; flags: string; text: string };

export function encodeShare(state: ShareState): string {
  const parts = [`p=${encodeURIComponent(state.pattern)}`, `f=${encodeURIComponent(state.flags)}`];
  if (state.text) parts.push(`t=${encodeURIComponent(state.text)}`);
  return '#' + parts.join('&');
}

export function decodeShare(hash: string): ShareState | null {
  const h = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!h) return null;
  const params = new Map<string, string>();
  for (const part of h.split('&')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq);
    const v = part.slice(eq + 1);
    try {
      params.set(k, decodeURIComponent(v));
    } catch {
      params.set(k, v);
    }
  }
  if (!params.has('p')) return null;
  return {
    pattern: params.get('p') ?? '',
    flags: normalizeFlags(params.get('f') ?? ''),
    text: params.get('t') ?? '',
  };
}
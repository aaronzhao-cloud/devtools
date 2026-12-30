// Pure helpers and reference data for the interactive JSON cheat sheet
// (/templates/). Everything here runs in the browser and in node:test.

export interface JsonSample {
  id: string;
  label: string;
  source: string;
}

export interface JsonErrorCase {
  id: string;
  title: string;
  why: string;
  fix: string;
  wrong: string;
  right: string;
}

export const VALID_SAMPLE = `{
  "user": {
    "id": 42,
    "name": "Maya Chen",
    "roles": ["admin", "editor"],
    "active": true
  },
  "meta": {
    "requestId": "req_8f2c1a",
    "cached": false,
    "retries": 0,
    "nextCursor": null
  }
}`;

export const JSON_TYPES: { name: string; example: string; note: string }[] = [
  { name: 'String', example: '"hello"', note: 'double quotes only' },
  { name: 'Number', example: '42', note: 'no leading zeros' },
  { name: 'Boolean', example: 'true', note: 'true or false' },
  { name: 'null', example: 'null', note: 'empty value' },
  { name: 'Object', example: '{"key": "value"}', note: 'string keys only' },
  { name: 'Array', example: '[1, 2, 3]', note: 'ordered values' },
];

export const JSON_RULES: { title: string; body: string }[] = [
  { title: 'Double quotes only', body: 'Keys and string values use "double quotes". Single quotes are not valid.' },
  { title: 'No trailing commas', body: 'Never leave a comma before a closing } or ].' },
  { title: 'No comments', body: '// line comments and /* block comments */ are rejected by JSON.parse.' },
  { title: 'One top-level value', body: 'The whole document is a single value. No NaN, undefined, or second document.' },
];

export const JSON_ESCAPES = [
  ['\\"', 'quote'],
  ['\\\\', 'backslash'],
  ['\\n', 'new line'],
  ['\\t', 'tab'],
  ['\\r', 'carriage return'],
  ['\\uXXXX', 'unicode code point'],
];

export const JSON_ERROR_CASES: JsonErrorCase[] = [
  {
    id: 'trailing-comma',
    title: 'Trailing comma',
    why: 'A comma before the closing brace or bracket leaves JSON expecting another value.',
    fix: 'Delete the last comma before } or ].',
    wrong: `{
  "name": "Maya",
  "active": true,
}`,
    right: `{
  "name": "Maya",
  "active": true
}`,
  },
  {
    id: 'single-quotes',
    title: 'Single quotes',
    why: 'JSON strings and keys must use double quotes; single-quoted values are rejected.',
    fix: 'Replace every \' with " around keys and strings.',
    wrong: `{
  'name': 'Maya',
  'active': true
}`,
    right: `{
  "name": "Maya",
  "active": true
}`,
  },
  {
    id: 'unquoted-keys',
    title: 'Unquoted key',
    why: 'Object keys must be strings wrapped in double quotes.',
    fix: 'Put double quotes around the key: "name".',
    wrong: `{
  name: "Maya",
  active: true
}`,
    right: `{
  "name": "Maya",
  "active": true
}`,
  },
  {
    id: 'comments',
    title: 'Comment in JSON',
    why: 'Comments are not part of the JSON standard and JSON.parse rejects them.',
    fix: 'Remove // and /* */ comments, or keep notes outside the JSON file.',
    wrong: `{
  // database settings
  "host": "db.internal",
  "port": 5432
}`,
    right: `{
  "host": "db.internal",
  "port": 5432
}`,
  },
  {
    id: 'missing-comma',
    title: 'Missing comma',
    why: 'Two properties sit next to each other with no comma between them.',
    fix: 'Add a comma after the previous value.',
    wrong: `{
  "name": "Maya"
  "active": true
}`,
    right: `{
  "name": "Maya",
  "active": true
}`,
  },
  {
    id: 'unclosed-bracket',
    title: 'Unclosed bracket',
    why: 'An opening [ or { never gets its matching closing character.',
    fix: 'Close every opening { with } and every [ with ].',
    wrong: `{
  "users": [
    { "id": 1 },
    { "id": 2 }`,
    right: `{
  "users": [
    { "id": 1 },
    { "id": 2 }
  ]
}`,
  },
  {
    id: 'raw-newline',
    title: 'Line break inside a string',
    why: 'A raw newline inside quotes ends the line before the string is closed.',
    fix: 'Use the escape sequence \\n instead of a real line break.',
    wrong: `{
  "note": "line one
line two"
}`,
    right: `{
  "note": "line one\\nline two"
}`,
  },
  {
    id: 'nan-undefined',
    title: 'NaN or undefined',
    why: 'JSON only allows finite numbers, true, false, null, strings, arrays and objects.',
    fix: 'Replace NaN / undefined with null, or remove the property.',
    wrong: `{
  "score": NaN,
  "count": undefined
}`,
    right: `{
  "score": null,
  "count": null
}`,
  },
];

export const QUICK_SAMPLES: JsonSample[] = [
  { id: 'valid', label: 'API response', source: VALID_SAMPLE },
  ...JSON_ERROR_CASES.filter((c) => ['trailing-comma', 'single-quotes', 'missing-comma', 'comments'].includes(c.id)).map(
    (c) => ({ id: c.id, label: c.title, source: c.wrong }),
  ),
];

export type JsonErrorKind =
  | 'valid'
  | 'empty'
  | 'bom'
  | 'comments'
  | 'single-quotes'
  | 'raw-newline'
  | 'unclosed-string'
  | 'unquoted-keys'
  | 'trailing-comma'
  | 'nan-undefined'
  | 'leading-zero'
  | 'mismatched-bracket'
  | 'unclosed-bracket'
  | 'multiple-documents'
  | 'missing-comma'
  | 'syntax';

export interface JsonDiagnostic {
  ok: boolean;
  kind: JsonErrorKind;
  title: string;
  message: string;
  fix: string;
  line: number;
  column: number;
  raw?: string;
  summary?: string;
  lines: number;
  chars: number;
}

interface Candidate {
  index: number;
  kind: JsonErrorKind;
  title: string;
  message: string;
  fix: string;
}

function lineColumnAt(text: string, index: number): { line: number; column: number } {
  const safe = Math.max(0, Math.min(index, Math.max(0, text.length - 1)));
  let line = 1;
  let lastNewline = -1;
  for (let i = 0; i < safe; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
      lastNewline = i;
    }
  }
  return { line, column: safe - lastNewline };
}

function positionFromMessage(raw: string): number | null {
  const pos = raw.match(/at position (\d+)/i);
  if (pos) return Number(pos[1]);
  const lc = raw.match(/line (\d+) column (\d+)/i);
  if (!lc) return null;
  const line = Number(lc[1]);
  const col = Number(lc[2]);
  if (!line || !col) return null;
  return null;
}

function lineColumnFromMessage(text: string, raw: string): { line: number; column: number } | null {
  const lc = raw.match(/line (\d+) column (\d+)/i);
  if (lc) return { line: Number(lc[1]), column: Number(lc[2]) };
  const pos = positionFromMessage(raw);
  if (pos != null) return lineColumnAt(text, pos);
  return null;
}

// Replace string contents with spaces but keep quotes and newlines so regex
// indexes still map 1:1 to the original source.
function maskJsonStrings(text: string): string {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (!inString) {
      if (ch === '"') {
        inString = true;
        out += '"';
      } else {
        out += ch;
      }
      continue;
    }
    if (ch === '\n') {
      // Leave the line break visible; the string-issue scanner reports it.
      out += '\n';
      inString = false;
      escaped = false;
      continue;
    }
    if (escaped) {
      escaped = false;
      out += ' ';
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      out += ' ';
      continue;
    }
    if (ch === '"') {
      inString = false;
      out += '"';
      continue;
    }
    out += ' ';
  }
  return out;
}

function scanStringIssues(text: string): Candidate[] {
  const found: Candidate[] = [];
  let inString = false;
  let escaped = false;
  let start = -1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (!inString) {
      if (ch === '"') {
        inString = true;
        start = i;
      }
      continue;
    }
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = false;
      continue;
    }
    if (ch === '\n') {
      found.push({
        index: start,
        kind: 'raw-newline',
        title: 'Line break inside a string',
        message: 'A string is closed on a new line, but JSON strings cannot contain raw line breaks.',
        fix: 'Join the string on one line and write \\n where you want a line break.',
      });
      inString = false;
      escaped = false;
      continue;
    }
  }
  if (inString) {
    found.push({
      index: start,
      kind: 'unclosed-string',
      title: 'Unclosed string',
      message: 'This double-quoted string never closes before the end of the input.',
      fix: 'Add the missing closing " or check for an unescaped quote inside the text.',
    });
  }
  return found;
}

function scanSingleQuotes(text: string): Candidate[] {
  const found: Candidate[] = [];
  let inDouble = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inDouble) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === "'") {
      found.push({
        index: i,
        kind: 'single-quotes',
        title: 'Single-quoted string',
        message: 'JSON does not allow single quotes around strings or keys.',
        fix: 'Replace the single quotes with double quotes: "text".',
      });
    }
  }
  return found;
}

function scanBrackets(masked: string): Candidate[] {
  const found: Candidate[] = [];
  const stack: { ch: string; index: number }[] = [];
  for (let i = 0; i < masked.length; i++) {
    const ch = masked[i];
    if (ch === '{' || ch === '[') {
      stack.push({ ch, index: i });
    } else if (ch === '}' || ch === ']') {
      const top = stack.pop();
      if (!top) {
        found.push({
          index: i,
          kind: 'mismatched-bracket',
          title: `Unexpected closing ${ch}`,
          message: `There is no matching opening ${ch === '}' ? '{' : '['} before this ${ch}.`,
          fix: `Remove this ${ch} or add the missing opening ${ch === '}' ? '{' : '['} before it.`,
        });
        continue;
      }
      const expected = top.ch === '{' ? '}' : ']';
      if (ch !== expected) {
        found.push({
          index: i,
          kind: 'mismatched-bracket',
          title: `Closing ${ch} does not match ${top.ch}`,
          message: `This closing ${ch} does not match the ${top.ch} opened earlier — that ${top.ch} needs ${expected}.`,
          fix: `Change this ${ch} to ${expected}, or close the ${top.ch} before closing the outer structure.`,
        });
        // The first mismatched closer is the structural error a reader hits;
        // do not also report the outer openers left over after it.
        return found;
      }
    }
  }
  if (stack.length) {
    const top = stack[stack.length - 1];
    const expected = top.ch === '{' ? '}' : ']';
    found.push({
      index: top.index,
      kind: 'unclosed-bracket',
      title: `Unclosed ${top.ch === '{' ? 'object' : 'array'}`,
      message: `This opening ${top.ch} is never closed with ${expected}.`,
      fix: `Add the missing ${expected} at the end of this ${top.ch === '{' ? 'object' : 'array'}.`,
    });
  }
  return found;
}

function detectCandidates(text: string): Candidate[] {
  const candidates: Candidate[] = [];
  const masked = maskJsonStrings(text);

  // Unexpected byte-order mark.
  if (text.charCodeAt(0) === 0xfeff) {
    candidates.push({
      index: 0,
      kind: 'bom',
      title: 'Byte-order mark (BOM) at the start',
      message: 'The file begins with an invisible BOM character, so JSON.parse sees an invalid token.',
      fix: 'Save the file as UTF-8 without BOM, or remove the hidden character before the first { or [.',
    });
  }

  // Comments outside strings.
  const commentRe = /\/\/|\/\*/g;
  let cm: RegExpExecArray | null;
  while ((cm = commentRe.exec(masked))) {
    candidates.push({
      index: cm.index,
      kind: 'comments',
      title: 'Comment is not allowed in JSON',
      message: 'JSON.parse rejects // line comments and /* block comments */.',
      fix: 'Delete the comment or move the note into a separate file.',
    });
  }

  // Single quotes outside double-quoted strings.
  candidates.push(...scanSingleQuotes(text));

  // Raw newlines and unclosed strings.
  candidates.push(...scanStringIssues(text));

  // Unquoted object keys.
  const keyRe = /([{,]\s*)([A-Za-z_$][A-Za-z0-9_$]*)(\s*:)/g;
  let km: RegExpExecArray | null;
  while ((km = keyRe.exec(masked))) {
    candidates.push({
      index: km.index + km[1].length,
      kind: 'unquoted-keys',
      title: 'Object key is not quoted',
      message: `The key ${km[2]} has no double quotes, but JSON keys must be strings.`,
      fix: `Wrap the key in double quotes: "${km[2]}".`,
    });
  }

  // Trailing commas before } or ].
  const trailingRe = /,\s*[}\]]/g;
  let tm: RegExpExecArray | null;
  while ((tm = trailingRe.exec(masked))) {
    candidates.push({
      index: tm.index,
      kind: 'trailing-comma',
      title: 'Trailing comma',
      message: 'A comma appears before the closing brace or bracket, so the parser expects another value.',
      fix: 'Delete the comma before } or ].',
    });
  }

  // NaN / undefined / Infinity outside strings.
  const literalRe = /\b(?:NaN|undefined|Infinity)\b/g;
  let lm: RegExpExecArray | null;
  while ((lm = literalRe.exec(masked))) {
    const word = lm[0];
    candidates.push({
      index: lm.index,
      kind: 'nan-undefined',
      title: `${word} is not valid JSON`,
      message: `JSON has no ${word} value; only numbers, strings, booleans, null, arrays and objects are allowed.`,
      fix: `Replace ${word} with null (or remove the property).`,
    });
  }

  // Leading zeros in numbers.
  const zeroRe = /(^|[:,\s[])(-?0\d+)(?![\d.eE])/g;
  let zm: RegExpExecArray | null;
  while ((zm = zeroRe.exec(masked))) {
    candidates.push({
      index: zm.index + zm[1].length,
      kind: 'leading-zero',
      title: 'Number has a leading zero',
      message: `${zm[2]} is not a valid JSON number because JSON forbids leading zeros.`,
      fix: `Remove the leading zero (for example write ${zm[2].replace(/^(-?)0+/, '$1') || '0'}).`,
    });
  }

  candidates.push(...scanBrackets(masked));
  return candidates;
}

function summarize(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) {
    const n = value.length;
    return n === 0 ? 'empty array' : `array with ${n} item${n === 1 ? '' : 's'}`;
  }
  const t = typeof value;
  if (t === 'object') {
    const n = Object.keys(value as Record<string, unknown>).length;
    return n === 0 ? 'empty object' : `object with ${n} top-level key${n === 1 ? '' : 's'}`;
  }
  if (t === 'string') return 'string value';
  if (t === 'number') return 'number value';
  if (t === 'boolean') return 'boolean value';
  return t;
}

function rawClean(raw: string): string {
  return raw.replace(/^JSON\.parse:\s*/i, '').replace(/\s+/g, ' ').trim();
}

export function diagnoseJson(source: string): JsonDiagnostic {
  const text = source ?? '';
  const chars = text.length;
  const lines = text ? text.split('\n').length : 0;
  const emptyDiag: JsonDiagnostic = {
    ok: false,
    kind: 'empty',
    title: 'Nothing to check yet',
    message: 'Paste JSON above, or load a sample to see the checker in action.',
    fix: 'Try the "API response" sample if you want a valid starting point.',
    line: 1,
    column: 1,
    lines,
    chars,
  };
  if (!text.trim() || text.trim() === '\ufeff') return emptyDiag;
  if (text.charCodeAt(0) === 0xfeff) {
    return {
      ok: false,
      kind: 'bom',
      title: 'Byte-order mark (BOM) at the start',
      message: 'The file begins with an invisible BOM character, so JSON.parse sees an invalid token.',
      fix: 'Save the file as UTF-8 without BOM, or remove the hidden character before the first { or [.',
      line: 1,
      column: 1,
      lines,
      chars,
    };
  }

  try {
    const value = JSON.parse(text);
    return {
      ok: true,
      kind: 'valid',
      title: 'Valid JSON',
      message: `Parsed as ${summarize(value)}.`,
      fix: '',
      line: 1,
      column: 1,
      summary: summarize(value),
      lines,
      chars,
    };
  } catch (err) {
    const raw = rawClean(err instanceof Error ? err.message : String(err));
    const candidates = detectCandidates(text);
    if (candidates.length) {
      // Report the first error a reader would hit in the source.
      candidates.sort((a, b) => a.index - b.index);
      const hit = candidates[0];
      const lc = lineColumnAt(text, hit.index);
      return {
        ok: false,
        kind: hit.kind,
        title: hit.title,
        message: hit.message,
        fix: hit.fix,
        line: lc.line,
        column: lc.column,
        raw,
        lines,
        chars,
      };
    }

    const msgLc = lineColumnFromMessage(text, raw);
    const posMatch = raw.match(/at position (\d+)/i);
    const fallbackPos = posMatch ? Number(posMatch[1]) : 0;
    const posLc = lineColumnAt(text, fallbackPos);
    const lc = msgLc ?? posLc;

    if (/after JSON/i.test(raw)) {
      return {
        ok: false,
        kind: 'multiple-documents',
        title: 'More than one top-level value',
        message: 'The first JSON value ends here, but another value follows it. A JSON document must have exactly one top-level value.',
        fix: 'Wrap the values in an array, put them inside one object, or keep only the first value.',
        line: lc.line,
        column: lc.column,
        raw,
        lines,
        chars,
      };
    }

    if (/Expected ',' or|Expected comma|missing comma/i.test(raw)) {
      return {
        ok: false,
        kind: 'missing-comma',
        title: 'Missing comma between values',
        message: 'Two values or properties sit next to each other with no comma between them.',
        fix: 'Add a comma after the value before this position.',
        line: lc.line,
        column: lc.column,
        raw,
        lines,
        chars,
      };
    }

    if (/Unexpected end of JSON input|Unterminated string/i.test(raw)) {
      return {
        ok: false,
        kind: 'unclosed-bracket',
        title: 'JSON ends too early',
        message: 'The input stops before a value, string, array or object is complete.',
        fix: 'Close the open quote, bracket, or brace and try again.',
        line: lc.line,
        column: lc.column,
        raw,
        lines,
        chars,
      };
    }

    return {
      ok: false,
      kind: 'syntax',
      title: 'JSON syntax error',
      message: 'The browser JSON parser stopped at this point. Check for a missing quote, comma, or bracket nearby.',
      fix: 'Fix the character at this position, or paste the snippet into JSON Repair to compare the closest valid version.',
      line: lc.line,
      column: lc.column,
      raw,
      lines,
      chars,
    };
  }
}
export const CHEATSHEET_URL = 'https://codetiny.org/templates/';
export const CHEATSHEET_DOWNLOAD_PATH = '/templates/json-cheat-sheet.md';
export const CHEATSHEET_DOWNLOAD_NAME = 'codetiny-json-cheat-sheet.md';
export const CHEATSHEET_CHECKED = 'Dec 30, 2026';

export const JSON_CHEATSHEET_TOOLS: { href: string; name: string; desc: string }[] = [
  { href: '/json-formatter/', name: 'JSON Formatter', desc: 'Pretty-print, sort keys and inspect a document.' },
  { href: '/json-repair/', name: 'JSON Repair', desc: 'Fix trailing commas, single quotes and unclosed brackets.' },
  { href: '/json-editor/', name: 'JSON Editor', desc: 'Edit values in a visual tree with undo and redo.' },
  { href: '/json-diff/', name: 'JSON Diff', desc: 'Compare two JSON documents side by side.' },
  { href: '/json-viewer/', name: 'JSON Viewer', desc: 'Browse large JSON as a collapsible tree.' },
  { href: '/json-schema-validator/', name: 'JSON Schema Validator', desc: 'Validate a document against a JSON Schema.' },
];

export interface JsonNextStep {
  href: string;
  label: string;
}

export function getNextStep(diagnostic: JsonDiagnostic): JsonNextStep {
  if (diagnostic.kind === 'empty') return { href: '/json/', label: 'Browse JSON tools' };
  if (diagnostic.ok) return { href: '/json-formatter/', label: 'Open in JSON Formatter' };
  return { href: '/json-repair/', label: 'Repair this JSON' };
}

/** Plain-text result payload for Copy result: checked JSON when valid, diagnosis + fix when invalid. */
export function buildResultCopy(source: string, diagnostic: JsonDiagnostic): string {
  if (diagnostic.kind === 'empty') return '';
  if (diagnostic.ok) {
    try {
      return `${JSON.stringify(JSON.parse(source), null, 2)}\n`;
    } catch {
      return source;
    }
  }
  const lines = [
    `Invalid JSON — ${diagnostic.title}`,
    `Line ${diagnostic.line}, column ${diagnostic.column}`,
    diagnostic.message,
  ];
  if (diagnostic.fix) lines.push(`Fix: ${diagnostic.fix}`);
  lines.push(`Checked with JSON Cheat Sheet: ${CHEATSHEET_URL}`);
  return `${lines.join('\n')}\n`;
}

/** Copy/download-ready Markdown version of the whole cheat sheet. */
export function buildCheatSheetMarkdown(options: { url?: string } = {}): string {
  const url = options.url || CHEATSHEET_URL;
  const origin = new URL(url).origin;
  const lines: string[] = [
    '# JSON Cheat Sheet',
    '',
    `URL: ${url}`,
    `Last checked: ${CHEATSHEET_CHECKED}`,
    '',
    'Copy-ready JSON cheat sheet with 6 value types, 4 hard rules, string escapes, and the common errors that break JSON.parse — each with a broken and a valid example.',
    '',
    '## JSON types',
    '',
    '| Type | Example | Notes |',
    '| --- | --- | --- |',
  ];
  for (const t of JSON_TYPES) {
    lines.push(`| ${t.name} | \`${t.example.replace(/\|/g, '\\|')}\` | ${t.note} |`);
  }
  lines.push('', '## 4 hard rules', '');
  JSON_RULES.forEach((rule, i) => lines.push(`${i + 1}. **${rule.title}** — ${rule.body}`));
  lines.push('', '## String escapes', '');
  for (const [code, label] of JSON_ESCAPES) lines.push(`- \`${code}\` — ${label}`);
  lines.push('', '## Common JSON errors and fixes', '');
  for (const item of JSON_ERROR_CASES) {
    lines.push(`### ${item.title}`, '', item.why, '', 'Broken:', '', '```text', item.wrong, '```', '', 'Valid:', '', '```json', item.right, '```', '', `**Fix:** ${item.fix}`, '');
  }
  lines.push('## JSON tools', '');
  for (const tool of JSON_CHEATSHEET_TOOLS) {
    lines.push(`- [${tool.name}](${origin}${tool.href}): ${tool.desc}`);
  }
  lines.push('', '## Source', '', `Checked at ${url}. Rules follow RFC 8259 and ECMA-404 JSON syntax.`, '');
  return lines.join('\n').trimEnd() + '\n';
}

/* ======================= Guide page metadata + LLMS section ======================= */

export const GUIDE_TITLE = 'JSON Cheat Sheet Guide — Rules, Errors & Fixes | CodeTiny';
export const GUIDE_H1 = 'JSON Cheat Sheet Guide';
export const GUIDE_DESCRIPTION =
  'Use the JSON cheat sheet guide to learn the 4 JSON syntax rules, every value type, common parse errors and exact fixes. Free, browser-based, no signup.';
export const GUIDE_UPDATED = '2026-12-30';

export const GUIDE_REFERENCES: { label: string; url: string; note: string }[] = [
  { label: 'RFC 8259', url: 'https://www.rfc-editor.org/info/rfc8259/', note: 'The JSON data interchange format (IETF)' },
  { label: 'ECMA-404', url: 'https://ecma-international.org/publications-and-standards/standards/ecma-404/', note: 'The JSON data interchange syntax' },
  { label: 'MDN JSON.parse()', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse', note: 'Browser parser reference' },
];

export const GUIDE_FAQS: { q: string; a: string }[] = [
  {
    q: 'Is JSON case-sensitive?',
    a: 'JSON keywords are lowercase: true, false and null. Object keys are case-sensitive strings, so "name" and "Name" are different properties.',
  },
  {
    q: 'Can JSON contain comments?',
    a: 'No. RFC 8259 does not allow // line comments or /* block comments */. Remove comments before parsing, or use a format such as JSON5 or JSONC with a parser that supports them.',
  },
  {
    q: 'Are trailing commas allowed in JSON?',
    a: 'No. A comma before a closing } or ] is a syntax error in JSON, even though JavaScript object literals allow it. Delete the last comma in the object or array.',
  },
  {
    q: 'Do JSON keys need double quotes?',
    a: 'Yes. Every object key must be a string in double quotes, and single quotes or unquoted keys are invalid JSON.',
  },
  {
    q: 'Is NaN or Infinity valid JSON?',
    a: 'No. JSON numbers must be finite decimal values. Use null or a string when you need to represent a missing or special value, and handle it in your code.',
  },
  {
    q: 'Why does JSON.parse show a different message in different browsers?',
    a: 'Each JavaScript engine formats syntax errors differently and may point to a slightly different column. The line and column are clues: inspect the character before the reported position first.',
  },
  {
    q: 'Does the JSON checker upload my input?',
    a: 'No. The checker on the JSON Cheat Sheet page runs in your browser tab and parses your text locally. Nothing is uploaded or stored.',
  },
  {
    q: 'Can I copy the cheat sheet into my own docs?',
    a: 'Yes. Use Copy .md or Save .md on the JSON Cheat Sheet page to export the reference for personal or commercial work. See the Terms page for the full site terms.',
  },
];

/** Section appended to llms-full.txt so AI assistants can cite the JSON reference and guide. */
export function buildCheatSheetLlmsSection(domain = 'https://codetiny.org'): string {
  const origin = domain.replace(/\/$/, '');
  const lines: string[] = [
    '',
    '## JSON Cheat Sheet & guide',
    '',
    '### JSON Cheat Sheet',
    `URL: ${origin}/templates/`,
    'Summary: Copy-ready JSON cheat sheet with 6 value types, 4 syntax rules, string escapes and 8 common errors with broken and valid examples. Includes a live browser validator, Copy as Markdown and a Markdown download.',
    '',
    'Highlights:',
  ];
  JSON_RULES.forEach((rule, i) => lines.push(`${i + 1}. ${rule.title}: ${rule.body}`));
  lines.push('');
  lines.push(`Markdown download: ${origin}${CHEATSHEET_DOWNLOAD_PATH}`);
  lines.push('');
  lines.push('### JSON Cheat Sheet guide');
  lines.push(`URL: ${origin}/templates/guide/`);
  lines.push(`Summary: ${GUIDE_DESCRIPTION}`);
  lines.push('');
  lines.push('FAQ:');
  for (const f of GUIDE_FAQS) {
    lines.push(`Q: ${f.q}`);
    lines.push(`A: ${f.a}`);
    lines.push('');
  }
  if (lines[lines.length - 1] === '') lines.pop();
  lines.push(`Last updated: ${GUIDE_UPDATED}`);
  lines.push('');
  return lines.join('\n');
}

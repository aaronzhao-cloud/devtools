// .env ↔ JSON converter (pure functions). Parses dotenv syntax: comments, export prefix, quoted values,
// multiline double-quoted values, escapes and inline comments; exports JSON back to .env with safe quoting.

export type EnvToJsonResult = {
  ok: boolean;
  error?: string;
  data: Record<string, string>;
  json: string;
  count: number;
  warnings: string[];
};

export type JsonToEnvOptions = { exportPrefix?: boolean; sortKeys?: boolean };
export type JsonToEnvResult = { ok: boolean; error?: string; env: string; count: number; warnings: string[] };

const KEY_RE = /^[A-Za-z_][A-Za-z0-9_.]*$/;

export function parseEnv(text: string): { ok: boolean; error?: string; data: Record<string, string>; warnings: string[] } {
  const src = (text || '').replace(/^\uFEFF/, '');
  const data: Record<string, string> = {};
  const warnings: string[] = [];
  const seen = new Map<string, number>();
  const len = src.length;
  let i = 0, line = 1;

  while (i < len) {
    // skip whitespace / blank lines
    while (i < len && (src[i] === ' ' || src[i] === '\t' || src[i] === '\r' || src[i] === '\n')) {
      if (src[i] === '\n') line++;
      i++;
    }
    if (i >= len) break;
    if (src[i] === '#') { while (i < len && src[i] !== '\n') i++; continue; }
    const startLine = line;
    let key = '';
    while (i < len && src[i] !== '=' && src[i] !== '\n' && src[i] !== '\r') key += src[i++];
    key = key.trim();
    if (i >= len || src[i] !== '=') {
      return { ok: false, error: `Line ${startLine}: expected KEY=VALUE but found "${key.slice(0, 30)}".`, data: {}, warnings };
    }
    if (/^export\s+/.test(key)) key = key.replace(/^export\s+/, '').trim();
    if (!KEY_RE.test(key)) {
      return { ok: false, error: `Line ${startLine}: "${key.slice(0, 30)}" is not a valid variable name (use letters, digits, _ and dots, starting with a letter or _).`, data: {}, warnings };
    }
    i++; // '='
    while (i < len && (src[i] === ' ' || src[i] === '\t')) i++;
    let value = '';
    const q = src[i];
    if (q === '"' || q === "'" || q === '`') {
      i++;
      let closed = false;
      while (i < len) {
        const ch = src[i];
        if (ch === q) { i++; closed = true; break; }
        if (q === '"' && ch === '\\') {
          const nx = src[i + 1];
          if (nx === 'n') { value += '\n'; i += 2; continue; }
          if (nx === 'r') { value += '\r'; i += 2; continue; }
          if (nx === 't') { value += '\t'; i += 2; continue; }
          if (nx === '"') { value += '"'; i += 2; continue; }
          if (nx === '\\') { value += '\\'; i += 2; continue; }
          if (nx === '$') { value += '$'; i += 2; continue; }
          if (nx === '\n') { i += 2; line++; continue; } // line continuation
          value += nx ?? ''; i += 2; continue;
        }
        if (ch === '\n') line++;
        value += ch; i++;
      }
      if (!closed) {
        const kind = q === '"' ? 'double' : q === "'" ? 'single' : 'backtick';
        return { ok: false, error: `Line ${startLine}: unclosed ${kind} quote — add the closing ${q} before the end of the file.`, data: {}, warnings };
      }
      while (i < len && (src[i] === ' ' || src[i] === '\t')) i++;
      if (i < len && src[i] !== '#' && src[i] !== '\n' && src[i] !== '\r') {
        return { ok: false, error: `Line ${line}: unexpected text after the closing quote. Put comments on their own line or after a space.`, data: {}, warnings };
      }
      if (src[i] === '#') { while (i < len && src[i] !== '\n') i++; }
    } else {
      let raw = '';
      while (i < len && src[i] !== '\n' && src[i] !== '\r') raw += src[i++];
      let cut = -1;
      for (let j = 0; j < raw.length; j++) {
        if (raw[j] === '#' && (j === 0 || /\s/.test(raw[j - 1]))) { cut = j; break; }
      }
      if (cut >= 0) raw = raw.slice(0, cut);
      value = raw.trim();
    }
    if (src[i] === '\r') i++;
    if (src[i] === '\n') { i++; line++; }
    if (seen.has(key)) warnings.push(`Duplicate key "${key}" on line ${startLine} overrides line ${seen.get(key)} — the last value wins.`);
    seen.set(key, startLine);
    data[key] = value;
  }
  return { ok: true, data, warnings };
}

export function envToJson(text: string): EnvToJsonResult {
  if (!text || !text.trim()) return { ok: false, error: 'Paste .env content first (KEY=value lines).', data: {}, json: '', count: 0, warnings: [] };
  const r = parseEnv(text);
  if (!r.ok) return { ok: false, error: r.error, data: {}, json: '', count: 0, warnings: r.warnings };
  const keys = Object.keys(r.data);
  if (!keys.length) return { ok: false, error: 'No KEY=value pairs found — only comments or blank lines.', data: {}, json: '', count: 0, warnings: r.warnings };
  return { ok: true, data: r.data, json: JSON.stringify(r.data, null, 2) + '\n', count: keys.length, warnings: r.warnings };
}

function quoteEnvValue(v: string): string {
  if (v === '') return '';
  if (/^[A-Za-z0-9_./:@%+,-]+$/.test(v)) return v;
  const esc = v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t');
  return `"${esc}"`;
}

export function jsonToEnv(jsonText: string, opts: JsonToEnvOptions = {}): JsonToEnvResult {
  if (!jsonText || !jsonText.trim()) return { ok: false, error: 'Paste a JSON object first, for example {"API_URL":"https://example.com"}.', env: '', count: 0, warnings: [] };
  let obj: unknown;
  try { obj = JSON.parse(jsonText); } catch (e: any) { return { ok: false, error: `Invalid JSON: ${e?.message || 'could not parse input.'}`, env: '', count: 0, warnings: [] }; }
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: 'The JSON must be a flat object of key/value pairs, e.g. {"API_KEY":"abc"}.', env: '', count: 0, warnings: [] };
  }
  const warnings: string[] = [];
  let keys = Object.keys(obj as Record<string, unknown>);
  if (opts.sortKeys) keys = [...keys].sort((a, b) => a.localeCompare(b));
  const lines: string[] = [];
  for (const k of keys) {
    if (!KEY_RE.test(k)) return { ok: false, error: `Key ${JSON.stringify(k)} is not a valid environment variable name (letters, digits, _ and dots; start with a letter or _).`, env: '', count: 0, warnings };
    const raw = (obj as Record<string, unknown>)[k];
    let str: string;
    if (raw === null || raw === undefined) { str = ''; }
    else if (typeof raw === 'string') str = raw;
    else if (typeof raw === 'number' || typeof raw === 'boolean') str = String(raw);
    else { str = JSON.stringify(raw); warnings.push(`"${k}" is a nested ${Array.isArray(raw) ? 'array' : 'object'} — it was stored as a single-line JSON string.`); }
    lines.push(`${opts.exportPrefix ? 'export ' : ''}${k}=${quoteEnvValue(str)}`);
  }
  if (!lines.length) return { ok: false, error: 'The JSON object is empty — nothing to export.', env: '', count: 0, warnings };
  return { ok: true, env: lines.join('\n') + '\n', count: lines.length, warnings };
}

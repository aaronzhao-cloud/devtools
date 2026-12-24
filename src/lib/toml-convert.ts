// TOML ↔ JSON and TOML ↔ YAML conversion with friendly, line-numbered errors.
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import { parseDocument, stringify as stringifyYaml } from 'yaml';

export type TomlMode = 'toml-json' | 'json-toml' | 'toml-yaml' | 'yaml-toml';

export type TomlConvertResult = {
  ok: boolean;
  error?: string;
  line?: number;
  column?: number;
  output: string;
  warnings: string[];
};

function fresh(warnings: string[] = []): TomlConvertResult { return { ok: true, output: '', warnings }; }
function fail(error: string, line?: number, column?: number): TomlConvertResult {
  return { ok: false, error, line, column, output: '', warnings: [] };
}

function cleanTomlMessage(msg: string): string {
  const first = String(msg || '').split('\n')[0].trim();
  return first.replace(/^Invalid TOML document:\s*/i, '') || 'Invalid TOML syntax';
}

function parseTomlText(text: string): { ok: true; data: Record<string, unknown> } | { ok: false; error: string; line?: number; column?: number } {
  if (!text.trim()) return { ok: false, error: 'Paste some TOML first.' };
  try {
    const data = parseToml(text);
    return { ok: true, data: data as Record<string, unknown> };
  } catch (e: any) {
    const line = typeof e?.line === 'number' ? e.line : undefined;
    const column = typeof e?.column === 'number' ? e.column : undefined;
    return { ok: false, error: cleanTomlMessage(e?.message) + (line ? ` (line ${line}${column ? ', column ' + column : ''})` : ''), line, column };
  }
}

/** TOML dates become ISO strings so the JSON/YAML output is deterministic and portable. */
function normalizeDates(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString().replace(/T00:00:00\.000Z$/, 'T00:00:00.000Z');
  if (Array.isArray(value)) return value.map(normalizeDates);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = normalizeDates(v);
    return out;
  }
  return value;
}

function dropNulls(value: unknown, path: string, warnings: string[]): unknown {
  if (value === null || value === undefined) { warnings.push(`Skipped null value at "${path || 'root'}" — TOML has no null type.`); return undefined; }
  if (Array.isArray(value)) {
    const arr: unknown[] = [];
    value.forEach((v, i) => {
      if (v === null || v === undefined) { warnings.push(`Skipped null item at "${path}[${i}]" — TOML has no null type.`); return; }
      arr.push(dropNulls(v, `${path}[${i}]`, warnings));
    });
    return arr;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const cleaned = dropNulls(v, path ? `${path}.${k}` : k, warnings);
      if (cleaned !== undefined) out[k] = cleaned;
    }
    return out;
  }
  return value;
}

function positionToLineCol(text: string, pos: number): { line: number; column: number } {
  const before = text.slice(0, Math.max(0, pos));
  const lines = before.split('\n');
  return { line: lines.length, column: lines[lines.length - 1].length + 1 };
}

function parseJsonText(text: string): { ok: true; data: unknown } | { ok: false; error: string; line?: number; column?: number } {
  if (!text.trim()) return { ok: false, error: 'Paste some JSON first.' };
  try { return { ok: true, data: JSON.parse(text) }; }
  catch (e: any) {
    const msg = String(e?.message || 'Invalid JSON');
    const posM = /position (\d+)/.exec(msg);
    let line: number | undefined, column: number | undefined;
    let pos: number | undefined;
    if (posM) pos = Number(posM[1]);
    else if (/Unexpected end/i.test(msg)) pos = text.length;
    else {
      const tokM = /Unexpected token '?(.)'?/.exec(msg);
      if (tokM) { const at = text.indexOf(tokM[1]); if (at >= 0) pos = at; }
    }
    if (pos !== undefined) ({ line, column } = positionToLineCol(text, pos));
    const lcM = /line (\d+) column (\d+)/.exec(msg);
    if (lcM && !line) { line = Number(lcM[1]); column = Number(lcM[2]); }
    return { ok: false, error: 'Invalid JSON: ' + msg + (line ? ` (line ${line}${column ? ', column ' + column : ''})` : ''), line, column };
  }
}

function stringifyTomlData(data: unknown, warnings: string[]): { ok: true; output: string } | { ok: false; error: string } {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: 'TOML needs an object at the top level — wrap the data in { ... }.' };
  }
  const cleaned = dropNulls(data, '', warnings);
  try {
    return { ok: true, output: stringifyToml(cleaned as Record<string, unknown>) };
  } catch (e: any) {
    return { ok: false, error: 'Could not write TOML: ' + cleanTomlMessage(e?.message || String(e)) };
  }
}

export function tomlToJson(text: string): TomlConvertResult {
  const parsed = parseTomlText(text);
  if (!parsed.ok) return fail(parsed.error, parsed.line, parsed.column);
  return { ok: true, output: JSON.stringify(normalizeDates(parsed.data), null, 2) + '\n', warnings: [] };
}

export function tomlToYaml(text: string): TomlConvertResult {
  const parsed = parseTomlText(text);
  if (!parsed.ok) return fail(parsed.error, parsed.line, parsed.column);
  const output = stringifyYaml(normalizeDates(parsed.data), { lineWidth: 0 });
  return { ok: true, output: output.endsWith('\n') ? output : output + '\n', warnings: [] };
}

export function jsonToToml(text: string): TomlConvertResult {
  const parsed = parseJsonText(text);
  if (!parsed.ok) return fail(parsed.error, parsed.line, parsed.column);
  const warnings: string[] = [];
  const res = stringifyTomlData(parsed.data, warnings);
  if (!res.ok) return fail(res.error);
  return { ok: true, output: res.output.endsWith('\n') ? res.output : res.output + '\n', warnings };
}

export function yamlToToml(text: string): TomlConvertResult {
  if (!text.trim()) return fail('Paste some YAML first.');
  const doc = parseDocument(text, { prettyErrors: true });
  if (doc.errors.length) {
    const first = doc.errors[0] as any;
    const linePos = first.linePos?.[0];
    const line = linePos?.line ?? first.line;
    const column = linePos?.col ?? first.col;
    const msg = String(first.message || 'Invalid YAML').split('\n')[0].replace(/^YAMLParseError:\s*/, '');
    return fail(`Invalid YAML: ${msg}${line ? ` (line ${line}${column ? ', column ' + column : ''})` : ''}`, line, column);
  }
  if (doc.contents && (doc.contents as any).items && Array.isArray((doc.contents as any).items) && (doc.contents as any).tag === 'tag:yaml.org,2002:seq' && (doc as any).directivesDoc) {
    // Never reached in practice; kept for clarity.
  }
  let data: unknown;
  try { data = doc.toJS(); } catch (e: any) { return fail('Invalid YAML: ' + String(e?.message || e)); }
  if (data === null || data === undefined) return fail('The YAML document is empty — nothing to convert.');
  const warnings: string[] = [];
  const res = stringifyTomlData(data, warnings);
  if (!res.ok) return fail(res.error);
  return { ok: true, output: res.output.endsWith('\n') ? res.output : res.output + '\n', warnings };
}

/** Unified entry point used by the tool page. */
export function convertToml(input: string, mode: TomlMode): TomlConvertResult {
  switch (mode) {
    case 'toml-json': return tomlToJson(input);
    case 'toml-yaml': return tomlToYaml(input);
    case 'json-toml': return jsonToToml(input);
    case 'yaml-toml': return yamlToToml(input);
    default: return fail('Unknown conversion mode.');
  }
}

// JSON ↔ YAML conversion helpers — pure functions, no DOM.
// Used by JsonYamlTool.astro (serves both json-to-yaml and yaml-to-json).

import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { parseJson, sortKeysDeep } from './json-format.ts';

export type ConvertOptions = {
  /** Spaces used for indentation (2 or 4). */
  indent?: number;
  /** Sort object keys alphabetically before emitting. */
  sortKeys?: boolean;
  /** YAML line width; 0 disables wrapping. Ignored for JSON output. */
  lineWidth?: number;
};

export type ConvertOk = {
  ok: true;
  output: string;
  lines: number;
  chars: number;
};

export type ConvertFail = {
  ok: false;
  message: string;
  line?: number;
  column?: number;
  snippet?: string;
};

export type ConvertResult = ConvertOk | ConvertFail;

/** Return the line of text plus one line of context and a caret under the column. */
export function errorSnippet(raw: string, line?: number, column?: number): string {
  if (!line || line < 1) return '';
  const rows = raw.replace(/\r\n?/g, '\n').split('\n');
  if (line > rows.length) return '';
  const from = Math.max(1, line - 1);
  const to = Math.min(rows.length, line + 1);
  const width = String(to).length;
  const out: string[] = [];
  for (let n = from; n <= to; n++) {
    out.push(`${String(n).padStart(width)} | ${rows[n - 1]}`);
    if (n === line && column && column > 0) out.push(`${' '.repeat(width)} | ${' '.repeat(column - 1)}^`);
  }
  return out.join('\n');
}

function fail(message: string, raw: string, line?: number, column?: number): ConvertFail {
  return { ok: false, message, line, column, snippet: errorSnippet(raw, line, column) };
}

function stats(output: string): Pick<ConvertOk, 'lines' | 'chars'> {
  return { lines: output ? output.split('\n').length : 0, chars: output.length };
}

/** Convert JSON text to block-style YAML. */
export function jsonToYamlText(raw: string, opts: ConvertOptions = {}): ConvertResult {
  const indent = opts.indent === 4 ? 4 : 2;
  const lineWidth = opts.lineWidth === 80 || opts.lineWidth === 120 ? opts.lineWidth : 0;
  const parsed = parseJson(raw);
  if (!parsed.ok) return fail(parsed.message, raw, parsed.line, parsed.column);
  try {
    const value = opts.sortKeys ? sortKeysDeep(parsed.value) : parsed.value;
    const output = stringifyYaml(value, { indent, lineWidth, sortMapEntries: false }).replace(/\n$/, '');
    return { ok: true, output, ...stats(output) };
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Could not convert JSON to YAML.', raw);
  }
}

/** Convert YAML text to formatted JSON. */
export function yamlToJsonText(raw: string, opts: ConvertOptions = {}): ConvertResult {
  const indent = opts.indent === 4 ? 4 : 2;
  try {
    const value = parseYaml(raw);
    const out = opts.sortKeys ? sortKeysDeep(value) : value;
    const output = JSON.stringify(out, null, indent);
    if (output === undefined) return fail('That YAML document has no JSON value.', raw);
    return { ok: true, output, ...stats(output) };
  } catch (err) {
    const e = err as { message?: string; linePos?: Array<{ line?: number; col?: number }> };
    const pos = Array.isArray(e.linePos) && e.linePos[0] ? e.linePos[0] : null;
    return fail(e.message || 'Invalid YAML.', raw, pos?.line, pos?.col);
  }
}

/** Direction-aware wrapper used by the UI. */
export function convertJsonYaml(raw: string, direction: 'json2yaml' | 'yaml2json', opts: ConvertOptions = {}): ConvertResult {
  if (!raw.trim()) return { ok: false, message: direction === 'json2yaml' ? 'Paste some JSON first.' : 'Paste some YAML first.' };
  return direction === 'json2yaml' ? jsonToYamlText(raw, opts) : yamlToJsonText(raw, opts);
}

/** Suggest a filename for the current direction. */
export function resultFileName(direction: 'json2yaml' | 'yaml2json'): string {
  return direction === 'json2yaml' ? 'data.yaml' : 'data.json';
}

/** Suggest an input filename when swapping directions. */
export function resultFileType(direction: 'json2yaml' | 'yaml2json'): string {
  return direction === 'json2yaml' ? 'application/yaml' : 'application/json';
}
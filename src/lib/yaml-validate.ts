// YAML validator / formatter / JSON converter (pure functions, uses the bundled `yaml` package).
import { parseAllDocuments, LineCounter } from 'yaml';

export type YamlIssue = { line: number; col: number; message: string; code?: string };

export type YamlCheckResult = {
  ok: boolean;
  documents: number;
  errors: YamlIssue[];
  warnings: YamlIssue[];
  formatted?: string;
  json?: string;
};

function toIssue(e: any, lc?: LineCounter): YamlIssue {
  let line = 1, col = 1;
  if (e?.linePos && e.linePos[0]) { line = e.linePos[0].line || 1; col = e.linePos[0].col || 1; }
  else if (e?.pos && lc) { try { const p = lc.linePos(e.pos[0]); line = p.line; col = p.col; } catch { /* ignore */ } }
  return { line, col, message: String(e?.message || 'YAML error').replace(/\s+/g, ' ').trim(), code: e?.code };
}

export type YamlCheckOptions = { format?: boolean; toJson?: boolean; indent?: number };

/** Parse YAML (one or more documents), report syntax errors with line/column, and optionally format / convert to JSON. */
export function checkYaml(text: string, opts: YamlCheckOptions = {}): YamlCheckResult {
  const src = (text || '').replace(/^\uFEFF/, '');
  if (!src.trim()) {
    return { ok: false, documents: 0, errors: [{ line: 1, col: 1, message: 'Paste some YAML first.' }], warnings: [] };
  }
  const lc = new LineCounter();
  let docs: any[] = [];
  try {
    docs = parseAllDocuments(src, { lineCounter: lc, uniqueKeys: true, prettyErrors: true });
  } catch (e: any) {
    return { ok: false, documents: 0, errors: [toIssue(e, lc)], warnings: [] };
  }
  const errors: YamlIssue[] = [];
  const warnings: YamlIssue[] = [];
  for (const doc of docs) {
    for (const e of doc.errors || []) errors.push(toIssue(e, lc));
    for (const w of doc.warnings || []) warnings.push(toIssue(w, lc));
  }
  if (errors.length) {
    errors.sort((a, b) => a.line - b.line || a.col - b.col);
    return { ok: false, documents: docs.length, errors, warnings };
  }
  const res: YamlCheckResult = { ok: true, documents: docs.length, errors: [], warnings };
  const indent = Math.min(8, Math.max(2, opts.indent || 2));
  if (opts.format) {
    const parts = docs.map((d, i) => {
      let out = d.toString({ indent, lineWidth: 0, minContentWidth: 0 }).replace(/\n+$/, '');
      // Document#toString() already prefixes later documents with "---"; strip it so our join does not double it.
      while (/^---(\s|$)/.test(out)) out = out.replace(/^---[^\n]*\n?/, '');
      return out.trim() === '' && i === 0 ? '' : out;
    });
    res.formatted = parts.join('\n---\n').replace(/^\n+/, '').replace(/\n*$/, '') + '\n';
  }
  if (opts.toJson) {
    try {
      const values = docs.map((d) => (d.contents === null ? null : d.toJS()));
      res.json = JSON.stringify(values.length === 1 ? values[0] : values, null, 2);
    } catch (e: any) {
      res.warnings.push({ line: 1, col: 1, message: 'Could not convert to JSON: ' + (e?.message || 'unknown error') });
      res.ok = false;
      res.errors.push({ line: 1, col: 1, message: 'Could not convert to JSON: ' + (e?.message || 'unknown error') });
    }
  }
  return res;
}

/** Quick one-line summary for the UI: "1 document · 6 keys" (best effort). */
export function yamlSummary(text: string): string {
  const r = checkYaml(text);
  if (!r.ok) return r.errors[0]?.message || 'Invalid YAML';
  return `${r.documents} document${r.documents === 1 ? '' : 's'}`;
}

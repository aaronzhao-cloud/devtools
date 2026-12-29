// Pure helpers for text diffing, CSV <-> JSON conversion.
// No DOM — unit-testable in Node.

/* ======================= Text diff (line based) ======================= */

export type DiffOp = { type: 'same' | 'add' | 'del'; text: string };

export type DiffStats = { additions: number; deletions: number; unchanged: number; changed: boolean };

const MAX_CELLS = 2_000_000;

export function splitLines(text: string): string[] {
  if (text === '') return [];
  return text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
}

/**
 * Line-level diff using an LCS table after trimming the common prefix/suffix.
 * Very large differing blocks fall back to "delete all, add all" to stay fast.
 */
export function lineDiff(before: string, after: string): DiffOp[] {
  const a = splitLines(before);
  const b = splitLines(after);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const ops: DiffOp[] = [];
  for (let i = 0; i < start; i++) ops.push({ type: 'same', text: a[i] });
  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);
  if (midA.length && midB.length && (midA.length + 1) * (midB.length + 1) <= MAX_CELLS) {
    const n = midA.length;
    const m = midB.length;
    const cols = m + 1;
    const dp = new Int32Array((n + 1) * cols);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i * cols + j] = midA[i] === midB[j] ? dp[(i + 1) * cols + j + 1] + 1 : Math.max(dp[(i + 1) * cols + j], dp[i * cols + j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (midA[i] === midB[j]) {
        ops.push({ type: 'same', text: midA[i] });
        i++;
        j++;
      } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
        ops.push({ type: 'del', text: midA[i] });
        i++;
      } else {
        ops.push({ type: 'add', text: midB[j] });
        j++;
      }
    }
    while (i < n) ops.push({ type: 'del', text: midA[i++] });
    while (j < m) ops.push({ type: 'add', text: midB[j++] });
  } else {
    for (const line of midA) ops.push({ type: 'del', text: line });
    for (const line of midB) ops.push({ type: 'add', text: line });
  }
  for (let i = endA; i < a.length; i++) ops.push({ type: 'same', text: a[i] });
  return ops;
}

export function diffStats(ops: DiffOp[]): DiffStats {
  let additions = 0;
  let deletions = 0;
  let unchanged = 0;
  for (const op of ops) {
    if (op.type === 'add') additions++;
    else if (op.type === 'del') deletions++;
    else unchanged++;
  }
  return { additions, deletions, unchanged, changed: additions > 0 || deletions > 0 };
}

export function unifiedDiff(before: string, after: string, context = 3): string {
  const ops = lineDiff(before, after);
  const changedIdx: number[] = [];
  ops.forEach((op, idx) => {
    if (op.type !== 'same') changedIdx.push(idx);
  });
  if (!changedIdx.length) return '';
  // Group changed lines into hunks whose context regions overlap.
  const ranges: Array<[number, number]> = [];
  for (const idx of changedIdx) {
    const lo = Math.max(0, idx - context);
    const hi = Math.min(ops.length - 1, idx + context);
    const last = ranges[ranges.length - 1];
    if (last && lo <= last[1] + 1) last[1] = Math.max(last[1], hi);
    else ranges.push([lo, hi]);
  }
  // Line numbers before / after at each op index.
  const beforeNo: number[] = [];
  const afterNo: number[] = [];
  let oa = 1;
  let ob = 1;
  for (const op of ops) {
    beforeNo.push(oa);
    afterNo.push(ob);
    if (op.type === 'same') {
      oa++;
      ob++;
    } else if (op.type === 'del') oa++;
    else ob++;
  }
  const out: string[] = [];
  for (const [lo, hi] of ranges) {
    let aStart = 0;
    let bStart = 0;
    let aCount = 0;
    let bCount = 0;
    for (let k = lo; k <= hi; k++) {
      const op = ops[k];
      if (op.type !== 'add') {
        if (!aCount) aStart = beforeNo[k];
        aCount++;
      }
      if (op.type !== 'del') {
        if (!bCount) bStart = afterNo[k];
        bCount++;
      }
    }
    out.push(`@@ -${aCount ? aStart : Math.max(0, beforeNo[lo] - 1)},${aCount} +${bCount ? bStart : Math.max(0, afterNo[lo] - 1)},${bCount} @@`);
    for (let k = lo; k <= hi; k++) {
      const op = ops[k];
      out.push((op.type === 'same' ? ' ' : op.type === 'add' ? '+' : '-') + op.text);
    }
  }
  return out.join('\n');
}

/* ======================= CSV <-> JSON ======================= */

export function detectDelimiter(text: string): string {
  const firstLine = text.replace(/^\uFEFF/, '').split(/\r?\n/)[0] ?? '';
  const candidates = [',', '\t', ';', '|'];
  let best = ',';
  let bestCount = 0;
  let inQuotes = false;
  const counts: Record<string, number> = {};
  for (const ch of firstLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && candidates.includes(ch)) counts[ch] = (counts[ch] || 0) + 1;
  }
  for (const c of candidates) {
    if ((counts[c] || 0) > bestCount) {
      best = c;
      bestCount = counts[c];
    }
  }
  return best;
}

export function parseCsv(
  text: string,
  delimiter?: string,
  opts: { headerRow?: boolean; trim?: boolean } = {},
): { ok: true; headers: string[]; rows: string[][] } | { ok: false; message: string; line?: number; column?: number } {
  const src = text.replace(/^\uFEFF/, '');
  if (!src.trim()) return { ok: false, message: 'Paste or load some CSV first.', line: 1, column: 1 };
  const d = delimiter ?? detectDelimiter(src);
  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  let quoteStart = 0;
  let i = 0;
  const pushRow = () => {
    row.push(cell);
    cell = '';
    // skip rows that are completely empty (blank lines)
    if (row.length > 1 || row[0] !== '') records.push(row);
    row = [];
  };
  while (i < src.length) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      cell += ch;
      i++;
      continue;
    }
    if (ch === '"' && cell === '') {
      quoteStart = i;
      inQuotes = true;
      i++;
      continue;
    }
    if (ch === d) {
      row.push(cell);
      cell = '';
      i++;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      pushRow();
      i++;
      continue;
    }
    cell += ch;
    i++;
  }
  if (inQuotes) {
    const before = src.slice(0, quoteStart).split('\n');
    return {
      ok: false,
      message: 'Unclosed quote: a field starts with " but never closes.',
      line: before.length,
      column: before[before.length - 1].length + 1,
    };
  }
  if (cell !== '' || row.length) pushRow();
  if (!records.length) return { ok: false, message: 'No rows found in that CSV.', line: 1, column: 1 };
  const trim = opts.trim === true;
  const headerRow = opts.headerRow !== false;
  let headers: string[] = [];
  let dataRows: string[][];
  if (headerRow) {
    const rawHeader = records[0];
    const used = new Map<string, number>();
    rawHeader.forEach((h, idx) => {
      let name = h.trim() || 'column' + (idx + 1);
      const count = used.get(name) || 0;
      used.set(name, count + 1);
      if (count) name = name + '_' + (count + 1);
      headers.push(name);
    });
    dataRows = records.slice(1);
  } else {
    const width = records.reduce((max, r) => Math.max(max, r.length), 0);
    headers = Array.from({ length: width }, (_, idx) => 'column' + (idx + 1));
    dataRows = records;
  }
  const rows = dataRows.map((r) => {
    const out = headers.map((_, idx) => (idx < r.length ? r[idx] : ''));
    return trim ? out.map((v) => v.trim()) : out;
  });
  return { ok: true, headers, rows };
}

export function csvToJson(
  text: string,
  opts: { delimiter?: string; inferTypes?: boolean; trim?: boolean; headerRow?: boolean } = {},
): { ok: true; value: Array<Record<string, unknown>> } | { ok: false; message: string } {
  const parsed = parseCsv(text, opts.delimiter, { trim: opts.trim, headerRow: opts.headerRow });
  if (!parsed.ok) return parsed;
  const convert = (v: string): unknown => {
    if (!opts.inferTypes) return v;
    const t = v.trim();
    if (t === '') return null;
    if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(t)) return Number(t);
    if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
    return v;
  };
  const value = parsed.rows.map((r) => {
    const obj: Record<string, unknown> = {};
    parsed.headers.forEach((h, idx) => {
      obj[h] = convert(r[idx] ?? '');
    });
    return obj;
  });
  return { ok: true, value };
}

function csvCell(v: unknown, delimiter: string): string {
  if (v === null || v === undefined) return '';
  let s: string;
  if (typeof v === 'object') s = JSON.stringify(v);
  else s = String(v);
  if (s.includes('"') || s.includes(delimiter) || s.includes('\n') || s.includes('\r')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

export function jsonToCsv(input: unknown, delimiter = ','): { ok: true; value: string; columns: number; rows: number } | { ok: false; message: string } {
  let data = input;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch (err) {
      return { ok: false, message: 'Invalid JSON: ' + (err instanceof Error ? err.message : 'could not parse') };
    }
  }
  if (data === null || data === undefined) return { ok: false, message: 'Nothing to convert.' };
  const list = Array.isArray(data) ? data : [data];
  if (!list.length) return { ok: false, message: 'The array is empty — nothing to write.' };
  const allObjects = list.every((item) => item !== null && typeof item === 'object' && !Array.isArray(item));
  if (!allObjects) {
    const headers = ['value'];
    const lines = [headers.join(delimiter)].concat(
      list.map((item) => csvCell(item !== null && typeof item === 'object' ? JSON.stringify(item) : item, delimiter)),
    );
    return { ok: true, value: lines.join('\n'), columns: 1, rows: list.length };
  }
  const headers: string[] = [];
  const seen = new Set<string>();
  for (const item of list as Array<Record<string, unknown>>) {
    for (const key of Object.keys(item)) {
      if (!seen.has(key)) {
        seen.add(key);
        headers.push(key);
      }
    }
  }
  if (!headers.length) return { ok: false, message: 'Objects have no keys to use as column headers.' };
  const lines = [headers.map((h) => csvCell(h, delimiter)).join(delimiter)];
  for (const item of list as Array<Record<string, unknown>>) {
    lines.push(headers.map((h) => csvCell(item[h], delimiter)).join(delimiter));
  }
  return { ok: true, value: lines.join('\n'), columns: headers.length, rows: list.length };
}
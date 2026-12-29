/**
 * Text diff tool — pure functions for comparing two blocks of text.
 *
 * No DOM access here; everything is testable in Node. Line-level alignment
 * reuses the LCS helpers from `./diff.ts`, while this module adds:
 *  - comparison options (case / trailing whitespace / all whitespace),
 *  - paired "changed" rows with word-level highlight segments,
 *  - side-by-side rows with original line numbers,
 *  - a git-style unified diff builder,
 *  - sample text and example-input parsing for the tool registry.
 */

import { diffStats, splitLines, type DiffOp, type DiffStats } from './diff.ts';

export interface DiffCompareOptions {
  /** Treat "Hello" and "hello" as equal. */
  ignoreCase: boolean;
  /** Ignore spaces and tabs at the end of a line. */
  ignoreTrailingWhitespace: boolean;
  /** Ignore every space, tab and other whitespace character. */
  ignoreAllWhitespace: boolean;
  /** Collapse long runs of unchanged lines in the result view. */
  collapseUnchanged: boolean;
}

export const DEFAULT_DIFF_OPTIONS: DiffCompareOptions = {
  ignoreCase: false,
  ignoreTrailingWhitespace: false,
  ignoreAllWhitespace: false,
  collapseUnchanged: false,
};

/** Unchanged lines kept around each change when collapsing runs. */
export const COLLAPSE_CONTEXT = 2;

const MAX_CELLS = 2_000_000;
const MAX_TOKENS = 1_500;

/* -------------------------------------------------------------------------- */
/* Normalisation                                                               */
/* -------------------------------------------------------------------------- */

/** Normalise one line for comparison only; the original text is kept for display. */
export function normalizeLine(line: string, opts: DiffCompareOptions): string {
  let out = line;
  if (opts.ignoreAllWhitespace) out = out.replace(/\s+/g, '');
  else if (opts.ignoreTrailingWhitespace) out = out.replace(/\s+$/, '');
  if (opts.ignoreCase) out = out.toLowerCase();
  return out;
}

/** Normalise a whole text for comparison (line-aligned, original line count preserved). */
export function normalizeText(text: string, opts: DiffCompareOptions): string {
  return splitLines(text)
    .map((line) => normalizeLine(line, opts))
    .join('\n');
}

/* -------------------------------------------------------------------------- */
/* Token-level diff (word-level highlight inside a changed line pair)          */
/* -------------------------------------------------------------------------- */

export type SegType = 'same' | 'del' | 'add';

export interface TokenSeg {
  type: SegType;
  text: string;
}

/** Split a line into words, whitespace runs and punctuation runs, preserving spacing for display. */
export function tokenize(line: string): string[] {
  return line.match(/\s+|[^\w\s]+|\w+/g) ?? [];
}

/**
 * LCS token diff between two lines. Returns segments for the left (original)
 * and right (modified) side. When either line has too many tokens, the whole
 * differing line is reported instead of a per-token highlight.
 */
export function tokenLineDiff(before: string, after: string): { left: TokenSeg[]; right: TokenSeg[] } {
  if (before === after) {
    return { left: before ? [{ type: 'same', text: before }] : [], right: after ? [{ type: 'same', text: after }] : [] };
  }
  const a = tokenize(before);
  const b = tokenize(after);
  if (!a.length || !b.length || a.length > MAX_TOKENS || b.length > MAX_TOKENS) {
    return {
      left: before ? [{ type: 'del', text: before }] : [],
      right: after ? [{ type: 'add', text: after }] : [],
    };
  }

  const n = a.length;
  const m = b.length;
  const cols = m + 1;
  const dp = new Int32Array((n + 1) * cols);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * cols + j] =
        a[i] === b[j] ? dp[(i + 1) * cols + j + 1] + 1 : Math.max(dp[(i + 1) * cols + j], dp[i * cols + j + 1]);
    }
  }

  const left: TokenSeg[] = [];
  const right: TokenSeg[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      pushSeg(left, 'same', a[i]);
      pushSeg(right, 'same', b[j]);
      i++;
      j++;
    } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
      pushSeg(left, 'del', a[i]);
      i++;
    } else {
      pushSeg(right, 'add', b[j]);
      j++;
    }
  }
  while (i < n) pushSeg(left, 'del', a[i++]);
  while (j < m) pushSeg(right, 'add', b[j++]);
  return { left, right };
}

function pushSeg(list: TokenSeg[], type: SegType, text: string): void {
  const last = list[list.length - 1];
  if (last && last.type === type) last.text += text;
  else list.push({ type, text });
}

/* -------------------------------------------------------------------------- */
/* Line alignment with a custom equality predicate                             */
/* -------------------------------------------------------------------------- */

function alignLines(a: string[], b: string[], eq: (x: string, y: string) => boolean): DiffOp[] {
  let start = 0;
  while (start < a.length && start < b.length && eq(a[start], b[start])) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && eq(a[endA - 1], b[endB - 1])) {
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
        dp[i * cols + j] = eq(midA[i], midB[j])
          ? dp[(i + 1) * cols + j + 1] + 1
          : Math.max(dp[(i + 1) * cols + j], dp[i * cols + j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (eq(midA[i], midB[j])) {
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

/* -------------------------------------------------------------------------- */
/* Side-by-side model                                                          */
/* -------------------------------------------------------------------------- */

export interface DiffLine {
  /** 1-based line number in the original side. */
  no: number;
  text: string;
  segments: TokenSeg[];
}

export type DiffRow =
  | { kind: 'same'; left: DiffLine; right: DiffLine }
  | { kind: 'del'; left: DiffLine }
  | { kind: 'add'; right: DiffLine }
  | { kind: 'change'; left: DiffLine; right: DiffLine };

export interface CompareResult {
  rows: DiffRow[];
  stats: DiffStats;
  /** Git-style unified patch text (empty when the texts are identical). */
  unified: string;
}

function diffLine(no: number, text: string, segments: TokenSeg[]): DiffLine {
  return { no, text, segments };
}

/**
 * Build the side-by-side rows. Adjacent deletion + insertion operations are
 * paired into "change" rows and given word-level segments; leftover deletions
 * or insertions stand alone.
 */
export function buildSideBySide(before: string, after: string, opts: DiffCompareOptions): { rows: DiffRow[]; stats: DiffStats } {
  const aLines = splitLines(before);
  const bLines = splitLines(after);
  const aNorm = aLines.map((line) => normalizeLine(line, opts));
  const bNorm = bLines.map((line) => normalizeLine(line, opts));
  const eq = (x: string, y: string) => x === y;

  const ops = alignLines(aNorm, bNorm, eq);

  // Walk ops, keeping original line numbers from the raw arrays.
  const rows: DiffRow[] = [];
  let aIdx = 0;
  let bIdx = 0;
  let i = 0;
  while (i < ops.length) {
    const op = ops[i];
    if (op.type === 'same') {
      rows.push({
        kind: 'same',
        left: diffLine(aIdx + 1, aLines[aIdx] ?? '', [{ type: 'same', text: aLines[aIdx] ?? '' }]),
        right: diffLine(bIdx + 1, bLines[bIdx] ?? '', [{ type: 'same', text: bLines[bIdx] ?? '' }]),
      });
      aIdx++;
      bIdx++;
      i++;
    } else if (op.type === 'del') {
      // Pair with the next add operation, if any.
      const next = ops[i + 1];
      if (next && next.type === 'add') {
        const segs = tokenLineDiff(aLines[aIdx] ?? '', bLines[bIdx] ?? '');
        rows.push({
          kind: 'change',
          left: diffLine(aIdx + 1, aLines[aIdx] ?? '', segs.left),
          right: diffLine(bIdx + 1, bLines[bIdx] ?? '', segs.right),
        });
        aIdx++;
        bIdx++;
        i += 2;
      } else {
        rows.push({
          kind: 'del',
          left: diffLine(aIdx + 1, aLines[aIdx] ?? '', [{ type: 'del', text: aLines[aIdx] ?? '' }]),
        });
        aIdx++;
        i++;
      }
    } else {
      rows.push({
        kind: 'add',
        right: diffLine(bIdx + 1, bLines[bIdx] ?? '', [{ type: 'add', text: bLines[bIdx] ?? '' }]),
      });
      bIdx++;
      i++;
    }
  }

  const stats = diffStats(ops);
  return { rows, stats };
}

/* -------------------------------------------------------------------------- */
/* Unified diff                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Build a git-style unified diff from the aligned ops. Uses the original
 * (un-normalised) line text; hunks keep `context` unchanged lines around each
 * change. Returns an empty string when nothing differs.
 */
export function buildUnifiedDiff(before: string, after: string, opts: DiffCompareOptions, context = 3): string {
  const aLines = splitLines(before);
  const bLines = splitLines(after);
  const aNorm = aLines.map((line) => normalizeLine(line, opts));
  const bNorm = bLines.map((line) => normalizeLine(line, opts));
  const ops = alignLines(aNorm, bNorm, (x, y) => x === y);

  const changedIdx: number[] = [];
  ops.forEach((op, idx) => {
    if (op.type !== 'same') changedIdx.push(idx);
  });
  if (!changedIdx.length) return '';

  // Track original line numbers per op index.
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
  const originalText = (op: DiffOp, index: number): string =>
    op.type === 'del'
      ? aLines[beforeNo[index] - 1] ?? ''
      : op.type === 'add'
        ? bLines[afterNo[index] - 1] ?? ''
        : aLines[beforeNo[index] - 1] ?? op.text;

  // Group changed ops into hunks whose context regions overlap.
  const ranges: Array<[number, number]> = [];
  for (const idx of changedIdx) {
    const lo = Math.max(0, idx - context);
    const hi = Math.min(ops.length - 1, idx + context);
    const last = ranges[ranges.length - 1];
    if (last && lo <= last[1] + 1) last[1] = Math.max(last[1], hi);
    else ranges.push([lo, hi]);
  }

  const out: string[] = ['--- original', '+++ modified'];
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
      const prefix = op.type === 'same' ? ' ' : op.type === 'add' ? '+' : '-';
      out.push(prefix + originalText(op, k));
    }
  }
  return out.join('\n');
}

/** One-stop comparison: side-by-side rows, stats and unified patch. */
export function compareTexts(before: string, after: string, opts: DiffCompareOptions = DEFAULT_DIFF_OPTIONS): CompareResult {
  const { rows, stats } = buildSideBySide(before, after, opts);
  const unified = buildUnifiedDiff(before, after, opts, 3);
  return { rows, stats, unified };
}

/* -------------------------------------------------------------------------- */
/* Collapse unchanged runs                                                     */
/* -------------------------------------------------------------------------- */

export type RenderRow = DiffRow | { kind: 'gap'; count: number };

/**
 * Replace long unchanged runs with a single gap row. Runs at the very start
 * or end of the document are kept as-is; only middle runs longer than
 * 2 × context lines are collapsed.
 */
export function collapseRows(rows: DiffRow[], context: number = COLLAPSE_CONTEXT): RenderRow[] {
  if (!rows.length) return [];
  const out: RenderRow[] = [];
  let runStart = -1;
  const flushRun = (end: number) => {
    const runLen = end - runStart;
    if (runStart === 0 || end === rows.length) {
      for (let k = runStart; k < end; k++) out.push(rows[k]);
    } else if (runLen > context * 2) {
      for (let k = runStart; k < runStart + context; k++) out.push(rows[k]);
      out.push({ kind: 'gap', count: runLen - context * 2 });
      for (let k = end - context; k < end; k++) out.push(rows[k]);
    } else {
      for (let k = runStart; k < end; k++) out.push(rows[k]);
    }
  };
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].kind === 'same') {
      if (runStart === -1) runStart = i;
    } else {
      if (runStart !== -1) {
        flushRun(i);
        runStart = -1;
      }
      out.push(rows[i]);
    }
  }
  if (runStart !== -1) flushRun(rows.length);
  return out;
}

/* -------------------------------------------------------------------------- */
/* Samples and registry examples                                                */
/* -------------------------------------------------------------------------- */

export const SAMPLE_BEFORE = [
  '# Project setup',
  'Install dependencies before running the dev server.',
  'npm install',
  'npm run dev',
  'The old port was 3000.',
  'Review the changelog before release.',
  '',
  'Known limitation: search is case-sensitive.',
].join('\n');

export const SAMPLE_AFTER = [
  '# Project setup',
  'Install dependencies before starting the local server.',
  'npm install',
  'npm run dev -- --port 4631',
  'The old port was 4631.',
  'Review the changelog and the release notes before release.',
  '',
  'Known limitation: search is case-sensitive and ignores diacritics.',
].join('\n');

/**
 * Split a registry `examples[].input` value into the two sides. A line that
 * is only dashes (e.g. `--- modified ---`) separates original on the left
 * from modified on the right.
 */
export function splitExamplePair(input: string): { before: string; after: string } {
  const lines = input.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (/^---(\s*(modified|after|right)\s*)?---?$/i.test(lines[i])) {
      return { before: lines.slice(0, i).join('\n'), after: lines.slice(i + 1).join('\n') };
    }
  }
  return { before: input, after: '' };
}

/** Short human-readable summary used by the status line. */
export function summaryText(stats: DiffStats): string {
  if (!stats.changed) return 'No differences — the two texts are identical.';
  return `Compare done locally — ${stats.additions} added, ${stats.deletions} removed, ${stats.unchanged} unchanged.`;
}

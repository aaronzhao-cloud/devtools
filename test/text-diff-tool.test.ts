import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DIFF_OPTIONS,
  normalizeLine,
  tokenize,
  tokenLineDiff,
  buildSideBySide,
  buildUnifiedDiff,
  compareTexts,
  collapseRows,
  splitExamplePair,
  summaryText,
  SAMPLE_BEFORE,
  SAMPLE_AFTER,
} from '../src/lib/text-diff-tool.ts';
import { toolBySlug } from '../src/data/tools.ts';

const OPTS = DEFAULT_DIFF_OPTIONS;

test('normalizeLine applies case and whitespace options', () => {
  assert.equal(normalizeLine('  Hello World  ', OPTS), '  Hello World  ');
  assert.equal(normalizeLine('  Hello World  ', { ...OPTS, ignoreTrailingWhitespace: true }), '  Hello World');
  assert.equal(normalizeLine('Hello', { ...OPTS, ignoreCase: true }), 'hello');
  assert.equal(normalizeLine('a  b\tc', { ...OPTS, ignoreAllWhitespace: true }), 'abc');
});

test('tokenize keeps words and whitespace runs', () => {
  assert.deepEqual(tokenize('foo bar  baz'), ['foo', ' ', 'bar', '  ', 'baz']);
  assert.deepEqual(tokenize(''), []);
});

test('tokenLineDiff highlights only the changed words', () => {
  const { left, right } = tokenLineDiff('total += item.price;', 'total += item.price * item.quantity;');
  assert.deepEqual(left, [{ type: 'same', text: 'total += item.price;' }]);
  assert.deepEqual(right, [
    { type: 'same', text: 'total += item.price' },
    { type: 'add', text: ' * item.quantity' },
    { type: 'same', text: ';' },
  ]);
});

test('identical texts → all same rows, no changes', () => {
  const a = 'one\ntwo\nthree';
  const { rows, stats } = buildSideBySide(a, a, OPTS);
  assert.equal(rows.length, 3);
  assert.ok(rows.every((r) => r.kind === 'same'));
  assert.deepEqual(stats, { additions: 0, deletions: 0, unchanged: 3, changed: false });
  assert.equal(buildUnifiedDiff(a, a, OPTS), '');
});

test('insertion, deletion and change are classified correctly', () => {
  const before = 'a\nb\nc';
  const after = 'a\nx\nb';
  const { rows, stats } = buildSideBySide(before, after, OPTS);
  assert.deepEqual(rows.map((r) => r.kind), ['same', 'add', 'same', 'del']);
  assert.deepEqual(stats, { additions: 1, deletions: 1, unchanged: 2, changed: true });
});

test('paired delete + insert becomes a change row with segments', () => {
  const { rows } = buildSideBySide('Old value: 42', 'New value: 43', OPTS);
  assert.equal(rows.length, 1);
  const row = rows[0];
  assert.equal(row.kind, 'change');
  if (row.kind !== 'change') return;
  assert.deepEqual(row.left.no, 1);
  assert.deepEqual(row.right.no, 1);
  assert.ok(row.left.segments.some((s) => s.type === 'del'));
  assert.ok(row.right.segments.some((s) => s.type === 'add'));
});

test('ignoreCase makes different casing match', () => {
  const opts = { ...OPTS, ignoreCase: true };
  const { rows, stats } = buildSideBySide('Hello', 'hello', opts);
  assert.equal(rows[0].kind, 'same');
  assert.equal(stats.changed, false);
  assert.equal(buildUnifiedDiff('Hello', 'hello', opts), '');
});

test('ignoreTrailingWhitespace ignores trailing spaces only', () => {
  const opts = { ...OPTS, ignoreTrailingWhitespace: true };
  const { rows, stats } = buildSideBySide('abc   ', 'abc', opts);
  assert.equal(rows[0].kind, 'same');
  assert.equal(stats.changed, false);
});

test('ignoreAllWhitespace removes every whitespace character', () => {
  const opts = { ...OPTS, ignoreAllWhitespace: true };
  const { stats } = buildSideBySide('a b\tc', 'abc', opts);
  assert.equal(stats.changed, false);
});

test('unified diff uses git-style hunks and original text', () => {
  const before = 'a\nb\nc\nd\ne';
  const after = 'a\nB\nc\nd\ne';
  const unified = buildUnifiedDiff(before, after, OPTS, 1);
  assert.ok(unified.includes('@@ -1,3 +1,3 @@'));
  assert.ok(unified.includes('-b'));
  assert.ok(unified.includes('+B'));
});

test('compareTexts returns rows, stats and unified together', () => {
  const res = compareTexts(SAMPLE_BEFORE, SAMPLE_AFTER, OPTS);
  assert.equal(res.stats.changed, true);
  assert.ok(res.stats.additions > 0 && res.stats.deletions > 0);
  assert.ok(res.unified.startsWith('--- original\n+++ modified'));
  assert.ok(res.rows.length > 0);
});

test('collapseRows replaces long unchanged middle runs with a gap', () => {
  const before = ['c1', 's1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 'c2'].join('\n');
  const after = before.replace('c1', 'C1').replace('c2', 'C2');
  const { rows } = buildSideBySide(before, after, OPTS);
  const collapsed = collapseRows(rows, 2);
  const gap = collapsed.find((r) => r.kind === 'gap');
  assert.ok(gap && gap.kind === 'gap' && gap.count === 4);
  // First row is a change, not an unchanged prefix kept whole.
  assert.equal(collapsed[0].kind, 'change');
});

test('collapseRows keeps everything when there is no long run', () => {
  const { rows } = buildSideBySide('one\ntwo', 'one\ntwo', OPTS);
  const collapsed = collapseRows(rows, 2);
  assert.equal(collapsed.length, 2);
});

test('splitExamplePair separates original and modified on the marker line', () => {
  const input = 'alpha\nbeta\n--- modified ---\ngamma\ndelta';
  const pair = splitExamplePair(input);
  assert.equal(pair.before, 'alpha\nbeta');
  assert.equal(pair.after, 'gamma\ndelta');
  assert.deepEqual(splitExamplePair('only one side'), { before: 'only one side', after: '' });
});

test('summaryText reports identical or changed counts', () => {
  assert.equal(summaryText({ additions: 0, deletions: 0, unchanged: 3, changed: false }), 'No differences — the two texts are identical.');
  assert.ok(summaryText({ additions: 2, deletions: 1, unchanged: 4, changed: true }).includes('2 added'));
});

test('planned registry examples produce the expected unified patches', () => {
  const ex1Before = [
    'function calculateTotal(items) {',
    '  let total = 0;',
    '  for (const item of items) {',
    '    total += item.price;',
    '  }',
    '  return total;',
    '}',
  ].join('\n');
  const ex1After = [
    'function calculateTotal(items) {',
    '  let total = 0;',
    '  for (const item of items) {',
    '    total += item.price * item.quantity;',
    '  }',
    '  return total;',
    '}',
  ].join('\n');
  assert.equal(
    compareTexts(ex1Before, ex1After, OPTS).unified,
    [
      '--- original',
      '+++ modified',
      '@@ -1,7 +1,7 @@',
      ' function calculateTotal(items) {',
      '   let total = 0;',
      '   for (const item of items) {',
      '-    total += item.price;',
      '+    total += item.price * item.quantity;',
      '   }',
      '   return total;',
      ' }',
    ].join('\n'),
  );

  const ex2Before = ['# Changelog', 'Version 1.0 shipped in March.', 'The setup guide covers installation steps.', 'Contact support if the export fails.'].join('\n');
  const ex2After = ['# Changelog', 'Version 1.1 shipped in April.', 'The setup guide covers installation and configuration.', 'Contact support if the export or upload fails.'].join('\n');
  assert.equal(
    compareTexts(ex2Before, ex2After, OPTS).unified,
    [
      '--- original',
      '+++ modified',
      '@@ -1,4 +1,4 @@',
      ' # Changelog',
      '-Version 1.0 shipped in March.',
      '-The setup guide covers installation steps.',
      '-Contact support if the export fails.',
      '+Version 1.1 shipped in April.',
      '+The setup guide covers installation and configuration.',
      '+Contact support if the export or upload fails.',
    ].join('\n'),
  );
});

test('registry text-diff examples match the real algorithm output', () => {
  const tool = toolBySlug('text-diff');
  assert.ok(tool, 'text-diff entry exists');
  // The registry entry is filled by the controller from the replacement
  // fields; once `examples` are present, every output must equal the real diff.
  if (!tool!.examples || !tool!.examples.length) return;
  assert.equal(tool!.examples!.length, 2);
  for (const ex of tool!.examples!) {
    const { before, after } = splitExamplePair(ex.input);
    const res = compareTexts(before, after, OPTS);
    assert.equal(res.unified, ex.output, `example "${ex.title}" output must match the real diff`);
  }
});

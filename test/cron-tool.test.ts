import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCronExpression,
  nextRuns,
  describeCronExpression,
  builderFromResult,
  builderToExpression,
  PRESETS,
  DEFAULT_EXPRESSION,
  MACROS,
  CronToolError,
  type CronBuilder,
} from '../src/lib/cron-tool.ts';
import { toolBySlug } from '../src/data/tools.ts';

// ---------------------------------------------------------------------------
// Parsing: valid expressions
// ---------------------------------------------------------------------------

test('parse accepts standard wildcards, steps, ranges, lists and names', () => {
  const ok = [
    '* * * * *',
    '*/5 * * * *',
    '0 9 * * 1-5',
    '15,45 8-18/2 * * MON-FRI',
    '0 0 1 JAN *',
    '0 10 * * 0,6',
    '0 */6 * * *',
    '0 9,18 * * *',
  ];
  for (const expr of ok) {
    const res = parseCronExpression(expr);
    assert.ok(res.ok, `${expr} should parse: ${res.ok ? '' : res.error}`);
    assert.equal(res.fields.length, 5);
  }
});

test('Sunday works as both 0 and 7', () => {
  const zero = parseCronExpression('30 8 * * 0');
  const seven = parseCronExpression('30 8 * * 7');
  assert.ok(zero.ok && seven.ok);
  assert.deepEqual((zero.fields[4] as { values: number[] }).values, [0]);
  assert.deepEqual((seven.fields[4] as { values: number[] }).values, [0]);
});

test('normalized expression keeps 5 fields and preserves entered names', () => {
  const res = parseCronExpression('0 0 1 jan *');
  assert.ok(res.ok);
  assert.equal(res.normalized, '0 0 1 JAN *');
});

// ---------------------------------------------------------------------------
// Parsing: precise field-level errors
// ---------------------------------------------------------------------------

test('errors: wrong number of fields', () => {
  const four = parseCronExpression('* * * *');
  assert.equal(four.ok, false);
  assert.match(four.error, /5 fields/);
  const six = parseCronExpression('0 */5 * * * *');
  assert.equal(six.ok, false);
  assert.match(six.error, /5 fields/);
});

test('errors: out-of-range values name the field', () => {
  const cases: [string, RegExp][] = [
    ['60 * * * *', /Minute/],
    ['* 24 * * *', /Hour/],
    ['* * 0 * *', /Day of month/],
    ['* * * 13 *', /Month/],
    ['* * * * 8', /Day of week/],
  ];
  for (const [expr, label] of cases) {
    const res = parseCronExpression(expr);
    assert.equal(res.ok, false, expr);
    assert.match(res.error, label, expr);
  }
});

test('errors: step size 0, invalid character, backwards range, empty item', () => {
  const step0 = parseCronExpression('*/0 * * * *');
  assert.equal(step0.ok, false);
  assert.match(step0.error, /can't be 0/);

  const badChar = parseCronExpression('* $ * * *');
  assert.equal(badChar.ok, false);
  assert.match(badChar.error, /Invalid character/);

  const unknownName = parseCronExpression('* X * * *');
  assert.equal(unknownName.ok, false);
  assert.match(unknownName.error, /Invalid value/);

  const backwards = parseCronExpression('5-1 * * * *');
  assert.equal(backwards.ok, false);
  assert.match(backwards.error, /goes backwards/);

  const emptyItem = parseCronExpression('1,,5 * * * *');
  assert.equal(emptyItem.ok, false);
  assert.match(emptyItem.error, /Empty item/);

  const slashOverload = parseCronExpression('1/2/3 * * * *');
  assert.equal(slashOverload.ok, false);
  assert.match(slashOverload.error, /Too many/);
});

test('errors: empty input and unknown macro', () => {
  const empty = parseCronExpression('   ');
  assert.equal(empty.ok, false);
  const unknown = parseCronExpression('@never');
  assert.equal(unknown.ok, false);
  assert.match(unknown.error, /Unrecognized macro/);
});

// ---------------------------------------------------------------------------
// Next run prediction
// ---------------------------------------------------------------------------

test('nextRuns: every 5 minutes from a fixed instant', () => {
  const from = new Date(2026, 11, 29, 12, 0); // Tuesday 2026-12-29 12:00
  const res = nextRuns('*/5 * * * *', from, 3);
  assert.ok(res.ok);
  assert.deepEqual(
    res.runs.map((r) => r.local),
    ['Tue, 2026-12-29 12:05', 'Tue, 2026-12-29 12:10', 'Tue, 2026-12-29 12:15'],
  );
  assert.match(res.runs[0].relative, /in 5 minutes|in 1 minute/);
});

test('nextRuns: weekdays at 09:00 skip the weekend', () => {
  const from = new Date(2026, 11, 25, 12, 0); // Friday 2026-12-25 12:00
  const res = nextRuns('0 9 * * 1-5', from, 3);
  assert.ok(res.ok);
  assert.deepEqual(res.runs.map((r) => r.local), [
    'Mon, 2026-12-28 09:00',
    'Tue, 2026-12-29 09:00',
    'Wed, 2026-12-30 09:00',
  ]);
});

test('nextRuns: yearly expression lands on January 1', () => {
  const res = nextRuns('0 0 1 1 *', new Date(2026, 5, 15, 12, 0), 1);
  assert.ok(res.ok);
  assert.equal(res.runs[0].local, 'Fri, 2027-01-01 00:00');
});

test('nextRuns: day-of-month OR day-of-week when both are restricted', () => {
  const from = new Date(2026, 11, 18, 13, 0); // Friday 2026-12-18 13:00
  const res = nextRuns('0 12 1 * 1', from, 3);
  assert.ok(res.ok);
  const days = res.runs.map((r) => r.local);
  assert.ok(days.some((d) => d.startsWith('Mon,')), days.join(', '));
  assert.ok(days.some((d) => d.includes('01 12:00')), days.join(', '));
});

test('nextRuns: impossible February 31 returns a clear error', () => {
  const res = nextRuns('0 0 31 2 *', new Date(2026, 0, 1), 1);
  assert.equal(res.ok, false);
  assert.match(res.error, /No matching time/);
});

// ---------------------------------------------------------------------------
// Plain-English descriptions
// ---------------------------------------------------------------------------

test('describeCronExpression produces readable English', () => {
  assert.equal(describeCronExpression('* * * * *'), 'Every minute');
  assert.equal(describeCronExpression('*/15 * * * *'), 'Every 15 minutes');
  assert.equal(describeCronExpression('0 9 * * 1-5'), 'At 09:00, Monday through Friday');
  assert.equal(describeCronExpression('0 10 * * 0,6'), 'At 10:00, Saturday and Sunday');
  assert.match(describeCronExpression('0 0 1 JAN *'), /January/);
  assert.equal(describeCronExpression('0 9,18 * * *'), 'At 09:00 and 18:00');
});

// ---------------------------------------------------------------------------
// Macros
// ---------------------------------------------------------------------------

test('macros expand to their 5-field equivalents', () => {
  const cases: [string, string][] = [
    ['@hourly', '0 * * * *'],
    ['@daily', '0 0 * * *'],
    ['@weekly', '0 0 * * 0'],
    ['@monthly', '0 0 1 * *'],
    ['@yearly', '0 0 1 1 *'],
    ['@annually', '0 0 1 1 *'],
  ];
  for (const [macro, expr] of cases) {
    const res = parseCronExpression(macro);
    assert.ok(res.ok, macro);
    assert.equal(res.normalized, expr);
    assert.equal(res.macro, macro);
  }
});

test('@reboot is recognized but has no recurring future runs', () => {
  const res = parseCronExpression('@reboot');
  assert.ok(res.ok);
  assert.equal(res.reboot, true);
  const runs = nextRuns('@reboot', new Date(), 3);
  assert.equal(runs.ok, false);
  assert.match(runs.error, /@reboot/);
});

// ---------------------------------------------------------------------------
// Builder <-> expression two-way sync
// ---------------------------------------------------------------------------

test('builder round-trips back to the same normalized expression', () => {
  for (const expr of ['0 9 * * 1-5', '*/15 * * * *', '0 9,18 * * *', '0 0 1 JAN *']) {
    const res = parseCronExpression(expr);
    assert.ok(res.ok);
    const builder = builderFromResult(res);
    assert.equal(builderToExpression(builder), res.normalized);
  }
});

test('builderToExpression throws on invalid field values', () => {
  const bad: CronBuilder = {
    minute: { mode: 'specific', value: '60' },
    hour: { mode: 'specific', value: '9' },
    dom: { mode: 'every', value: '*' },
    month: { mode: 'every', value: '*' },
    dow: { mode: 'range', value: '1-5' },
  };
  assert.throws(() => builderToExpression(bad), CronToolError);
});

test('presets are all valid and describe cleanly', () => {
  for (const preset of PRESETS) {
    const res = parseCronExpression(preset.expr);
    assert.ok(res.ok, `${preset.expr}: ${res.ok ? '' : res.error}`);
    assert.ok(preset.description.length > 0);
  }
  assert.equal(DEFAULT_EXPRESSION, '0 9 * * 1-5');
  assert.ok('@reboot' in MACROS);
});

// ---------------------------------------------------------------------------
// Data consistency: tools.ts examples match the real algorithm output.
// Skipped automatically until the guide entry carries examples.
// ---------------------------------------------------------------------------

const entry = toolBySlug('cron-expression-generator');
const isRebuilt = entry?.updated === '2026-12-29';

test('tools.ts cron entry has the required SEO copy fields', { skip: !isRebuilt }, () => {
  assert.ok(entry!.title.length >= 55 && entry!.title.length <= 60, `title length ${entry!.title.length}`);
  assert.ok(entry!.description.length >= 140 && entry!.description.length <= 160, `description length ${entry!.description.length}`);
  assert.ok(entry!.intro.includes('runs entirely in your browser'));
  assert.equal(entry!.steps.length, 3);
  assert.ok(entry!.faq.length >= 5);
  assert.ok(entry!.faq.some((f) => f.a.includes('0 9 * * 1-5')));
  assert.equal(entry!.updated, '2026-12-29');
});

test('tools.ts cron examples match real algorithm output', { skip: !entry?.examples }, () => {
  for (const ex of entry!.examples!) {
    const res = parseCronExpression(ex.input);
    assert.ok(res.ok, `${ex.input}: ${res.ok ? '' : res.error}`);
    // Output format: "<expr> → <plain English description>"
    const [, expected] = ex.output.split('→').map((s) => s.trim());
    assert.equal(expected, res.description, ex.input);
  }
});

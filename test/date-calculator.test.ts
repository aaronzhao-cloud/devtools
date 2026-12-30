import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  differenceDetail,
  addDetail,
  dateFacts,
  parseHolidays,
  dateBatch,
  formatDateBatchTsv,
  formatRangeReport,
  formatAddReport,
  rangeDownloadName,
  addDownloadName,
  parseDateParts,
  isLeapYear,
  DATE_SCENARIOS,
} from '../src/lib/date-calculator.ts';
import { tools } from '../src/data/tools.ts';

test('days between two dates: full year 2026, calendar span and weekday split', () => {
  const r = differenceDetail('2026-01-01', '2026-12-31');
  assert.ok(r.ok);
  if (!r.ok) return;
  const v = r.value;
  assert.equal(v.absDays, 364);
  assert.equal(v.countDays, 364);
  assert.equal(v.weeks, 52);
  assert.equal(v.extraDays, 0);
  assert.deepEqual([v.years, v.months, v.days], [0, 11, 30]);
  assert.equal(v.weekdays, 260);
  assert.equal(v.weekends, 104);
  assert.equal(v.businessDays, 260);
  assert.equal(v.holidaysDeducted, 0);
  assert.equal(v.swapped, false);
  assert.equal(v.sameDay, false);
  assert.equal(formatRangeReport(v).split('\n')[1], 'Calendar days: 364');
});

test('include end date adds one day, and reversed dates use absolute values', () => {
  const inc = differenceDetail('2026-01-01', '2026-12-31', { includeEnd: true });
  assert.ok(inc.ok);
  if (inc.ok) {
    assert.equal(inc.value.countDays, 365);
    assert.equal(inc.value.weekdays, 261);
    assert.equal(inc.value.weekends, 104);
    assert.equal(inc.value.weekdays + inc.value.weekends, inc.value.countDays);
  }
  const rev = differenceDetail('2026-12-31', '2026-01-01');
  assert.ok(rev.ok);
  if (rev.ok) {
    assert.equal(rev.value.signedDays, -364);
    assert.equal(rev.value.absDays, 364);
    assert.equal(rev.value.swapped, true);
    assert.equal(rev.value.weekdays, 260);
    assert.match(formatRangeReport(rev.value), /end date is earlier than the start date/);
  }
  const same = differenceDetail('2026-12-30', '2026-12-30');
  assert.ok(same.ok);
  if (same.ok) {
    assert.equal(same.value.countDays, 0);
    assert.equal(same.value.sameDay, true);
    assert.equal(same.value.businessDays, 0);
  }
  const sameInc = differenceDetail('2026-12-30', '2026-12-30', { includeEnd: true });
  assert.ok(sameInc.ok);
  if (sameInc.ok) assert.equal(sameInc.value.countDays, 1);
});

test('invalid dates and impossible dates are rejected with field names', () => {
  const a = differenceDetail('2026-02-30', '2026-03-01');
  assert.equal(a.ok, false);
  if (!a.ok) assert.match(a.message, /^Start date: /);
  const b = differenceDetail('2026-01-01', '2026-13-01');
  assert.equal(b.ok, false);
  if (!b.ok) assert.match(b.message, /^End date: That date does not exist/);
  const c = differenceDetail('hello', '2026-01-01');
  assert.equal(c.ok, false);
  if (!c.ok) assert.match(c.message, /YYYY-MM-DD/);
  assert.equal(parseDateParts('2024-02-29').ok, true);
  assert.equal(parseDateParts('2025-02-29').ok, false);
  assert.equal(isLeapYear(2024), true);
  assert.equal(isLeapYear(2100), false);
  assert.equal(isLeapYear(2000), true);
});

test('holiday list parses exact dates, ranges, recurring MM-DD and reports bad lines', () => {
  const list = parseHolidays('2026-12-25, 2027-01-01\n2026-12-24 to 2026-12-31\n12-26\n\n# not a comment\n02-30\n2026-13-01');
  assert.equal(list.dates.size, 9); // 12-25, 01-01 plus the 8-day range 24..31 (12-25 overlaps)
  assert.equal(list.recurring.size, 1);
  assert.equal(list.errors.length, 3);
  assert.equal(list.errors[0].line, 5);
  assert.equal(list.errors[1].line, 6);
  assert.equal(list.errors[2].line, 7);
  const ranged = parseHolidays('2026-12-24 to 2026-12-31');
  assert.equal(ranged.dates.size, 8);
  assert.equal(ranged.dates.has('2026-12-24'), true);
  assert.equal(ranged.dates.has('2026-12-31'), true);
  assert.equal(parseHolidays('2026-12-31 to 2026-12-24').errors.length, 1);
  assert.equal(parseHolidays('').count, 0);
});

test('business days deduct only weekday holidays inside the counted range', () => {
  const hol = parseHolidays('2026-12-25, 2027-01-01, 12-26');
  const r = differenceDetail('2026-12-01', '2027-01-05', { holidays: hol });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.value.countDays, 35);
  assert.equal(r.value.weekdays, 25);
  assert.equal(r.value.holidaysDeducted, 2);
  assert.equal(r.value.businessDays, 23);
  // A weekend holiday is not deducted twice: 26 Dec 2026 is a Saturday.
  const onlyWeekend = differenceDetail('2026-12-01', '2027-01-05', { holidays: parseHolidays('2026-12-26') });
  assert.ok(onlyWeekend.ok);
  if (onlyWeekend.ok) {
    assert.equal(onlyWeekend.value.holidaysDeducted, 0);
    assert.equal(onlyWeekend.value.businessDays, 25);
  }
});

test('holidays outside the range do not affect the count', () => {
  const r = differenceDetail('2026-01-01', '2026-12-31', { holidays: parseHolidays('2025-12-25\n2027-01-01') });
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.value.holidaysDeducted, 0);
    assert.equal(r.value.businessDays, 260);
  }
});

test('add and subtract days, weeks, months and years', () => {
  const cases: Array<[string, Parameters<typeof addDetail>[0], string, string]> = [
    ['2026-12-30', { start: '2026-12-30', days: 30 }, '2027-01-29', 'Friday'],
    ['2026-12-30', { start: '2026-12-30', days: 30, direction: 'subtract' }, '2026-11-30', 'Monday'],
    ['2026-01-15', { start: '2026-01-15', days: 90 }, '2026-04-15', 'Wednesday'],
    ['2026-12-30', { start: '2026-12-30', weeks: 2 }, '2027-01-13', 'Wednesday'],
    ['2026-01-31', { start: '2026-01-31', months: 1 }, '2026-02-28', 'Saturday'],
    ['2024-01-31', { start: '2024-01-31', months: 1 }, '2024-02-29', 'Thursday'],
    ['2024-02-29', { start: '2024-02-29', years: 1 }, '2025-02-28', 'Friday'],
    ['2026-01-31', { start: '2026-01-31', months: 1, direction: 'subtract' }, '2025-12-31', 'Wednesday'],
  ];
  for (const [label, input, date, weekday] of cases) {
    const r = addDetail(input);
    assert.ok(r.ok, label);
    if (r.ok) {
      assert.equal(r.value.date, date, label);
      assert.equal(r.value.weekday, weekday, label);
    }
  }
  const clamp = addDetail({ start: '2026-01-31', months: 1 });
  assert.ok(clamp.ok);
  if (clamp.ok) {
    assert.equal(clamp.value.clamped, true);
    assert.match(clamp.value.clampedNote, /Day 31 does not exist in Feb 2026/);
    assert.equal(clamp.value.isoWeek, 9);
    assert.equal(clamp.value.dayOfYear, 59);
    assert.match(formatAddReport(clamp.value), /2026-01-31 plus 1 month/);
    assert.match(formatAddReport(clamp.value), /Result: 2026-02-28 \(Saturday\)/);
  }
  const noClamp = addDetail({ start: '2026-01-30', months: 1 });
  assert.ok(noClamp.ok);
  if (noClamp.ok) assert.equal(noClamp.value.date, '2026-02-28');
  const feb29Leap = addDetail({ start: '2024-02-29', years: 4 });
  assert.ok(feb29Leap.ok);
  if (feb29Leap.ok) {
    assert.equal(feb29Leap.value.date, '2028-02-29');
    assert.equal(feb29Leap.value.clamped, false);
  }
});

test('add details reject empty, invalid and out-of-range amounts and dates', () => {
  const zero = addDetail({ start: '2026-12-30' });
  assert.equal(zero.ok, false);
  if (!zero.ok) assert.match(zero.message, /at least one amount/);
  const badDate = addDetail({ start: '2026-02-30', days: 1 });
  assert.equal(badDate.ok, false);
  if (!badDate.ok) assert.match(badDate.message, /^Start date:/);
  const nan = addDetail({ start: '2026-01-01', days: Number.NaN, months: 1 });
  assert.ok(nan.ok); // NaN is treated as 0 when another amount is present
  if (nan.ok) assert.equal(nan.value.date, '2026-02-01');
  const onlyNan = addDetail({ start: '2026-01-01', days: Number.NaN });
  assert.equal(onlyNan.ok, false);
  const huge = addDetail({ start: '2026-01-01', days: 500000 });
  assert.equal(huge.ok, false);
  if (!huge.ok) assert.match(huge.message, /100,000 or less/);
  const negative = addDetail({ start: '2026-01-10', days: -5 });
  assert.equal(negative.ok, false);
  if (!negative.ok) assert.match(negative.message, /Enter a positive number for days/);
  const tooFar = addDetail({ start: '9999-12-31', days: 10 });
  assert.equal(tooFar.ok, false);
  if (!tooFar.ok) assert.match(tooFar.message, /supported range/);
});

test('business-day mode skips weekends and listed holidays, forward and backward', () => {
  const hol = parseHolidays('2026-12-25, 2027-01-01, 12-26');
  const f = addDetail({ start: '2026-12-30', days: 5, businessDays: true, holidays: hol });
  assert.ok(f.ok);
  if (!f.ok) return;
  assert.equal(f.value.date, '2027-01-07');
  assert.equal(f.value.weekday, 'Thursday');
  assert.equal(f.value.skippedWeekends, 2);
  assert.equal(f.value.skippedHolidays, 1);
  assert.match(formatAddReport(f.value), /Skipped: 2 weekend days, 1 holidays/);
  const b = addDetail({ start: '2027-01-07', days: 5, direction: 'subtract', businessDays: true, holidays: hol });
  assert.ok(b.ok);
  if (b.ok) assert.equal(b.value.date, '2026-12-30');
  const chr = addDetail({ start: '2026-12-24', days: 1, businessDays: true, holidays: hol });
  assert.ok(chr.ok);
  if (chr.ok) {
    assert.equal(chr.value.date, '2026-12-28');
    assert.equal(chr.value.skippedWeekends, 2);
    assert.equal(chr.value.skippedHolidays, 1); // 25 Dec (Fri) is a holiday; 26 Dec is a Saturday, already skipped as a weekend
  }
});

test('dateFacts: weekday, day of year, ISO week, quarter and leap year', () => {
  const f = dateFacts('2026-12-30');
  assert.ok(f.ok);
  if (!f.ok) return;
  assert.equal(f.value.weekday, 'Wednesday');
  assert.equal(f.value.dayOfYear, 364);
  assert.equal(f.value.daysInYear, 365);
  assert.equal(f.value.daysRemaining, 1);
  assert.equal(f.value.isoWeek, 53);
  assert.equal(f.value.isoWeekYear, 2026);
  assert.equal(f.value.daysInMonth, 31);
  assert.equal(f.value.quarter, 4);
  assert.equal(f.value.isLeapYear, false);
  const leap = dateFacts('2024-12-31');
  assert.ok(leap.ok);
  if (leap.ok) {
    assert.equal(leap.value.dayOfYear, 366);
    assert.equal(leap.value.daysInYear, 366);
    assert.equal(leap.value.daysRemaining, 0);
    assert.equal(leap.value.isoWeek, 1);
    assert.equal(leap.value.isoWeekYear, 2025);
  }
  assert.equal(dateFacts('2026-02-30').ok, false);
});

test('batch mode: multiple pair formats, error lines and TSV export', () => {
  const text = '2026-01-01, 2026-12-31\n2024-01-01 -> 2024-12-31\n# comment\n2026-01-31; 2026-02-28\nbad line\n2026-13-01, 2026-12-31\n2026-01-01 to 2026-01-02';
  const r = dateBatch(text);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.value.okCount, 4);
  assert.equal(r.value.errorCount, 2);
  const okRows = r.value.rows.filter((x) => x.ok);
  assert.deepEqual(okRows.map((x) => x.days), [364, 365, 28, 1]);
  assert.equal(okRows[0].weeks, 52);
  assert.equal(okRows[0].span, '0y 11m 30d');
  assert.equal(okRows[0].businessDays, 260);
  const badRows = r.value.rows.filter((x) => !x.ok);
  assert.deepEqual(badRows.map((x) => x.line), [5, 6]);
  assert.match(badRows[1].error || '', /Start date: That date does not exist/);
  const tsv = formatDateBatchTsv(r.value.rows);
  assert.equal(tsv.split('\n').length, 7);
  assert.match(tsv.split('\n')[1], /^1\t2026-01-01\t2026-12-31\t364\t52w 0d\t260\t260\t0y 11m 30d\tOK$/);
  assert.match(tsv.split('\n')[4], /^5\tbad line\t.*Error: Expected two dates/);
  assert.match(tsv.split('\n')[5], /^6\t2026-13-01, 2026-12-31\t.*Error: Start date/);
  assert.match(tsv.split('\n')[6], /^7\t2026-01-01\t2026-01-02\t1\t/);
  assert.equal(dateBatch('   \n# only comment').ok, false);
  const withHol = dateBatch('2026-12-01, 2027-01-05', { holidays: parseHolidays('2026-12-25, 2027-01-01') });
  assert.ok(withHol.ok);
  if (withHol.ok) {
    assert.equal(withHol.value.rows[0].weekdays, 25);
    assert.equal(withHol.value.rows[0].businessDays, 23);
  }
});

test('reports, download names and scenarios are stable', () => {
  const r = differenceDetail('2026-01-01', '2026-12-31');
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(rangeDownloadName('2026-01-01', '2026-12-31'), 'days-2026-01-01-to-2026-12-31.txt');
    const rep = formatRangeReport(r.value);
    assert.match(rep, /^From 2026-01-01 to 2026-12-31/);
    assert.match(rep, /Weekdays \(Mon–Fri\): 260/);
    assert.match(rep, /Business days: 260/);
  }
  assert.equal(addDownloadName('2026-12-30'), 'date-math-2026-12-30.txt');
  assert.equal(DATE_SCENARIOS.length, 4);
  for (const s of DATE_SCENARIOS) {
    const d = differenceDetail(s.start, s.end, { includeEnd: s.includeEnd });
    assert.ok(d.ok, s.id);
    const a = addDetail({ start: s.base, direction: s.direction, years: s.years, months: s.months, weeks: s.weeks, days: s.days });
    assert.ok(a.ok, s.id);
  }
  const clamp = addDetail({ start: '2026-01-31', months: 1 });
  assert.ok(clamp.ok);
  if (clamp.ok) {
    assert.equal(clamp.value.date, '2026-02-28');
    assert.equal(clamp.value.clamped, true);
  }
  const sample90 = addDetail({ start: '2026-01-15', days: 90 });
  assert.ok(sample90.ok);
  if (sample90.ok) assert.equal(sample90.value.date, '2026-04-15');
});

test('tools.ts entry: title, description, FAQ, troubleshoot, examples match real functions', () => {
  const t = tools.find((x) => x.slug === 'date-calculator');
  assert.ok(t);
  if (!t) return;
  assert.ok(t.title.length >= 55 && t.title.length <= 60, `title length ${t.title.length}`);
  assert.ok(t.description.length >= 140 && t.description.length <= 160, `desc length ${t.description.length}`);
  assert.ok(t.faq.length >= 5);
  assert.ok(t.troubleshoot.length >= 3);
  assert.ok((t.examples || []).length >= 4);
  assert.equal(t.updated, '2026-12-30');
  assert.match(t.title, /Date Calculator/);
  assert.match(t.description, /business days/);
  // Every example output is asserted against the real functions.
  const ex = t.examples || [];
  const r1 = differenceDetail('2026-01-01', '2026-12-31');
  assert.ok(r1.ok);
  if (r1.ok) {
    assert.ok(ex[0].output.includes(`${r1.value.countDays} days`));
    assert.ok(ex[0].note.includes(`${r1.value.weeks} weeks ${r1.value.extraDays} days`));
    assert.ok(ex[0].note.includes(`${r1.value.years} years, ${r1.value.months} months, ${r1.value.days} days`));
    assert.ok(ex[0].note.includes(`${r1.value.weekdays} weekdays`));
    assert.ok(ex[0].note.includes(`${r1.value.weekends} weekend days`));
  }
  const hol = parseHolidays('2026-12-25, 2027-01-01, 12-26');
  const r2 = differenceDetail('2026-12-01', '2027-01-05', { holidays: hol });
  assert.ok(r2.ok);
  if (r2.ok) assert.equal(ex[1].output, `${r2.value.countDays} days · ${r2.value.businessDays} business days`);
  const a3 = addDetail({ start: '2026-01-31', months: 1 });
  assert.ok(a3.ok);
  if (a3.ok) assert.equal(ex[2].output, `${a3.value.pretty} (${a3.value.weekday})`);
  const a4 = addDetail({ start: '2026-12-30', days: 5, businessDays: true, holidays: hol });
  assert.ok(a4.ok);
  if (a4.ok) {
    assert.equal(ex[3].output, `${a4.value.pretty} (${a4.value.weekday})`);
    assert.ok(ex[3].note.includes(`${a4.value.skippedWeekends} weekend days`));
    assert.ok(ex[3].note.includes(`${a4.value.skippedHolidays} holiday`));
  }
});

test('component contract: local-only UI markers, controls and English copy', () => {
  const comp = fs.readFileSync(path.join(process.cwd(), 'src/components/tools/DateCalculatorTool.astro'), 'utf8');
  for (const sel of ['data-dcx', 'dcx-start', 'dcx-end', 'dcx-include', 'dcx-swap', 'dcx-base', 'dcx-years', 'dcx-months', 'dcx-weeks', 'dcx-days', 'dcx-biz', 'dcx-holidays', 'dcx-batch-on', 'dcx-batch-file', 'dcx-copy-range', 'dcx-dl-range', 'dcx-copy-add', 'dcx-dl-add', 'dcx-batch-copy', 'dcx-batch-dl', 'data-scenario']) {
    assert.ok(comp.includes(sel), `missing ${sel}`);
  }
  assert.equal(/fetch\(|XMLHttpRequest/.test(comp), false, 'component must stay local (no network)');
  assert.equal(/[\u4e00-\u9fff]/.test(comp), false, 'component must be English only');
  assert.ok(fs.existsSync(path.join(process.cwd(), 'src/lib/date-calculator.ts')));
  const tp = fs.readFileSync(path.join(process.cwd(), 'src/components/ToolPage.astro'), 'utf8');
  assert.match(tp, /'date-calculator': DateCalculatorTool/);
});
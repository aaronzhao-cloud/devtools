import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeAgeDetail,
  formatAgeYmd,
  starSignFor,
  ageMilestones,
  ageGap,
  ageBatch,
  formatAgeBatchTsv,
  formatAgeReport,
  ageDownloadName,
  AGE_SAMPLES,
} from '../src/lib/age-calculator.ts';
import { tools } from '../src/data/tools.ts';

test('age detail: calendar age, totals and next birthday for a fixed date', () => {
  const r = computeAgeDetail('1990-05-15', '2026-12-30');
  assert.ok(r.ok);
  if (!r.ok) return;
  const d = r.value;
  assert.equal(d.years, 36);
  assert.equal(d.months, 7);
  assert.equal(d.days, 15);
  assert.equal(d.chronological, '36;7;15');
  assert.equal(formatAgeYmd(d), '36 years, 7 months, 15 days');
  assert.equal(d.totalDays, 13378);
  assert.equal(d.totalWeeks, 1911);
  assert.equal(d.extraWeekDays, 1);
  assert.equal(d.totalMonths, 439);
  assert.equal(d.extraMonthDays, 15);
  assert.equal(d.totalHours, 13378 * 24);
  assert.equal(d.totalMinutes, 13378 * 1440);
  assert.equal(d.totalSeconds, 13378 * 86400);
  assert.equal(d.bornWeekday, 'Tuesday');
  assert.equal(d.bornText, 'May 15, 1990');
  assert.equal(d.onWeekday, 'Wednesday');
  assert.equal(d.starSign, 'Taurus');
  assert.deepEqual(d.nextBirthday, {
    date: '2027-05-15',
    weekday: 'Saturday',
    daysUntil: 136,
    weeksUntil: 19,
    extraDays: 3,
    turning: 37,
    isToday: false,
    clampedFromFeb29: false,
  });
});

test('calendar months clamp to the end of shorter months', () => {
  const feb = computeAgeDetail('2026-01-31', '2026-02-28');
  assert.ok(feb.ok);
  if (feb.ok) {
    assert.deepEqual([feb.value.years, feb.value.months, feb.value.days], [0, 1, 0]);
  }
  const leap = computeAgeDetail('2024-01-31', '2024-02-29');
  assert.ok(leap.ok);
  if (leap.ok) assert.deepEqual([leap.value.years, leap.value.months, leap.value.days], [0, 1, 0]);
  const mar = computeAgeDetail('2026-01-31', '2026-03-01');
  assert.ok(mar.ok);
  if (mar.ok) assert.deepEqual([mar.value.years, mar.value.months, mar.value.days], [0, 1, 1]);
  const same = computeAgeDetail('2026-12-30', '2026-12-30');
  assert.ok(same.ok);
  if (same.ok) {
    assert.equal(formatAgeYmd(same.value), '0 years, 0 months, 0 days');
    assert.equal(same.value.totalDays, 0);
    assert.equal(same.value.nextBirthday.isToday, true);
    assert.equal(same.value.nextBirthday.turning, 0);
  }
});

test('29 February birthdays are clamped to 28 February in non-leap years', () => {
  const r = computeAgeDetail('2004-02-29', '2026-12-30');
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(formatAgeYmd(r.value), '22 years, 10 months, 1 day');
  assert.equal(r.value.totalDays, 8340);
  assert.equal(r.value.bornWeekday, 'Sunday');
  assert.equal(r.value.starSign, 'Pisces');
  assert.equal(r.value.nextBirthday.date, '2027-02-28');
  assert.equal(r.value.nextBirthday.weekday, 'Sunday');
  assert.equal(r.value.nextBirthday.turning, 23);
  assert.equal(r.value.nextBirthday.clampedFromFeb29, true);

  // In a leap year the countdown lands on 29 February instead.
  const leap = computeAgeDetail('2004-02-29', '2024-01-15');
  assert.ok(leap.ok);
  if (leap.ok) {
    assert.equal(leap.value.nextBirthday.date, '2024-02-29');
    assert.equal(leap.value.nextBirthday.turning, 20);
    assert.equal(leap.value.nextBirthday.clampedFromFeb29, false);
  }
});

test('birthday today reports zero days and the age being turned', () => {
  const r = computeAgeDetail('1990-05-15', '2026-05-15');
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(formatAgeYmd(r.value), '36 years, 0 months, 0 days');
  assert.equal(r.value.nextBirthday.isToday, true);
  assert.equal(r.value.nextBirthday.daysUntil, 0);
  assert.equal(r.value.nextBirthday.turning, 36);
  assert.equal(r.value.nextBirthday.date, '2026-05-15');
  assert.equal(r.value.ageOnBirthdayToday, true);
});

test('fixed 30-day months use a 360-day year', () => {
  const r = computeAgeDetail('1990-05-15', '2026-12-30', { monthMode: 'fixed30' });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(formatAgeYmd(r.value), '37 years, 1 month, 28 days');
  assert.equal(r.value.chronological, '37;1;28');
  assert.equal(r.value.totalDays, 13378);
  assert.equal(r.value.totalMonths, 445);
  assert.equal(r.value.extraMonthDays, 28);
  assert.equal(r.value.monthMode, 'fixed30');
  assert.equal(r.value.nextBirthday.date, '2027-05-15');
});

test('invalid dates, reversed dates and the today option are handled', () => {
  assert.equal(computeAgeDetail('', '2026-12-30').ok, false);
  assert.equal(computeAgeDetail('1990-02-30', '2026-12-30').ok, false);
  assert.equal(computeAgeDetail('1990-05-15', '2026-13-01').ok, false);
  const rev = computeAgeDetail('2030-01-01', '2026-12-30');
  assert.equal(rev.ok, false);
  if (!rev.ok) assert.match(rev.message, /after the "as of" date/);
  // Blank "as of" falls back to opts.today (or the device date when omitted).
  const t = computeAgeDetail('1990-05-15', '', { today: '2026-12-30' });
  assert.ok(t.ok);
  if (t.ok) assert.equal(t.value.on, '2026-12-30');
  const blank = computeAgeDetail('1990-05-15');
  assert.ok(blank.ok);
});

test('star sign boundaries follow the tropical zodiac dates', () => {
  assert.equal(starSignFor(1, 19), 'Capricorn');
  assert.equal(starSignFor(1, 20), 'Aquarius');
  assert.equal(starSignFor(2, 18), 'Aquarius');
  assert.equal(starSignFor(2, 19), 'Pisces');
  assert.equal(starSignFor(3, 20), 'Pisces');
  assert.equal(starSignFor(3, 21), 'Aries');
  assert.equal(starSignFor(4, 19), 'Aries');
  assert.equal(starSignFor(4, 20), 'Taurus');
  assert.equal(starSignFor(7, 22), 'Cancer');
  assert.equal(starSignFor(7, 23), 'Leo');
  assert.equal(starSignFor(12, 21), 'Sagittarius');
  assert.equal(starSignFor(12, 22), 'Capricorn');
  assert.equal(starSignFor(12, 31), 'Capricorn');
});

test('milestone birthdays: dates, weekdays, passed flags and leap-day clamp', () => {
  const r = ageMilestones('1990-05-15', '2026-12-30');
  assert.ok(r.ok);
  if (!r.ok) return;
  const byAge = new Map(r.value.map((m) => [m.age, m]));
  assert.equal(r.value.length, 17);
  assert.equal(byAge.get(18)?.date, '2008-05-15');
  assert.equal(byAge.get(18)?.weekday, 'Thursday');
  assert.equal(byAge.get(18)?.passed, true);
  assert.equal(byAge.get(30)?.date, '2020-05-15');
  assert.equal(byAge.get(40)?.date, '2030-05-15');
  assert.equal(byAge.get(40)?.passed, false);
  assert.equal(byAge.get(40)?.daysUntil, 1232);
  assert.equal(byAge.get(100)?.date, '2090-05-15');

  const leap = ageMilestones('2004-02-29', '2026-12-30');
  assert.ok(leap.ok);
  if (leap.ok) {
    const m23 = leap.value.find((m) => m.age === 21);
    assert.equal(m23?.date, '2025-02-28');
    assert.equal(m23?.passed, true);
    const m25 = leap.value.find((m) => m.age === 25);
    assert.equal(m25?.date, '2029-02-28');
  }
  assert.equal(ageMilestones('bad', '2026-12-30').ok, false);
  assert.equal(ageMilestones('2030-01-01', '2026-12-30').ok, false);
});

test('age gap is order independent and handles identical dates', () => {
  const a = ageGap('1990-05-15', '1995-08-20');
  const b = ageGap('1995-08-20', '1990-05-15');
  assert.ok(a.ok && b.ok);
  if (!a.ok || !b.ok) return;
  assert.deepEqual(a.value, b.value);
  assert.equal(formatAgeYmd(a.value), '5 years, 3 months, 5 days');
  assert.equal(a.value.totalDays, 1923);
  assert.equal(a.value.totalMonths, 63);
  assert.equal(a.value.earlier, '1990-05-15');
  assert.equal(a.value.later, '1995-08-20');
  assert.equal(a.value.earlierWeekday, 'Tuesday');
  assert.equal(a.value.laterWeekday, 'Sunday');
  assert.equal(a.value.chronological, '5;3;5');

  const same = ageGap('2026-12-30', '2026-12-30');
  assert.ok(same.ok);
  if (same.ok) assert.equal(same.value.totalDays, 0);
  assert.equal(ageGap('1990-05-15', 'nope').ok, false);
  assert.equal(ageGap('', '2026-12-30').ok, false);
});

test('batch conversion flags bad lines by line number and exports TSV', () => {
  const r = ageBatch('1990-05-15\n\n2004-02-29\nbad-date\n2010-06-15', '2026-12-30');
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.rows.length, 4);
  assert.equal(r.passed, 3);
  assert.equal(r.failed, 1);
  assert.deepEqual(r.rows.map((x) => x.line), [1, 3, 4, 5]);
  assert.equal(r.rows[0].ymd, '36 years, 7 months, 15 days');
  assert.equal(r.rows[0].totalDays, 13378);
  assert.equal(r.rows[0].nextBirthday, '2027-05-15');
  assert.equal(r.rows[0].turning, 37);
  assert.equal(r.rows[1].ok, true);
  assert.equal(r.rows[1].ymd, '22 years, 10 months, 1 day');
  assert.equal(r.rows[2].ok, false);
  assert.match(r.rows[2].error || '', /YYYY-MM-DD/);
  assert.equal(r.rows[3].ymd, '16 years, 6 months, 15 days');

  const tsv = formatAgeBatchTsv(r.rows).split('\n');
  assert.equal(tsv.length, 5);
  assert.equal(tsv[0], 'Line\tDate of birth\tAge\tTotal days\tNext birthday\tTurning\tStatus');
  assert.equal(tsv[1], '1\t1990-05-15\t36 years, 7 months, 15 days\t13378\t2027-05-15\t37\tOK');
  assert.match(tsv[3], /^4\tbad-date\t\t\t\t\tError: /);

  assert.equal(ageBatch('   \n  ', '2026-12-30').ok, false);
});

test('report and download name are complete and pluralised', () => {
  const r = computeAgeDetail('1990-05-15', '2026-12-30');
  assert.ok(r.ok);
  if (!r.ok) return;
  const rep = formatAgeReport(r.value);
  assert.match(rep, /Date of birth: 1990-05-15 \(Tuesday\)/);
  assert.match(rep, /Age as of: 2026-12-30 \(Wednesday\)/);
  assert.match(rep, /Age: 36 years, 7 months, 15 days/);
  assert.match(rep, /Total months: 439 months, 15 days/);
  assert.match(rep, /Total weeks: 1911 weeks, 1 day/);
  assert.match(rep, /Total days: 13378/);
  assert.match(rep, /Next birthday: 2027-05-15 \(Saturday\)/);
  assert.match(rep, /In 136 days \(19 weeks, 3 days\) — turning 37/);
  assert.equal(rep.includes('1 days'), false);
  assert.equal(rep.includes('1911 weeks, 1 day'), true);
  assert.equal(ageDownloadName('1990-05-15'), 'age-1990-05-15.txt');
  assert.equal(ageDownloadName('bad'), 'age-report.txt');

  const leap = computeAgeDetail('2004-02-29', '2026-12-30');
  assert.ok(leap.ok);
  if (leap.ok) assert.match(formatAgeReport(leap.value), /28 February in non-leap years/);
});

test('age samples are real dates that compute without errors', () => {
  assert.ok(AGE_SAMPLES.length >= 4);
  for (const s of AGE_SAMPLES) {
    const r = computeAgeDetail(s.birth, '2026-12-30');
    assert.equal(r.ok, true, s.birth);
  }
});

test('age calculator data: SEO copy, FAQ, troubleshooting and examples match real output', () => {
  const tool = tools.find((t) => t.slug === 'age-calculator');
  assert.ok(tool);
  if (!tool) return;
  assert.ok(tool.title.length >= 55 && tool.title.length <= 60, `title length ${tool.title.length}`);
  assert.ok(tool.description.length >= 140 && tool.description.length <= 160, `desc length ${tool.description.length}`);
  assert.ok(tool.faq.length >= 5);
  assert.ok(tool.troubleshoot && tool.troubleshoot.length >= 3);
  assert.ok(tool.examples && tool.examples.length >= 2);
  assert.equal(tool.updated, '2026-12-30');
  assert.ok(tool.faq.some((f) => /upload|server|browser/i.test(f.a)));
  assert.ok(tool.faq.some((f) => /commercial/i.test(f.a)));

  const ex = tool.examples!;
  const d1 = computeAgeDetail('1990-05-15', '2026-12-30');
  const d2 = computeAgeDetail('2004-02-29', '2026-12-30');
  const d3 = computeAgeDetail('1990-05-15', '2026-12-30', { monthMode: 'fixed30' });
  const g = ageGap('1990-05-15', '1995-08-20');
  assert.ok(d1.ok && d2.ok && d3.ok && g.ok);
  if (!d1.ok || !d2.ok || !d3.ok || !g.ok) return;
  assert.equal(ex[0].output, formatAgeYmd(d1.value));
  assert.equal(ex[1].output, formatAgeYmd(d2.value));
  assert.equal(ex[2].output, formatAgeYmd(d3.value));
  assert.equal(ex[3].output, formatAgeYmd(g.value));
  assert.equal(ex[0].output, '36 years, 7 months, 15 days');
  assert.equal(ex[1].output, '22 years, 10 months, 1 day');
  assert.equal(ex[2].output, '37 years, 1 month, 28 days');
  assert.equal(ex[3].output, '5 years, 3 months, 5 days');

  const text = JSON.stringify(tool);
  assert.equal(/[\u3000-\u9fff\uff00-\uffef]/.test(text), false);
});

test('age calculator component: rewritten UI contract is present and English only', () => {
  const file = path.resolve('src/components/tools/AgeCalculatorTool.astro');
  const src = fs.readFileSync(file, 'utf8');
  for (const marker of [
    'data-agx',
    'agx-birth',
    'agx-on',
    'agx-mode',
    'agx-today',
    'agx-chip',
    'agx-copy-res',
    'agx-dl',
    'agx-result-line',
    'agx-hero',
    'agx-h-years',
    'agx-kpis',
    'agx-r-months',
    'agx-ms-body',
    'agx-gap-a',
    'agx-gap-b',
    'agx-gap-swap',
    'agx-gap-copy',
    'agx-batch-chk',
    'agx-batch-in',
    'agx-drop',
    'agx-tbody',
    'agx-copy-batch',
    'agx-dl-batch',
    "from '../../lib/age-calculator'",
  ]) {
    assert.ok(src.includes(marker), `missing marker ${marker}`);
  }
  assert.equal(/[\u4e00-\u9fff]/.test(src), false);
  assert.match(src, /@media \(max-width: 560px\)/);
  const page = fs.readFileSync(path.resolve('src/components/ToolPage.astro'), 'utf8');
  assert.match(page, /'age-calculator': AgeCalculatorTool/);
});
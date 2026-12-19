import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseISODate,
  daysBetween,
  addToDate,
  dateInfo,
  getOffsetMinutes,
  zonedTimeToUtc,
  formatInZone,
  convertZone,
  isValidTimeZone,
} from '../src/lib/time-tools.ts';

test('parseISODate validates real dates', () => {
  assert.equal(parseISODate('2026-12-20').ok, true);
  assert.equal(parseISODate('2024-02-29').ok, true);
  assert.equal(parseISODate('2025-02-29').ok, false);
  assert.equal(parseISODate('2026-13-01').ok, false);
  assert.equal(parseISODate('20-12-2026').ok, false);
  assert.equal(parseISODate('').ok, false);
});

test('daysBetween computes signed and absolute differences', () => {
  const r = daysBetween('2026-01-01', '2026-01-31');
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.value.days, 30);
    assert.equal(r.value.absDays, 30);
    assert.equal(r.value.weeks, 4);
    assert.equal(r.value.extraDays, 2);
  }
  const neg = daysBetween('2026-01-31', '2026-01-01');
  assert.ok(neg.ok);
  if (neg.ok) assert.equal(neg.value.days, -30);
  assert.deepEqual(daysBetween('2026-01-01', '2026-01-01'), {
    ok: true,
    value: { days: 0, absDays: 0, weeks: 0, extraDays: 0, weekdays: 0, weekends: 0 },
  });
});

test('daysBetween counts weekdays and weekends across DST-free calendar dates', () => {
  // Mon 2026-12-21 .. Sun 2026-12-27 = 6 days: 5 weekdays, 1 weekend
  const r = daysBetween('2026-12-21', '2026-12-27');
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.value.days, 6);
    assert.equal(r.value.weekdays, 5);
    assert.equal(r.value.weekends, 1);
  }
  // 7 full days: 5 weekdays, 2 weekend days
  const wk = daysBetween('2026-12-21', '2026-12-28');
  assert.ok(wk.ok);
  if (wk.ok) {
    assert.equal(wk.value.weekdays, 5);
    assert.equal(wk.value.weekends, 2);
  }
});

test('addToDate handles days, weeks, months (clamping) and years', () => {
  assert.deepEqual(addToDate('2026-12-20', 10, 'days'), { ok: true, value: { date: '2026-12-30', weekday: 'Wednesday' } });
  assert.deepEqual(addToDate('2026-12-30', 5, 'days'), { ok: true, value: { date: '2027-01-04', weekday: 'Monday' } });
  assert.deepEqual(addToDate('2026-12-20', -20, 'days'), { ok: true, value: { date: '2026-11-30', weekday: 'Monday' } });
  assert.deepEqual(addToDate('2026-12-20', 2, 'weeks'), { ok: true, value: { date: '2027-01-03', weekday: 'Sunday' } });
  assert.deepEqual(addToDate('2026-01-31', 1, 'months'), { ok: true, value: { date: '2026-02-28', weekday: 'Saturday' } });
  assert.deepEqual(addToDate('2024-01-31', 1, 'months'), { ok: true, value: { date: '2024-02-29', weekday: 'Thursday' } });
  assert.deepEqual(addToDate('2026-12-20', 1, 'years'), { ok: true, value: { date: '2027-12-20', weekday: 'Monday' } });
  assert.equal(addToDate('2026-12-20', 999999, 'years').ok, false);
});

test('dateInfo returns weekday, day of year, ISO week and leap info', () => {
  const r = dateInfo('2026-12-20');
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.value.weekday, 'Sunday');
    assert.equal(r.value.dayOfYear, 354);
    assert.equal(r.value.daysInMonth, 31);
    assert.equal(r.value.daysInYear, 365);
    assert.equal(r.value.isLeapYear, false);
    assert.equal(r.value.isoWeek, 51);
  }
  const leap = dateInfo('2024-02-29');
  assert.ok(leap.ok);
  if (leap.ok) {
    assert.equal(leap.value.isLeapYear, true);
    assert.equal(leap.value.daysInMonth, 29);
    assert.equal(leap.value.isoWeek, 9);
  }
  // 2027-01-01 is a Friday, belongs to ISO week 53 of 2026
  const edge = dateInfo('2027-01-01');
  assert.ok(edge.ok);
  if (edge.ok) {
    assert.equal(edge.value.isoWeek, 53);
    assert.equal(edge.value.isoWeekYear, 2026);
  }
});

test('timezone offsets resolve correctly for fixed and DST zones', () => {
  assert.equal(getOffsetMinutes(new Date('2026-01-15T00:00:00Z'), 'UTC'), 0);
  assert.equal(getOffsetMinutes(new Date('2026-01-15T00:00:00Z'), 'Asia/Tokyo'), 540);
  assert.equal(getOffsetMinutes(new Date('2026-01-15T00:00:00Z'), 'Asia/Kolkata'), 330);
  assert.equal(getOffsetMinutes(new Date('2026-01-15T00:00:00Z'), 'America/New_York'), -300);
  assert.equal(getOffsetMinutes(new Date('2026-07-15T00:00:00Z'), 'America/New_York'), -240);
  assert.equal(getOffsetMinutes(new Date('2026-01-15T00:00:00Z'), 'Europe/London'), 0);
  assert.equal(getOffsetMinutes(new Date('2026-07-15T00:00:00Z'), 'Europe/London'), 60);
});

test('zonedTimeToUtc converts wall-clock time to the right instant', () => {
  const r = zonedTimeToUtc('2026-12-21', '09:00', 'Asia/Tokyo');
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.value.toISOString(), '2026-12-21T00:00:00.000Z');
  const ny = zonedTimeToUtc('2026-07-04', '12:30', 'America/New_York');
  assert.ok(ny.ok);
  if (ny.ok) assert.equal(ny.value.toISOString(), '2026-07-04T16:30:00.000Z');
  assert.equal(zonedTimeToUtc('2026-12-21', '25:00', 'UTC').ok, false);
  assert.equal(zonedTimeToUtc('2026-12-21', '9', 'UTC').ok, false);
  assert.equal(zonedTimeToUtc('2026-12-21', '09:00', 'Mars/Olympus').ok, false);
});

test('formatInZone and convertZone agree across zones', () => {
  const c = convertZone('2026-12-21', '09:00', 'Asia/Tokyo', 'America/New_York');
  assert.ok(c.ok);
  if (c.ok) {
    assert.equal(c.value.instantIso, '2026-12-21T00:00:00.000Z');
    assert.equal(c.value.from.time, '09:00');
    assert.equal(c.value.from.offsetLabel, 'UTC+09:00');
    assert.equal(c.value.to.weekday, 'Sun');
    assert.equal(c.value.to.date, 'Dec 20, 2026');
    assert.equal(c.value.to.time, '19:00');
    assert.equal(c.value.to.offsetLabel, 'UTC-05:00');
  }
  const f = formatInZone(new Date('2026-01-15T00:00:00Z'), 'Asia/Dubai');
  assert.equal(f.time, '04:00');
  assert.equal(f.offsetLabel, 'UTC+04:00');
  assert.equal(isValidTimeZone('Europe/Paris'), true);
  assert.equal(isValidTimeZone('Not/AZone'), false);
});
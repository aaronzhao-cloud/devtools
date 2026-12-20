import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAge } from '../src/lib/time-tools.ts';
import { compressionStats } from '../src/lib/image-tools.ts';

test('age: exact years, months, days', () => {
  const r = computeAge('1990-05-15', '2026-12-20');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value.years, 36);
  assert.equal(r.value.months, 7);
  assert.equal(r.value.days, 5);
  assert.equal(r.value.totalDays, 13368);
  assert.equal(r.value.bornWeekday, 'Tuesday');
  assert.equal(r.value.nextBirthday.date, '2027-05-15');
  assert.equal(r.value.nextBirthday.daysUntil, 146);
  assert.equal(r.value.nextBirthday.turning, 37);
});

test('age: borrows days from the previous month and months from the year', () => {
  const r = computeAge('2000-01-31', '2026-03-01');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value.years, 26);
  assert.equal(r.value.months, 1);
  assert.equal(r.value.days, 1);
  const s = computeAge('2000-12-31', '2026-12-30');
  if (s.ok) {
    assert.equal(s.value.years, 25);
    assert.equal(s.value.months, 11);
    assert.equal(s.value.days, 30);
    assert.equal(s.value.nextBirthday.daysUntil, 1);
  }
});

test('age: birthday today reports 0 days until next birthday', () => {
  const r = computeAge('1990-12-20', '2026-12-20');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value.years, 36);
  assert.equal(r.value.months, 0);
  assert.equal(r.value.days, 0);
  assert.equal(r.value.nextBirthday.date, '2026-12-20');
  assert.equal(r.value.nextBirthday.daysUntil, 0);
});

test('age: Feb 29 birthday is clamped to Feb 28 in non-leap years', () => {
  const r = computeAge('2000-02-29', '2026-12-20');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value.nextBirthday.date, '2027-02-28');
  assert.equal(r.value.nextBirthday.turning, 27);
  const leap = computeAge('2000-02-29', '2028-01-01');
  if (leap.ok) assert.equal(leap.value.nextBirthday.date, '2028-02-29');
  const onFeb28 = computeAge('2000-02-29', '2026-02-28');
  if (onFeb28.ok) assert.equal(onFeb28.value.nextBirthday.daysUntil, 0);
});

test('age: rejects invalid dates and birth after as-of date', () => {
  assert.equal(computeAge('not-a-date', '2026-01-01').ok, false);
  assert.equal(computeAge('2026-02-30', '2026-12-01').ok, false);
  const future = computeAge('2027-01-01', '2026-12-20');
  assert.equal(future.ok, false);
  if (!future.ok) assert.match(future.message, /after/);
  assert.equal(computeAge('1990-01-01').ok, true); // defaults to today
});

test('compression stats: computes saved bytes and percent', () => {
  assert.deepEqual(compressionStats(1000, 250), { savedBytes: 750, percent: 75 });
  assert.deepEqual(compressionStats(1000, 1200), { savedBytes: -200, percent: -20 });
  assert.deepEqual(compressionStats(0, 10), { savedBytes: 0, percent: 0 });
  assert.deepEqual(compressionStats(3, 2), { savedBytes: 1, percent: 33 });
});

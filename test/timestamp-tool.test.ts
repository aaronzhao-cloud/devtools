import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseTimestamp,
  describeInstant,
  timestampRows,
  relativeTime,
  offsetMinutes,
  offsetLabel,
  zonedToUtc,
  isValidTimeZone,
} from '../src/lib/timestamp-tool.ts';

test('parseTimestamp: auto-detects seconds / ms / µs / ns by digit count', () => {
  assert.deepEqual(parseTimestamp('1767225600'), {
    ok: true, ms: 1767225600000, kind: 'timestamp', unit: 's', digits: 10, hadZone: false,
  });
  const ms = parseTimestamp('1767225600123');
  assert.equal(ms.ok && ms.ms, 1767225600123);
  assert.equal(ms.ok && ms.unit, 'ms');
  const us = parseTimestamp('1767225600123456');
  assert.equal(us.ok && us.ms, 1767225600123);
  assert.equal(us.ok && us.unit, 'us');
  const ns = parseTimestamp('1767225600123456789');
  assert.equal(ns.ok && ns.ms, 1767225600123);
  assert.equal(ns.ok && ns.unit, 'ns');
  const zero = parseTimestamp('0');
  assert.equal(zero.ok && zero.ms, 0);
});

test('parseTimestamp: negative timestamps and decimals', () => {
  const neg = parseTimestamp('-1');
  assert.equal(neg.ok && neg.ms, -1000);
  const frac = parseTimestamp('1767225600.5');
  assert.equal(frac.ok && frac.ms, 1767225600500);
  const negMs = parseTimestamp('-1000', 'ms');
  assert.equal(negMs.ok && negMs.ms, -1000);
});

test('parseTimestamp: explicit unit overrides detection', () => {
  const forced = parseTimestamp('1767225600', 'ms');
  assert.equal(forced.ok && forced.ms, 1767225600);
  const sec = parseTimestamp('1767225600000', 's');
  assert.equal(sec.ok, false);
});

test('parseTimestamp: out-of-range numbers are rejected with a clear message', () => {
  const r = parseTimestamp('99999999999999999999999');
  assert.equal(r.ok, false);
  assert.match(!r.ok ? r.message : '', /outside the supported range/);
});

test('parseTimestamp: ISO 8601 with Z, with offset, and in a chosen zone', () => {
  const z = parseTimestamp('2026-12-26T12:00:00Z');
  assert.equal(z.ok && z.ms, Date.UTC(2026, 11, 26, 12));
  assert.equal(z.ok && z.hadZone, true);

  const off = parseTimestamp('2026-12-26T20:30:00+08:00');
  assert.equal(off.ok && off.ms, Date.UTC(2026, 11, 26, 12, 30));

  const off2 = parseTimestamp('2026-12-26 08:00 -0500');
  assert.equal(off2.ok && off2.ms, Date.UTC(2026, 11, 26, 13));

  const sh = parseTimestamp('2026-12-26', 'auto', 'Asia/Shanghai');
  assert.equal(sh.ok && sh.ms, Date.UTC(2026, 11, 25, 16));
  assert.equal(sh.ok && sh.kind, 'date');

  const local = parseTimestamp('2026-12-26 20:00', 'auto', 'Asia/Shanghai');
  assert.equal(local.ok && local.ms, Date.UTC(2026, 11, 26, 12));

  const frac = parseTimestamp('2026-12-26T12:00:00.25Z');
  assert.equal(frac.ok && frac.ms, Date.UTC(2026, 11, 26, 12) + 250);

  const slash = parseTimestamp('2026/12/26 12:00', 'auto', 'UTC');
  assert.equal(slash.ok && slash.ms, Date.UTC(2026, 11, 26, 12));
});

test('parseTimestamp: RFC 2822 / HTTP dates', () => {
  const g = parseTimestamp('Sat, 26 Dec 2026 12:00:00 GMT');
  assert.equal(g.ok && g.ms, Date.UTC(2026, 11, 26, 12));
  const pst = parseTimestamp('Fri, 25 Dec 2026 16:00:00 PST');
  assert.equal(pst.ok && pst.ms, Date.UTC(2026, 11, 26, 0));
  const off = parseTimestamp('26 Dec 2026 12:00 +0200');
  assert.equal(off.ok && off.ms, Date.UTC(2026, 11, 26, 10));
  const bad = parseTimestamp('26 Foo 2026 12:00 GMT');
  assert.equal(bad.ok, false);
  assert.match(!bad.ok ? bad.message : '', /Unknown month/);
});

test('parseTimestamp: invalid input gets a precise message', () => {
  const empty = parseTimestamp('   ');
  assert.equal(empty.ok, false);
  assert.match(!empty.ok ? empty.message : '', /Paste a timestamp/);

  const feb30 = parseTimestamp('2026-02-30');
  assert.equal(feb30.ok, false);
  assert.match(!feb30.ok ? feb30.message : '', /does not exist.*28 days/);

  const leap = parseTimestamp('2028-02-29T00:00:00Z');
  assert.equal(leap.ok, true);
  const nonLeap = parseTimestamp('2026-02-29');
  assert.equal(nonLeap.ok, false);

  const hour = parseTimestamp('2026-12-26T24:00:00Z');
  assert.equal(hour.ok, false);
  assert.match(!hour.ok ? hour.message : '', /Hour must be 00–23/);

  const month = parseTimestamp('2026-13-01');
  assert.equal(month.ok, false);
  assert.match(!month.ok ? month.message : '', /Month must be/);

  const word = parseTimestamp('next tuesday');
  assert.equal(word.ok, false);
  assert.match(!word.ok ? word.message : '', /Could not parse/);
});

test('describeInstant: epoch zero and a known timestamp', () => {
  const info = describeInstant(0, 'UTC', 0);
  assert.equal(info.isoUtc, '1970-01-01T00:00:00Z');
  assert.equal(info.secondsStr, '0');
  assert.equal(info.millisecondsStr, '0');
  assert.equal(info.microsecondsStr, '0');
  assert.equal(info.nanosecondsStr, '0');
  assert.equal(info.weekday, 'Thursday');
  assert.equal(info.dayOfYear, 1);
  assert.equal(info.isoWeek, 1);
  assert.equal(info.rfc2822, 'Thu, 01 Jan 1970 00:00:00 GMT');
  assert.equal(info.utcText, '1970-01-01 00:00:00 UTC');

  const i2 = describeInstant(1700000000123, 'UTC', 1700000000123);
  assert.equal(i2.isoUtc, '2023-11-14T22:13:20.123Z');
  assert.equal(i2.secondsStr, '1700000000');
  assert.equal(i2.millisecondsStr, '1700000000123');
  assert.equal(i2.microsecondsStr, '1700000000123000');
  assert.equal(i2.nanosecondsStr, '1700000000123000000');
  assert.equal(i2.weekday, 'Tuesday');
  assert.equal(i2.relative, 'just now');
});

test('describeInstant: time zone conversion and offset label', () => {
  const ms = Date.UTC(2026, 0, 1, 0, 0, 0);
  const sh = describeInstant(ms, 'Asia/Shanghai', ms);
  assert.equal(sh.isoZoned, '2026-01-01T08:00:00+08:00');
  assert.equal(sh.zonedText, '2026-01-01 08:00:00 UTC+08:00');
  assert.equal(sh.offsetLabel, 'UTC+08:00');
  assert.equal(sh.offset, 480);

  const ny = describeInstant(ms, 'America/New_York', ms);
  assert.equal(ny.isoZoned, '2025-12-31T19:00:00-05:00');
  assert.equal(ny.offset, -300);

  assert.equal(offsetMinutes(ms, 'Asia/Kolkata'), 330);
  assert.equal(offsetLabel(330), 'UTC+05:30');
  assert.equal(offsetLabel(-210), 'UTC-03:30');
  assert.equal(offsetLabel(0), 'UTC+00:00');
});

test('describeInstant: ISO week, day of year and leap years', () => {
  const i = describeInstant(Date.UTC(2026, 0, 1), 'UTC', 0);
  assert.equal(i.dayOfYear, 1);
  assert.equal(i.daysInYear, 365);
  assert.equal(i.isoWeek, 1);
  assert.equal(i.isoWeekYear, 2026);

  const end = describeInstant(Date.UTC(2026, 11, 26), 'UTC', 0);
  assert.equal(end.dayOfYear, 360);
  assert.equal(end.weekday, 'Saturday');
  assert.equal(end.isoWeek, 52);

  const leap = describeInstant(Date.UTC(2028, 11, 31), 'UTC', 0);
  assert.equal(leap.daysInYear, 366);
  assert.equal(leap.dayOfYear, 366);
});

test('relativeTime: past, future and rounding', () => {
  const now = Date.UTC(2026, 11, 26, 12, 0, 0);
  assert.equal(relativeTime(now, now), 'just now');
  assert.equal(relativeTime(now + 3000, now), 'just now');
  assert.equal(relativeTime(now - 30000, now), '30 seconds ago');
  assert.equal(relativeTime(now - 90 * 1000, now), '2 minutes ago');
  assert.equal(relativeTime(now + 3 * 3600 * 1000, now), 'in 3 hours');
  assert.equal(relativeTime(now - 2 * 86400 * 1000, now), '2 days ago');
  assert.equal(relativeTime(now + 60 * 86400 * 1000, now), 'in 2 months');
  assert.equal(relativeTime(now - 400 * 86400 * 1000, now), '1 year ago');
});

test('zonedToUtc runs backwards: describe -> parse round-trip', () => {
  const ms = zonedToUtc(2026, 12, 26, 20, 0, 0, 0, 'Asia/Shanghai');
  assert.equal(ms, Date.UTC(2026, 11, 26, 12));
  const info = describeInstant(ms, 'Asia/Shanghai', ms);
  const back = parseTimestamp(info.isoZoned);
  assert.equal(back.ok && back.ms, ms);
});

test('timestampRows: every copyable representation is present', () => {
  const rows = timestampRows(1767225600123, 'Asia/Shanghai', 1767225600000);
  const byKey = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  assert.equal(byKey.seconds, '1767225600');
  assert.equal(byKey.milliseconds, '1767225600123');
  assert.equal(byKey.microseconds, '1767225600123000');
  assert.equal(byKey.nanoseconds, '1767225600123000000');
  assert.equal(byKey['iso-utc'], '2026-01-01T00:00:00.123Z');
  assert.equal(byKey['iso-zoned'], '2026-01-01T08:00:00.123+08:00');
  assert.equal(byKey.utc, '2026-01-01 00:00:00 UTC');
  assert.equal(byKey.zoned, '2026-01-01 08:00:00 UTC+08:00');
  assert.equal(byKey.rfc, 'Thu, 01 Jan 2026 00:00:00 GMT');
  assert.match(byKey.calendar, /Thursday · day 1 of 365 · ISO week 1 \(2026\)/);
  assert.equal(byKey.relative, 'just now');
  assert.equal(rows.length, 11);
});

test('isValidTimeZone sanity', () => {
  assert.equal(isValidTimeZone('Asia/Shanghai'), true);
  assert.equal(isValidTimeZone('UTC'), true);
  assert.equal(isValidTimeZone('Mars/Olympus'), false);
});
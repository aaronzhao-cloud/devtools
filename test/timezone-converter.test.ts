import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  convertBoard,
  meetingPlanner,
  dstTransitionNear,
  wallTimeToInstant,
  offsetMinutesAt,
  isDstAt,
  partsAt,
  formatBoardReport,
  buildIcs,
  icsDownloadName,
  encodeShareParams,
  decodeShareParams,
  resolveZoneInput,
  searchZones,
  listAllZones,
  zoneCity,
  zoneRegion,
  inWorkRange,
  workStatus,
  formatOffsetDiff,
  formatDayShift,
  formatTimeLabel,
  isoDate,
  DEFAULT_ZONES,
  MAX_ZONES,
  TZ_SCENARIOS,
} from '../src/lib/timezone-converter.ts';
import { tools } from '../src/data/tools.ts';

test('board conversion: New York 09:00 in December with default zones', () => {
  const r = convertBoard('2026-12-30', '09:00', 'America/New_York', DEFAULT_ZONES);
  assert.ok(r.ok);
  if (!r.ok) return;
  const by = Object.fromEntries(r.rows.map((x) => [x.tz, x]));
  assert.equal(r.rows[0].tz, 'America/New_York');
  assert.equal(r.rows[0].isAnchor, true);
  assert.equal(by['America/New_York'].time24, '09:00');
  assert.equal(by['America/New_York'].offsetLabel, 'UTC-05:00');
  assert.equal(by['America/Los_Angeles'].time24, '06:00');
  assert.equal(by['America/Los_Angeles'].diffMinutes, -180);
  assert.equal(by['Europe/London'].time24, '14:00');
  assert.equal(by['Europe/Berlin'].time24, '15:00');
  assert.equal(by['Asia/Dubai'].time24, '18:00');
  assert.equal(by['Asia/Singapore'].time24, '22:00');
  assert.equal(by['Asia/Tokyo'].time24, '23:00');
  assert.equal(by['Australia/Sydney'].time24, '01:00');
  assert.equal(by['Australia/Sydney'].dayShift, 1);
  assert.equal(by['Australia/Sydney'].datePretty, 'Thu, Dec 31, 2026');
  assert.equal(by['Australia/Sydney'].offsetLabel, 'UTC+11:00');
  assert.equal(by['Australia/Sydney'].dst, true);
  assert.equal(by['Europe/Berlin'].dst, false);
  assert.equal(by['Europe/Berlin'].workStatus, 'work');
  assert.equal(by['America/Los_Angeles'].workStatus, 'night');
  assert.equal(by['Asia/Dubai'].workStatus, 'off');
  assert.equal(r.rows.filter((x) => x.isAnchor).length, 1);
  // anchor passed twice (as zone and anchor) must not duplicate a row
  const dup = convertBoard('2026-12-30', '09:00', 'America/New_York', ['America/New_York', 'Europe/London']);
  assert.ok(dup.ok);
  if (dup.ok) assert.equal(dup.rows.filter((x) => x.tz === 'America/New_York').length, 1);
});

test('daylight saving time changes the offset for the same wall time', () => {
  const winter = convertBoard('2026-12-30', '09:00', 'America/New_York', ['Europe/London', 'Australia/Sydney']);
  const summer = convertBoard('2026-07-15', '09:00', 'America/New_York', ['Europe/London', 'Australia/Sydney']);
  assert.ok(winter.ok && summer.ok);
  if (!winter.ok || !summer.ok) return;
  const w = Object.fromEntries(winter.rows.map((x) => [x.tz, x]));
  const s = Object.fromEntries(summer.rows.map((x) => [x.tz, x]));
  assert.equal(w['America/New_York'].offsetLabel, 'UTC-05:00');
  assert.equal(s['America/New_York'].offsetLabel, 'UTC-04:00');
  assert.equal(s['America/New_York'].dst, true);
  assert.equal(w['Europe/London'].time24, '14:00');
  assert.equal(s['Europe/London'].time24, '14:00'); // both moved one hour, so the gap stays 5h
  assert.equal(w['Europe/London'].offsetLabel, 'UTC+00:00');
  assert.equal(s['Europe/London'].offsetLabel, 'UTC+01:00');
  assert.equal(w['Australia/Sydney'].dst, true);
  assert.equal(s['Australia/Sydney'].dst, false);
  assert.equal(s['Australia/Sydney'].offsetLabel, 'UTC+10:00');
  assert.equal(isDstAt(Date.UTC(2026, 0, 15), 'America/New_York'), false);
  assert.equal(isDstAt(Date.UTC(2026, 6, 15), 'America/New_York'), true);
  assert.equal(isDstAt(Date.UTC(2026, 0, 15), 'Asia/Tokyo'), false);
});

test('half-hour and 45-minute zones keep their offsets', () => {
  const r = convertBoard('2026-12-30', '10:00', 'Asia/Kolkata', ['Asia/Kathmandu', 'Asia/Dubai', 'Europe/London', 'America/New_York', 'Asia/Singapore']);
  assert.ok(r.ok);
  if (!r.ok) return;
  const by = Object.fromEntries(r.rows.map((x) => [x.tz, x]));
  assert.equal(by['Asia/Kolkata'].offsetLabel, 'UTC+05:30');
  assert.equal(by['Asia/Kathmandu'].time24, '10:15');
  assert.equal(by['Asia/Kathmandu'].offsetLabel, 'UTC+05:45');
  assert.equal(by['Asia/Kathmandu'].diffMinutes, 15);
  assert.equal(by['Asia/Dubai'].time24, '08:30');
  assert.equal(by['Europe/London'].time24, '04:30');
  assert.equal(by['America/New_York'].time24, '23:30');
  assert.equal(by['America/New_York'].dayShift, -1);
  assert.equal(by['America/New_York'].datePretty, 'Tue, Dec 29, 2026');
  assert.equal(by['Asia/Singapore'].time24, '12:30');
  assert.equal(offsetMinutesAt(Date.UTC(2026, 0, 15), 'America/St_Johns'), -210);
  assert.equal(offsetMinutesAt(Date.UTC(2026, 0, 15), 'Pacific/Chatham'), 825);
  assert.equal(formatOffsetDiff(15, 'Mumbai / Delhi', 'Kathmandu'), 'Kathmandu is 15m ahead of Mumbai / Delhi');
  assert.equal(formatOffsetDiff(0), 'same time');
  assert.equal(formatDayShift(1), '+1 day');
  assert.equal(formatDayShift(-1), '-1 day');
});

test('wall clock resolution: normal, spring-forward gap and fall-back repeat', () => {
  const normal = wallTimeToInstant('2026-12-30', '09:00', 'Asia/Tokyo');
  assert.ok(normal.ok);
  if (normal.ok) {
    assert.equal(new Date(normal.ms).toISOString(), '2026-12-30T00:00:00.000Z');
    assert.equal(normal.adjusted, false);
    assert.equal(normal.ambiguous, false);
  }
  // 2026-03-08 02:30 does not exist in New York
  const gap = wallTimeToInstant('2026-03-08', '02:30', 'America/New_York');
  assert.ok(gap.ok);
  if (gap.ok) {
    assert.equal(gap.adjusted, true);
    assert.equal(gap.ambiguous, false);
    assert.equal(new Date(gap.ms).toISOString(), '2026-03-08T07:30:00.000Z');
    const p = partsAt(gap.ms, 'America/New_York');
    assert.equal(p.hour, 3);
    assert.equal(p.minute, 30);
    assert.match(gap.adjustedNote || '', /02:30 does not exist in New York on 2026-03-08/);
    assert.match(gap.adjustedNote || '', /03:30/);
    assert.match(gap.adjustedNote || '', /EDT/);
  }
  // 2026-11-01 01:30 happens twice in New York: first occurrence is EDT (UTC-04:00)
  const amb = wallTimeToInstant('2026-11-01', '01:30', 'America/New_York');
  assert.ok(amb.ok);
  if (amb.ok) {
    assert.equal(amb.adjusted, false);
    assert.equal(amb.ambiguous, true);
    assert.equal(new Date(amb.ms).toISOString(), '2026-11-01T05:30:00.000Z');
    assert.match(amb.ambiguousNote || '', /happens twice in New York on 2026-11-01/);
    assert.match(amb.ambiguousNote || '', /UTC-04:00/);
  }
  // Lord Howe Island uses a 30-minute shift
  const lh = wallTimeToInstant('2026-10-04', '02:15', 'Australia/Lord_Howe');
  assert.ok(lh.ok);
  if (lh.ok) {
    assert.equal(lh.adjusted, true);
    assert.match(lh.adjustedNote || '', /30 minutes/);
    assert.match(lh.adjustedNote || '', /02:45/);
  }
  // invalid input comes back as readable errors
  assert.equal(wallTimeToInstant('2026-02-30', '09:00', 'UTC').ok, false);
  assert.equal(wallTimeToInstant('2026-12-30', '25:00', 'UTC').ok, false);
  assert.equal(wallTimeToInstant('2026-12-30', '09:00', 'Mars/Olympus').ok, false);
  const bad = convertBoard('2026-02-30', '09:00', 'UTC', ['Asia/Tokyo']);
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.match(bad.message, /does not exist/i);
  const badAnchor = convertBoard('2026-12-30', '09:00', 'Not/AZone', ['Asia/Tokyo']);
  assert.equal(badAnchor.ok, false);
  const badZone = convertBoard('2026-12-30', '09:00', 'UTC', ['Not/AZone']);
  assert.equal(badZone.ok, false);
});

test('DST transitions are detected with the right local date and times', () => {
  const spring = dstTransitionNear('2026-03-01', 'America/New_York', 30);
  assert.ok(spring);
  if (spring) {
    assert.equal(spring.localDate, '2026-03-08');
    assert.equal(spring.kind, 'spring-forward');
    assert.equal(spring.shiftMinutes, 60);
    assert.equal(spring.fromOffsetLabel, 'UTC-05:00');
    assert.equal(spring.toOffsetLabel, 'UTC-04:00');
    assert.equal(spring.fromTimeLabel, '02:00');
    assert.equal(spring.toTimeLabel, '03:00');
    assert.equal(spring.daysAway, 7);
    assert.match(spring.summary, /clocks go forward on Sun, Mar 8, 2026/);
  }
  const fall = dstTransitionNear('2026-10-20', 'America/New_York', 30);
  assert.ok(fall);
  if (fall) {
    assert.equal(fall.localDate, '2026-11-01');
    assert.equal(fall.kind, 'fall-back');
    assert.equal(fall.fromTimeLabel, '02:00');
    assert.equal(fall.toTimeLabel, '01:00');
    assert.equal(fall.daysAway, 12);
  }
  const syd = dstTransitionNear('2026-10-01', 'Australia/Sydney', 30);
  assert.ok(syd);
  if (syd) {
    assert.equal(syd.localDate, '2026-10-04');
    assert.equal(syd.kind, 'spring-forward');
    assert.equal(syd.fromOffsetLabel, 'UTC+10:00');
    assert.equal(syd.toOffsetLabel, 'UTC+11:00');
  }
  assert.equal(dstTransitionNear('2026-12-30', 'America/New_York', 30), null);
  assert.equal(dstTransitionNear('2026-12-30', 'Asia/Tokyo', 30), null);
  assert.equal(dstTransitionNear('bad-date', 'America/New_York', 30), null);
});

test('work hours windows: normal, wrap past midnight, 24-hour and status bands', () => {
  assert.equal(inWorkRange(10 * 60, 9 * 60, 18 * 60), true);
  assert.equal(inWorkRange(18 * 60, 9 * 60, 18 * 60), false);
  assert.equal(inWorkRange(23 * 60, 22 * 60, 6 * 60), true);
  assert.equal(inWorkRange(1 * 60, 22 * 60, 6 * 60), true);
  assert.equal(inWorkRange(12 * 60, 22 * 60, 6 * 60), false);
  assert.equal(inWorkRange(3 * 60, 9 * 60, 9 * 60), true); // same start/end = 24h
  assert.equal(workStatus(10 * 60, 540, 1080), 'work');
  assert.equal(workStatus(20 * 60, 540, 1080), 'off');
  assert.equal(workStatus(23 * 60, 540, 1080), 'night');
  assert.equal(workStatus(5 * 60, 540, 1080), 'night');
  assert.equal(formatTimeLabel(9, 0, true), '9:00 AM');
  assert.equal(formatTimeLabel(13, 5, true), '1:05 PM');
  assert.equal(formatTimeLabel(0, 0, true), '12:00 AM');
  assert.equal(formatTimeLabel(21, 0, false), '21:00');
});

test('meeting planner finds shared working-hours windows and reports the closest hour otherwise', () => {
  const ok = meetingPlanner('2026-12-30', 'America/New_York', ['Europe/London', 'Europe/Berlin'], '09:00', '18:00');
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.equal(ok.totalZones, 3);
    assert.equal(ok.rows.length, 3);
    assert.equal(ok.rows[0].cells.length, 24);
    assert.deepEqual(ok.windows.map((w) => w.label), ['09:00–12:00']);
    assert.deepEqual(ok.allWorkHours, [9, 10, 11]);
    assert.match(ok.message, /All 3 zones are inside 09:00–18:00 working hours at 09:00–12:00 \(New York time\)/);
    // at 12:00 New York, Berlin is at 18:00 which is outside the window
    assert.equal(ok.rows[2].cells[12].status, 'off');
    assert.equal(ok.rows[2].cells[11].status, 'work');
    assert.equal(ok.rows[2].cells[11].label, '17:00');
    // London is 5 hours ahead in December
    assert.equal(ok.rows[1].cells[9].label, '14:00');
  }
  const none = meetingPlanner('2026-12-30', 'America/New_York', ['Asia/Tokyo', 'Australia/Sydney'], '09:00', '18:00');
  assert.ok(none.ok);
  if (none.ok) {
    assert.equal(none.windows.length, 0);
    assert.match(none.message, /No single hour on Wed, Dec 30, 2026 is inside working hours for all 3 zones/);
    assert.equal(none.bestHour, 0);
    assert.equal(none.bestCount, 2);
  }
  // 12-hour labels in the summary and windows
  const h12 = meetingPlanner('2026-12-30', 'America/New_York', ['Europe/London'], '09:00', '18:00', true);
  assert.ok(h12.ok);
  if (h12.ok) {
    assert.deepEqual(h12.windows.map((w) => w.label), ['9:00 AM–1:00 PM']);
    assert.equal(h12.rows[0].cells[9].label, '9:00 AM');
    assert.match(h12.message, /9:00 AM–1:00 PM/);
  }
  // DST gap hour in the anchor zone is marked as a gap, not a duplicated 03:00
  const dstDay = meetingPlanner('2026-03-08', 'America/New_York', ['Europe/London'], '09:00', '18:00');
  assert.ok(dstDay.ok);
  if (dstDay.ok) {
    assert.equal(dstDay.rows[0].cells[2].status, 'gap');
    assert.equal(dstDay.rows[0].cells[2].label, '—');
    assert.equal(dstDay.rows[0].cells[3].label, '03:00');
    assert.match(dstDay.message, /skips one hour on this date/);
  }
  // wrap-around night-shift window
  const wrap = meetingPlanner('2026-12-30', 'UTC', ['UTC'], '22:00', '06:00');
  assert.ok(wrap.ok);
  if (wrap.ok) {
    assert.deepEqual(wrap.allWorkHours, [0, 1, 2, 3, 4, 5, 22, 23]);
    assert.deepEqual(wrap.windows.map((w) => w.label), ['00:00–06:00', '22:00–24:00']);
  }
  assert.equal(meetingPlanner('2026-12-30', 'UTC', ['UTC'], '25:00', '18:00').ok, false);
  assert.equal(meetingPlanner('bad', 'UTC', ['UTC']).ok, false);
});

test('plain text report and calendar file', () => {
  const r = convertBoard('2026-12-30', '09:00', 'America/New_York', ['Europe/London', 'Australia/Sydney']);
  assert.ok(r.ok);
  if (!r.ok) return;
  const report = formatBoardReport(r);
  assert.match(report, /^Time zone conversion — Wed, Dec 30, 2026/);
  assert.match(report, /Anchor: America\/New_York \(New York\) — 2026-12-30 09:00 \(UTC-05:00\)/);
  assert.match(report, /London \(Europe\/London\) \| 14:00 GMT Wed, Dec 30, 2026 \| UTC\+00:00 \| London is 5h ahead of New York \| inside working hours/);
  assert.match(report, /Sydney \(Australia\/Sydney\) \| 01:00 GMT\+11 \(\+1 day\) Thu, Dec 31, 2026 \| UTC\+11:00 \| Sydney is 16h ahead of New York \| night time/);

  const ics = buildIcs({
    date: '2026-12-30',
    time: '09:00',
    tz: 'America/New_York',
    durationMinutes: 45,
    title: 'Standup, week 1; notes',
    description: 'Line one\nLine two',
    nowMs: Date.UTC(2026, 11, 30, 0, 0, 0),
  });
  assert.ok(ics.ok);
  if (ics.ok) {
    assert.ok(ics.value.includes('\r\n'));
    assert.ok(!/[^\r]\n/.test(ics.value), 'every newline must be CRLF');
    assert.ok(ics.value.includes('DTSTART:20261230T140000Z'));
    assert.ok(ics.value.includes('DTEND:20261230T144500Z'));
    assert.ok(ics.value.includes('DTSTAMP:20261230T000000Z'));
    assert.ok(ics.value.includes('UID:20261230T140000Z-America_New_York@codetiny.org'));
    assert.ok(ics.value.includes('SUMMARY:Standup\\, week 1\\; notes'));
    assert.ok(ics.value.includes('DESCRIPTION:Line one\\nLine two'));
    assert.ok(ics.value.endsWith('END:VCALENDAR\r\n'));
  }
  assert.equal(icsDownloadName('2026-12-30'), 'meeting-2026-12-30.ics');
  assert.equal(buildIcs({ date: '2026-02-30', time: '09:00', tz: 'UTC' }).ok, false);
});

test('share link parameters round-trip and reject junk', () => {
  const s = {
    date: '2026-12-30',
    time: '09:00',
    from: 'America/New_York',
    zones: ['Europe/London', 'Asia/Tokyo'],
    ws: '09:00',
    we: '18:00',
    h12: false,
  };
  const qs = encodeShareParams(s);
  const back = decodeShareParams(qs, { ...s, zones: [] });
  assert.deepEqual(back, s);
  const qs12 = encodeShareParams({ ...s, h12: true });
  assert.ok(qs12.includes('h12=1'));
  assert.equal(decodeShareParams(qs12, s).h12, true);
  const fallback = { ...s, zones: ['UTC'] };
  const junk = decodeShareParams('?d=2026-02-30&t=99:99&from=Mars%2FOlympus&z=NotAZone,Asia%2FTokyo&ws=bad&we=20:00', fallback);
  assert.equal(junk.date, '2026-12-30');
  assert.equal(junk.time, '09:00');
  assert.equal(junk.from, 'America/New_York');
  assert.deepEqual(junk.zones, ['Asia/Tokyo']);
  assert.equal(junk.ws, '09:00');
  assert.equal(junk.we, '20:00');
  const many = decodeShareParams('?z=' + Array.from({ length: 30 }, () => 'Asia/Tokyo').join(','), fallback);
  assert.ok(many.zones.length <= MAX_ZONES);
});

test('zone lookup: resolve free text, search and metadata', () => {
  assert.equal(resolveZoneInput('Asia/Tokyo'), 'Asia/Tokyo');
  assert.equal(resolveZoneInput('tokyo'), 'Asia/Tokyo');
  assert.equal(resolveZoneInput('New York'), 'America/New_York');
  assert.equal(resolveZoneInput('UTC'), 'UTC');
  assert.equal(resolveZoneInput('utc'), 'UTC');
  assert.equal(resolveZoneInput('Atlantis'), null);
  assert.equal(resolveZoneInput(''), null);
  const top = searchZones('mumb');
  assert.ok(top.length > 0 && top[0].id === 'Asia/Kolkata');
  const ny = searchZones('new');
  assert.ok(ny.some((z) => z.id === 'America/New_York'));
  assert.ok(searchZones('asia/kathmandu')[0].id === 'Asia/Kathmandu');
  assert.ok(searchZones('').length > 0);
  assert.equal(zoneCity('Asia/Tokyo'), 'Tokyo');
  assert.equal(zoneRegion('Asia/Tokyo'), 'Japan');
  assert.equal(zoneCity('America/St_Johns'), "St. John's");
  assert.ok(listAllZones().includes('UTC'));
  assert.ok(listAllZones().includes('Asia/Tokyo'));
  assert.ok(DEFAULT_ZONES.length >= 6);
  assert.ok(TZ_SCENARIOS.length >= 4);
  for (const sc of TZ_SCENARIOS) {
    const r = convertBoard(sc.date, sc.time, sc.from, sc.zones);
    assert.ok(r.ok, `scenario ${sc.label} should convert`);
  }
  assert.equal(isoDate({ year: 2026, month: 1, day: 5 }), '2026-01-05');
});

test('tools.ts entry for timezone-converter: copy limits, FAQ, examples match real output', () => {
  const tool = tools.find((t) => t.slug === 'timezone-converter');
  assert.ok(tool);
  if (!tool) return;
  assert.ok(tool.title.length >= 55 && tool.title.length <= 60, `title length ${tool.title.length}`);
  assert.ok(tool.description.length >= 140 && tool.description.length <= 160, `desc length ${tool.description.length}`);
  assert.equal(tool.steps.length, 3);
  assert.ok(tool.faq.length >= 5);
  assert.ok(tool.faq.some((f) => /server|upload|network/i.test(f.q + ' ' + f.a)));
  assert.ok(tool.faq.some((f) => /commercial|business/i.test(f.q + ' ' + f.a)));
  assert.ok((tool.troubleshoot || []).length >= 3);
  assert.ok((tool.examples || []).length >= 2);
  assert.equal(tool.updated, '2026-12-30');
  assert.equal(tool.h1.split(/\s+/).filter(Boolean).length > 0, true);
  assert.ok(!/FAQ|How it works/i.test(tool.h1));

  const ex = tool.examples || [];
  // Example 1: New York 09:00 in December
  const b1 = convertBoard('2026-12-30', '09:00', 'America/New_York', DEFAULT_ZONES);
  assert.ok(b1.ok);
  if (b1.ok) {
    const by = Object.fromEntries(b1.rows.map((r) => [r.tz, r]));
    const out = ex[0].output;
    for (const [tz, label] of [
      ['Europe/London', 'London 14:00'],
      ['Europe/Berlin', 'Berlin 15:00'],
      ['Asia/Dubai', 'Dubai 18:00'],
      ['Asia/Singapore', 'Singapore 22:00'],
      ['Asia/Tokyo', 'Tokyo 23:00'],
      ['Australia/Sydney', 'Sydney 01:00 (+1 day)'],
    ] as Array<[string, string]>) {
      assert.ok(out.includes(label), `example 1 missing ${label}`);
      const r = by[tz];
      const built = `${r.city} ${r.time24}${r.dayShift ? ' (+1 day)' : ''}`;
      assert.equal(built, label);
    }
  }
  // Example 2: India half-hour offset
  const b2 = convertBoard('2026-12-30', '10:00', 'Asia/Kolkata', ['Asia/Kathmandu', 'Asia/Dubai', 'Europe/London', 'America/New_York', 'Asia/Singapore']);
  assert.ok(b2.ok);
  if (b2.ok) {
    const by = Object.fromEntries(b2.rows.map((r) => [r.tz, r]));
    assert.equal(`${by['Asia/Kathmandu'].city} ${by['Asia/Kathmandu'].time24}`, 'Kathmandu 10:15');
    assert.equal(`${by['Asia/Singapore'].city} ${by['Asia/Singapore'].time24}`, 'Singapore 12:30');
    assert.equal(`${by['Asia/Dubai'].city} ${by['Asia/Dubai'].time24}`, 'Dubai 08:30');
    assert.equal(`${by['Europe/London'].city} ${by['Europe/London'].time24}`, 'London 04:30');
    assert.equal(`${by['America/New_York'].city} ${by['America/New_York'].time24}`, 'New York 23:30');
    assert.equal(by['America/New_York'].dayShift, -1);
    for (const part of ['Kathmandu 10:15', 'Singapore 12:30', 'Dubai 08:30', 'London 04:30', 'New York 23:30 (-1 day)']) assert.ok(ex[1].output.includes(part), `example 2 missing ${part}`);
  }
  // Example 3: spring-forward gap
  const b3 = convertBoard('2026-03-08', '02:30', 'America/New_York', ['Europe/London', 'Europe/Berlin', 'Asia/Tokyo']);
  assert.ok(b3.ok);
  if (b3.ok) {
    const by = Object.fromEntries(b3.rows.map((r) => [r.tz, r]));
    assert.equal(by['America/New_York'].time24, '03:30');
    assert.equal(by['America/New_York'].offsetLabel, 'UTC-04:00');
    assert.equal(by['Europe/London'].time24, '07:30');
    assert.equal(by['Europe/Berlin'].time24, '08:30');
    assert.equal(by['Asia/Tokyo'].time24, '16:30');
    assert.ok(b3.notes[0].includes('02:30 does not exist in New York on 2026-03-08'));
    for (const part of ['New York 03:30 EDT (UTC-04:00)', 'London 07:30 GMT', 'Berlin 08:30 UTC+01:00', 'Tokyo 16:30 UTC+09:00']) assert.ok(ex[2].output.includes(part), `example 3 missing ${part}`);
  }
  // Example 4: shared working-hours window
  const p4 = meetingPlanner('2026-12-30', 'America/New_York', ['Europe/London', 'Europe/Berlin'], '09:00', '18:00');
  assert.ok(p4.ok);
  if (p4.ok) {
    assert.equal(p4.windows[0].label, '09:00–12:00');
    assert.ok(ex[3].output.includes(p4.windows[0].label));
    assert.equal(p4.rows[2].cells[12].label, '18:00');
  }
});

test('component static contract: controls, pure client, English only', () => {
  const comp = fs.readFileSync(path.resolve('src/components/tools/TimezoneConverterTool.astro'), 'utf8');
  for (const cls of ['tzx-rows', 'tzx-planner-msg', 'tzx-grid', 'tzx-ws', 'tzx-we', 'tzx-ics', 'tzx-copy', 'tzx-dl', 'tzx-link', 'tzx-add-input', 'tzx-row-input', 'tzx-dst-alert', 'tzx-notes', 'tzx-from', 'tzx-qadd']) {
    assert.ok(comp.includes(cls), `component missing ${cls}`);
  }
  assert.ok(/Add zone/.test(comp));
  assert.ok(/Meeting planner/.test(comp));
  assert.ok(!/fetch\(|XMLHttpRequest|localStorage|sessionStorage/.test(comp));
  assert.ok(!/[\u4e00-\u9fff]/.test(comp), 'no Chinese characters in the component');
  assert.ok(comp.includes('data-tzx'));
  const lib = fs.readFileSync(path.resolve('src/lib/timezone-converter.ts'), 'utf8');
  assert.ok(!/[\u4e00-\u9fff]/.test(lib), 'no Chinese characters in the lib');
  assert.ok(!/\bdocument\.(querySelector|getElement|create|body)|window\.(addEventListener|setInterval|location)/.test(lib), 'lib must stay DOM-free');
  const page = fs.readFileSync(path.resolve('src/components/ToolPage.astro'), 'utf8');
  assert.ok(page.includes("import TimezoneConverterTool from './tools/TimezoneConverterTool.astro'"));
  assert.ok(page.includes("'timezone-converter': TimezoneConverterTool"));
});

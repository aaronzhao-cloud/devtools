// Age calculator core: exact calendar age, totals, next birthday, milestones, age gap and batch mode.
// Pure functions only (no DOM), so every rule can be unit-tested in Node.

import { parseISODate, todayISO } from './time-tools.ts';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_MS = 86400000;

const pad2 = (n: number) => String(n).padStart(2, '0');
const isoOf = (ms: number) => {
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
};

export type MonthMode = 'calendar' | 'fixed30';

export type NextBirthday = {
  date: string;
  weekday: string;
  daysUntil: number;
  weeksUntil: number;
  extraDays: number;
  turning: number;
  isToday: boolean;
  clampedFromFeb29: boolean;
};

export type AgeDetail = {
  birth: string;
  on: string;
  onWeekday: string;
  years: number;
  months: number;
  days: number;
  chronological: string;
  totalDays: number;
  totalWeeks: number;
  extraWeekDays: number;
  totalMonths: number;
  extraMonthDays: number;
  totalHours: number;
  totalMinutes: number;
  totalSeconds: number;
  bornWeekday: string;
  bornText: string;
  onText: string;
  starSign: string;
  nextBirthday: NextBirthday;
  monthMode: MonthMode;
  ageOnBirthdayToday: boolean;
};

export type AgeOk = { ok: true; value: AgeDetail };
export type AgeErr = { ok: false; message: string };

type Parsed = { y: number; m: number; d: number; ms: number };

/** Add k calendar months to the base date, clamping the day to the end of the target month. */
function addMonthsClamped(base: Parsed, k: number): number {
  const total = base.y * 12 + (base.m - 1) + k;
  const ny = Math.floor(total / 12);
  const nm = ((total % 12) + 12) % 12; // 0-based
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return Date.UTC(ny, nm, Math.min(base.d, last));
}

/** Birthday date for a given year; 29 February falls back to 28 February in non-leap years. */
function birthdayInYear(base: Parsed, year: number): { ms: number; clamped: boolean } {
  let day = base.d;
  let clamped = false;
  if (base.m === 2 && base.d === 29 && new Date(Date.UTC(year, 1, 29)).getUTCMonth() !== 1) {
    day = 28;
    clamped = true;
  }
  return { ms: Date.UTC(year, base.m - 1, day), clamped };
}

function weekdayOf(ms: number): string {
  return WEEKDAYS[new Date(ms).getUTCDay()];
}

function prettyDate(p: Parsed): string {
  return `${MONTHS[p.m - 1]} ${p.d}, ${p.y}`;
}

/** Western star sign from month and day (fixed tropical zodiac date ranges). */
export function starSignFor(month: number, day: number): string {
  const starts: Array<[number, number, string]> = [
    [1, 20, 'Aquarius'],
    [2, 19, 'Pisces'],
    [3, 21, 'Aries'],
    [4, 20, 'Taurus'],
    [5, 21, 'Gemini'],
    [6, 21, 'Cancer'],
    [7, 23, 'Leo'],
    [8, 23, 'Virgo'],
    [9, 23, 'Libra'],
    [10, 23, 'Scorpio'],
    [11, 22, 'Sagittarius'],
    [12, 22, 'Capricorn'],
  ];
  let sign = 'Capricorn'; // 1–19 January and 22–31 December
  for (const [m, d, name] of starts) {
    if (month > m || (month === m && day >= d)) sign = name;
    else break;
  }
  return sign;
}

/** Next birthday on or after the "as of" date. */
function nextBirthdayFor(base: Parsed, on: Parsed): NextBirthday {
  let year = on.y;
  let cand = birthdayInYear(base, year);
  if (cand.ms < on.ms) {
    year++;
    cand = birthdayInYear(base, year);
  }
  const daysUntil = Math.round((cand.ms - on.ms) / DAY_MS);
  return {
    date: isoOf(cand.ms),
    weekday: weekdayOf(cand.ms),
    daysUntil,
    weeksUntil: Math.floor(daysUntil / 7),
    extraDays: daysUntil % 7,
    turning: year - base.y,
    isToday: daysUntil === 0,
    clampedFromFeb29: cand.clamped,
  };
}

export type AgeOptions = { monthMode?: MonthMode; today?: string };

/** Full age breakdown for a birth date as of a chosen date (defaults to today). */
export function computeAgeDetail(birthInput: string, onInput?: string, opts: AgeOptions = {}): AgeOk | AgeErr {
  const monthMode: MonthMode = opts.monthMode === 'fixed30' ? 'fixed30' : 'calendar';
  const b = parseISODate(birthInput || '');
  if (!b.ok) return { ok: false, message: 'Date of birth: ' + b.message };
  const onRaw = onInput && onInput.trim() ? onInput.trim() : opts.today || todayISO();
  const on = parseISODate(onRaw);
  if (!on.ok) return { ok: false, message: 'Age as of: ' + on.message };
  if (b.ms > on.ms) {
    return { ok: false, message: 'Date of birth is after the "as of" date. Pick a birth date on or before ' + isoOf(on.ms) + '.' };
  }

  const totalDays = Math.round((on.ms - b.ms) / DAY_MS);
  let years: number;
  let months: number;
  let days: number;
  let totalMonths: number;
  let extraMonthDays: number;
  if (monthMode === 'fixed30') {
    years = Math.floor(totalDays / 360);
    months = Math.floor((totalDays % 360) / 30);
    days = totalDays % 30;
    totalMonths = Math.floor(totalDays / 30);
    extraMonthDays = totalDays % 30;
  } else {
    let y = on.y - b.y;
    if (addMonthsClamped(b, y * 12) > on.ms) y--;
    let m = 0;
    while (m < 11 && addMonthsClamped(b, y * 12 + m + 1) <= on.ms) m++;
    const anchor = addMonthsClamped(b, y * 12 + m);
    years = y;
    months = m;
    days = Math.round((on.ms - anchor) / DAY_MS);
    totalMonths = years * 12 + months;
    extraMonthDays = days;
  }

  const starSign = starSignFor(b.m, b.d);
  const bornWeekday = weekdayOf(b.ms);
  const onWeekday = weekdayOf(on.ms);
  const nextBirthday = nextBirthdayFor(b, on);

  return {
    ok: true,
    value: {
      birth: isoOf(b.ms),
      on: isoOf(on.ms),
      onWeekday,
      years,
      months,
      days,
      chronological: `${years};${months};${days}`,
      totalDays,
      totalWeeks: Math.floor(totalDays / 7),
      extraWeekDays: totalDays % 7,
      totalMonths,
      extraMonthDays,
      totalHours: totalDays * 24,
      totalMinutes: totalDays * 1440,
      totalSeconds: totalDays * 86400,
      bornWeekday,
      bornText: prettyDate(b),
      onText: prettyDate(on),
      starSign,
      nextBirthday,
      monthMode,
      ageOnBirthdayToday: nextBirthday.isToday && years === nextBirthday.turning,
    },
  };
}

/** "36 years, 7 months, 15 days" with correct singular/plural wording. */
export function formatAgeYmd(parts: { years: number; months: number; days: number }): string {
  const p = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  return `${p(parts.years, 'year')}, ${p(parts.months, 'month')}, ${p(parts.days, 'day')}`;
}

export type Milestone = {
  age: number;
  date: string;
  weekday: string;
  passed: boolean;
  daysUntil: number;
  label: string;
};

export const MILESTONE_AGES = [1, 5, 10, 13, 16, 18, 21, 25, 30, 40, 50, 60, 65, 70, 80, 90, 100];

export function milestoneLabel(age: number): string {
  const map: Record<number, string> = {
    1: 'First birthday',
    13: 'Teenager',
    16: 'Driving age (many places)',
    18: 'Adult in most countries',
    21: 'Twenty-one',
    30: 'Thirty',
    40: 'Forty',
    50: 'Fifty',
    60: 'Sixty',
    65: 'Common retirement age',
    100: 'Centenarian',
  };
  return map[age] || `Age ${age}`;
}

/** Dates and weekdays of notable ages, with whether each has already passed as of the chosen date. */
export function ageMilestones(birthInput: string, onInput?: string, opts: AgeOptions = {}): { ok: true; value: Milestone[] } | AgeErr {
  const b = parseISODate(birthInput || '');
  if (!b.ok) return { ok: false, message: 'Date of birth: ' + b.message };
  const onRaw = onInput && onInput.trim() ? onInput.trim() : opts.today || todayISO();
  const on = parseISODate(onRaw);
  if (!on.ok) return { ok: false, message: 'Age as of: ' + on.message };
  if (b.ms > on.ms) return { ok: false, message: 'Date of birth is after the "as of" date.' };
  const out: Milestone[] = [];
  for (const age of MILESTONE_AGES) {
    const year = b.y + age;
    if (year > 9999) continue;
    const { ms } = birthdayInYear(b, year);
    const daysUntil = Math.round((ms - on.ms) / DAY_MS);
    out.push({
      age,
      date: isoOf(ms),
      weekday: weekdayOf(ms),
      passed: daysUntil < 0,
      daysUntil,
      label: milestoneLabel(age),
    });
  }
  return { ok: true, value: out };
}

export type AgeGap = {
  earlier: string;
  later: string;
  years: number;
  months: number;
  days: number;
  totalDays: number;
  totalMonths: number;
  earlierWeekday: string;
  laterWeekday: string;
  chronological: string;
};

/** Time span between two dates (calendar months and days), e.g. the age gap between two people. */
export function ageGap(dateA: string, dateB: string): { ok: true; value: AgeGap } | AgeErr {
  const a = parseISODate(dateA || '');
  if (!a.ok) return { ok: false, message: 'First date: ' + a.message };
  const b = parseISODate(dateB || '');
  if (!b.ok) return { ok: false, message: 'Second date: ' + b.message };
  const lo = a.ms <= b.ms ? a : b;
  const hi = a.ms <= b.ms ? b : a;
  const totalDays = Math.round((hi.ms - lo.ms) / DAY_MS);
  let years = hi.y - lo.y;
  if (addMonthsClamped(lo, years * 12) > hi.ms) years--;
  let months = 0;
  while (months < 11 && addMonthsClamped(lo, years * 12 + months + 1) <= hi.ms) months++;
  const anchor = addMonthsClamped(lo, years * 12 + months);
  const days = Math.round((hi.ms - anchor) / DAY_MS);
  return {
    ok: true,
    value: {
      earlier: isoOf(lo.ms),
      later: isoOf(hi.ms),
      years,
      months,
      days,
      totalDays,
      totalMonths: years * 12 + months,
      earlierWeekday: weekdayOf(lo.ms),
      laterWeekday: weekdayOf(hi.ms),
      chronological: `${years};${months};${days}`,
    },
  };
}

export type AgeBatchRow = {
  line: number;
  input: string;
  ok: boolean;
  birth?: string;
  ymd?: string;
  totalDays?: number;
  nextBirthday?: string;
  turning?: number;
  error?: string;
};

/** Convert one date of birth per line; bad lines are kept with their line number and reason. */
export function ageBatch(
  text: string,
  onInput?: string,
  opts: AgeOptions = {},
): { ok: true; rows: AgeBatchRow[]; passed: number; failed: number } | AgeErr {
  const lines = String(text ?? '').split(/\r?\n/);
  const rows: AgeBatchRow[] = [];
  let passed = 0;
  let failed = 0;
  lines.forEach((raw, i) => {
    const line = i + 1;
    const input = raw.trim();
    if (!input) return;
    const r = computeAgeDetail(input, onInput, opts);
    if (r.ok) {
      passed++;
      rows.push({
        line,
        input,
        ok: true,
        birth: r.value.birth,
        ymd: formatAgeYmd(r.value),
        totalDays: r.value.totalDays,
        nextBirthday: r.value.nextBirthday.date,
        turning: r.value.nextBirthday.turning,
      });
    } else {
      failed++;
      rows.push({ line, input, ok: false, error: r.message });
    }
  });
  if (!rows.length) return { ok: false, message: 'Add at least one date of birth (YYYY-MM-DD), one per line.' };
  return { ok: true, rows, passed, failed };
}

export function formatAgeBatchTsv(rows: AgeBatchRow[]): string {
  const head = ['Line', 'Date of birth', 'Age', 'Total days', 'Next birthday', 'Turning', 'Status'];
  const out = [head.join('\t')];
  for (const r of rows) {
    out.push(
      [
        String(r.line),
        r.input,
        r.ok ? r.ymd || '' : '',
        r.ok ? String(r.totalDays ?? '') : '',
        r.ok ? r.nextBirthday || '' : '',
        r.ok ? String(r.turning ?? '') : '',
        r.ok ? 'OK' : `Error: ${r.error || ''}`,
      ].join('\t'),
    );
  }
  return out.join('\n');
}

/** Plain-text report for the Download .txt button. */
export function formatAgeReport(d: AgeDetail): string {
  const nb = d.nextBirthday;
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const lines = [
    `Age report`,
    `Date of birth: ${d.birth} (${d.bornWeekday})`,
    `Age as of: ${d.on} (${d.onWeekday})`,
    `Age: ${formatAgeYmd(d)}`,
    `Chronological: ${d.chronological}`,
    `Month counting: ${d.monthMode === 'fixed30' ? 'Fixed 30-day months' : 'Calendar months'}`,
    ``,
    `Total months: ${plural(d.totalMonths, 'month')}, ${plural(d.extraMonthDays, 'day')}`,
    `Total weeks: ${plural(d.totalWeeks, 'week')}, ${plural(d.extraWeekDays, 'day')}`,
    `Total days: ${d.totalDays}`,
    `Total hours: ${d.totalHours}`,
    `Total minutes: ${d.totalMinutes}`,
    `Total seconds: ${d.totalSeconds}`,
    `Star sign: ${d.starSign}`,
    ``,
    `Next birthday: ${nb.date} (${nb.weekday})`,
    nb.isToday ? `Today — turning ${nb.turning}` : `In ${plural(nb.daysUntil, 'day')} (${plural(nb.weeksUntil, 'week')}, ${plural(nb.extraDays, 'day')}) — turning ${nb.turning}`,
  ];
  if (nb.clampedFromFeb29) lines.push(`Born on 29 February: the birthday is observed on 28 February in non-leap years.`);
  return lines.join('\n');
}

export function ageDownloadName(birth: string): string {
  const p = parseISODate(birth || '');
  return `age-${p.ok ? isoOf(p.ms) : 'report'}.txt`;
}

/** Example chips shown above the inputs. Dates only — every result is computed live. */
export const AGE_SAMPLES: Array<{ label: string; birth: string }> = [
  { label: 'Born 1990-05-15', birth: '1990-05-15' },
  { label: 'Leap day 2004-02-29', birth: '2004-02-29' },
  { label: 'Millennium 2000-01-01', birth: '2000-01-01' },
  { label: 'Born 2010-06-15', birth: '2010-06-15' },
];
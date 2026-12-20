// Date calculator + timezone conversion helpers (Intl based, no dependencies). No DOM.

const pad2 = (n: number) => String(n).padStart(2, '0');

export function parseISODate(input: string): { ok: true; y: number; m: number; d: number; ms: number } | { ok: false; message: string } {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(input.trim());
  if (!m) return { ok: false, message: 'Enter a date as YYYY-MM-DD, e.g. 2026-12-20.' };
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return { ok: false, message: 'That date does not exist.' };
  const ms = Date.UTC(y, mo - 1, d);
  const dt = new Date(ms);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return { ok: false, message: 'That date does not exist.' };
  return { ok: true, y, m: mo, d, ms };
}

const fmtUTC = (ms: number): string => {
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
};

export type DaysResult = {
  days: number; // signed: b - a
  absDays: number;
  weeks: number;
  extraDays: number;
  weekdays: number;
  weekends: number;
};

/** Difference between two calendar dates (b − a) in days, ignoring time zones. */
export function daysBetween(a: string, b: string): { ok: true; value: DaysResult } | { ok: false; message: string } {
  const da = parseISODate(a);
  if (!da.ok) return { ok: false, message: 'Start date: ' + da.message };
  const db = parseISODate(b);
  if (!db.ok) return { ok: false, message: 'End date: ' + db.message };
  const days = Math.round((db.ms - da.ms) / 86400000);
  const absDays = Math.abs(days);
  const lo = Math.min(da.ms, db.ms);
  const hi = Math.max(da.ms, db.ms);
  let weekdays = 0;
  let weekends = 0;
  for (let t = lo; t < hi; t += 86400000) {
    const dow = new Date(t).getUTCDay();
    if (dow === 0 || dow === 6) weekends++;
    else weekdays++;
  }
  return { ok: true, value: { days, absDays, weeks: Math.floor(absDays / 7), extraDays: absDays % 7, weekdays, weekends } };
}

export type DateUnit = 'days' | 'weeks' | 'months' | 'years';

/** Add (or subtract) days / weeks / months / years to a YYYY-MM-DD date. Months and years clamp to month end. */
export function addToDate(input: string, amount: number, unit: DateUnit): { ok: true; value: { date: string; weekday: string } } | { ok: false; message: string } {
  const p = parseISODate(input);
  if (!p.ok) return p;
  if (!Number.isFinite(amount)) return { ok: false, message: 'Enter a number to add or subtract.' };
  const n = Math.trunc(amount);
  let ms: number;
  if (unit === 'days') ms = p.ms + n * 86400000;
  else if (unit === 'weeks') ms = p.ms + n * 7 * 86400000;
  else {
    const monthsToAdd = unit === 'months' ? n : n * 12;
    const totalMonths = p.y * 12 + (p.m - 1) + monthsToAdd;
    const y = Math.floor(totalMonths / 12);
    const m = ((totalMonths % 12) + 12) % 12 + 1;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    if (y < 1 || y > 9999) return { ok: false, message: 'Result is outside the supported range (years 0001–9999).' };
    ms = Date.UTC(y, m - 1, Math.min(p.d, lastDay));
  }
  const dt = new Date(ms);
  if (Number.isNaN(ms) || dt.getUTCFullYear() < 1 || dt.getUTCFullYear() > 9999) return { ok: false, message: 'Result is outside the supported range.' };
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return { ok: true, value: { date: fmtUTC(ms), weekday: weekdays[dt.getUTCDay()] } };
}

export type DateInfo = {
  weekday: string;
  dayOfYear: number;
  daysInMonth: number;
  daysInYear: number;
  isLeapYear: boolean;
  isoWeek: number;
  isoWeekYear: number;
};

export function dateInfo(input: string): { ok: true; value: DateInfo } | { ok: false; message: string } {
  const p = parseISODate(input);
  if (!p.ok) return p;
  const dt = new Date(p.ms);
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const start = Date.UTC(p.y, 0, 1);
  const dayOfYear = Math.floor((p.ms - start) / 86400000) + 1;
  const isLeap = (p.y % 4 === 0 && p.y % 100 !== 0) || p.y % 400 === 0;
  const daysInMonth = new Date(Date.UTC(p.y, p.m, 0)).getUTCDate();
  // ISO week: week containing the first Thursday of the year is week 1.
  const tmp = new Date(p.ms);
  const dow = (tmp.getUTCDay() + 6) % 7; // Monday = 0
  tmp.setUTCDate(tmp.getUTCDate() - dow + 3); // Thursday of this week
  const isoWeekYear = tmp.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(isoWeekYear, 0, 4));
  const fdow = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - fdow + 3);
  const isoWeek = 1 + Math.round((tmp.getTime() - firstThursday.getTime()) / (7 * 86400000));
  return {
    ok: true,
    value: { weekday: weekdays[dt.getUTCDay()], dayOfYear, daysInMonth, daysInYear: isLeap ? 366 : 365, isLeapYear: isLeap, isoWeek, isoWeekYear },
  };
}

/* ======================= Time zones (Intl) ======================= */

export const TIME_ZONES: Array<{ id: string; label: string }> = [
  { id: 'UTC', label: 'UTC — Coordinated Universal Time' },
  { id: 'America/Los_Angeles', label: 'Los Angeles — US Pacific' },
  { id: 'America/Denver', label: 'Denver — US Mountain' },
  { id: 'America/Chicago', label: 'Chicago — US Central' },
  { id: 'America/New_York', label: 'New York — US Eastern' },
  { id: 'America/Toronto', label: 'Toronto — Canada Eastern' },
  { id: 'America/Mexico_City', label: 'Mexico City' },
  { id: 'America/Sao_Paulo', label: 'São Paulo — Brazil' },
  { id: 'America/Argentina/Buenos_Aires', label: 'Buenos Aires — Argentina' },
  { id: 'Europe/London', label: 'London — UK' },
  { id: 'Europe/Dublin', label: 'Dublin — Ireland' },
  { id: 'Europe/Paris', label: 'Paris — France / Central Europe' },
  { id: 'Europe/Berlin', label: 'Berlin — Germany' },
  { id: 'Europe/Madrid', label: 'Madrid — Spain' },
  { id: 'Europe/Amsterdam', label: 'Amsterdam — Netherlands' },
  { id: 'Europe/Stockholm', label: 'Stockholm — Sweden' },
  { id: 'Europe/Warsaw', label: 'Warsaw — Poland' },
  { id: 'Europe/Athens', label: 'Athens — Greece' },
  { id: 'Europe/Istanbul', label: 'Istanbul — Turkey' },
  { id: 'Europe/Moscow', label: 'Moscow — Russia' },
  { id: 'Africa/Lagos', label: 'Lagos — West Africa' },
  { id: 'Africa/Johannesburg', label: 'Johannesburg — South Africa' },
  { id: 'Africa/Cairo', label: 'Cairo — Egypt' },
  { id: 'Asia/Jerusalem', label: 'Jerusalem — Israel' },
  { id: 'Asia/Dubai', label: 'Dubai — UAE' },
  { id: 'Asia/Karachi', label: 'Karachi — Pakistan' },
  { id: 'Asia/Kolkata', label: 'Mumbai / Delhi — India' },
  { id: 'Asia/Dhaka', label: 'Dhaka — Bangladesh' },
  { id: 'Asia/Bangkok', label: 'Bangkok — Thailand / Vietnam' },
  { id: 'Asia/Jakarta', label: 'Jakarta — Indonesia' },
  { id: 'Asia/Singapore', label: 'Singapore' },
  { id: 'Asia/Hong_Kong', label: 'Hong Kong' },
  { id: 'Asia/Shanghai', label: 'Shanghai — China' },
  { id: 'Asia/Taipei', label: 'Taipei — Taiwan' },
  { id: 'Asia/Seoul', label: 'Seoul — South Korea' },
  { id: 'Asia/Tokyo', label: 'Tokyo — Japan' },
  { id: 'Australia/Perth', label: 'Perth — Western Australia' },
  { id: 'Australia/Sydney', label: 'Sydney — Australia Eastern' },
  { id: 'Pacific/Auckland', label: 'Auckland — New Zealand' },
  { id: 'Pacific/Honolulu', label: 'Honolulu — Hawaii' },
];

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function partsInZone(instant: Date, tz: string): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = fmt.formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute'), second: get('second') };
}

/** UTC offset of a timezone at a given instant, in minutes (e.g. Tokyo = +540). */
export function getOffsetMinutes(instant: Date, tz: string): number {
  const p = partsInZone(instant, tz);
  const asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const floored = Math.floor(instant.getTime() / 1000) * 1000;
  return Math.round((asUTC - floored) / 60000);
}

/** Interpret a wall-clock date + time in a timezone and return the corresponding UTC instant. */
export function zonedTimeToUtc(dateStr: string, timeStr: string, tz: string): { ok: true; value: Date } | { ok: false; message: string } {
  const d = parseISODate(dateStr);
  if (!d.ok) return d;
  const tm = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!tm) return { ok: false, message: 'Enter the time as HH:MM (24-hour), e.g. 09:30.' };
  const hh = Number(tm[1]);
  const mm = Number(tm[2]);
  if (hh > 23 || mm > 59) return { ok: false, message: 'Time must be between 00:00 and 23:59.' };
  if (!isValidTimeZone(tz)) return { ok: false, message: 'Unknown timezone: ' + tz };
  const guess = Date.UTC(d.y, d.m - 1, d.d, hh, mm);
  const off1 = getOffsetMinutes(new Date(guess), tz);
  let t = guess - off1 * 60000;
  const off2 = getOffsetMinutes(new Date(t), tz);
  if (off2 !== off1) t = guess - off2 * 60000;
  return { ok: true, value: new Date(t) };
}

export type ZonedFormat = { weekday: string; date: string; time: string; offsetMinutes: number; offsetLabel: string };

export function formatInZone(instant: Date, tz: string): ZonedFormat {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(instant);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const off = getOffsetMinutes(instant, tz);
  const sign = off >= 0 ? '+' : '-';
  const abs = Math.abs(off);
  return {
    weekday: get('weekday'),
    date: `${get('month')} ${get('day')}, ${get('year')}`,
    time: `${get('hour')}:${get('minute')}`,
    offsetMinutes: off,
    offsetLabel: `UTC${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`,
  };
}

export function convertZone(dateStr: string, timeStr: string, fromTz: string, toTz: string): { ok: true; value: { instantIso: string; from: ZonedFormat; to: ZonedFormat } } | { ok: false; message: string } {
  if (!isValidTimeZone(toTz)) return { ok: false, message: 'Unknown target timezone: ' + toTz };
  const utc = zonedTimeToUtc(dateStr, timeStr, fromTz);
  if (!utc.ok) return utc;
  return {
    ok: true,
    value: { instantIso: utc.value.toISOString(), from: formatInZone(utc.value, fromTz), to: formatInZone(utc.value, toTz) },
  };
}
/* ======================= Age calculator ======================= */

export type AgeResult = {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  totalWeeks: number;
  totalHours: number;
  bornWeekday: string;
  nextBirthday: { date: string; daysUntil: number; weekday: string; turning: number };
};

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_MS = 86400000;

export function todayISO(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function computeAge(
  birthInput: string,
  onInput?: string,
): { ok: true; value: AgeResult } | { ok: false; message: string } {
  const b = parseISODate(birthInput);
  if (!b.ok) return { ok: false, message: 'Birth date: ' + b.message };
  const on = parseISODate(onInput && onInput.trim() ? onInput : todayISO());
  if (!on.ok) return { ok: false, message: '"As of" date: ' + on.message };
  if (b.ms > on.ms) return { ok: false, message: 'The birth date is after the "as of" date — pick an earlier date.' };

  // Add k months to a date, clamping to the end of the target month (Jan 31 + 1 month = Feb 28/29).
  const addMonthsClamped = (k: number): number => {
    const total = b.y * 12 + (b.m - 1) + k;
    const ny = Math.floor(total / 12);
    const nm = ((total % 12) + 12) % 12;
    const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
    return Date.UTC(ny, nm, Math.min(b.d, last));
  };

  let years = on.y - b.y;
  if (addMonthsClamped(years * 12) > on.ms) years--;
  let months = 0;
  while (months < 11 && addMonthsClamped(years * 12 + months + 1) <= on.ms) months++;
  const anchor = addMonthsClamped(years * 12 + months);
  const days = Math.round((on.ms - anchor) / DAY_MS);
  const totalDays = Math.round((on.ms - b.ms) / DAY_MS);

  // Next birthday: clamp Feb 29 → Feb 28 in non-leap years.
  const birthdayIn = (year: number): number => {
    let day = b.d;
    if (b.m === 2 && b.d === 29 && new Date(Date.UTC(year, 1, 29)).getUTCMonth() !== 1) day = 28;
    return Date.UTC(year, b.m - 1, day);
  };
  let by = on.y;
  let cand = birthdayIn(by);
  if (cand < on.ms) {
    by++;
    cand = birthdayIn(by);
  }
  const cd = new Date(cand);
  return {
    ok: true,
    value: {
      years,
      months,
      days,
      totalDays,
      totalWeeks: Math.floor(totalDays / 7),
      totalHours: totalDays * 24,
      bornWeekday: WEEKDAY_NAMES[new Date(b.ms).getUTCDay()],
      nextBirthday: {
        date: `${cd.getUTCFullYear()}-${pad2(cd.getUTCMonth() + 1)}-${pad2(cd.getUTCDate())}`,
        daysUntil: Math.round((cand - on.ms) / DAY_MS),
        weekday: WEEKDAY_NAMES[cd.getUTCDay()],
        turning: by - b.y,
      },
    },
  };
}

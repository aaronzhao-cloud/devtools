// Date calculator helpers: pure functions, no DOM, no dependencies.
// Calendar dates only (UTC midnight), so DST never changes a count.

const DAY = 86400000;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const pad2 = (n: number) => String(n).padStart(2, '0');

export type DateParts = { y: number; m: number; d: number; ms: number };

export function parseDateParts(input: string): { ok: true; value: DateParts } | { ok: false; message: string } {
  const raw = (input ?? '').trim();
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw);
  if (!m) return { ok: false, message: 'Enter a date as YYYY-MM-DD, e.g. 2026-12-30.' };
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1 || y > 9999 || mo < 1 || mo > 12 || d < 1 || d > 31) return { ok: false, message: 'That date does not exist.' };
  const ms = Date.UTC(y, mo - 1, d);
  const dt = new Date(ms);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    return { ok: false, message: 'That date does not exist.' };
  }
  return { ok: true, value: { y, m: mo, d, ms } };
}

export function isoOfMs(ms: number): string {
  const dt = new Date(ms);
  return `${String(dt.getUTCFullYear()).padStart(4, '0')}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function prettyDate(iso: string): string {
  const p = parseDateParts(iso);
  if (!p.ok) return iso;
  return `${MONTHS[p.value.m - 1]} ${p.value.d}, ${p.value.y}`;
}

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function isoWeekOf(ms: number): { isoWeek: number; isoWeekYear: number } {
  const tmp = new Date(ms);
  const dow = (tmp.getUTCDay() + 6) % 7; // Monday = 0
  tmp.setUTCDate(tmp.getUTCDate() - dow + 3); // Thursday of this week decides the year
  const isoWeekYear = tmp.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(isoWeekYear, 0, 4));
  const fdow = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - fdow + 3);
  const isoWeek = 1 + Math.round((tmp.getTime() - firstThursday.getTime()) / (7 * DAY));
  return { isoWeek, isoWeekYear };
}

/* ---------------- Holiday list ---------------- */

export type HolidayList = {
  /** exact YYYY-MM-DD dates */
  dates: Set<string>;
  /** recurring MM-DD dates (every year) */
  recurring: Set<string>;
  errors: Array<{ line: number; message: string }>;
  count: number;
};

/**
 * Parse a holiday list, one rule per line:
 *   2026-12-25              exact date
 *   2026-12-24 to 2026-12-31  inclusive range
 *   12-25                   every year on Dec 25
 * Commas and semicolons also split rules on one line. Blank lines are ignored.
 */
export function parseHolidays(text: string): HolidayList {
  const dates = new Set<string>();
  const recurring = new Set<string>();
  const errors: Array<{ line: number; message: string }> = [];
  const lines = (text ?? '').split(/\r?\n/);
  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1;
    const chunks = rawLine.split(/[;,]/).map((s) => s.trim()).filter(Boolean);
    for (const chunk of chunks) {
      const range = /^(\d{4}-\d{1,2}-\d{1,2})\s*(?:to|\.\.|–|-)\s*(\d{4}-\d{1,2}-\d{1,2})$/i.exec(chunk);
      if (range) {
        const a = parseDateParts(range[1]);
        const b = parseDateParts(range[2]);
        if (!a.ok) { errors.push({ line: lineNo, message: `"${chunk}": start date is not valid (use YYYY-MM-DD).` }); continue; }
        if (!b.ok) { errors.push({ line: lineNo, message: `"${chunk}": end date is not valid (use YYYY-MM-DD).` }); continue; }
        if (a.value.ms > b.value.ms) { errors.push({ line: lineNo, message: `"${chunk}": range end is before its start.` }); continue; }
        if (Math.round((b.value.ms - a.value.ms) / DAY) > 3660) { errors.push({ line: lineNo, message: `"${chunk}": range is longer than 10 years — enter single dates instead.` }); continue; }
        for (let t = a.value.ms; t <= b.value.ms; t += DAY) dates.add(isoOfMs(t));
        continue;
      }
      const single = parseDateParts(chunk);
      if (single.ok) { dates.add(isoOfMs(single.value.ms)); continue; }
      const mmdd = /^(\d{1,2})-(\d{1,2})$/.exec(chunk);
      if (mmdd) {
        const mo = Number(mmdd[1]);
        const d = Number(mmdd[2]);
        if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(2024, mo)) {
          errors.push({ line: lineNo, message: `"${chunk}": not a valid month-day (use MM-DD, e.g. 12-25 or 02-29).` });
          continue;
        }
        recurring.add(`${pad2(mo)}-${pad2(d)}`);
        continue;
      }
      errors.push({ line: lineNo, message: `"${chunk}": unrecognized holiday. Use YYYY-MM-DD, YYYY-MM-DD to YYYY-MM-DD, or MM-DD.` });
    }
  });
  return { dates, recurring, errors, count: dates.size + recurring.size };
}

export function isHoliday(iso: string, list: HolidayList): boolean {
  if (list.dates.has(iso)) return true;
  return list.recurring.has(iso.slice(5));
}

/* ---------------- Days between two dates ---------------- */

export type RangeDetail = {
  start: string;
  end: string;
  earlier: string;
  later: string;
  swapped: boolean;
  signedDays: number;
  /** calendar days counted: days between + (includeEnd ? 1 : 0) */
  absDays: number;
  countDays: number;
  weeks: number;
  extraDays: number;
  years: number;
  months: number;
  days: number;
  weekdays: number;
  weekends: number;
  holidaysDeducted: number;
  businessDays: number;
  includeEnd: boolean;
  sameDay: boolean;
};

export type RangeOptions = {
  includeEnd?: boolean;
  holidays?: HolidayList;
};

export function differenceDetail(a: string, b: string, opts: RangeOptions = {}): { ok: true; value: RangeDetail } | { ok: false; message: string } {
  const pa = parseDateParts(a);
  if (!pa.ok) return { ok: false, message: 'Start date: ' + pa.message };
  const pb = parseDateParts(b);
  if (!pb.ok) return { ok: false, message: 'End date: ' + pb.message };
  const includeEnd = !!opts.includeEnd;
  const holidays = opts.holidays ?? { dates: new Set<string>(), recurring: new Set<string>(), errors: [], count: 0 };
  const signedDays = Math.round((pb.value.ms - pa.value.ms) / DAY);
  const swapped = signedDays < 0;
  const lo = Math.min(pa.value.ms, pb.value.ms);
  const hi = Math.max(pa.value.ms, pb.value.ms);
  const absDays = Math.abs(signedDays);
  const countDays = absDays + (includeEnd ? 1 : 0);

  let weekdays = 0;
  let weekends = 0;
  let holidaysDeducted = 0;
  for (let i = 0; i < countDays; i++) {
    const ms = lo + i * DAY;
    const dow = new Date(ms).getUTCDay();
    if (dow === 0 || dow === 6) {
      weekends++;
    } else {
      weekdays++;
      if (isHoliday(isoOfMs(ms), holidays)) holidaysDeducted++;
    }
  }

  // Calendar breakdown from earlier to later, clamping to shorter months.
  const e = parseDateParts(isoOfMs(lo));
  const l = parseDateParts(isoOfMs(hi));
  let years = 0;
  let months = 0;
  let days = 0;
  if (e.ok && l.ok) {
    const addMonthsClamped = (k: number): number => {
      const total = e.value.y * 12 + (e.value.m - 1) + k;
      const ny = Math.floor(total / 12);
      const nm = ((total % 12) + 12) % 12;
      const last = daysInMonth(ny, nm + 1);
      return Date.UTC(ny, nm, Math.min(e.value.d, last));
    };
    years = l.value.y - e.value.y;
    if (addMonthsClamped(years * 12) > l.value.ms) years--;
    months = 0;
    while (months < 11 && addMonthsClamped(years * 12 + months + 1) <= l.value.ms) months++;
    const anchor = addMonthsClamped(years * 12 + months);
    days = Math.round((l.value.ms - anchor) / DAY);
    // Guard: never report a negative remainder.
    if (days < 0) days = 0;
  }

  return {
    ok: true,
    value: {
      start: isoOfMs(pa.value.ms),
      end: isoOfMs(pb.value.ms),
      earlier: isoOfMs(lo),
      later: isoOfMs(hi),
      swapped,
      signedDays,
      absDays,
      countDays,
      weeks: Math.floor(countDays / 7),
      extraDays: countDays % 7,
      years,
      months,
      days,
      weekdays,
      weekends,
      holidaysDeducted,
      businessDays: weekdays - holidaysDeducted,
      includeEnd,
      sameDay: absDays === 0,
    },
  };
}

/* ---------------- Add / subtract ---------------- */

export type AddInput = {
  start: string;
  direction?: 'add' | 'subtract';
  years?: number;
  months?: number;
  weeks?: number;
  days?: number;
  /** Interpret the days field as business days (Mon-Fri, skip holidays). */
  businessDays?: boolean;
  holidays?: HolidayList;
};

export type AddDetail = {
  start: string;
  direction: 'add' | 'subtract';
  years: number;
  months: number;
  weeks: number;
  days: number;
  businessDays: boolean;
  date: string;
  pretty: string;
  weekday: string;
  isoWeek: number;
  isoWeekYear: number;
  dayOfYear: number;
  daysInYear: number;
  leapYear: boolean;
  clamped: boolean;
  clampedNote: string;
  skippedWeekends: number;
  skippedHolidays: number;
  shiftDays: number;
};

function addMonthsTo(start: DateParts, totalMonths: number): { ms: number; clamped: boolean; y: number; m: number; d: number } {
  const total = start.y * 12 + (start.m - 1) + totalMonths;
  const y = Math.floor(total / 12);
  const m = ((total % 12) + 12) % 12 + 1;
  if (y < 1 || y > 9999) throw new RangeError('Result is outside the supported range (years 0001–9999).');
  const last = daysInMonth(y, m);
  const d = Math.min(start.d, last);
  return { ms: Date.UTC(y, m - 1, d), clamped: d !== start.d, y, m, d };
}

export function addDetail(input: AddInput): { ok: true; value: AddDetail } | { ok: false; message: string } {
  const p = parseDateParts(input.start);
  if (!p.ok) return { ok: false, message: 'Start date: ' + p.message };
  const direction = input.direction === 'subtract' ? 'subtract' : 'add';
  const sign = direction === 'subtract' ? -1 : 1;
  const num = (v: number | undefined, name: string): { ok: true; n: number } | { ok: false; message: string } => {
    if (v === undefined || v === null || Number.isNaN(v)) return { ok: true, n: 0 };
    if (!Number.isFinite(v)) return { ok: false, message: `Enter a whole number for ${name}.` };
    if (v < 0) return { ok: false, message: `Enter a positive number for ${name} — use Subtract (or the minus direction) to go back.` };
    if (v > 100000) return { ok: false, message: `${name} must be 100,000 or less.` };
    return { ok: true, n: Math.trunc(v) };
  };
  const ys = num(input.years, 'years');
  if (!ys.ok) return ys;
  const ms = num(input.months, 'months');
  if (!ms.ok) return ms;
  const ws = num(input.weeks, 'weeks');
  if (!ws.ok) return ws;
  const ds = num(input.days, 'days');
  if (!ds.ok) return ds;
  const years = Math.abs(ys.n);
  const months = Math.abs(ms.n);
  const weeks = Math.abs(ws.n);
  const days = Math.abs(ds.n);
  if (years === 0 && months === 0 && weeks === 0 && days === 0) {
    return { ok: false, message: 'Enter at least one amount to add or subtract.' };
  }
  if (years > 9999 || months > 99999) return { ok: false, message: 'Result is outside the supported range (years 0001–9999).' };

  // Step 1: calendar months (years + months together), clamping to month end.
  let clamped = false;
  let curMs = p.value.ms;
  const totalMonths = sign * (years * 12 + months);
  if (totalMonths !== 0) {
    try {
      const r = addMonthsTo(p.value, totalMonths);
      curMs = r.ms;
      clamped = r.clamped;
    } catch (err) {
      return { ok: false, message: err instanceof RangeError ? err.message : 'Result is outside the supported range.' };
    }
  }
  // Step 2: weeks as calendar days.
  const weekShift = sign * weeks * 7;
  let skippedWeekends = 0;
  let skippedHolidays = 0;
  if (weekShift !== 0) {
    curMs += weekShift * DAY;
    if (curMs < Date.UTC(1, 0, 1) || curMs > Date.UTC(9999, 11, 31)) {
      return { ok: false, message: 'Result is outside the supported range (years 0001–9999).' };
    }
  }
  // Step 3: days, either calendar or business days.
  if (days !== 0) {
    if (!input.businessDays) {
      curMs += sign * days * DAY;
      if (curMs < Date.UTC(1, 0, 1) || curMs > Date.UTC(9999, 11, 31)) {
        return { ok: false, message: 'Result is outside the supported range (years 0001–9999).' };
      }
    } else {
      const holidays = input.holidays ?? { dates: new Set<string>(), recurring: new Set<string>(), errors: [], count: 0 };
      const step = sign;
      let remaining = days;
      let guard = 0;
      while (remaining > 0) {
        curMs += step * DAY;
        const dt = new Date(curMs);
        const yr = dt.getUTCFullYear();
        if (yr < 1 || yr > 9999) return { ok: false, message: 'Result is outside the supported range (years 0001–9999).' };
        if (++guard > 200000) return { ok: false, message: 'Too many business days — use a smaller number.' };
        const dow = dt.getUTCDay();
        if (dow === 0 || dow === 6) {
          skippedWeekends++;
          continue;
        }
        if (isHoliday(isoOfMs(curMs), holidays)) {
          skippedHolidays++;
          continue;
        }
        remaining--;
      }
    }
  }

  const out = new Date(curMs);
  const iso = isoOfMs(curMs);
  const facts = dateFacts(iso);
  if (!facts.ok) return facts;
  const shiftDays = Math.round((curMs - p.value.ms) / DAY);
  return {
    ok: true,
    value: {
      start: isoOfMs(p.value.ms),
      direction,
      years,
      months,
      weeks,
      days,
      businessDays: !!input.businessDays,
      date: iso,
      pretty: prettyDate(iso),
      weekday: WEEKDAYS[out.getUTCDay()],
      isoWeek: facts.value.isoWeek,
      isoWeekYear: facts.value.isoWeekYear,
      dayOfYear: facts.value.dayOfYear,
      daysInYear: facts.value.daysInYear,
      leapYear: facts.value.isLeapYear,
      clamped,
      clampedNote: clamped
        ? `Day ${p.value.d} does not exist in ${MONTHS[out.getUTCMonth()]} ${out.getUTCFullYear()}, so the result uses the last day of the month.`
        : '',
      skippedWeekends,
      skippedHolidays,
      shiftDays,
    },
  };
}

/* ---------------- Facts about a date ---------------- */

export type DateFacts = {
  date: string;
  pretty: string;
  weekday: string;
  dayOfYear: number;
  daysInYear: number;
  daysRemaining: number;
  isoWeek: number;
  isoWeekYear: number;
  daysInMonth: number;
  quarter: number;
  isLeapYear: boolean;
};

export function dateFacts(input: string): { ok: true; value: DateFacts } | { ok: false; message: string } {
  const p = parseDateParts(input);
  if (!p.ok) return p;
  const dt = new Date(p.value.ms);
  const start = Date.UTC(p.value.y, 0, 1);
  const dayOfYear = Math.floor((p.value.ms - start) / DAY) + 1;
  const leap = isLeapYear(p.value.y);
  const daysInY = leap ? 366 : 365;
  const wk = isoWeekOf(p.value.ms);
  return {
    ok: true,
    value: {
      date: isoOfMs(p.value.ms),
      pretty: prettyDate(isoOfMs(p.value.ms)),
      weekday: WEEKDAYS[dt.getUTCDay()],
      dayOfYear,
      daysInYear: daysInY,
      daysRemaining: daysInY - dayOfYear,
      isoWeek: wk.isoWeek,
      isoWeekYear: wk.isoWeekYear,
      daysInMonth: daysInMonth(p.value.y, p.value.m),
      quarter: Math.ceil(p.value.m / 3),
      isLeapYear: leap,
    },
  };
}

/* ---------------- Batch ---------------- */

export type BatchRow = {
  line: number;
  input: string;
  ok: boolean;
  error?: string;
  days?: number;
  weeks?: number;
  extraDays?: number;
  weekdays?: number;
  businessDays?: number;
  span?: string;
};

export function dateBatch(
  text: string,
  opts: RangeOptions = {},
): { ok: true; value: { rows: BatchRow[]; okCount: number; errorCount: number } } | { ok: false; message: string } {
  const lines = (text ?? '').split(/\r?\n/);
  const rows: BatchRow[] = [];
  let okCount = 0;
  let errorCount = 0;
  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const parts = trimmed.split(/\s*(?:,|;|\t|->|\bto\b)\s*/i).filter(Boolean);
    if (parts.length < 2) {
      rows.push({ line: lineNo, input: trimmed, ok: false, error: 'Expected two dates as YYYY-MM-DD, YYYY-MM-DD.' });
      errorCount++;
      return;
    }
    if (parts.length > 2) {
      rows.push({ line: lineNo, input: trimmed, ok: false, error: 'Too many dates on this line — use one start and one end date.' });
      errorCount++;
      return;
    }
    const r = differenceDetail(parts[0], parts[1], opts);
    if (!r.ok) {
      rows.push({ line: lineNo, input: trimmed, ok: false, error: r.message });
      errorCount++;
      return;
    }
    const v = r.value;
    rows.push({
      line: lineNo,
      input: trimmed,
      ok: true,
      days: v.countDays,
      weeks: v.weeks,
      extraDays: v.extraDays,
      weekdays: v.weekdays,
      businessDays: v.businessDays,
      span: `${v.years}y ${v.months}m ${v.days}d`,
    });
    okCount++;
  });
  if (!rows.length) return { ok: false, message: 'Enter at least one line with a start and end date.' };
  return { ok: true, value: { rows, okCount, errorCount } };
}

export function formatDateBatchTsv(rows: BatchRow[]): string {
  const head = ['Line', 'Start', 'End', 'Days', 'Weeks+D', 'Weekdays', 'Business days', 'Span', 'Status'];
  const out = [head.join('\t')];
  for (const r of rows) {
    if (!r.ok) {
      out.push([String(r.line), r.input, '', '', '', '', '', '', `Error: ${r.error ?? ''}`].join('\t'));
    } else {
      const [s, e] = r.input.split(/\s*(?:,|;|\t|->|\bto\b)\s*/i);
      out.push([
        String(r.line), s ?? '', e ?? '', String(r.days ?? 0), `${r.weeks ?? 0}w ${r.extraDays ?? 0}d`,
        String(r.weekdays ?? 0), String(r.businessDays ?? 0), r.span ?? '', 'OK',
      ].join('\t'));
    }
  }
  return out.join('\n');
}

/* ---------------- Reports & samples ---------------- */

export function formatRangeReport(v: RangeDetail): string {
  const lines = [
    `From ${v.start} to ${v.end}`,
    `Calendar days: ${v.countDays}${v.includeEnd ? ' (end date included)' : ''}`,
    `Weeks + days: ${v.weeks} ${v.weeks === 1 ? 'week' : 'weeks'} ${v.extraDays} ${v.extraDays === 1 ? 'day' : 'days'}`,
    `Calendar span: ${v.years} years, ${v.months} months, ${v.days} days`,
    `Weekdays (Mon–Fri): ${v.weekdays}`,
    `Weekend days: ${v.weekends}`,
    `Holidays deducted: ${v.holidaysDeducted}`,
    `Business days: ${v.businessDays}`,
  ];
  if (v.swapped) lines.push('Note: the end date is earlier than the start date — the count uses the absolute difference.');
  return lines.join('\n');
}

export function formatAddReport(v: AddDetail): string {
  const amount: string[] = [];
  if (v.years) amount.push(`${v.years} ${v.years === 1 ? 'year' : 'years'}`);
  if (v.months) amount.push(`${v.months} ${v.months === 1 ? 'month' : 'months'}`);
  if (v.weeks) amount.push(`${v.weeks} ${v.weeks === 1 ? 'week' : 'weeks'}`);
  if (v.days) amount.push(`${v.days} ${v.businessDays ? 'business ' : ''}${v.days === 1 && !v.businessDays ? 'day' : 'days'}`);
  const lines = [
    `${v.start} ${v.direction === 'subtract' ? 'minus' : 'plus'} ${amount.join(', ') || '0 days'}`,
    `Result: ${v.date} (${v.weekday})`,
    `ISO week: W${pad2(v.isoWeek)} of ${v.isoWeekYear}`,
    `Day of year: ${v.dayOfYear} of ${v.daysInYear}`,
  ];
  if (v.businessDays && v.days) lines.push(`Skipped: ${v.skippedWeekends} weekend days, ${v.skippedHolidays} holidays`);
  if (v.clamped && v.clampedNote) lines.push('Note: ' + v.clampedNote);
  return lines.join('\n');
}

export function rangeDownloadName(start: string, end: string): string {
  return `days-${start}-to-${end}.txt`;
}

export function addDownloadName(start: string): string {
  return `date-math-${start}.txt`;
}

export const DATE_SCENARIOS: Array<{
  id: string;
  label: string;
  start: string;
  end: string;
  base: string;
  direction: 'add' | 'subtract';
  years: number;
  months: number;
  weeks: number;
  days: number;
  includeEnd?: boolean;
}> = [
  { id: 'year', label: 'Full year 2026', start: '2026-01-01', end: '2026-12-31', base: '2026-12-30', direction: 'add', years: 0, months: 0, weeks: 0, days: 30, includeEnd: false },
  { id: 'leap', label: 'Leap year 2024', start: '2024-01-01', end: '2024-12-31', base: '2024-02-29', direction: 'add', years: 1, months: 0, weeks: 0, days: 0, includeEnd: false },
  { id: 'clamp', label: 'Month-end clamp', start: '2026-01-31', end: '2026-02-28', base: '2026-01-31', direction: 'add', years: 0, months: 1, weeks: 0, days: 0, includeEnd: false },
  { id: '90d', label: '90 days later', start: '2026-01-15', end: '2026-04-15', base: '2026-01-15', direction: 'add', years: 0, months: 0, weeks: 0, days: 90, includeEnd: false },
];
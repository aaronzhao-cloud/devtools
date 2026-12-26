// Unix timestamp <-> date conversion. Pure, no DOM. Uses Intl for arbitrary IANA time zones.

export type TsUnit = 'auto' | 's' | 'ms' | 'us' | 'ns';
export type ResolvedUnit = 's' | 'ms' | 'us' | 'ns';

export type ParseOk = {
  ok: true;
  ms: number;
  kind: 'timestamp' | 'date';
  unit?: ResolvedUnit;
  digits?: number;
  hadZone: boolean;
};
export type ParseFail = { ok: false; message: string };
export type ParseResult = ParseOk | ParseFail;

const MIN_MS = -62135596800000; // 0001-01-01T00:00:00Z
const MAX_MS = 253402300799999; // 9999-12-31T23:59:59.999Z
const pad = (n: number, len = 2) => String(n).padStart(len, '0');

/** Date.UTC that works for years 1–99 too (Date.UTC maps 0–99 to 1900+). */
function mkUTC(y: number, mo: number, d: number, h = 0, mi = 0, s = 0, ms = 0): number {
  const dt = new Date(Date.UTC(2000, 0, 1, 0, 0, 0, 0));
  dt.setUTCFullYear(y, mo - 1, d);
  dt.setUTCHours(h, mi, s, ms);
  return dt.getTime();
}

export function daysInMonth(y: number, mo: number): number {
  return new Date(mkUTC(y, mo + 1, 0)).getUTCDate();
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export type ZoneParts = { y: number; mo: number; d: number; h: number; mi: number; s: number };

export function partsInZone(ms: number, tz: string): ZoneParts {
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
  const parts = fmt.formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { y: get('year'), mo: get('month'), d: get('day'), h: get('hour'), mi: get('minute'), s: get('second') };
}

/** Offset of a zone at a given instant, in minutes east of UTC (e.g. Asia/Shanghai = +480). */
export function offsetMinutes(ms: number, tz: string): number {
  const p = partsInZone(ms, tz);
  const asUTC = mkUTC(p.y, p.mo, p.d, p.h, p.mi, p.s);
  const floored = Math.floor(ms / 1000) * 1000;
  return Math.round((asUTC - floored) / 60000);
}

export function offsetLabel(off: number): string {
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return `UTC${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

/** Wall-clock time in a zone -> UTC instant (ms). */
export function zonedToUtc(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  s: number,
  ms: number,
  tz: string,
): number {
  const guess = mkUTC(y, mo, d, h, mi, s, ms);
  const o1 = offsetMinutes(guess, tz);
  let t = guess - o1 * 60000;
  const o2 = offsetMinutes(t, tz);
  if (o2 !== o1) t = guess - o2 * 60000;
  return t;
}

const MONTH_NAMES: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

const TZ_ABBR: Record<string, number> = {
  UT: 0, UTC: 0, GMT: 0, Z: 0,
  EST: -300, EDT: -240, CST: -360, CDT: -300, MST: -420, MDT: -360, PST: -480, PDT: -420,
  BST: 60, CET: 60, CEST: 120, IST: 330, JST: 540, AEST: 600, AEST_: 600, NZST: 720, NZDT: 780,
};

function parseNumericTimestamp(raw: string, unit: TsUnit): ParseResult {
  const neg = raw.startsWith('-');
  const body = raw.replace(/^[+-]/, '');
  const [ip, fp = ''] = body.split('.');
  const digits = ip.replace(/^0+/, '').length || 1;
  let used: ResolvedUnit;
  if (unit === 'auto') {
    // By digit count: 10 digits = seconds, 13 = milliseconds, 16 = microseconds, 19 = nanoseconds.
    if (digits <= 11) used = 's';
    else if (digits <= 14) used = 'ms';
    else if (digits <= 17) used = 'us';
    else used = 'ns';
  } else used = unit;

  let mag: number;
  if (used === 's' || used === 'ms') {
    const f = used === 's' ? 1000 : 1;
    mag = Number(ip) * f + (fp ? Number('0.' + fp) * f : 0);
  } else {
    const div = used === 'us' ? 1000n : 1000000n;
    mag = Number(BigInt(ip || '0') / div);
    if (fp) mag += Number('0.' + fp) / (used === 'us' ? 1000 : 1e6);
  }
  let ms = Math.trunc(mag);
  if (neg) ms = -ms;
  if (!Number.isFinite(ms)) return { ok: false, message: 'That number is too large to convert.' };
  if (ms < MIN_MS || ms > MAX_MS) {
    return { ok: false, message: 'That timestamp is outside the supported range (years 0001–9999).' };
  }
  return { ok: true, ms, kind: 'timestamp', unit: used, digits, hadZone: false };
}

function parseDateString(raw: string, tz: string): ParseResult {
  // ISO 8601 / common numeric formats: YYYY-MM-DD[( |T)HH:mm[:ss[.fff]][Z|±HH:MM]]
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i.exec(raw);
  if (iso) {
    const y = Number(iso[1]);
    const mo = Number(iso[2]);
    const d = Number(iso[3]);
    const h = iso[4] !== undefined ? Number(iso[4]) : 0;
    const mi = iso[5] !== undefined ? Number(iso[5]) : 0;
    const s = iso[6] !== undefined ? Number(iso[6]) : 0;
    const frac = iso[7] ? Number(('0.' + iso[7])) * 1000 : 0;
    const msPart = Math.round(frac);
    if (mo < 1 || mo > 12) return { ok: false, message: `Month must be between 01 and 12 — got "${pad(mo)}".` };
    const dim = daysInMonth(y, mo);
    if (d < 1 || d > dim) {
      return { ok: false, message: `That date does not exist: ${iso[1]}-${pad(mo)}-${pad(d)} (month ${pad(mo)} ${y} has ${dim} days).` };
    }
    if (h > 23) return { ok: false, message: `Hour must be 00–23 (24-hour clock) — got "${iso[4]}". For 8 PM use 20:00.` };
    if (mi > 59) return { ok: false, message: `Minutes must be 00–59 — got "${iso[5]}".` };
    if (s > 59) return { ok: false, message: `Seconds must be 00–59 — got "${iso[6]}".` };
    let ms: number;
    let hadZone = false;
    if (iso[8]) {
      hadZone = true;
      const z = iso[8].toUpperCase();
      if (z === 'Z') ms = mkUTC(y, mo, d, h, mi, s, msPart);
      else {
        const sign = z.startsWith('-') ? -1 : 1;
        const offTxt = z.slice(1).replace(':', '');
        const oh = Number(offTxt.slice(0, 2));
        const om = Number(offTxt.slice(2, 4));
        if (oh > 23 || om > 59) return { ok: false, message: `Invalid UTC offset "${iso[8]}". Use something like +08:00 or -05:00.` };
        ms = mkUTC(y, mo, d, h, mi, s, msPart) - sign * (oh * 60 + om) * 60000;
      }
    } else {
      if (!isValidTimeZone(tz)) return { ok: false, message: `Unknown time zone: ${tz}` };
      ms = zonedToUtc(y, mo, d, h, mi, s, msPart, tz);
    }
    if (ms < MIN_MS || ms > MAX_MS) return { ok: false, message: 'That date is outside the supported range (years 0001–9999).' };
    return { ok: true, ms, kind: 'date', hadZone };
  }

  // RFC 2822 / HTTP-date style: "Sat, 26 Dec 2026 12:00:00 GMT"
  const rfc = /^(?:[A-Za-z]{3,9},?\s+)?(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?(?:\s+([A-Za-z]{1,5}|[+-]\d{4}))?$/.exec(raw);
  if (rfc) {
    const mo = MONTH_NAMES[rfc[2].toLowerCase()];
    if (!mo) return { ok: false, message: `Unknown month name "${rfc[2]}". Use Jan, Feb, Mar … or ISO 8601.` };
    const d = Number(rfc[1]);
    const y = Number(rfc[3]);
    const h = rfc[4] !== undefined ? Number(rfc[4]) : 0;
    const mi = rfc[5] !== undefined ? Number(rfc[5]) : 0;
    const s = rfc[6] !== undefined ? Number(rfc[6]) : 0;
    const dim = daysInMonth(y, mo);
    if (d < 1 || d > dim) return { ok: false, message: `That date does not exist: ${d} ${rfc[2]} ${y} (that month has ${dim} days).` };
    if (h > 23 || mi > 59 || s > 59) return { ok: false, message: 'Time must be in 24-hour range (00–23 : 00–59 : 00–59).' };
    let hadZone = false;
    let off = 0;
    const z = rfc[7];
    if (z) {
      hadZone = true;
      if (/^[+-]\d{4}$/.test(z)) {
        const sign = z.startsWith('-') ? -1 : 1;
        const oh = Number(z.slice(1, 3));
        const om = Number(z.slice(3, 5));
        if (oh > 23 || om > 59) return { ok: false, message: `Invalid UTC offset "${z}".` };
        off = sign * (oh * 60 + om);
      } else {
        const key = z.toUpperCase();
        if (!(key in TZ_ABBR)) return { ok: false, message: `Unsupported time zone abbreviation "${z}". Use an offset like +0000 or -0500 instead.` };
        off = TZ_ABBR[key];
      }
    }
    let ms = mkUTC(y, mo, d, h, mi, s, 0) - off * 60000;
    if (!hadZone) {
      if (!isValidTimeZone(tz)) return { ok: false, message: `Unknown time zone: ${tz}` };
      ms = zonedToUtc(y, mo, d, h, mi, s, 0, tz);
    }
    if (ms < MIN_MS || ms > MAX_MS) return { ok: false, message: 'That date is outside the supported range (years 0001–9999).' };
    return { ok: true, ms, kind: 'date', hadZone };
  }

  return {
    ok: false,
    message: 'Could not parse that date. Try ISO 8601 (2026-12-26T12:00:00Z), 2026-12-26 20:00, RFC 2822 (Sat, 26 Dec 2026 12:00:00 GMT), or a Unix timestamp in seconds or milliseconds.',
  };
}

/**
 * Parse either a Unix timestamp (seconds / ms / µs / ns, auto-detected by digit count)
 * or a date string. Dates without an explicit zone are read in `tz`.
 */
export function parseTimestamp(rawInput: string, unit: TsUnit = 'auto', tz = 'UTC'): ParseResult {
  const raw = rawInput.trim();
  if (!raw) return { ok: false, message: 'Paste a timestamp or a date first.' };
  if (/^[+-]?\d+(\.\d+)?$/.test(raw)) return parseNumericTimestamp(raw, unit);
  return parseDateString(raw, tz);
}

export type InstantInfo = {
  ms: number;
  seconds: number;
  secondsStr: string;
  millisecondsStr: string;
  microsecondsStr: string;
  nanosecondsStr: string;
  isoUtc: string;
  isoZoned: string;
  utcText: string;
  zonedText: string;
  rfc2822: string;
  weekday: string;
  weekdayShort: string;
  dayOfYear: number;
  daysInYear: number;
  isoWeek: number;
  isoWeekYear: number;
  offset: number;
  offsetLabel: string;
  relative: string;
  zoneParts: ZoneParts;
  utcParts: ZoneParts;
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function relativeTime(ms: number, now: number): string {
  const diff = ms - now;
  const abs = Math.abs(diff);
  const fut = diff > 0;
  const pick = (v: number, unit: string) => {
    const u = v === 1 ? unit : unit + 's';
    return fut ? `in ${v} ${u}` : `${v} ${u} ago`;
  };
  if (abs < 5000) return 'just now';
  if (abs < 60000) return pick(Math.round(abs / 1000), 'second');
  if (abs < 3600000) return pick(Math.round(abs / 60000), 'minute');
  if (abs < 86400000) return pick(Math.round(abs / 3600000), 'hour');
  if (abs < 30 * 86400000) return pick(Math.round(abs / 86400000), 'day');
  if (abs < 365 * 86400000) return pick(Math.round(abs / (30 * 86400000)), 'month');
  return pick(Math.round(abs / (365 * 86400000)), 'year');
}

function isoWeekOf(y: number, mo: number, d: number): { week: number; year: number } {
  const t = new Date(mkUTC(y, mo, d, 12));
  const dow = (t.getUTCDay() + 6) % 7; // Mon = 0
  const thu = new Date(mkUTC(y, mo, d - dow + 3, 12));
  const isoYear = thu.getUTCFullYear();
  const jan1 = new Date(mkUTC(isoYear, 1, 1, 12));
  const week = Math.floor((thu.getTime() - jan1.getTime()) / (7 * 86400000)) + 1;
  return { week, year: isoYear };
}

export function describeInstant(ms: number, tz: string, now: number): InstantInfo {
  const dt = new Date(ms);
  const uy = dt.getUTCFullYear();
  const umo = dt.getUTCMonth() + 1;
  const ud = dt.getUTCDate();
  const uh = dt.getUTCHours();
  const umi = dt.getUTCMinutes();
  const us = dt.getUTCSeconds();
  const ums = dt.getUTCMilliseconds();
  const utcParts: ZoneParts = { y: uy, mo: umo, d: ud, h: uh, mi: umi, s: us };

  const zp = partsInZone(ms, tz);
  const off = offsetMinutes(ms, tz);
  const ol = offsetLabel(off);
  const frac = ums ? '.' + pad(ums, 3) : '';
  const zfrac = (ms % 1000 + 1000) % 1000 ? '.' + pad(((ms % 1000) + 1000) % 1000, 3) : '';

  const isoUtc = `${pad(uy, 4)}-${pad(umo)}-${pad(ud)}T${pad(uh)}:${pad(umi)}:${pad(us)}${frac}Z`;
  const isoZoned = `${pad(zp.y, 4)}-${pad(zp.mo)}-${pad(zp.d)}T${pad(zp.h)}:${pad(zp.mi)}:${pad(zp.s)}${zfrac}${off === 0 ? 'Z' : ol.replace('UTC', '')}`;
  const utcText = `${pad(uy, 4)}-${pad(umo)}-${pad(ud)} ${pad(uh)}:${pad(umi)}:${pad(us)} UTC`;
  const zonedText = `${pad(zp.y, 4)}-${pad(zp.mo)}-${pad(zp.d)} ${pad(zp.h)}:${pad(zp.mi)}:${pad(zp.s)} ${ol}`;

  const wd = dt.getUTCDay();
  const startOfYear = mkUTC(uy, 1, 1);
  const dayOfYear = Math.floor((mkUTC(uy, umo, ud) - startOfYear) / 86400000) + 1;
  const leap = (uy % 4 === 0 && uy % 100 !== 0) || uy % 400 === 0;
  const iw = isoWeekOf(uy, umo, ud);

  // RFC 2822 in UTC: "Sat, 26 Dec 2026 12:00:00 GMT"
  const rfc2822 = `${WEEKDAYS_SHORT[wd]}, ${pad(ud)} ${MONTHS_SHORT[umo - 1]} ${pad(uy, 4)} ${pad(uh)}:${pad(umi)}:${pad(us)} GMT`;

  const bms = BigInt(ms);
  return {
    ms,
    seconds: Math.floor(ms / 1000),
    secondsStr: String(Math.floor(ms / 1000)),
    millisecondsStr: String(ms),
    microsecondsStr: (bms * 1000n).toString(),
    nanosecondsStr: (bms * 1000000n).toString(),
    isoUtc,
    isoZoned,
    utcText,
    zonedText,
    rfc2822,
    weekday: WEEKDAYS[wd],
    weekdayShort: WEEKDAYS_SHORT[wd],
    dayOfYear,
    daysInYear: leap ? 366 : 365,
    isoWeek: iw.week,
    isoWeekYear: iw.year,
    offset: off,
    offsetLabel: ol,
    relative: relativeTime(ms, now),
    zoneParts: zp,
    utcParts,
  };
}

export type OutRow = { key: string; label: string; value: string; hint?: string };

/** Every common representation of an instant, ready to display or copy. */
export function timestampRows(ms: number, tz: string, now: number): OutRow[] {
  const info = describeInstant(ms, tz, now);
  return [
    { key: 'seconds', label: 'Unix timestamp (seconds)', value: info.secondsStr },
    { key: 'milliseconds', label: 'Unix timestamp (milliseconds)', value: info.millisecondsStr },
    { key: 'microseconds', label: 'Unix timestamp (microseconds)', value: info.microsecondsStr },
    { key: 'nanoseconds', label: 'Unix timestamp (nanoseconds)', value: info.nanosecondsStr },
    { key: 'iso-utc', label: 'ISO 8601 (UTC)', value: info.isoUtc },
    { key: 'iso-zoned', label: `ISO 8601 (${tz}, ${info.offsetLabel})`, value: info.isoZoned },
    { key: 'utc', label: 'Date & time (UTC)', value: info.utcText },
    { key: 'zoned', label: `Date & time (${tz})`, value: info.zonedText },
    { key: 'rfc', label: 'RFC 2822 / HTTP date', value: info.rfc2822 },
    {
      key: 'calendar',
      label: 'Weekday & day of year',
      value: `${info.weekday} · day ${info.dayOfYear} of ${info.daysInYear} · ISO week ${info.isoWeek} (${info.isoWeekYear})`,
    },
    { key: 'relative', label: 'Relative to now', value: info.relative },
  ];
}
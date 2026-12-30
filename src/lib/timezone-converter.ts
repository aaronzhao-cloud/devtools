// Time zone converter helpers (Intl based, pure functions, no DOM).
// Offsets always come from the runtime's IANA time zone database for the exact instant,
// so daylight saving time, half-hour and 45-minute zones are handled automatically.

const DAY_MS = 86400000;
const pad2 = (n: number) => String(n).padStart(2, '0');

export type ZoneMeta = { id: string; city: string; region: string; label: string };

const CURATED: Array<[string, string, string]> = [
  ['UTC', 'UTC', 'Coordinated Universal Time'],
  ['Pacific/Honolulu', 'Honolulu', 'Hawaii'],
  ['America/Los_Angeles', 'Los Angeles', 'US Pacific'],
  ['America/Denver', 'Denver', 'US Mountain'],
  ['America/Phoenix', 'Phoenix', 'US Mountain (no DST)'],
  ['America/Chicago', 'Chicago', 'US Central'],
  ['America/Mexico_City', 'Mexico City', 'Mexico'],
  ['America/New_York', 'New York', 'US Eastern'],
  ['America/Toronto', 'Toronto', 'Canada Eastern'],
  ['America/Halifax', 'Halifax', 'Canada Atlantic'],
  ['America/St_Johns', "St. John's", 'Newfoundland (UTC-3:30)'],
  ['America/Bogota', 'Bogota', 'Colombia'],
  ['America/Lima', 'Lima', 'Peru'],
  ['America/Santiago', 'Santiago', 'Chile'],
  ['America/Sao_Paulo', 'Sao Paulo', 'Brazil'],
  ['America/Argentina/Buenos_Aires', 'Buenos Aires', 'Argentina'],
  ['Europe/London', 'London', 'United Kingdom'],
  ['Europe/Dublin', 'Dublin', 'Ireland'],
  ['Europe/Lisbon', 'Lisbon', 'Portugal'],
  ['Europe/Paris', 'Paris', 'France / Central Europe'],
  ['Europe/Berlin', 'Berlin', 'Germany'],
  ['Europe/Madrid', 'Madrid', 'Spain'],
  ['Europe/Amsterdam', 'Amsterdam', 'Netherlands'],
  ['Europe/Brussels', 'Brussels', 'Belgium'],
  ['Europe/Zurich', 'Zurich', 'Switzerland'],
  ['Europe/Rome', 'Rome', 'Italy'],
  ['Europe/Vienna', 'Vienna', 'Austria'],
  ['Europe/Stockholm', 'Stockholm', 'Sweden'],
  ['Europe/Oslo', 'Oslo', 'Norway'],
  ['Europe/Copenhagen', 'Copenhagen', 'Denmark'],
  ['Europe/Helsinki', 'Helsinki', 'Finland'],
  ['Europe/Warsaw', 'Warsaw', 'Poland'],
  ['Europe/Prague', 'Prague', 'Czechia'],
  ['Europe/Athens', 'Athens', 'Greece'],
  ['Europe/Bucharest', 'Bucharest', 'Romania'],
  ['Europe/Istanbul', 'Istanbul', 'Türkiye'],
  ['Europe/Kyiv', 'Kyiv', 'Ukraine'],
  ['Europe/Moscow', 'Moscow', 'Russia'],
  ['Africa/Lagos', 'Lagos', 'West Africa'],
  ['Africa/Nairobi', 'Nairobi', 'East Africa'],
  ['Africa/Johannesburg', 'Johannesburg', 'South Africa'],
  ['Africa/Cairo', 'Cairo', 'Egypt'],
  ['Asia/Jerusalem', 'Jerusalem', 'Israel'],
  ['Asia/Dubai', 'Dubai', 'UAE / Gulf'],
  ['Asia/Tehran', 'Tehran', 'Iran'],
  ['Asia/Karachi', 'Karachi', 'Pakistan'],
  ['Asia/Kolkata', 'Mumbai / Delhi', 'India (UTC+5:30)'],
  ['Asia/Kathmandu', 'Kathmandu', 'Nepal (UTC+5:45)'],
  ['Asia/Dhaka', 'Dhaka', 'Bangladesh'],
  ['Asia/Bangkok', 'Bangkok', 'Thailand / Vietnam'],
  ['Asia/Jakarta', 'Jakarta', 'Indonesia'],
  ['Asia/Kuala_Lumpur', 'Kuala Lumpur', 'Malaysia'],
  ['Asia/Singapore', 'Singapore', 'Singapore'],
  ['Asia/Hong_Kong', 'Hong Kong', 'Hong Kong'],
  ['Asia/Shanghai', 'Shanghai', 'China'],
  ['Asia/Taipei', 'Taipei', 'Taiwan'],
  ['Asia/Manila', 'Manila', 'Philippines'],
  ['Asia/Seoul', 'Seoul', 'South Korea'],
  ['Asia/Tokyo', 'Tokyo', 'Japan'],
  ['Australia/Perth', 'Perth', 'Western Australia'],
  ['Australia/Brisbane', 'Brisbane', 'Queensland (no DST)'],
  ['Australia/Adelaide', 'Adelaide', 'South Australia (UTC+9:30)'],
  ['Australia/Sydney', 'Sydney', 'Australia Eastern'],
  ['Pacific/Auckland', 'Auckland', 'New Zealand'],
  ['Pacific/Chatham', 'Chatham Islands', 'New Zealand (UTC+12:45)'],
  ['Pacific/Fiji', 'Fiji', 'Fiji'],
];

export const POPULAR_ZONES: ZoneMeta[] = CURATED.map(([id, city, region]) => ({
  id,
  city,
  region,
  label: `${city} — ${region}`,
}));

/** Default board for the static first paint and for "Reset". */
export const DEFAULT_ZONES: string[] = [
  'America/Los_Angeles',
  'America/New_York',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export type Scenario = {
  label: string;
  date: string;
  time: string;
  from: string;
  zones: string[];
  workStart?: string;
  workEnd?: string;
};

export const TZ_SCENARIOS: Scenario[] = [
  {
    label: 'Team standup: New York 09:00',
    date: '2026-12-30',
    time: '09:00',
    from: 'America/New_York',
    zones: ['America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Asia/Dubai', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney'],
  },
  {
    label: 'London ↔ Sydney',
    date: '2026-12-30',
    time: '15:00',
    from: 'Europe/London',
    zones: ['Europe/Berlin', 'America/New_York', 'Asia/Kolkata', 'Asia/Singapore', 'Australia/Sydney'],
  },
  {
    label: 'US DST starts: Mar 8, 2026',
    date: '2026-03-08',
    time: '09:00',
    from: 'America/New_York',
    zones: ['America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Asia/Tokyo'],
  },
  {
    label: 'US DST ends: Nov 1, 2026',
    date: '2026-11-01',
    time: '09:00',
    from: 'America/New_York',
    zones: ['America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Asia/Tokyo'],
  },
  {
    label: 'India half-hour offset',
    date: '2026-12-30',
    time: '10:00',
    from: 'Asia/Kolkata',
    zones: ['Asia/Kathmandu', 'Asia/Dubai', 'Europe/London', 'America/New_York', 'Asia/Singapore'],
  },
];

/* ============================ Zones ============================ */

export function isValidZone(tz: string): boolean {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function zoneCity(tz: string): string {
  const hit = POPULAR_ZONES.find((z) => z.id === tz);
  if (hit) return hit.city;
  const last = tz.split('/').pop() || tz;
  return last.replace(/_/g, ' ');
}

export function zoneRegion(tz: string): string {
  const hit = POPULAR_ZONES.find((z) => z.id === tz);
  if (hit) return hit.region;
  const parts = tz.split('/');
  return parts.length > 1 ? parts[0].replace(/_/g, ' ') : 'Time zone';
}

export function zoneLabel(tz: string): string {
  const hit = POPULAR_ZONES.find((z) => z.id === tz);
  if (hit) return hit.label;
  return `${zoneCity(tz)} — ${tz}`;
}

/** All IANA zone ids the browser exposes; falls back to the curated list. */
export function listAllZones(): string[] {
  const out = new Set<string>();
  for (const z of POPULAR_ZONES) out.add(z.id);
  try {
    const supported = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone');
    if (Array.isArray(supported)) for (const id of supported) out.add(id);
  } catch {
    /* ignore */
  }
  return Array.from(out).sort((a, b) => a.localeCompare(b));
}

/** Resolve free text (IANA id, city or region name) to a valid IANA zone id. */
export function resolveZoneInput(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  if (isValidZone(raw)) {
    // Canonicalise casing against the runtime list when possible.
    const all = listAllZones();
    const exact = all.find((z) => z.toLowerCase() === raw.toLowerCase());
    return exact || raw;
  }
  const low = raw.toLowerCase();
  const hit = POPULAR_ZONES.find((z) => z.city.toLowerCase() === low || z.label.toLowerCase() === low || z.region.toLowerCase() === low);
  if (hit && isValidZone(hit.id)) return hit.id;
  const partial = POPULAR_ZONES.find((z) => z.city.toLowerCase().includes(low) || z.id.toLowerCase().includes(low));
  if (partial && isValidZone(partial.id)) return partial.id;
  const all = listAllZones();
  const cityMatch = all.find((z) => z.toLowerCase().split('/').pop() === low.replace(/\s+/g, '_'));
  if (cityMatch && isValidZone(cityMatch)) return cityMatch;
  return null;
}

export function searchZones(query: string, limit = 8): ZoneMeta[] {
  const q = query.trim().toLowerCase();
  const pool: ZoneMeta[] = [];
  for (const id of listAllZones()) {
    if (!isValidZone(id)) continue;
    pool.push({ id, city: zoneCity(id), region: zoneRegion(id), label: zoneLabel(id) });
  }
  if (!q) return pool.slice(0, limit);
  const scored: Array<{ z: ZoneMeta; score: number }> = [];
  for (const z of pool) {
    const city = z.city.toLowerCase();
    const id = z.id.toLowerCase();
    const region = z.region.toLowerCase();
    let score = -1;
    if (city === q || id === q) score = 100;
    else if (city.startsWith(q)) score = 80;
    else if (id.split('/').pop()!.startsWith(q.replace(/\s+/g, '_'))) score = 75;
    else if (city.includes(q)) score = 60;
    else if (id.includes(q)) score = 50;
    else if (region.includes(q)) score = 40;
    if (score > 0) scored.push({ z, score });
  }
  scored.sort((a, b) => b.score - a.score || a.z.city.localeCompare(b.z.city));
  return scored.slice(0, limit).map((s) => s.z);
}

/* ============================ Time core ============================ */

export type CivilParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekdayIndex: number; // 0 = Sunday
  weekdayLong: string;
  weekdayShort: string;
  monthShort: string;
};

const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function partsAt(instantMs: number, tz: string): CivilParts {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
  });
  const parts = fmt.formatToParts(new Date(instantMs));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const weekdayShort = get('weekday');
  const weekdayIndex = Math.max(0, WEEKDAYS_SHORT.indexOf(weekdayShort));
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour')),
    minute: Number(get('minute')),
    weekdayIndex,
    weekdayLong: WEEKDAYS_LONG[weekdayIndex],
    weekdayShort,
    monthShort: MONTHS_SHORT[Number(get('month')) - 1],
  };
}

export function offsetMinutesAt(instantMs: number, tz: string): number {
  const p = partsAt(instantMs, tz);
  const asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  const floored = Math.floor(instantMs / 60000) * 60000;
  return Math.round((asUTC - floored) / 60000);
}

export function offsetLabel(minutes: number): string {
  const sign = minutes >= 0 ? '+' : '-';
  const abs = Math.abs(minutes);
  return `UTC${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`;
}

export function abbreviationAt(instantMs: number, tz: string): string {
  try {
    const fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' });
    const part = fmt.formatToParts(new Date(instantMs)).find((p) => p.type === 'timeZoneName');
    return part?.value || offsetLabel(offsetMinutesAt(instantMs, tz));
  } catch {
    return offsetLabel(offsetMinutesAt(instantMs, tz));
  }
}

/** Whether the zone is observing daylight saving time at this instant. */
export function isDstAt(instantMs: number, tz: string): boolean {
  const d = new Date(instantMs);
  const y = d.getUTCFullYear();
  const jan = offsetMinutesAt(Date.UTC(y, 0, 15, 12), tz);
  const jul = offsetMinutesAt(Date.UTC(y, 6, 15, 12), tz);
  const std = Math.min(jan, jul);
  const cur = offsetMinutesAt(instantMs, tz);
  return jan !== jul && cur !== std;
}

export function isoDate(p: { year: number; month: number; day: number }): string {
  return `${String(p.year).padStart(4, '0')}-${pad2(p.month)}-${pad2(p.day)}`;
}

export function parseDateString(input: string): { ok: true; y: number; m: number; d: number; ms: number } | { ok: false; message: string } {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(input.trim());
  if (!m) return { ok: false, message: 'Enter a date as YYYY-MM-DD, e.g. 2026-12-30.' };
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1 || y > 9999) return { ok: false, message: 'Year must be between 0001 and 9999.' };
  const ms = Date.UTC(y, mo - 1, d);
  const dt = new Date(ms);
  if (mo < 1 || mo > 12 || dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    return { ok: false, message: 'That date does not exist.' };
  }
  return { ok: true, y, m: mo, d, ms };
}

export function parseTimeString(input: string): { ok: true; h: number; m: number; minutes: number } | { ok: false; message: string } {
  const tm = /^(\d{1,2}):(\d{2})$/.exec(input.trim());
  if (!tm) return { ok: false, message: 'Enter a time as HH:MM (24-hour), e.g. 09:30.' };
  const h = Number(tm[1]);
  const m = Number(tm[2]);
  if (h > 23 || m > 59) return { ok: false, message: 'Time must be between 00:00 and 23:59.' };
  return { ok: true, h, m, minutes: h * 60 + m };
}

export function formatTimeLabel(hour24: number, minute: number, hour12 = false): string {
  if (!hour12) return `${pad2(hour24)}:${pad2(minute)}`;
  const h = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${h}:${pad2(minute)} ${hour24 < 12 ? 'AM' : 'PM'}`;
}

export function formatHourLabel(hour24: number, hour12 = false): string {
  if (hour24 === 24 && !hour12) return '24:00';
  return formatTimeLabel(hour24 % 24, 0, hour12);
}

/* ==================== Wall clock -> instant ==================== */

export type WallResult =
  | {
      ok: true;
      ms: number;
      adjusted: boolean;
      adjustedNote?: string;
      ambiguous: boolean;
      ambiguousNote?: string;
    }
  | { ok: false; message: string };

function sameWall(p: CivilParts, y: number, m: number, d: number, h: number, mi: number): boolean {
  return p.year === y && p.month === m && p.day === d && p.hour === h && p.minute === mi;
}

/**
 * Convert a wall-clock date + time in a zone to a UTC instant (ms).
 * Flags local times skipped by a spring-forward change (shifted forward)
 * and local times repeated by a fall-back change (first occurrence chosen).
 */
export function wallTimeToInstant(dateStr: string, timeStr: string, tz: string): WallResult {
  const d = parseDateString(dateStr);
  if (!d.ok) return d;
  const t = parseTimeString(timeStr);
  if (!t.ok) return t;
  if (!isValidZone(tz)) return { ok: false, message: `Unknown time zone: ${tz}` };
  const guess = Date.UTC(d.y, d.m - 1, d.d, t.h, t.m);
  // Offsets a day either side catch both sides of a DST change near this wall time.
  const oMinus = offsetMinutesAt(guess - DAY_MS, tz);
  const oPlus = offsetMinutesAt(guess + DAY_MS, tz);
  const offsets = Array.from(new Set([oMinus, offsetMinutesAt(guess, tz), oPlus]));
  const valid: number[] = [];
  for (const o of offsets) {
    const cand = guess - o * 60000;
    if (sameWall(partsAt(cand, tz), d.y, d.m, d.d, t.h, t.m) && !valid.includes(cand)) valid.push(cand);
  }
  valid.sort((a, b) => a - b);
  if (valid.length === 1) {
    return { ok: true, ms: valid[0], adjusted: false, ambiguous: false };
  }
  if (valid.length > 1) {
    const first = valid[0];
    const fp = partsAt(first, tz);
    return {
      ok: true,
      ms: first,
      adjusted: false,
      ambiguous: true,
      ambiguousNote: `${pad2(t.h)}:${pad2(t.m)} happens twice in ${zoneCity(tz)} on ${dateStr} (clocks go back). Showing the first occurrence, ${formatTimeLabel(fp.hour, fp.minute)} at ${offsetLabel(offsetMinutesAt(first, tz))}.`,
    };
  }
  // Local time falls inside a spring-forward gap: shift forward by the gap length.
  const gap = oPlus - oMinus; // positive for a spring-forward change
  const shifted = guess - oMinus * 60000;
  const sp = partsAt(shifted, tz);
  return {
    ok: true,
    ms: shifted,
    adjusted: true,
    adjustedNote: `${pad2(t.h)}:${pad2(t.m)} does not exist in ${zoneCity(tz)} on ${dateStr} — clocks jump forward ${Math.abs(gap)} minutes, so ${formatTimeLabel(sp.hour, sp.minute)} (${abbreviationAt(shifted, tz)}) is used instead.`,
    ambiguous: false,
  };
}

/* ==================== DST transitions ==================== */

export type DstTransition = {
  tz: string;
  city: string;
  localDate: string;
  datePretty: string;
  instantIso: string;
  fromOffsetLabel: string;
  toOffsetLabel: string;
  fromTimeLabel: string;
  toTimeLabel: string;
  kind: 'spring-forward' | 'fall-back';
  shiftMinutes: number;
  daysAway: number;
  summary: string;
};

/** Find the next clock change for a zone within +-windowDays of dateStr (nearest to the date). */
export function dstTransitionNear(dateStr: string, tz: string, windowDays = 30): DstTransition | null {
  const d = parseDateString(dateStr);
  if (!d.ok || !isValidZone(tz)) return null;
  let found: DstTransition | null = null;
  for (let i = -windowDays; i <= windowDays; i++) {
    const lo0 = d.ms + i * DAY_MS;
    const hi0 = lo0 + DAY_MS;
    const o1 = offsetMinutesAt(lo0, tz);
    const o2 = offsetMinutesAt(hi0, tz);
    if (o1 === o2) continue;
    // Binary search to the minute for the exact transition instant.
    let lo = lo0;
    let hi = hi0;
    while (hi - lo > 60000) {
      const mid = lo + Math.floor((hi - lo) / 60000 / 2) * 60000;
      if (offsetMinutesAt(mid, tz) === o1) lo = mid;
      else hi = mid;
    }
    const at = hi;
    const before = partsAt(at - 60000, tz);
    const after = partsAt(at, tz);
    const localDate = isoDate(after);
    const localMs = Date.UTC(after.year, after.month - 1, after.day);
    const daysAway = Math.round((localMs - d.ms) / DAY_MS);
    const kind: DstTransition['kind'] = offsetMinutesAt(at, tz) > o1 ? 'spring-forward' : 'fall-back';
    const fromOffsetLabel = offsetLabel(o1);
    const toOffsetLabel = offsetLabel(offsetMinutesAt(at, tz));
    const shift = Math.abs(offsetMinutesAt(at, tz) - o1);
    const toMin = after.hour * 60 + after.minute;
    const fromMin = (((kind === 'spring-forward' ? toMin - shift : toMin + shift) % 1440) + 1440) % 1440;
    const fromTimeLabel = formatTimeLabel(Math.floor(fromMin / 60), fromMin % 60);
    const toTimeLabel = formatTimeLabel(after.hour, after.minute);
    const datePretty = `${WEEKDAYS_LONG[new Date(localMs).getUTCDay()]?.slice(0, 3)}, ${MONTHS_SHORT[before.month - 1]} ${before.day}, ${before.year}`;
    const summary = `${zoneCity(tz)}: clocks go ${kind === 'spring-forward' ? 'forward' : 'back'} on ${datePretty} (${fromTimeLabel} → ${toTimeLabel}, ${fromOffsetLabel} → ${toOffsetLabel}).`;
    const cand: DstTransition = {
      tz,
      city: zoneCity(tz),
      localDate,
      datePretty,
      instantIso: new Date(at).toISOString(),
      fromOffsetLabel,
      toOffsetLabel,
      fromTimeLabel,
      toTimeLabel,
      kind,
      shiftMinutes: shift,
      daysAway,
      summary,
    };
    if (!found || Math.abs(cand.daysAway) < Math.abs(found.daysAway)) found = cand;
  }
  return found;
}

/* ==================== Work hours ==================== */

export type WorkStatus = 'work' | 'off' | 'night';

export function inWorkRange(minuteOfDay: number, startMin: number, endMin: number): boolean {
  if (startMin === endMin) return true; // 24-hour window
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  if (startMin < endMin) return m >= startMin && m < endMin;
  return m >= startMin || m < endMin; // wraps past midnight, e.g. 22:00 to 06:00
}

export function workStatus(minuteOfDay: number, startMin: number, endMin: number): WorkStatus {
  if (inWorkRange(minuteOfDay, startMin, endMin)) return 'work';
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return h >= 22 || h < 7 ? 'night' : 'off';
}

/* ==================== Board conversion ==================== */

export type BoardOptions = {
  hour12?: boolean;
  workStart?: string;
  workEnd?: string;
};

export type ZoneRow = {
  tz: string;
  city: string;
  region: string;
  label: string;
  ms: number;
  localDate: string;
  datePretty: string;
  weekdayLong: string;
  hour24: number;
  minute: number;
  time24: string;
  timeDisplay: string;
  offsetMinutes: number;
  offsetLabel: string;
  abbreviation: string;
  diffMinutes: number; // zone offset minus anchor offset
  dayShift: number; // local date minus anchor local date in days
  dst: boolean;
  workStatus: WorkStatus;
  isAnchor: boolean;
};

export type BoardResult =
  | {
      ok: true;
      instantMs: number;
      instantIso: string;
      anchorZone: string;
      anchorDate: string;
      anchorTime: string;
      anchorLocalDate: string;
      anchorDatePretty: string;
      notes: string[];
      rows: ZoneRow[];
    }
  | { ok: false; message: string };

export function civilPretty(p: CivilParts): string {
  return `${p.weekdayShort}, ${p.monthShort} ${p.day}, ${p.year}`;
}

export function convertBoard(dateStr: string, timeStr: string, anchorZone: string, zones: string[], opts: BoardOptions = {}): BoardResult {
  const hour12 = !!opts.hour12;
  const ws = parseTimeString(opts.workStart ?? '09:00');
  const we = parseTimeString(opts.workEnd ?? '18:00');
  if (!ws.ok) return { ok: false, message: 'Working hours start: ' + ws.message };
  if (!we.ok) return { ok: false, message: 'Working hours end: ' + we.message };
  if (!isValidZone(anchorZone)) return { ok: false, message: `Unknown "from" time zone: ${anchorZone}` };
  const wall = wallTimeToInstant(dateStr, timeStr, anchorZone);
  if (!wall.ok) return wall;
  const ms = wall.ms;
  const notes: string[] = [];
  if (wall.adjustedNote) notes.push(wall.adjustedNote);
  if (wall.ambiguousNote) notes.push(wall.ambiguousNote);

  const anchorParts = partsAt(ms, anchorZone);
  const anchorLocalDate = isoDate(anchorParts);
  const anchorOff = offsetMinutesAt(ms, anchorZone);
  const anchorLocalMs = Date.UTC(anchorParts.year, anchorParts.month - 1, anchorParts.day);
  const uniq: string[] = [];
  for (const z of [anchorZone, ...zones]) if (!uniq.includes(z)) uniq.push(z);

  const rows: ZoneRow[] = [];
  for (const tz of uniq) {
    if (!isValidZone(tz)) return { ok: false, message: `Unknown time zone: ${tz}` };
    const p = partsAt(ms, tz);
    const off = offsetMinutesAt(ms, tz);
    const localMs = Date.UTC(p.year, p.month - 1, p.day);
    const localDate = isoDate(p);
    rows.push({
      tz,
      city: zoneCity(tz),
      region: zoneRegion(tz),
      label: zoneLabel(tz),
      ms,
      localDate,
      datePretty: civilPretty(p),
      weekdayLong: p.weekdayLong,
      hour24: p.hour,
      minute: p.minute,
      time24: formatTimeLabel(p.hour, p.minute, false),
      timeDisplay: formatTimeLabel(p.hour, p.minute, hour12),
      offsetMinutes: off,
      offsetLabel: offsetLabel(off),
      abbreviation: abbreviationAt(ms, tz),
      diffMinutes: off - anchorOff,
      dayShift: Math.round((localMs - anchorLocalMs) / DAY_MS),
      dst: isDstAt(ms, tz),
      workStatus: workStatus(p.hour * 60 + p.minute, ws.minutes, we.minutes),
      isAnchor: tz === anchorZone,
    });
  }
  return {
    ok: true,
    instantMs: ms,
    instantIso: new Date(ms).toISOString(),
    anchorZone,
    anchorDate: dateStr,
    anchorTime: timeStr,
    anchorLocalDate,
    anchorDatePretty: civilPretty(anchorParts),
    notes,
    rows,
  };
}

export function formatOffsetDiff(minutes: number, anchorCity?: string, zoneCityName?: string): string {
  if (minutes === 0) return 'same time';
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const span = (h ? `${h}h` : '' ) + (m ? `${h ? ' ' : ''}${m}m` : '');
  const word = minutes > 0 ? 'ahead of' : 'behind';
  if (anchorCity && zoneCityName) return `${zoneCityName} is ${span} ${word} ${anchorCity}`;
  return `${span} ${word}`;
}

export function formatDayShift(shift: number): string {
  if (shift === 0) return '';
  if (shift === 1) return '+1 day';
  if (shift === -1) return '-1 day';
  return `${shift > 0 ? '+' : ''}${shift} days`;
}

/** Plain-text meeting summary for copy / download. */
export function formatBoardReport(board: Extract<BoardResult, { ok: true }>): string {
  const anchorRow = board.rows.find((r) => r.isAnchor)!;
  const lines: string[] = [];
  lines.push(`Time zone conversion — ${anchorRow.datePretty}`);
  lines.push(`Anchor: ${board.anchorZone} (${anchorRow.city}) — ${board.anchorDate} ${board.anchorTime} (${anchorRow.offsetLabel})`);
  for (const n of board.notes) lines.push(`Note: ${n}`);
  lines.push('');
  for (const r of board.rows) {
    const shift = formatDayShift(r.dayShift);
    const parts = [
      `${r.city} (${r.tz})`,
      `${r.time24}${r.abbreviation && r.abbreviation !== r.offsetLabel ? ' ' + r.abbreviation : ''} ${shift ? '(' + shift + ') ' : ''}${r.datePretty}`,
      r.offsetLabel,
      r.isAnchor ? 'anchor' : formatOffsetDiff(r.diffMinutes, anchorRow.city, r.city),
      r.workStatus === 'work' ? 'inside working hours' : r.workStatus === 'night' ? 'night time' : 'off hours',
    ];
    lines.push(parts.join(' | '));
  }
  return lines.join('\n');
}

/* ==================== Meeting planner ==================== */

export type PlannerCell = {
  hour: number;
  localMinute: number; // minute of day in this zone
  label: string;
  status: WorkStatus | 'gap';
  dayShift: number;
};

export type PlannerRow = {
  tz: string;
  city: string;
  offsetMinutes: number;
  offsetLabel: string;
  isAnchor: boolean;
  cells: PlannerCell[];
  workCount: number;
};

export type OverlapWindow = { startHour: number; endHour: number; label: string };

export type PlannerResult =
  | {
      ok: true;
      date: string;
      datePretty: string;
      anchorZone: string;
      workStart: string;
      workEnd: string;
      rows: PlannerRow[];
      allWorkHours: number[];
      windows: OverlapWindow[];
      bestHour: number;
      bestCount: number;
      totalZones: number;
      message: string;
    }
  | { ok: false; message: string };

const parseWorkBounds = (workStart: string, workEnd: string): { ok: true; startMin: number; endMin: number; startLabel: string; endLabel: string } | { ok: false; message: string } => {
  const a = parseTimeString(workStart);
  if (!a.ok) return { ok: false, message: 'Working hours start: ' + a.message };
  const b = parseTimeString(workEnd);
  if (!b.ok) return { ok: false, message: 'Working hours end: ' + b.message };
  return { ok: true, startMin: a.minutes, endMin: b.minutes, startLabel: `${pad2(a.h)}:${pad2(a.m)}`, endLabel: `${pad2(b.h)}:${pad2(b.m)}` };
};

/**
 * Hour-by-hour grid for the anchor zone's local day: for each hour 0-23 in the anchor
 * zone, every zone's local hour and whether it falls inside the working-hours window.
 */
export function meetingPlanner(
  dateStr: string,
  anchorZone: string,
  zones: string[],
  workStart = '09:00',
  workEnd = '18:00',
  hour12 = false,
): PlannerResult {
  const d = parseDateString(dateStr);
  if (!d.ok) return d;
  if (!isValidZone(anchorZone)) return { ok: false, message: `Unknown time zone: ${anchorZone}` };
  const wb = parseWorkBounds(workStart, workEnd);
  if (!wb.ok) return wb;
  const uniq: string[] = [];
  for (const z of [anchorZone, ...zones]) if (!uniq.includes(z)) uniq.push(z);
  for (const z of uniq) if (!isValidZone(z)) return { ok: false, message: `Unknown time zone: ${z}` };

  const hours = Array.from({ length: 24 }, (_, h) => h);
  const offsets: Record<string, number> = {};
  const rowMap = new Map<string, PlannerRow>();
  for (const tz of uniq) {
    rowMap.set(tz, { tz, city: zoneCity(tz), offsetMinutes: 0, offsetLabel: '', isAnchor: tz === anchorZone, cells: [], workCount: 0 });
  }
  let anchorGapHours = 0;
  const allWorkHours: number[] = [];
  let bestHour = 0;
  let bestCount = -1;

  for (const h of hours) {
    const wall = wallTimeToInstant(dateStr, `${pad2(h)}:00`, anchorZone);
    if (!wall.ok) return wall;
    const ms = wall.ms;
    const anchorP = partsAt(ms, anchorZone);
    // A spring-forward gap makes 02:00 resolve to 03:00, which duplicates the next hour.
    const isGap = wall.adjusted && !(anchorP.hour === h && anchorP.minute === 0);
    if (isGap) anchorGapHours++;
    let workInHour = 0;
    for (const tz of uniq) {
      const row = rowMap.get(tz)!;
      const off = offsetMinutesAt(ms, tz);
      offsets[tz] = off;
      const p = partsAt(ms, tz);
      const localMinute = p.hour * 60 + p.minute;
      const status: PlannerCell['status'] = isGap && tz === anchorZone ? 'gap' : workStatus(localMinute, wb.startMin, wb.endMin);
      const dayShift = Math.round((Date.UTC(p.year, p.month - 1, p.day) - Date.UTC(anchorP.year, anchorP.month - 1, anchorP.day)) / DAY_MS);
      row.cells.push({
        hour: h,
        localMinute,
        label: isGap && tz === anchorZone ? '—' : p.minute === 0 ? formatTimeLabel(p.hour, 0, hour12) : formatTimeLabel(p.hour, p.minute, hour12),
        status,
        dayShift,
      });
      if (status === 'work') workInHour++;
    }
    if (workInHour === uniq.length) allWorkHours.push(h);
    if (workInHour > bestCount) {
      bestCount = workInHour;
      bestHour = h;
    }
  }

  const windows: OverlapWindow[] = [];
  let runStart: number | null = null;
  for (const h of hours) {
    if (allWorkHours.includes(h)) {
      if (runStart === null) runStart = h;
    } else if (runStart !== null) {
      windows.push({ startHour: runStart, endHour: h, label: `${formatHourLabel(runStart, hour12)}–${formatHourLabel(h, hour12)}` });
      runStart = null;
    }
  }
  if (runStart !== null) {
    windows.push({ startHour: runStart, endHour: 24, label: `${formatHourLabel(runStart, hour12)}–${formatHourLabel(24, hour12)}` });
  }

  for (const tz of uniq) {
    const row = rowMap.get(tz)!;
    row.offsetMinutes = offsets[tz];
    row.offsetLabel = offsetLabel(offsets[tz]);
    row.workCount = row.cells.filter((c) => c.status === 'work').length;
  }

  const anchorParts = partsAt(wallTimeToInstant(dateStr, '12:00', anchorZone).ok ? (wallTimeToInstant(dateStr, '12:00', anchorZone) as { ok: true; ms: number }).ms : d.ms, anchorZone);
  const datePretty = civilPretty(anchorParts);
  const anchorCity = zoneCity(anchorZone);
  let message: string;
  if (windows.length) {
    message = `All ${uniq.length} zones are inside ${wb.startLabel}–${wb.endLabel} working hours at ${windows.map((w) => w.label).join(', ')} (${anchorCity} time).`;
  } else {
    message = `No single hour on ${datePretty} is inside working hours for all ${uniq.length} zones. The closest is ${formatHourLabel(bestHour, hour12)} ${anchorCity} time — ${bestCount} of ${uniq.length} zones inside ${wb.startLabel}–${wb.endLabel}.`;
  }
  if (anchorGapHours) message += ` ${anchorCity} skips one hour on this date because of a daylight saving change.`;

  return {
    ok: true,
    date: dateStr,
    datePretty,
    anchorZone,
    workStart: wb.startLabel,
    workEnd: wb.endLabel,
    rows: uniq.map((tz) => rowMap.get(tz)!),
    allWorkHours,
    windows,
    bestHour,
    bestCount,
    totalZones: uniq.length,
    message,
  };
}

/* ==================== Calendar file (.ics) ==================== */

const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

function icsUtc(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}Z`;
}

export function buildIcs(opts: {
  date: string;
  time: string;
  tz: string;
  durationMinutes?: number;
  title?: string;
  description?: string;
  nowMs?: number;
}): { ok: true; value: string } | { ok: false; message: string } {
  const wall = wallTimeToInstant(opts.date, opts.time, opts.tz);
  if (!wall.ok) return wall;
  const dur = opts.durationMinutes && opts.durationMinutes > 0 ? Math.round(opts.durationMinutes) : 60;
  const start = wall.ms;
  const end = start + dur * 60000;
  const title = opts.title || 'Meeting';
  const desc = opts.description || `Time selected in ${opts.tz} (${opts.date} ${opts.time})`;
  const stamp = opts.nowMs ?? Date.now();
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//codetiny.org//Time Zone Converter//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${icsUtc(start)}-${opts.tz.replace(/[^A-Za-z0-9]/g, '_')}@codetiny.org`,
    `DTSTAMP:${icsUtc(stamp)}`,
    `DTSTART:${icsUtc(start)}`,
    `DTEND:${icsUtc(end)}`,
    `SUMMARY:${icsEscape(title)}`,
    `DESCRIPTION:${icsEscape(desc)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return { ok: true, value: lines.join('\r\n') + '\r\n' };
}

export function icsDownloadName(dateStr: string): string {
  return `meeting-${dateStr}.ics`;
}

/* ==================== Share link params ==================== */

export type ShareState = {
  date: string;
  time: string;
  from: string;
  zones: string[];
  ws: string;
  we: string;
  h12: boolean;
};

export const MAX_ZONES = 16;

export function encodeShareParams(s: ShareState): string {
  const p = new URLSearchParams();
  p.set('d', s.date);
  p.set('t', s.time);
  p.set('from', s.from);
  p.set('z', s.zones.join(','));
  p.set('ws', s.ws);
  p.set('we', s.we);
  if (s.h12) p.set('h12', '1');
  return p.toString();
}

export function decodeShareParams(query: string, fallback: ShareState): ShareState {
  const p = new URLSearchParams(query.replace(/^\?/, ''));
  const out: ShareState = { ...fallback, zones: [...fallback.zones] };
  const d = p.get('d');
  if (d && parseDateString(d).ok) out.date = d;
  const t = p.get('t');
  if (t && parseTimeString(t).ok) out.time = t;
  const from = p.get('from');
  if (from && isValidZone(from)) out.from = from;
  const z = p.get('z');
  if (z !== null && z.trim() !== '') {
    const list: string[] = [];
    for (const raw of z.split(',').slice(0, MAX_ZONES)) {
      const id = resolveZoneInput(raw);
      if (id && !list.includes(id)) list.push(id);
    }
    if (list.length) out.zones = list;
  }
  const ws = p.get('ws');
  if (ws && parseTimeString(ws).ok) out.ws = ws;
  const we = p.get('we');
  if (we && parseTimeString(we).ok) out.we = we;
  out.h12 = p.get('h12') === '1';
  return out;
}

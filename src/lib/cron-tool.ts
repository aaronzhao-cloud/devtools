/**
 * Cron expression parsing, validation, plain-English description and next-run
 * prediction. Pure functions only — no DOM, no Date.now() in the parsers, so it
 * runs identically in the browser and in Node unit tests.
 *
 * Supports the standard 5-field Vixie cron format:
 *   minute hour day-of-month month day-of-week
 * with wildcards, lists such as 1,15, ranges such as 1-5, steps such as
 * star-slash-15 or 1-10/2, month names JAN-DEC, weekday names SUN-SAT, and
 * Sunday as 0 or 7.
 * Macros (@hourly @daily @midnight @weekly @monthly @yearly @annually @reboot)
 * are recognized and expanded to their 5-field equivalents.
 */

export type FieldKey = 'minute' | 'hour' | 'dom' | 'month' | 'dow';
export type FieldMode = 'every' | 'specific' | 'range' | 'step' | 'list';

export interface FieldMeta {
  key: FieldKey;
  label: string;
  min: number;
  max: number;
  unit: string;
  names?: Record<string, number>;
  nameList?: string[];
}

export const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
export const DOW_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

const MONTH_FULL = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const monthNames: Record<string, number> = {};
MONTH_NAMES.forEach((n, i) => (monthNames[n] = i + 1));
const dowNames: Record<string, number> = {};
DOW_NAMES.forEach((n, i) => (dowNames[n] = i));

export const FIELD_META: FieldMeta[] = [
  { key: 'minute', label: 'Minute', min: 0, max: 59, unit: 'minute' },
  { key: 'hour', label: 'Hour', min: 0, max: 23, unit: 'hour' },
  { key: 'dom', label: 'Day of month', min: 1, max: 31, unit: 'day of the month' },
  { key: 'month', label: 'Month', min: 1, max: 12, unit: 'month', names: monthNames, nameList: MONTH_NAMES },
  { key: 'dow', label: 'Day of week', min: 0, max: 7, unit: 'day of the week', names: dowNames, nameList: DOW_NAMES },
];

export const FIELD_BY_KEY: Record<FieldKey, FieldMeta> = Object.fromEntries(FIELD_META.map((f) => [f.key, f])) as Record<FieldKey, FieldMeta>;

/** Non-standard macros accepted by Vixie cron and most Linux distributions. */
export const MACROS: Record<string, { expr: string; description: string }> = {
  '@hourly': { expr: '0 * * * *', description: 'At minute 0 of every hour.' },
  '@daily': { expr: '0 0 * * *', description: 'At 00:00 every day.' },
  '@midnight': { expr: '0 0 * * *', description: 'At 00:00 every day.' },
  '@weekly': { expr: '0 0 * * 0', description: 'At 00:00 on Sunday every week.' },
  '@monthly': { expr: '0 0 1 * *', description: 'At 00:00 on day 1 of every month.' },
  '@yearly': { expr: '0 0 1 1 *', description: 'At 00:00 on January 1 every year.' },
  '@annually': { expr: '0 0 1 1 *', description: 'At 00:00 on January 1 every year.' },
  '@reboot': { expr: '', description: 'Runs once when the system boots — this is not a recurring schedule, so no future run times can be predicted.' },
};

export class CronToolError extends Error {}

export interface ParsedField {
  key: FieldKey;
  label: string;
  raw: string;
  values: number[];
  wildcard: boolean;
  mode: FieldMode;
  friendly: string;
  min: number;
  max: number;
}

export interface CronOk {
  ok: true;
  /** Macro token the input used, if any (lowercase, e.g. "@daily"). */
  macro?: string;
  /** True for @reboot: a one-shot boot event with no recurring schedule. */
  reboot: boolean;
  /** Canonical 5-field expression (names are kept as entered when present). */
  normalized: string;
  fields: ParsedField[];
  description: string;
}

export interface CronErr {
  ok: false;
  field: FieldKey | null;
  error: string;
}

export type CronResult = CronOk | CronErr;

const pad2 = (n: number): string => String(n).padStart(2, '0');

function modeFromRaw(raw: string): FieldMode {
  if (raw === '*') return 'every';
  if (raw.includes('/')) return 'step';
  if (raw.includes('-')) return 'range';
  if (raw.includes(',')) return 'list';
  return 'specific';
}

function nameValue(meta: FieldMeta, tok: string): number | null {
  const upper = tok.toUpperCase();
  if (meta.names && upper in meta.names) return meta.names[upper];
  if (!/^\d+$/.test(tok)) return null;
  const n = Number(tok);
  return n >= meta.min && n <= meta.max ? n : null;
}

function displayValue(meta: FieldMeta, n: number): string {
  if (meta.key === 'month') return MONTH_FULL[n] ?? String(n);
  if (meta.key === 'dow') return DOW_FULL[n % 7] ?? String(n);
  return String(n);
}

function tokenDisplay(meta: FieldMeta, tok: string): string {
  const upper = tok.toUpperCase();
  if (upper === '*') return 'any';
  if (upper.includes('/')) {
    const [base, step] = upper.split('/');
    return base === '*' ? `every ${step} ${meta.unit}s` : `every ${step} from ${tokenDisplay(meta, base)}`;
  }
  if (upper.includes('-')) {
    const [a, b] = upper.split('-');
    return `${displayValue(meta, nameValue(meta, a)!)} to ${displayValue(meta, nameValue(meta, b)!)}`;
  }
  return displayValue(meta, nameValue(meta, tok)!);
}

function fieldFriendly(meta: FieldMeta, text: string, parts: string[]): string {
  if (text === '*') return `Every ${meta.unit}`;
  if (parts.length > 1) return `${meta.unit}s ${parts.map((p) => tokenDisplay(meta, p)).join(', ')}`;
  if (text.includes('/')) return tokenDisplay(meta, text);
  if (text.includes('-')) return `${tokenDisplay(meta, text)} ${meta.unit}s`;
  return `${meta.unit} ${displayValue(meta, nameValue(meta, text)!)}`;
}

function parseField(raw: string, meta: FieldMeta): { ok: true; field: ParsedField } | { ok: false; error: string } {
  const text = raw.trim().toUpperCase();
  if (!text) return { ok: false, error: `Missing a value for the ${meta.label} field.` };

  const badChar = /[^0-9A-Z,*\/\-]/.exec(text);
  if (badChar) {
    return { ok: false, error: `Invalid character “${badChar[0]}” in the ${meta.label} field (allowed: digits, letters, * , - /).` };
  }

  const values = new Set<number>();
  const parts = text.split(',');
  if (parts.some((p) => p === '')) {
    return { ok: false, error: `Empty item in the ${meta.label} field “${raw.trim()}”.` };
  }

  for (const part of parts) {
    const slash = part.split('/');
    if (slash.length > 2) {
      return { ok: false, error: `Too many “/” in the ${meta.label} field “${part}” — use at most one step separator.` };
    }
    const [rangePart, stepPart] = slash;
    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart)) {
        return { ok: false, error: `Step size “${stepPart}” in the ${meta.label} field must be a whole number.` };
      }
      step = Number(stepPart);
      if (step < 1) {
        return { ok: false, error: `Step size can't be 0 in the ${meta.label} field — use a positive number.` };
      }
    }

    let lo: number;
    let hi: number;
    if (rangePart === '*') {
      lo = meta.min;
      hi = meta.max === 7 && meta.key === 'dow' ? 6 : meta.max;
    } else if (rangePart.includes('-')) {
      const range = rangePart.split('-');
      if (range.length !== 2 || range[0] === '' || range[1] === '') {
        return { ok: false, error: `Invalid range “${rangePart}” in the ${meta.label} field.` };
      }
      const av = nameValue(meta, range[0]);
      const bv = nameValue(meta, range[1]);
      if (av === null || bv === null) {
        return { ok: false, error: `Invalid range “${rangePart}” in the ${meta.label} field (allowed ${meta.min}-${meta.max}).` };
      }
      if (av > bv) {
        return { ok: false, error: `Range ${rangePart} in the ${meta.label} field goes backwards — the start must be before the end.` };
      }
      lo = av;
      hi = bv;
    } else {
      const v = nameValue(meta, rangePart);
      if (v === null) {
        return { ok: false, error: `Invalid value “${rangePart}” in the ${meta.label} field (allowed ${meta.min}-${meta.max}${meta.names ? ` or ${Object.keys(meta.names).join('/')}` : ''}).` };
      }
      lo = v;
      hi = stepPart !== undefined ? meta.max : v;
    }
    for (let v = lo; v <= hi; v += step) values.add(meta.key === 'dow' && v === 7 ? 0 : v);
  }

  if (!values.size) {
    return { ok: false, error: `No valid values matched in the ${meta.label} field.` };
  }

  const friendly = fieldFriendly(meta, text, parts);

  return {
    ok: true,
    field: {
      key: meta.key,
      label: meta.label,
      raw: text,
      values: [...values].sort((a, b) => a - b),
      wildcard: text === '*',
      mode: modeFromRaw(text),
      friendly,
      min: meta.min,
      max: meta.max,
    },
  };
}

function describe(result: CronOk): string {
  const [minute, hour, dom, month, dow] = result.fields;
  const allWild = result.fields.every((f) => f.wildcard);
  if (allWild) return 'Every minute';

  const minRaw = minute.raw;
  const hourRaw = hour.raw;
  const bits: string[] = [];

  if (/^\d+$/.test(minRaw) && hourRaw.includes(',')) {
    const times = hour.values.map((h) => `${pad2(h)}:${pad2(Number(minRaw))}`);
    bits.push(`At ${times.join(' and ')}`);
  } else if (/^\d+$/.test(minRaw) && /^\d+$/.test(hourRaw)) {
    bits.push(`At ${pad2(Number(hourRaw))}:${pad2(Number(minRaw))}`);
  } else if (minRaw === '*' && hourRaw === '*') {
    bits.push('Every minute');
  } else if (minRaw.startsWith('*/') && hourRaw === '*') {
    bits.push(`Every ${minRaw.slice(2)} minutes`);
  } else if (/^\d+$/.test(minRaw) && hourRaw.startsWith('*/')) {
    bits.push(`At minute ${minRaw}, every ${hourRaw.slice(2)} hours`);
  } else if (/^\d+$/.test(minRaw) && hourRaw === '*') {
    bits.push(`At minute ${minRaw} of every hour`);
  } else {
    bits.push(minute.friendly);
    bits.push('past ' + hour.friendly);
  }

  if (!dom.wildcard) bits.push('on day ' + dom.raw + ' of the month');
  if (!month.wildcard) bits.push('in ' + month.raw.split(',').map((t) => tokenDisplay(FIELD_BY_KEY.month, t)).join(', '));
  if (!dow.wildcard) {
    if (dow.raw === '1-5') {
      bits.push('Monday through Friday');
    } else if (dow.raw === '0,6' || dow.raw === '6,0') {
      bits.push('Saturday and Sunday');
    } else {
      bits.push('on ' + dow.raw.split(',').map((t) => tokenDisplay(FIELD_BY_KEY.dow, t)).join(', '));
    }
  }

  return bits.join(', ').replace(/^./, (c) => c.toUpperCase());
}

/**
 * Parse and validate a cron expression or macro. Returns a structured result
 * with the normalized 5-field form, per-field breakdown and plain-English text.
 */
export function parseCronExpression(input: string): CronResult {
  const trimmed = (input ?? '').trim();
  if (!trimmed) {
    return { ok: false, field: null, error: 'Paste a cron expression or pick a preset to see what it does.' };
  }

  if (trimmed.startsWith('@')) {
    const macro = trimmed.toLowerCase();
    const macroDef = MACROS[macro];
    if (!macroDef) {
      return { ok: false, field: null, error: `Unrecognized macro “${trimmed}”. Known macros: ${Object.keys(MACROS).join(', ')}.` };
    }
    if (macro === '@reboot') {
      return { ok: true, reboot: true, macro, normalized: '@reboot', fields: [], description: macroDef.description };
    }
    const inner = parseFiveFields(macroDef.expr);
    if (!inner.ok) return inner;
    inner.macro = macro;
    inner.reboot = false;
    inner.description = macroDef.description;
    return inner;
  }

  const parts = trimmed.split(/\s+/);
  if (parts.length !== 5) {
    return {
      ok: false,
      field: null,
      error: `Expected 5 fields (minute hour day-of-month month day-of-week) but found ${parts.length}${parts.length > 5 ? ' — this tool uses the standard 5-field Unix format, not 6-field Quartz/Spring cron.' : ''}.`,
    };
  }
  return parseFiveFields(trimmed);
}

function parseFiveFields(expr: string): CronResult {
  const parts = expr.trim().split(/\s+/);
  const fields: ParsedField[] = [];
  for (let i = 0; i < FIELD_META.length; i++) {
    const res = parseField(parts[i], FIELD_META[i]);
    if (!res.ok) return { ok: false, field: FIELD_META[i].key, error: res.error };
    fields.push(res.field);
  }
  const result: CronOk = {
    ok: true,
    reboot: false,
    normalized: fields.map((f) => f.raw).join(' '),
    fields,
    description: '',
  };
  result.description = describe(result);
  return result;
}

export interface NextRun {
  date: Date;
  local: string;
  relative: string;
}

export interface NextRunsOk {
  ok: true;
  runs: NextRun[];
  normalized: string;
}

/** Format a Date in the browser local timezone: "Mon, 2026-12-29 09:00". */
export function formatLocalCronDate(d: Date): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return `${days[d.getDay()]}, ${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** Human relative offset, e.g. "in 2 hours", "in 3 days", "just now". */
export function relativeFromNow(target: Date, now: Date = new Date()): string {
  const diffMs = target.getTime() - now.getTime();
  const abs = Math.abs(diffMs);
  const units: [number, string][] = [
    [31557600000, 'year'],
    [2592000000, 'month'],
    [86400000, 'day'],
    [3600000, 'hour'],
    [60000, 'minute'],
    [1000, 'second'],
  ];
  for (const [ms, name] of units) {
    if (abs >= ms) {
      const n = Math.round(abs / ms);
      const word = `${n} ${name}${n === 1 ? '' : 's'}`;
      return diffMs >= 0 ? `in ${word}` : `${word} ago`;
    }
  }
  return 'just now';
}

function matchesDate(fields: ParsedField[], d: Date): boolean {
  const [minute, hour, dom, month, dow] = fields;
  if (!minute.values.includes(d.getMinutes())) return false;
  if (!hour.values.includes(d.getHours())) return false;
  if (!month.values.includes(d.getMonth() + 1)) return false;
  const domOk = dom.values.includes(d.getDate());
  const dowOk = dow.values.includes(d.getDay());
  if (dom.wildcard && dow.wildcard) return true;
  if (dom.wildcard) return dowOk;
  if (dow.wildcard) return domOk;
  return domOk || dowOk;
}

/**
 * Predict the next `count` run times strictly after `from` (local timezone,
 * minute precision). Searches at most 5 years ahead.
 */
export function nextRuns(
  expr: string,
  from: Date = new Date(),
  count = 5,
): NextRunsOk | CronErr {
  const parsed = parseCronExpression(expr);
  if (!parsed.ok) return parsed;
  if (parsed.reboot) {
    return { ok: false, field: null, error: '@reboot runs once at boot and has no recurring future schedule to preview.' };
  }
  const fields = parsed.fields;
  const runs: NextRun[] = [];
  let t = Math.floor(from.getTime() / 60000) * 60000 + 60000;
  const limit = t + 60 * 1000 * 60 * 24 * 366 * 5;
  let guard = 0;
  while (t <= limit && runs.length < count) {
    const d = new Date(t);
    if (matchesDate(fields, d)) {
      runs.push({ date: d, local: formatLocalCronDate(d), relative: relativeFromNow(d, from) });
    }
    t += 60000;
    if (++guard > 2_700_000) break;
  }
  if (!runs.length) {
    return { ok: false, field: null, error: 'No matching time in the next 5 years — check the day/month combination (e.g. February 31 never occurs).' };
  }
  return { ok: true, runs, normalized: parsed.normalized };
}

/** Plain-English description for an expression; falls back to the error text. */
export function describeCronExpression(expr: string): string {
  const res = parseCronExpression(expr);
  return res.ok ? res.description : res.error;
}

// ---------------------------------------------------------------------------
// Visual builder state (kept in sync with the expression both ways)
// ---------------------------------------------------------------------------

export interface FieldBuilder {
  mode: FieldMode;
  /** Free value: specific = "9", range = "9-17", step = "15", list = "1,15". */
  value: string;
}

export interface CronBuilder {
  minute: FieldBuilder;
  hour: FieldBuilder;
  dom: FieldBuilder;
  month: FieldBuilder;
  dow: FieldBuilder;
}

export const DEFAULT_BUILDER: CronBuilder = {
  minute: { mode: 'specific', value: '0' },
  hour: { mode: 'specific', value: '9' },
  dom: { mode: 'every', value: '*' },
  month: { mode: 'every', value: '*' },
  dow: { mode: 'range', value: '1-5' },
};

function builderFromField(field: ParsedField): FieldBuilder {
  if (field.mode === 'every') return { mode: 'every', value: '*' };
  if (field.mode === 'step') {
    const slash = field.raw.split('/');
    return { mode: 'step', value: slash[1] ?? '1' };
  }
  if (field.mode === 'range') return { mode: 'range', value: field.raw };
  if (field.mode === 'list') return { mode: 'list', value: field.raw };
  return { mode: 'specific', value: field.raw };
}

/** Derive builder state from a successfully parsed result. */
export function builderFromResult(res: CronOk): CronBuilder {
  const [minute, hour, dom, month, dow] = res.fields;
  return {
    minute: builderFromField(minute),
    hour: builderFromField(hour),
    dom: builderFromField(dom),
    month: builderFromField(month),
    dow: builderFromField(dow),
  };
}

/** Turn a builder state back into a 5-field expression. Throws on bad values. */
export function builderToExpression(builder: CronBuilder): string {
  const keys: FieldKey[] = ['minute', 'hour', 'dom', 'month', 'dow'];
  const out: string[] = [];
  for (const key of keys) {
    const meta = FIELD_BY_KEY[key];
    const b = builder[key];
    let raw: string;
    switch (b.mode) {
      case 'every':
        raw = '*';
        break;
      case 'step':
        raw = `*/${b.value.trim()}`;
        break;
      case 'range':
        raw = b.value.trim();
        break;
      case 'list':
        raw = b.value.trim();
        break;
      default:
        raw = b.value.trim();
    }
    const check = parseField(raw, meta);
    if (!check.ok) throw new CronToolError(check.error);
    out.push(check.field.raw);
  }
  return out.join(' ');
}

/** Ready-made presets shown as chips above the editor. */
export const PRESETS: { label: string; expr: string; description: string }[] = [
  { label: 'Every minute', expr: '* * * * *', description: 'Every minute' },
  { label: 'Every 5 minutes', expr: '*/5 * * * *', description: 'Every 5 minutes' },
  { label: 'Every 15 minutes', expr: '*/15 * * * *', description: 'Every 15 minutes' },
  { label: 'Hourly', expr: '0 * * * *', description: 'At minute 0 of every hour' },
  { label: 'Daily midnight', expr: '0 0 * * *', description: 'At 00:00 every day' },
  { label: 'Daily 9 AM', expr: '0 9 * * *', description: 'At 09:00 every day' },
  { label: 'Weekdays 9 AM', expr: '0 9 * * 1-5', description: 'At 09:00, Monday through Friday' },
  { label: 'Weekly Monday 9 AM', expr: '0 9 * * 1', description: 'At 09:00 every Monday' },
  { label: '1st of the month', expr: '0 0 1 * *', description: 'At 00:00 on day 1 of every month' },
  { label: 'Every 6 hours', expr: '0 */6 * * *', description: 'At minute 0, every 6 hours' },
  { label: 'Twice a day', expr: '0 9,18 * * *', description: 'At 09:00 and 18:00 every day' },
  { label: 'Weekends', expr: '0 10 * * 0,6', description: 'At 10:00 on Saturday and Sunday' },
];

/** Default expression loaded on first paint, so the first screen shows a real result. */
export const DEFAULT_EXPRESSION = '0 9 * * 1-5';

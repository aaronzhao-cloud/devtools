// Pure helpers for developer & testing tools: cron expressions, lorem ipsum,
// chmod permissions, mock data and htpasswd hashes. No DOM in this file.
import { md5Bytes, uuidV4 } from './web-tools.ts';
import bcrypt from 'bcryptjs';

/* ======================= Cron expressions ======================= */

const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DOW_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

type CronField = { values: Set<number>; wildcard: boolean; raw: string };

type ParsedCron = { minute: CronField; hour: CronField; dom: CronField; month: CronField; dow: CronField };

function parseCronField(raw: string, min: number, max: number, names?: Record<string, number>, label = 'field'): { ok: true; field: CronField } | { ok: false; message: string } {
  const text = raw.trim().toUpperCase();
  if (!text) return { ok: false, message: 'Missing ' + label + '.' };
  const wildcard = text === '*' || text.startsWith('*/');
  const values = new Set<number>();
  const num = (tok: string): number | null => {
    if (names && tok in names) return names[tok];
    if (!/^\d+$/.test(tok)) return null;
    const n = Number(tok);
    return n >= min && n <= max ? n : null;
  };
  for (const part of text.split(',')) {
    if (!part) return { ok: false, message: `Empty item in ${label} "${raw}".` };
    const [rangePart, stepPart, extra] = part.split('/');
    if (extra !== undefined) return { ok: false, message: `Too many "/" in ${label} "${part}".` };
    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart) || Number(stepPart) < 1) return { ok: false, message: `Invalid step "${stepPart}" in ${label}.` };
      step = Number(stepPart);
    }
    let lo: number;
    let hi: number;
    if (rangePart === '*') {
      lo = min;
      hi = max;
    } else if (rangePart.includes('-')) {
      const [a, b] = rangePart.split('-');
      const av = num(a);
      const bv = num(b);
      if (av === null || bv === null) return { ok: false, message: `Invalid range "${rangePart}" in ${label}.` };
      if (av > bv) return { ok: false, message: `Range ${rangePart} in ${label} goes backwards.` };
      lo = av;
      hi = bv;
    } else {
      const v = num(rangePart);
      if (v === null) return { ok: false, message: `Invalid value "${rangePart}" in ${label} (allowed ${min}-${max}).` };
      lo = v;
      hi = stepPart !== undefined ? max : v;
    }
    for (let v = lo; v <= hi; v += step) values.add(v);
  }
  if (values.has(7) && max === 7) {
    values.delete(7);
    values.add(0);
  }
  if (!values.size) return { ok: false, message: 'No values matched in ' + label + '.' };
  return { ok: true, field: { values, wildcard, raw: text } };
}

export function parseCron(expr: string): { ok: true; parsed: ParsedCron; normalized: string } | { ok: false; message: string } {
  const parts = expr.trim().split(/\s+/).filter(Boolean);
  if (parts.length !== 5) return { ok: false, message: 'Cron needs exactly 5 fields: minute hour day-of-month month day-of-week.' };
  const months: Record<string, number> = {};
  MONTH_NAMES.forEach((n, idx) => (months[n] = idx + 1));
  const days: Record<string, number> = {};
  DOW_NAMES.forEach((n, idx) => (days[n] = idx));
  const minute = parseCronField(parts[0], 0, 59, undefined, 'minute');
  if (!minute.ok) return minute;
  const hour = parseCronField(parts[1], 0, 23, undefined, 'hour');
  if (!hour.ok) return hour;
  const dom = parseCronField(parts[2], 1, 31, undefined, 'day-of-month');
  if (!dom.ok) return dom;
  const month = parseCronField(parts[3], 1, 12, months, 'month');
  if (!month.ok) return month;
  const dow = parseCronField(parts[4], 0, 7, days, 'day-of-week');
  if (!dow.ok) return dow;
  return {
    ok: true,
    parsed: { minute: minute.field, hour: hour.field, dom: dom.field, month: month.field, dow: dow.field },
    normalized: parts.join(' '),
  };
}

function matchesCronDate(p: ParsedCron, d: Date): boolean {
  if (!p.minute.values.has(d.getMinutes())) return false;
  if (!p.hour.values.has(d.getHours())) return false;
  if (!p.month.values.has(d.getMonth() + 1)) return false;
  const domOk = p.dom.values.has(d.getDate());
  const dowOk = p.dow.values.has(d.getDay());
  if (p.dom.wildcard && p.dow.wildcard) return true;
  if (p.dom.wildcard) return dowOk;
  if (p.dow.wildcard) return domOk;
  return domOk || dowOk;
}

/** Next `count` run times strictly after `from` (local timezone, minute precision). */
export function cronNextRuns(expr: string, from: Date, count = 5): { ok: true; value: Date[] } | { ok: false; message: string } {
  const res = parseCron(expr);
  if (!res.ok) return res;
  const p = res.parsed;
  const out: Date[] = [];
  let t = Math.floor(from.getTime() / 60000) * 60000 + 60000;
  const limit = t + 60 * 1000 * 60 * 24 * 366 * 5; // search up to 5 years
  let guard = 0;
  while (t <= limit && out.length < count) {
    const d = new Date(t);
    if (matchesCronDate(p, d)) out.push(d);
    t += 60000;
    if (++guard > 2_700_000) break;
  }
  if (!out.length) return { ok: false, message: 'No matching time found in the next 5 years — check the day/month combination.' };
  return { ok: true, value: out };
}

const pad2 = (n: number) => String(n).padStart(2, '0');
export function formatCronDate(d: Date): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return `${days[d.getDay()]}, ${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

const DAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_FULL = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function describePart(raw: string, unit: string, names?: string[]): string {
  const t = raw.toUpperCase();
  if (t === '*') return 'every ' + unit;
  if (t.startsWith('*/')) return `every ${Number(t.slice(2))} ${unit}s`;
  if (names && /^[A-Z]+$/.test(t)) return names[Number(t)] ?? t;
  if (t.includes('-')) return `${unit} ${t.replace('-', ' to ')}`;
  if (t.includes(',')) return `${unit}s ${t.replace(/,/g, ', ')}`;
  return `${unit} ${t}`;
}

function friendlyDow(raw: string): string {
  const t = raw.toUpperCase();
  const conv = (tok: string) => {
    const idx = DOW_NAMES.indexOf(tok);
    if (idx >= 0) return DAY_FULL[idx];
    if (/^\d+$/.test(tok)) return DAY_FULL[Number(tok) % 7];
    return tok;
  };
  if (t === '1-5') return 'Monday-Friday';
  if (t === '0,6' || t === '6,0') return 'Saturday and Sunday';
  const [base, step] = t.split('/');
  const parts = base.split('-');
  if (parts.length === 2) {
    const lo = conv(parts[0]);
    const hi = conv(parts[1]);
    return step ? `every ${step} days from ${lo} to ${hi}` : `${lo}-${hi}`;
  }
  return t.split(',').map(conv).join(', ');
}

function friendlyMonth(raw: string): string {
  return raw
    .toUpperCase()
    .split(',')
    .map((tok) => {
      const idx = MONTH_NAMES.indexOf(tok);
      if (idx >= 0) return MONTH_FULL[idx + 1];
      if (/^\d+$/.test(tok) && Number(tok) >= 1 && Number(tok) <= 12) return MONTH_FULL[Number(tok)];
      return tok;
    })
    .join(', ');
}

export function describeCron(expr: string): string {
  const res = parseCron(expr);
  if (!res.ok) return res.message;
  const p = res.parsed;
  const min = p.minute.raw;
  const hour = p.hour.raw;
  if (min === '*' && hour === '*' && p.dom.wildcard && p.month.wildcard && p.dow.wildcard) return 'Every minute';
  const bits: string[] = [];
  if (/^\d+$/.test(min) && /^\d+$/.test(hour)) {
    bits.push(`At ${pad2(Number(hour))}:${pad2(Number(min))}`);
  } else {
    bits.push(describePart(min, 'minute'));
    bits.push('past ' + describePart(hour, 'hour'));
  }
  if (!p.dom.wildcard) bits.push('on day ' + p.dom.raw + ' of the month');
  if (!p.month.wildcard) bits.push('in ' + friendlyMonth(p.month.raw));
  if (!p.dow.wildcard) bits.push('on ' + friendlyDow(p.dow.raw));
  let text = bits.join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/* ======================= Lorem ipsum ======================= */

export const LOREM_WORDS =
  'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum'.split(' ');

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const capWord = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

export function loremIpsum(opts: { paragraphs?: number; sentences?: number; words?: number; html?: boolean; startWithLorem?: boolean; rng?: Rng } = {}): string {
  const paragraphs = Math.min(50, Math.max(1, Math.floor(opts.paragraphs ?? 3)));
  const sentences = Math.min(20, Math.max(1, Math.floor(opts.sentences ?? 4)));
  const wordsPer = Math.min(30, Math.max(3, Math.floor(opts.words ?? 8)));
  const rng = opts.rng ?? Math.random;
  const startWith = opts.startWithLorem !== false;
  const pick = () => LOREM_WORDS[Math.floor(rng() * LOREM_WORDS.length)];
  const outParas: string[] = [];
  let first = startWith;
  for (let p = 0; p < paragraphs; p++) {
    const outSentences: string[] = [];
    for (let s = 0; s < sentences; s++) {
      let words: string[] = [];
      if (first) {
        words = LOREM_WORDS.slice(0, Math.min(wordsPer, 8));
        first = false;
      } else {
        for (let w = 0; w < wordsPer; w++) words.push(pick());
      }
      outSentences.push(capWord(words.join(' ')) + '.');
    }
    outParas.push(outSentences.join(' '));
  }
  if (opts.html) return outParas.map((p) => '<p>' + p + '</p>').join('\n');
  return outParas.join('\n\n');
}

/* ======================= chmod permissions ======================= */

export type PermResult = {
  octal: string;
  symbolic: string;
  command: string;
  special: string[];
  bits: { owner: string; group: string; other: string };
};

function rwx(bits: number): string {
  return (bits & 4 ? 'r' : '-') + (bits & 2 ? 'w' : '-') + (bits & 1 ? 'x' : '-');
}

export function permFromOctal(input: string): { ok: true; value: PermResult } | { ok: false; message: string } {
  const clean = input.trim().replace(/^0o/i, '');
  if (!clean) return { ok: false, message: 'Enter an octal mode like 755 or 0644.' };
  if (!/^[0-7]{3,4}$/.test(clean)) return { ok: false, message: 'Use 3 or 4 octal digits (0-7), e.g. 755 or 4755.' };
  const digits = clean.padStart(4, '0');
  const special = Number(digits[0]);
  const o = Number(digits[1]);
  const g = Number(digits[2]);
  const u = Number(digits[3]);
  let owner = rwx(o);
  let group = rwx(g);
  let other = rwx(u);
  const specialNames: string[] = [];
  if (special & 4) {
    owner = owner.slice(0, 2) + (owner[2] === 'x' ? 's' : 'S');
    specialNames.push('setuid');
  }
  if (special & 2) {
    group = group.slice(0, 2) + (group[2] === 'x' ? 's' : 'S');
    specialNames.push('setgid');
  }
  if (special & 1) {
    other = other.slice(0, 2) + (other[2] === 'x' ? 't' : 'T');
    specialNames.push('sticky');
  }
  const symbolic = owner + group + other;
  return {
    ok: true,
    value: {
      octal: digits,
      symbolic,
      command: 'chmod ' + digits.replace(/^0(?=[0-7]{3}$)/, '') + ' path',
      special: specialNames,
      bits: { owner, group, other },
    },
  };
}

export function octalFromPermission(p: { suid?: boolean; sgid?: boolean; sticky?: boolean; owner: number; group: number; other: number }): string {
  const special = (p.suid ? 4 : 0) | (p.sgid ? 2 : 0) | (p.sticky ? 1 : 0);
  const d = special.toString() + p.owner.toString() + p.group.toString() + p.other.toString();
  return d.replace(/^0(?=[0-7]{3}$)/, '');
}

/* ======================= Mock data generator ======================= */

export type MockDataset = 'users' | 'products' | 'orders' | 'companies';

export const MOCK_DATASETS: Array<{ id: MockDataset; label: string }> = [
  { id: 'users', label: 'Users' },
  { id: 'products', label: 'Products' },
  { id: 'orders', label: 'Orders' },
  { id: 'companies', label: 'Companies' },
];

const FIRST = ['Ava', 'Liam', 'Mia', 'Noah', 'Zoe', 'Ethan', 'Chloe', 'Leo', 'Nora', 'Owen', 'Ivy', 'Mason', 'Ruby', 'Caleb', 'Hazel', 'Julian'];
const LAST = ['Smith', 'Johnson', 'Chen', 'Patel', 'Garcia', 'Kim', 'Brown', 'Miller', 'Davis', 'Wilson', 'Nguyen', 'Taylor', 'Moore', 'Clark', 'Lewis', 'Walker'];
const CITIES: Array<[string, string]> = [['New York', 'US'], ['London', 'GB'], ['Berlin', 'DE'], ['Toronto', 'CA'], ['Sydney', 'AU'], ['Singapore', 'SG'], ['Tokyo', 'JP'], ['Paris', 'FR'], ['Amsterdam', 'NL'], ['Austin', 'US']];
const JOBS = ['Software Engineer', 'Product Manager', 'QA Engineer', 'Data Analyst', 'UX Designer', 'DevOps Engineer', 'Support Specialist', 'Technical Writer'];
const COMPANIES = ['Acme Labs', 'Northwind Tech', 'Blue Harbor', 'Pixel Forge', 'Cedar Systems', 'Orbit Cloud', 'Brightline', 'Kestrel Data'];
const PRODUCTS = ['Wireless Mouse', 'Mechanical Keyboard', 'USB-C Hub', '4K Monitor', 'Noise-Cancelling Headphones', 'Laptop Stand', 'Webcam 1080p', 'Portable SSD 1TB', 'Desk Lamp', 'Bluetooth Speaker', 'Charging Cable', 'Ergonomic Chair'];
const CATEGORIES = ['Accessories', 'Electronics', 'Office', 'Audio', 'Storage'];
const ORDER_STATUS = ['pending', 'paid', 'shipped', 'delivered', 'refunded'];
const INDUSTRIES = ['SaaS', 'Fintech', 'E-commerce', 'Healthcare', 'Education', 'Logistics'];

const pad = (n: number, len = 3) => String(n).padStart(len, '0');
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function generateMockData(dataset: MockDataset, count = 10, seed = 42): Array<Record<string, unknown>> {
  const n = Math.min(1000, Math.max(1, Math.floor(count)));
  const rng = mulberry32(seed);
  const int = (lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];
  const date = () => new Date(Date.UTC(2024, 0, 1) + int(0, 365 * 2) * 86400000 + int(0, 86399) * 1000).toISOString();
  const rows: Array<Record<string, unknown>> = [];
  for (let i = 1; i <= n; i++) {
    const first = pick(FIRST);
    const last = pick(LAST);
    const [city, country] = pick(CITIES);
    if (dataset === 'users') {
      rows.push({
        id: i,
        uuid: uuidV4()[0],
        firstName: first,
        lastName: last,
        email: `${first.toLowerCase()}.${last.toLowerCase()}${i}@example.com`,
        phone: `+1-555-${pad(int(100, 999))}-${pad(int(1000, 9999), 4)}`,
        jobTitle: pick(JOBS),
        company: pick(COMPANIES),
        city,
        country,
        isActive: rng() > 0.25,
        createdAt: date(),
      });
    } else if (dataset === 'products') {
      const name = pick(PRODUCTS);
      rows.push({
        id: i,
        sku: `SKU-${pad(i, 5)}`,
        name,
        slug: slug(name),
        category: pick(CATEGORIES),
        price: Math.round((5 + rng() * 300) * 100) / 100,
        stock: int(0, 500),
        rating: Math.round((2.5 + rng() * 2.5) * 10) / 10,
        inStock: rng() > 0.15,
        createdAt: date(),
      });
    } else if (dataset === 'orders') {
      const product = pick(PRODUCTS);
      const quantity = int(1, 5);
      const price = Math.round((5 + rng() * 200) * 100) / 100;
      rows.push({
        id: i,
        orderId: `ORD-${2026}${pad(i, 5)}`,
        customerName: `${first} ${last}`,
        email: `${first.toLowerCase()}.${last.toLowerCase()}${i}@example.com`,
        product,
        quantity,
        unitPrice: price,
        total: Math.round(price * quantity * 100) / 100,
        status: pick(ORDER_STATUS),
        createdAt: date(),
      });
    } else {
      const name = pick(COMPANIES) + ' ' + int(1, 99);
      rows.push({
        id: i,
        name,
        domain: slug(name) + '.example.com',
        industry: pick(INDUSTRIES),
        employees: int(5, 5000),
        country,
        founded: int(1985, 2024),
        annualRevenueUsd: int(50000, 50000000),
        isPublic: rng() > 0.8,
        createdAt: date(),
      });
    }
  }
  return rows;
}

/* ======================= htpasswd hashes ======================= */

export function sha1Bytes(bytes: Uint8Array): Uint8Array {
  const len = bytes.length;
  const bitLen = len * 8;
  const padded = new Uint8Array((((len + 9 + 63) >> 6) << 6));
  padded.set(bytes);
  padded[len] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(padded.length - 4, bitLen >>> 0, false);
  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Int32Array(80);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getInt32(off + i * 4, false);
    for (let i = 16; i < 80; i++) {
      const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
      w[i] = (x << 1) | (x >>> 31);
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    for (let i = 0; i < 80; i++) {
      let f = 0;
      let k = 0;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) | 0;
      e = d;
      d = c;
      c = (b << 30) | (b >>> 2);
      b = a;
      a = temp;
    }
    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
  }
  const out = new Uint8Array(20);
  const ov = new DataView(out.buffer);
  ov.setInt32(0, h0, false);
  ov.setInt32(4, h1, false);
  ov.setInt32(8, h2, false);
  ov.setInt32(12, h3, false);
  ov.setInt32(16, h4, false);
  return out;
}

export function bytesToB64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

const APR1_ALPHABET = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
function to64(v: number, n: number): string {
  let out = '';
  for (let i = 0; i < n; i++) {
    out += APR1_ALPHABET[v & 0x3f];
    v >>>= 6;
  }
  return out;
}

/** Apache APR1 (MD5-crypt) hash, the default for `htpasswd -m`. */
export function apr1Hash(password: string, salt: string): string {
  const s = salt.slice(0, 8);
  const enc = new TextEncoder();
  const pw = enc.encode(password);
  const sb = enc.encode(s);
  const magic = enc.encode('$apr1$');
  const md = (parts: Uint8Array[]) => md5Bytes(concatBytes(parts));
  const mixed = md([pw, sb, pw]);
  // Context starts as password + magic + salt, then mixed digest chunks and bit-loop bytes.
  const parts: Uint8Array[] = [pw, magic, sb];
  for (let pl = pw.length; pl > 0; pl -= 16) parts.push(pl > 16 ? mixed : mixed.slice(0, pl));
  const pwFirst = pw.length ? pw.slice(0, 1) : new Uint8Array([0]);
  for (let i = pw.length; i; i >>= 1) parts.push(i & 1 ? new Uint8Array([0]) : pwFirst);
  let final = md(parts);
  for (let i = 0; i < 1000; i++) {
    const round: Uint8Array[] = [];
    round.push(i & 1 ? pw : final);
    if (i % 3) round.push(sb);
    if (i % 7) round.push(pw);
    round.push(i & 1 ? final : pw);
    final = md(round);
  }
  const f = final;
  let out = '';
  const enc3 = (a: number, b: number, c: number, n: number) => {
    out += to64((f[a] << 16) | (f[b] << 8) | f[c], n);
  };
  enc3(0, 6, 12, 4);
  enc3(1, 7, 13, 4);
  enc3(2, 8, 14, 4);
  enc3(3, 9, 15, 4);
  enc3(4, 10, 5, 4);
  out += to64(f[11], 2);
  return '$apr1$' + s + '$' + out;
}

export function sha1Crypt(password: string): string {
  return '{SHA}' + bytesToB64(sha1Bytes(new TextEncoder().encode(password)));
}

export function bcryptHash(password: string, rounds = 10): string {
  const cost = Math.min(12, Math.max(4, Math.floor(rounds)));
  const h = bcrypt.hashSync(password, cost);
  // Apache htpasswd expects the $2y$ prefix for bcrypt; $2b$ is the same algorithm.
  return h.replace(/^\$2[ab]\$/, '$2y$');
}

export function htpasswdLine(username: string, password: string, algo: 'apr1' | 'sha1' | 'bcrypt', salt?: string, cost = 10): { ok: true; value: string } | { ok: false; message: string } {
  const user = username.trim();
  if (!user) return { ok: false, message: 'Enter a username first.' };
  if (/[\s:]/.test(user)) return { ok: false, message: 'Usernames cannot contain spaces or colons.' };
  if (!password) return { ok: false, message: 'Enter a password first.' };
  if (algo === 'sha1') return { ok: true, value: user + ':' + sha1Crypt(password) };
  if (algo === 'bcrypt') return { ok: true, value: user + ':' + bcryptHash(password, cost) };
  const s = salt && salt.length >= 4 ? salt.slice(0, 8) : randomSalt(8);
  return { ok: true, value: user + ':' + apr1Hash(password, s) };
}

export function randomSalt(len = 8): string {
  const bytes = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < len; i++) bytes[i] = Math.floor(Math.random() * 256);
  let s = '';
  for (let i = 0; i < len; i++) s += APR1_ALPHABET[bytes[i] % 64];
  return s;
}
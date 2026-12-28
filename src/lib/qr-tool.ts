import qrcode from 'qrcode-generator';

// qrcode-generator's default byte encoder masks code units to 8 bits; use real UTF-8
qrcode.stringToBytes = ((s: string) => Array.from(new TextEncoder().encode(s))) as typeof qrcode.stringToBytes;

export type QrEc = 'L' | 'M' | 'Q' | 'H';
export type QrContentType = 'url' | 'text' | 'wifi' | 'vcard' | 'email' | 'sms' | 'tel' | 'geo' | 'event';

export const QR_EC_LEVELS: Array<{ value: QrEc; recovery: string; hint: string }> = [
  { value: 'L', recovery: '7%', hint: 'Smallest pattern — best for clean digital screens' },
  { value: 'M', recovery: '15%', hint: 'Balanced — good default for screens and print' },
  { value: 'Q', recovery: '25%', hint: 'More resilient — small print or rough handling' },
  { value: 'H', recovery: '30%', hint: 'Maximum recovery — use with a logo' },
];

export const QR_CONTENT_TYPES: Array<{ id: QrContentType; label: string; hint: string }> = [
  { id: 'url', label: 'URL', hint: 'Open a website' },
  { id: 'text', label: 'Text', hint: 'Any plain text, UTF-8 and emoji' },
  { id: 'wifi', label: 'Wi-Fi', hint: 'Join a network without typing the password' },
  { id: 'vcard', label: 'vCard', hint: 'Save contact details in one scan' },
  { id: 'email', label: 'Email', hint: 'Start a pre-filled email' },
  { id: 'sms', label: 'SMS', hint: 'Pre-fill a text message' },
  { id: 'tel', label: 'Phone', hint: 'Dial a number' },
  { id: 'geo', label: 'Location', hint: 'Open map coordinates' },
  { id: 'event', label: 'Event', hint: 'Add a calendar event' },
];

export type QrFields = {
  url?: string;
  text?: string;
  ssid?: string;
  wifiPassword?: string;
  wifiEnc?: string;
  wifiHidden?: boolean;
  firstName?: string;
  lastName?: string;
  org?: string;
  jobTitle?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
  note?: string;
  emailTo?: string;
  emailSubject?: string;
  emailBody?: string;
  smsPhone?: string;
  smsMessage?: string;
  tel?: string;
  lat?: string;
  lng?: string;
  eventTitle?: string;
  eventStart?: string;
  eventEnd?: string;
  eventLocation?: string;
  eventDescription?: string;
};

export type PayloadResult = { ok: true; text: string } | { ok: false; error: string };

const trim = (v: string | undefined | null): string => (v ?? '').trim();

// ---- payload builders ------------------------------------------------------

export function normalizeUrl(raw: string): PayloadResult {
  const v = trim(raw);
  if (!v) return { ok: false, error: 'Enter a URL, or switch to Text for anything else.' };
  if (/\s/.test(v)) return { ok: false, error: 'URLs cannot contain spaces. Encode them as %20 or switch to Text.' };
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : 'https://' + v;
  return { ok: true, text: withScheme };
}

/** Escape a value for the WIFI: QR payload spec (MECARD-style: \\ ; , : "). */
export function wifiEscape(v: string): string {
  return v.replace(/([\\;,":])/g, '\\$1');
}

export function isEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
}

/** vCard 3.0 text escaping: backslash, newline, comma, semicolon. */
export function vcardEscape(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

export function vcardPayload(f: QrFields): PayloadResult {
  const first = trim(f.firstName);
  const last = trim(f.lastName);
  const org = trim(f.org);
  const title = trim(f.jobTitle);
  const phone = trim(f.phone);
  const email = trim(f.email);
  const site = trim(f.website);
  const address = trim(f.address);
  const note = trim(f.note);
  if (!first && !last) return { ok: false, error: 'Enter at least a first or last name for the contact.' };
  if (email && !isEmail(email)) return { ok: false, error: 'Enter a valid email address, like name@example.com, or leave it blank.' };
  const fn = [first, last].filter(Boolean).join(' ');
  const lines: string[] = ['BEGIN:VCARD', 'VERSION:3.0'];
  lines.push(`N:${vcardEscape(last)};${vcardEscape(first)};;;`);
  lines.push(`FN:${vcardEscape(fn)}`);
  if (org) lines.push(`ORG:${vcardEscape(org)}`);
  if (title) lines.push(`TITLE:${vcardEscape(title)}`);
  if (phone) lines.push(`TEL;TYPE=CELL:${vcardEscape(phone)}`);
  if (email) lines.push(`EMAIL;TYPE=INTERNET:${vcardEscape(email)}`);
  if (site) lines.push(`URL:${site.replace(/\s+/g, '')}`);
  if (address) lines.push(`ADR;TYPE=WORK:;;${vcardEscape(address)};;;;`);
  if (note) lines.push(`NOTE:${vcardEscape(note)}`);
  lines.push('END:VCARD');
  return { ok: true, text: lines.join('\n') };
}

export function wifiPayload(f: QrFields): PayloadResult {
  const ssid = trim(f.ssid);
  const enc = trim(f.wifiEnc) || 'WPA';
  const pass = f.wifiPassword ?? '';
  if (!ssid) return { ok: false, error: 'Enter the network name (SSID).' };
  if (enc !== 'nopass' && !pass) return { ok: false, error: 'Enter the Wi-Fi password, or choose “Open (no password)”.' };
  let out = `WIFI:T:${enc};S:${wifiEscape(ssid)};`;
  if (enc !== 'nopass') out += `P:${wifiEscape(pass)};`;
  if (f.wifiHidden) out += 'H:true;';
  out += ';';
  return { ok: true, text: out };
}

export function emailPayload(f: QrFields): PayloadResult {
  const to = trim(f.emailTo);
  if (!to) return { ok: false, error: 'Enter the recipient email address.' };
  if (!isEmail(to)) return { ok: false, error: 'Enter a valid email address, like name@example.com.' };
  const params: string[] = [];
  const subject = trim(f.emailSubject);
  const body = f.emailBody ?? '';
  if (subject) params.push('subject=' + encodeURIComponent(subject));
  if (body) params.push('body=' + encodeURIComponent(body));
  return { ok: true, text: `mailto:${to}${params.length ? '?' + params.join('&') : ''}` };
}

export function smsPayload(f: QrFields): PayloadResult {
  const phone = trim(f.smsPhone);
  const message = f.smsMessage ?? '';
  if (!phone) return { ok: false, error: 'Enter a phone number for the SMS.' };
  if (!/^[+\d][\d\s().-]{2,}$/.test(phone)) return { ok: false, error: 'Phone number can contain digits, spaces, +, -, ( and ).' };
  // SMSTO works on iOS and Android and keeps the colon separator unambiguous.
  return { ok: true, text: `SMSTO:${phone}:${message}` };
}

export function telPayload(f: QrFields): PayloadResult {
  const raw = trim(f.tel);
  if (!raw) return { ok: false, error: 'Enter a phone number.' };
  const cleaned = raw.replace(/[\s().-]/g, '');
  if (!/^\+?\d{3,15}$/.test(cleaned)) return { ok: false, error: 'Use digits only, with an optional leading + (3–15 digits).' };
  return { ok: true, text: `tel:${cleaned}` };
}

export function geoPayload(f: QrFields): PayloadResult {
  const latRaw = trim(f.lat);
  const lngRaw = trim(f.lng);
  if (!latRaw || !lngRaw) return { ok: false, error: 'Enter both latitude and longitude in decimal degrees.' };
  if (!/^[+-]?\d+(\.\d+)?$/.test(latRaw) || !/^[+-]?\d+(\.\d+)?$/.test(lngRaw)) {
    return { ok: false, error: 'Latitude and longitude must be decimal numbers, like 22.5431 and 114.0579.' };
  }
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) return { ok: false, error: 'Latitude must be between -90 and 90.' };
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) return { ok: false, error: 'Longitude must be between -180 and 180.' };
  const latOut = latRaw.replace(/^\+/, '');
  const lngOut = lngRaw.replace(/^\+/, '');
  return { ok: true, text: `geo:${latOut},${lngOut}` };
}

/** iCalendar TEXT escaping. */
export function icalEscape(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
}

/** Parse a datetime-local value (`YYYY-MM-DDTHH:mm[:ss]`) as local floating time. */
export function parseLocalDateTime(input: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trim(input));
  if (!m) return null;
  const [y, mo, d, h, mi, s] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? '0')];
  const dt = new Date(y, mo - 1, d, h, mi, s, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d || dt.getHours() !== h || dt.getMinutes() !== mi || dt.getSeconds() !== s) return null;
  return dt;
}

export function formatIcalDateTime(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Small deterministic hash so the event UID stays stable while the user types. */
export function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function eventPayload(f: QrFields): PayloadResult {
  const title = trim(f.eventTitle);
  if (!title) return { ok: false, error: 'Enter an event title.' };
  const startRaw = trim(f.eventStart);
  if (!startRaw) return { ok: false, error: 'Pick a start date and time.' };
  const start = parseLocalDateTime(startRaw);
  if (!start) return { ok: false, error: 'Start date and time is not valid — pick it again from the calendar.' };
  let end: Date;
  const endRaw = trim(f.eventEnd);
  if (endRaw) {
    const parsed = parseLocalDateTime(endRaw);
    if (!parsed) return { ok: false, error: 'End date and time is not valid — pick it again from the calendar.' };
    if (parsed.getTime() <= start.getTime()) return { ok: false, error: 'End time must be after the start time.' };
    end = parsed;
  } else {
    end = new Date(start.getTime() + 60 * 60 * 1000);
  }
  const location = trim(f.eventLocation);
  const description = trim(f.eventDescription);
  const startStr = formatIcalDateTime(start);
  const uid = `codetiny-${fnv1a(title + startStr + location)}@codetiny.org`;
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CodeTiny//QR Event//EN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${startStr}`,
    `DTSTART:${startStr}`,
    `DTEND:${formatIcalDateTime(end)}`,
    `SUMMARY:${icalEscape(title)}`,
  ];
  if (location) lines.push(`LOCATION:${icalEscape(location)}`);
  if (description) lines.push(`DESCRIPTION:${icalEscape(description)}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return { ok: true, text: lines.join('\r\n') };
}

export function buildQrPayload(type: QrContentType, f: QrFields): PayloadResult {
  switch (type) {
    case 'url':
      return normalizeUrl(f.url ?? '');
    case 'text': {
      const text = f.text ?? '';
      if (!text.trim()) return { ok: false, error: 'Enter some text to encode.' };
      return { ok: true, text };
    }
    case 'wifi':
      return wifiPayload(f);
    case 'vcard':
      return vcardPayload(f);
    case 'email':
      return emailPayload(f);
    case 'sms':
      return smsPayload(f);
    case 'tel':
      return telPayload(f);
    case 'geo':
      return geoPayload(f);
    case 'event':
      return eventPayload(f);
  }
}

// ---- QR matrix ------------------------------------------------------------

/** Byte-mode capacity (UTF-8 bytes) for QR versions 1–40, computed from the encoder. */
export const QR_BYTE_CAPACITY: Record<QrEc, number[]> = {
  L: [17, 32, 53, 78, 106, 134, 154, 192, 230, 271, 321, 367, 425, 458, 520, 586, 644, 718, 792, 858, 929, 1003, 1091, 1171, 1273, 1367, 1465, 1528, 1628, 1732, 1840, 1952, 2068, 2188, 2303, 2431, 2563, 2699, 2809, 2953],
  M: [14, 26, 42, 62, 84, 106, 122, 152, 180, 213, 251, 287, 331, 362, 412, 450, 504, 560, 624, 666, 711, 779, 857, 911, 997, 1059, 1125, 1190, 1264, 1370, 1452, 1538, 1628, 1722, 1809, 1911, 1989, 2099, 2213, 2331],
  Q: [11, 20, 32, 46, 60, 74, 86, 108, 130, 151, 177, 203, 241, 258, 292, 322, 364, 394, 442, 482, 509, 565, 611, 661, 715, 751, 805, 868, 908, 982, 1030, 1112, 1168, 1228, 1283, 1351, 1423, 1499, 1579, 1663],
  H: [7, 14, 24, 34, 44, 58, 64, 84, 98, 119, 137, 155, 177, 194, 220, 250, 280, 310, 338, 382, 403, 439, 461, 511, 535, 593, 625, 658, 698, 742, 790, 842, 898, 958, 983, 1051, 1093, 1139, 1219, 1273],
};

export function qrByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export type QrCode = {
  text: string;
  ec: QrEc;
  version: number;
  size: number;
  modules: boolean[][];
  bytes: number;
  capacity: number;
};

export type QrBuildResult = { ok: true; value: QrCode } | { ok: false; error: string };

export function qrVersionSize(version: number): number {
  return 17 + version * 4;
}

export function buildQr(text: string, ec: QrEc = 'M'): QrBuildResult {
  if (!text) return { ok: false, error: 'Enter content to encode first.' };
  if (!QR_BYTE_CAPACITY[ec]) return { ok: false, error: 'Unknown error correction level.' };
  const bytes = qrByteLength(text);
  const caps = QR_BYTE_CAPACITY[ec];
  if (bytes > caps[39]) {
    const lighter = (['L', 'M', 'Q', 'H'] as QrEc[]).find((e) => e !== ec && bytes <= QR_BYTE_CAPACITY[e][39]);
    if (lighter) {
      return { ok: false, error: `Too long for level ${ec}: ${bytes.toLocaleString('en-US')} bytes, but ${ec} holds ${caps[39].toLocaleString('en-US')}. Switch error correction to ${lighter} (up to ${QR_BYTE_CAPACITY[lighter][39].toLocaleString('en-US')} bytes) or shorten the content.` };
    }
    return { ok: false, error: `Too long for any QR code: ${bytes.toLocaleString('en-US')} bytes exceeds the 2,953-byte limit at level L. Shorten the content.` };
  }
  let version = 1;
  while (version < 40 && caps[version - 1] < bytes) version++;
  try {
    const qr = qrcode(version as Parameters<typeof qrcode>[0], ec);
    qr.addData(text, 'Byte');
    qr.make();
    const size = qr.getModuleCount();
    const modules: boolean[][] = [];
    for (let r = 0; r < size; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < size; c++) row.push(qr.isDark(r, c));
      modules.push(row);
    }
    const actualVersion = (size - 17) / 4;
    return { ok: true, value: { text, ec, version: actualVersion, size, modules, bytes, capacity: QR_BYTE_CAPACITY[ec][actualVersion - 1] } };
  } catch {
    return { ok: false, error: 'This content could not be encoded as a QR code. Try shortening it or lowering the error correction level.' };
  }
}

// ---- colour & contrast ----------------------------------------------------

export function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return NaN;
  const lin = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  if (!Number.isFinite(la) || !Number.isFinite(lb)) return NaN;
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

export type ContrastVerdict = { ratio: number; level: 'ok' | 'warn' | 'bad'; message: string; inverted: boolean };

export function assessContrast(fg: string, bg: string, opts?: { transparentBg?: boolean }): ContrastVerdict {
  const transparent = !!opts?.transparentBg;
  const effectiveBg = transparent ? '#ffffff' : bg;
  const ratio = contrastRatio(fg, effectiveBg);
  const lf = relativeLuminance(fg);
  const lb = relativeLuminance(effectiveBg);
  const inverted = Number.isFinite(lf) && Number.isFinite(lb) && lf > lb;
  if (!Number.isFinite(ratio)) return { ratio: NaN, level: 'bad', message: 'Enter valid hex colors, like #000000 and #ffffff.', inverted: false };
  const shown = ratio >= 10 ? ratio.toFixed(0) : ratio.toFixed(1);
  let level: ContrastVerdict['level'];
  let message: string;
  if (ratio < 3) {
    level = 'bad';
    message = `Low contrast (${shown}:1) — many scanners will miss this. Aim for at least 4.5:1.`;
  } else if (ratio < 4.5) {
    level = 'warn';
    message = `Contrast ${shown}:1 is on the low side — test a print proof before sharing.`;
  } else if (inverted) {
    level = 'warn';
    message = `Inverted colors (${shown}:1): most phones scan light-on-dark codes, some older scanners do not.`;
  } else {
    level = 'ok';
    message = `Strong contrast (${shown}:1) — dark modules on a light background scan best.`;
  }
  if (transparent && level !== 'bad') {
    message += ' Transparent background is checked against white — put the code on a plain, light surface.';
  }
  return { ratio, level, message, inverted };
}

// ---- SVG renderer ---------------------------------------------------------

export type QrModuleShape = 'square' | 'rounded' | 'dots';
export type QrEyeShape = 'square' | 'rounded' | 'circle';

export type QrStyle = {
  fg: string;
  bg: string;
  transparentBg: boolean;
  shape: QrModuleShape;
  eye: QrEyeShape;
  quiet: number;
  logoDataUrl?: string;
  logoSizePct?: number;
};

export const QR_QUIET = 4;

export function isFinderCell(r: number, c: number, size: number): boolean {
  return (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);
}

const escAttr = (s: string): string => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function num(v: number): string {
  const s = v.toFixed(3).replace(/\.?0+$/, '');
  return s === '-0' ? '0' : s;
}

/** Rounded-rectangle path (clockwise). r=0 gives a plain rectangle. */
export function roundRectPath(x: number, y: number, w: number, h: number, r: number): string {
  if (r <= 0) return `M${num(x)} ${num(y)}h${num(w)}v${num(h)}h${num(-w)}z`;
  const rr = Math.min(r, w / 2, h / 2);
  return (
    `M${num(x + rr)} ${num(y)}` +
    `H${num(x + w - rr)}A${num(rr)} ${num(rr)} 0 0 1 ${num(x + w)} ${num(y + rr)}` +
    `V${num(y + h - rr)}A${num(rr)} ${num(rr)} 0 0 1 ${num(x + w - rr)} ${num(y + h)}` +
    `H${num(x + rr)}A${num(rr)} ${num(rr)} 0 0 1 ${num(x)} ${num(y + h - rr)}` +
    `V${num(y + rr)}A${num(rr)} ${num(rr)} 0 0 1 ${num(x + rr)} ${num(y)}z`
  );
}

function circlePath(cx: number, cy: number, r: number): string {
  return `M${num(cx - r)} ${num(cy)}a${num(r)} ${num(r)} 0 1 0 ${num(2 * r)} 0a${num(r)} ${num(r)} 0 1 0 ${num(-2 * r)} 0Z`;
}

function finderPath(ox: number, oy: number, kind: QrEyeShape): string {
  if (kind === 'circle') {
    return circlePath(ox + 3.5, oy + 3.5, 3.5) + ' ' + circlePath(ox + 3.5, oy + 3.5, 2.5);
  }
  if (kind === 'rounded') {
    return roundRectPath(ox, oy, 7, 7, 1.5) + ' ' + roundRectPath(ox + 1, oy + 1, 5, 5, 0.85);
  }
  return roundRectPath(ox, oy, 7, 7, 0) + ' ' + roundRectPath(ox + 1, oy + 1, 5, 5, 0);
}

function finderCenter(ox: number, oy: number, kind: QrEyeShape): string {
  if (kind === 'circle') return `<circle cx="${num(ox + 3.5)}" cy="${num(oy + 3.5)}" r="1.5" fill="__FG__"/>`;
  if (kind === 'rounded') return `<rect x="${num(ox + 2)}" y="${num(oy + 2)}" width="3" height="3" rx="0.65" fill="__FG__"/>`;
  return `<rect x="${num(ox + 2)}" y="${num(oy + 2)}" width="3" height="3" fill="__FG__"/>`;
}

/** Build a standalone SVG string for the QR code with colours, module shapes, custom eyes and optional logo. */
export function buildQrSvg(code: QrCode, style: QrStyle): string {
  const q = Math.max(0, Math.round(style.quiet));
  const total = code.size + q * 2;
  const fg = escAttr(style.fg);
  const bg = escAttr(style.bg);
  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="1024" height="1024" role="img" aria-label="QR code">`);
  parts.push(`<title>QR code</title>`);
  if (!style.transparentBg) parts.push(`<rect width="${total}" height="${total}" fill="${bg}"/>`);

  // data modules (finder areas are drawn separately as custom eyes)
  if (style.shape === 'square') {
    let d = '';
    for (let r = 0; r < code.size; r++) {
      for (let c = 0; c < code.size; c++) {
        if (code.modules[r][c] && !isFinderCell(r, c, code.size)) d += `M${c + q} ${r + q}h1v1h-1z`;
      }
    }
    if (d) parts.push(`<path d="${d}" fill="${fg}" shape-rendering="crispEdges"/>`);
  } else if (style.shape === 'rounded') {
    let rects = '';
    for (let r = 0; r < code.size; r++) {
      for (let c = 0; c < code.size; c++) {
        if (code.modules[r][c] && !isFinderCell(r, c, code.size)) rects += `<rect x="${c + q}" y="${r + q}" width="1" height="1" rx="0.3"/>`;
      }
    }
    if (rects) parts.push(`<g fill="${fg}">${rects}</g>`);
  } else {
    let circ = '';
    for (let r = 0; r < code.size; r++) {
      for (let c = 0; c < code.size; c++) {
        if (code.modules[r][c] && !isFinderCell(r, c, code.size)) circ += `<circle cx="${num(c + q + 0.5)}" cy="${num(r + q + 0.5)}" r="0.5"/>`;
      }
    }
    if (circ) parts.push(`<g fill="${fg}">${circ}</g>`);
  }

  // custom eyes (finder patterns)
  const origins: Array<[number, number]> = [
    [q, q],
    [q + code.size - 7, q],
    [q, q + code.size - 7],
  ];
  const crisp = style.eye === 'square' ? ' shape-rendering="crispEdges"' : '';
  for (const [ox, oy] of origins) {
    parts.push(`<g${crisp}><path d="${finderPath(ox, oy, style.eye)}" fill="${fg}" fill-rule="evenodd"/>${finderCenter(ox, oy, style.eye).replace(/__FG__/g, fg)}</g>`);
  }

  // optional center logo
  if (style.logoDataUrl) {
    const pct = Math.min(30, Math.max(10, style.logoSizePct ?? 22));
    const side = (code.size * pct) / 100;
    const cx = q + code.size / 2;
    const cy = q + code.size / 2;
    const pad = Math.max(0.7, side * 0.12);
    const back = side + pad * 2;
    const backFill = style.transparentBg ? '#ffffff' : bg;
    parts.push(`<rect x="${num(cx - back / 2)}" y="${num(cy - back / 2)}" width="${num(back)}" height="${num(back)}" rx="${num(back * 0.16)}" fill="${backFill}"/>`);
    parts.push(`<image href="${escAttr(style.logoDataUrl)}" x="${num(cx - side / 2)}" y="${num(cy - side / 2)}" width="${num(side)}" height="${num(side)}" preserveAspectRatio="xMidYMid meet"/>`);
  }

  parts.push('</svg>');
  return parts.join('');
}
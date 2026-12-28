import test from 'node:test';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import {
  QR_BYTE_CAPACITY,
  QR_EC_LEVELS,
  QR_CONTENT_TYPES,
  normalizeUrl,
  wifiPayload,
  wifiEscape,
  vcardPayload,
  vcardEscape,
  emailPayload,
  smsPayload,
  telPayload,
  geoPayload,
  eventPayload,
  buildQrPayload,
  buildQr,
  qrByteLength,
  qrVersionSize,
  roundRectPath,
  contrastRatio,
  assessContrast,
  buildQrSvg,
  isFinderCell,
} from '../src/lib/qr-tool.ts';

test('content type metadata covers the nine payload types', () => {
  assert.equal(QR_CONTENT_TYPES.length, 9);
  assert.deepEqual(QR_CONTENT_TYPES.map((t) => t.id), ['url', 'text', 'wifi', 'vcard', 'email', 'sms', 'tel', 'geo', 'event']);
  assert.deepEqual(QR_EC_LEVELS.map((e) => e.value), ['L', 'M', 'Q', 'H']);
});

test('normalizeUrl: adds https, keeps schemes, rejects spaces and blanks', () => {
  assert.deepEqual(normalizeUrl('codetiny.org'), { ok: true, text: 'https://codetiny.org' });
  assert.deepEqual(normalizeUrl('  https://codetiny.org/qr/ '), { ok: true, text: 'https://codetiny.org/qr/' });
  assert.deepEqual(normalizeUrl('http://example.com'), { ok: true, text: 'http://example.com' });
  assert.equal(normalizeUrl('').ok, false);
  assert.equal(normalizeUrl('https://example.com/a b').ok, false);
});

test('wifi payload: format, escaping, hidden flag and open networks', () => {
  assert.equal(wifiEscape('Café;Guest:5G, "A"'), 'Café\\;Guest\\:5G\\, \\"A\\"');
  const w = wifiPayload({ ssid: 'Café;Guest', wifiPassword: 'pa:ss', wifiEnc: 'WPA', wifiHidden: true });
  assert.equal(w.ok, true);
  if (w.ok) assert.equal(w.text, 'WIFI:T:WPA;S:Café\\;Guest;P:pa\\:ss;H:true;;');
  const open = wifiPayload({ ssid: 'FreeWiFi', wifiEnc: 'nopass', wifiPassword: 'ignored' });
  assert.equal(open.ok && open.text, 'WIFI:T:nopass;S:FreeWiFi;;');
  assert.equal(wifiPayload({ ssid: '' }).ok, false);
  assert.equal(wifiPayload({ ssid: 'x', wifiPassword: '', wifiEnc: 'WPA' }).ok, false);
});

test('vcard payload: required name, escaping and optional fields', () => {
  const v = vcardPayload({
    firstName: 'Ada',
    lastName: 'Lovelace',
    org: 'CodeTiny, Inc.',
    jobTitle: 'Engineer; Lead',
    phone: '+1 555 010 2030',
    email: 'ada@example.com',
    website: 'https://codetiny.org/',
    address: 'Shenzhen, China',
    note: 'Line one\nLine two',
  });
  assert.equal(v.ok, true);
  if (v.ok) {
    assert.match(v.text, /^BEGIN:VCARD\nVERSION:3\.0\nN:Lovelace;Ada;;;/);
    assert.match(v.text, /FN:Ada Lovelace\n/);
    assert.match(v.text, /ORG:CodeTiny\\, Inc\./);
    assert.match(v.text, /TITLE:Engineer\\; Lead/);
    assert.match(v.text, /TEL;TYPE=CELL:\+1 555 010 2030/);
    assert.match(v.text, /EMAIL;TYPE=INTERNET:ada@example\.com/);
    assert.match(v.text, /ADR;TYPE=WORK:;;Shenzhen\\, China;;;;/);
    assert.match(v.text, /NOTE:Line one\\nLine two/);
    assert.match(v.text, /END:VCARD$/);
  }
  // only a first name is allowed (N:;Ada;;;)
  const only = vcardPayload({ firstName: 'Ada' });
  assert.equal(only.ok, true);
  if (only.ok) assert.match(only.text, /N:;Ada;;;/);
  assert.equal(vcardEscape('a\\b'), 'a\\\\b');
  assert.equal(vcardPayload({ firstName: '', lastName: '' }).ok, false);
  assert.equal(vcardPayload({ firstName: 'Ada', email: 'bad' }).ok, false);
});

test('email payload: mailto with encoded subject and body', () => {
  const e = emailPayload({ emailTo: 'hello@example.com', emailSubject: 'Hi there & welcome', emailBody: 'Line 1\nLine 2' });
  assert.equal(e.ok, true);
  if (e.ok) assert.equal(e.text, 'mailto:hello@example.com?subject=Hi%20there%20%26%20welcome&body=Line%201%0ALine%202');
  const plain = emailPayload({ emailTo: 'a@b.co' });
  assert.equal(plain.ok && plain.text, 'mailto:a@b.co');
  assert.equal(emailPayload({ emailTo: '' }).ok, false);
  assert.equal(emailPayload({ emailTo: 'not-an-email' }).ok, false);
});

test('sms and tel payloads validate and clean numbers', () => {
  const s = smsPayload({ smsPhone: '+1 555 010 2030', smsMessage: "I'll be there!" });
  assert.equal(s.ok && s.text, "SMSTO:+1 555 010 2030:I'll be there!");
  assert.equal(smsPayload({ smsPhone: '' }).ok, false);
  assert.equal(smsPayload({ smsPhone: 'abc' }).ok, false);
  const t = telPayload({ tel: '+1 (555) 010-2030' });
  assert.equal(t.ok && t.text, 'tel:+15550102030');
  assert.equal(telPayload({ tel: '12' }).ok, false);
  assert.equal(telPayload({ tel: 'call me' }).ok, false);
});

test('geo payload: decimals and range checks', () => {
  const g = geoPayload({ lat: '22.5431', lng: '114.0579' });
  assert.equal(g.ok && g.text, 'geo:22.5431,114.0579');
  const neg = geoPayload({ lat: '-33.86', lng: '+151.20' });
  assert.equal(neg.ok && neg.text, 'geo:-33.86,151.20');
  assert.equal(geoPayload({ lat: '91', lng: '0' }).ok, false);
  assert.equal(geoPayload({ lat: '0', lng: '-181' }).ok, false);
  assert.equal(geoPayload({ lat: '', lng: '10' }).ok, false);
  assert.equal(geoPayload({ lat: 'abc', lng: '10' }).ok, false);
});

test('event payload: VCALENDAR wrapper, floating times, deterministic UID and validation', () => {
  const f = {
    eventTitle: 'Product launch; Q1',
    eventStart: '2026-12-29T10:00',
    eventEnd: '2026-12-29T11:30',
    eventLocation: 'Shenzhen, Hall A',
    eventDescription: 'Line one\nLine two',
  };
  const a = eventPayload(f);
  const b = eventPayload(f);
  assert.equal(a.ok, true);
  if (!a.ok) return;
  assert.equal(a.text, b.ok ? b.text : '');
  assert.match(a.text, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
  assert.match(a.text, /DTSTART:20261229T100000\r\nDTEND:20261229T113000\r\n/);
  assert.match(a.text, /SUMMARY:Product launch\\; Q1\r\n/);
  assert.match(a.text, /LOCATION:Shenzhen\\, Hall A\r\n/);
  assert.match(a.text, /DESCRIPTION:Line one\\nLine two\r\n/);
  assert.match(a.text, /UID:codetiny-[0-9a-f]{8}@codetiny\.org\r\n/);
  assert.match(a.text, /END:VEVENT\r\nEND:VCALENDAR$/);
  // default end is one hour after start
  const def = eventPayload({ eventTitle: 'Quick chat', eventStart: '2026-12-29T23:30' });
  assert.equal(def.ok, true);
  if (def.ok) assert.match(def.text, /DTSTART:20261229T233000\r\nDTEND:20261230T003000/);
  assert.equal(eventPayload({ eventTitle: '', eventStart: '2026-12-29T10:00' }).ok, false);
  assert.equal(eventPayload({ eventTitle: 'x', eventStart: '' }).ok, false);
  assert.equal(eventPayload({ eventTitle: 'x', eventStart: '2026-02-30T10:00' }).ok, false);
  assert.equal(eventPayload({ eventTitle: 'x', eventStart: '2026-12-29T10:00', eventEnd: '2026-12-29T09:00' }).ok, false);
  assert.equal(eventPayload({ eventTitle: 'x', eventStart: '2026-12-29T10:00', eventEnd: '2026-12-29T10:00' }).ok, false);
});

test('buildQrPayload dispatches each type and reports errors', () => {
  assert.equal(buildQrPayload('url', { url: 'codetiny.org' }).ok, true);
  assert.equal(buildQrPayload('text', { text: '' }).ok, false);
  assert.equal(buildQrPayload('text', { text: '  ' }).ok, false);
  const txt = buildQrPayload('text', { text: '你好，CodeTiny 👋' });
  assert.equal(txt.ok && txt.text, '你好，CodeTiny 👋');
  assert.equal(buildQrPayload('wifi', { ssid: 'x', wifiPassword: 'y' }).ok, true);
});

test('buildQr: version, size, capacity and UTF-8 byte counting', () => {
  const r = buildQr('https://codetiny.org/qr-code-generator/', 'M');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const q = r.value;
  assert.equal(q.size, qrVersionSize(q.version));
  assert.equal(q.modules.length, q.size);
  assert.ok(q.modules.every((row) => row.length === q.size));
  assert.equal(q.bytes, qrByteLength(q.text));
  assert.equal(q.capacity, QR_BYTE_CAPACITY.M[q.version - 1]);
  assert.ok(q.bytes <= q.capacity);
  if (q.version > 1) assert.ok(q.bytes > QR_BYTE_CAPACITY.M[q.version - 2]);
  // utf-8: 3 bytes per CJK, 4 per emoji
  assert.equal(qrByteLength('你好👋'), 10);

  // longer text at higher error correction needs >= version
  const long = 'https://example.com/' + 'abcdefghij'.repeat(30);
  const l = buildQr(long, 'L');
  const h = buildQr(long, 'H');
  assert.equal(l.ok && h.ok, true);
  if (l.ok && h.ok) {
    assert.ok(h.value.version >= l.value.version);
    assert.equal(h.value.bytes, qrByteLength(long));
  }
});

test('buildQr: errors for empty and over-capacity content', () => {
  assert.equal(buildQr('').ok, false);
  const huge = buildQr('a'.repeat(2954), 'L');
  assert.equal(huge.ok, false);
  if (!huge.ok) assert.match(huge.error, /2,953/);
  const tooHigh = buildQr('a'.repeat(1500), 'H');
  assert.equal(tooHigh.ok, false);
  if (!tooHigh.ok) assert.match(tooHigh.error, /level H/);
  // exactly at level H capacity fits
  const maxH = buildQr('a'.repeat(1273), 'H');
  assert.equal(maxH.ok, true);
  if (maxH.ok) assert.equal(maxH.value.version, 40);
});

/** Draw a matrix into an RGBA buffer and decode with jsQR to prove the pattern is valid. */
function roundTrip(text: string, ec: 'L' | 'M' | 'Q' | 'H' = 'M'): string | null {
  const built = buildQr(text, ec);
  assert.equal(built.ok, true, `build failed for ${text}`);
  if (!built.ok) return null;
  const m = built.value;
  const scale = 4;
  const margin = 4;
  const dim = (m.size + margin * 2) * scale;
  const data = new Uint8ClampedArray(dim * dim * 4).fill(255);
  for (let r = 0; r < m.size; r++) {
    for (let c = 0; c < m.size; c++) {
      if (!m.modules[r][c]) continue;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const x = (c + margin) * scale + dx;
          const y = (r + margin) * scale + dy;
          const i = (y * dim + x) * 4;
          data[i] = 0;
          data[i + 1] = 0;
          data[i + 2] = 0;
        }
      }
    }
  }
  const res = jsQR(data, dim, dim);
  return res ? res.data : null;
}

test('jsQR round-trip: URL, UTF-8, Wi-Fi, vCard and event payloads', () => {
  assert.equal(roundTrip('https://codetiny.org/qr-code-generator/'), 'https://codetiny.org/qr-code-generator/');
  assert.equal(roundTrip('你好，CodeTiny 👋', 'H'), '你好，CodeTiny 👋');
  const wifi = buildQrPayload('wifi', { ssid: 'Café;Guest', wifiPassword: 'pa:ss', wifiEnc: 'WPA', wifiHidden: true });
  assert.equal(wifi.ok && roundTrip(wifi.text, 'Q'), wifi.ok ? wifi.text : null);
  const v = vcardPayload({ firstName: 'Ada', lastName: 'Lovelace', org: 'CodeTiny, Inc.', email: 'ada@example.com', note: 'Line one\nLine two' });
  assert.equal(v.ok && roundTrip(v.text, 'M'), v.ok ? v.text : null);
  const ev = eventPayload({ eventTitle: 'Product launch; Q1', eventStart: '2026-12-29T10:00', eventDescription: 'Line one\nLine two' });
  assert.equal(ev.ok && roundTrip(ev.text, 'L'), ev.ok ? ev.text : null);
});

test('contrast ratio and scannability verdicts', () => {
  assert.ok(Math.abs(contrastRatio('#000000', '#ffffff') - 21) < 1e-6);
  assert.ok(Math.abs(contrastRatio('#ffffff', '#000000') - 21) < 1e-6);
  assert.ok(Math.abs(contrastRatio('#ffffff', '#ffffff') - 1) < 1e-6);
  assert.equal(Number.isNaN(contrastRatio('nope', '#fff')), true);

  const classic = assessContrast('#000000', '#ffffff');
  assert.equal(classic.level, 'ok');
  assert.equal(classic.inverted, false);
  assert.match(classic.message, /21:1/);

  const low = assessContrast('#cccccc', '#ffffff');
  assert.equal(low.level, 'bad');

  const mid = assessContrast('#888888', '#ffffff'); // ~3.54:1
  assert.equal(mid.level, 'warn');

  const inverted = assessContrast('#ffffff', '#111827');
  assert.equal(inverted.inverted, true);
  assert.equal(inverted.level, 'warn');

  const transparent = assessContrast('#000000', '#123456', { transparentBg: true });
  assert.match(transparent.message, /white/);
});

test('buildQrSvg: background, shapes, eyes, logo and transparent output', () => {
  const built = buildQr('https://codetiny.org/', 'M');
  assert.ok(built.ok);
  if (!built.ok) return;
  const code = built.value;
  const base = { fg: '#111111', bg: '#ffffff', transparentBg: false, shape: 'square' as const, eye: 'square' as const, quiet: 4 };
  const sq = buildQrSvg(code, base);
  const total = code.size + 8;
  assert.match(sq, new RegExp(`viewBox="0 0 ${total} ${total}"`));
  assert.match(sq, /<rect width="\d+" height="\d+" fill="#ffffff"\/>/);
  assert.match(sq, /shape-rendering="crispEdges"/);
  assert.equal((sq.match(/fill-rule="evenodd"/g) || []).length, 3);

  const dots = buildQrSvg(code, { ...base, shape: 'dots', eye: 'circle', fg: '#4f46e5' });
  assert.match(dots, /<circle cx=/);
  assert.match(dots, /<circle cx="[^"]+" cy="[^"]+" r="1\.5" fill="#4f46e5"\/>/);
  assert.ok(!dots.includes('shape-rendering="crispEdges"'));

  const rounded = buildQrSvg(code, { ...base, shape: 'rounded', eye: 'rounded', transparentBg: true });
  assert.match(rounded, /rx="0\.3"/);
  assert.ok(!rounded.includes('<rect width="'));
  assert.match(rounded, /aria-label="QR code"/);

  const withLogo = buildQrSvg(code, { ...base, logoDataUrl: 'data:image/png;base64,AAAA', logoSizePct: 22 });
  assert.match(withLogo, /<image href="data:image\/png;base64,AAAA"/);
  assert.match(withLogo, /preserveAspectRatio="xMidYMid meet"/);

  assert.equal(roundRectPath(0, 0, 2, 2, 0), 'M0 0h2v2h-2z');
  assert.match(roundRectPath(0, 0, 7, 7, 1.5), /^M1\.5 0H5\.5A1\.5 1\.5 0 0 1 7 1\.5/);

  // finder cells are excluded from the data layer and drawn as 3 custom eyes
  const n = code.size;
  assert.equal(isFinderCell(0, 0, n), true);
  assert.equal(isFinderCell(0, n - 1, n), true);
  assert.equal(isFinderCell(n - 1, 0, n), true);
  assert.equal(isFinderCell(8, 8, n), false);
});
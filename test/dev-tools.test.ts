import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  parseCron, cronNextRuns, describeCron, formatCronDate,
  mulberry32, loremIpsum,
  permFromOctal, octalFromPermission,
  generateMockData, MOCK_DATASETS,
  sha1Bytes, apr1Hash, sha1Crypt, bcryptHash, htpasswdLine, randomSalt,
} from '../src/lib/dev-tools.ts';

/* ---------- cron ---------- */

test('parseCron accepts valid 5-field expressions and rejects malformed ones', () => {
  assert.ok(parseCron('*/5 * * * *').ok);
  assert.ok(parseCron('0 9 * * 1-5').ok);
  assert.ok(parseCron('0 0 1 JAN *').ok);
  assert.ok(parseCron('15,45 8-18/2 * * MON-FRI').ok);
  assert.ok(parseCron('0 0 * * 7').ok);
  assert.equal(parseCron('* * * *').ok, false);
  assert.equal(parseCron('60 * * * *').ok, false);
  assert.equal(parseCron('* 24 * * *').ok, false);
  assert.equal(parseCron('* * 0 * *').ok, false);
  assert.equal(parseCron('* * * 13 *').ok, false);
  assert.equal(parseCron('* * * * 8').ok, false);
  assert.equal(parseCron('*/0 * * * *').ok, false);
  assert.equal(parseCron('5-1 * * * *').ok, false);
  assert.equal(parseCron('a * * * *').ok, false);
});

test('cronNextRuns: every 5 minutes', () => {
  const from = new Date(2026, 11, 20, 0, 2, 30);
  const r = cronNextRuns('*/5 * * * *', from, 3);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(
    r.value.map((d) => [d.getHours(), d.getMinutes()]),
    [[0, 5], [0, 10], [0, 15]],
  );
});

test('cronNextRuns: weekdays at 09:00 skips the weekend', () => {
  // 2026-12-18 is a Friday
  const from = new Date(2026, 11, 18, 10, 0, 0);
  assert.equal(from.getDay(), 5);
  const r = cronNextRuns('0 9 * * 1-5', from, 2);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.value.map((d) => [d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()]), [[12, 21, 9, 0], [12, 22, 9, 0]]);
});

test('cronNextRuns: yearly and Sunday expressions', () => {
  const yearly = cronNextRuns('0 0 1 1 *', new Date(2026, 5, 15, 12, 0), 1);
  assert.ok(yearly.ok);
  if (yearly.ok) assert.deepEqual([yearly.value[0].getFullYear(), yearly.value[0].getMonth() + 1, yearly.value[0].getDate(), yearly.value[0].getHours(), yearly.value[0].getMinutes()], [2027, 1, 1, 0, 0]);
  const sunday = cronNextRuns('30 8 * * 0', new Date(2026, 11, 18, 12, 0), 1);
  assert.ok(sunday.ok);
  if (sunday.ok) assert.equal(sunday.value[0].getDay(), 0);
});

test('cronNextRuns: day-of-month OR day-of-week when both are restricted', () => {
  // 2026-12-02 is a Wednesday; from Dec 1 12:00 next match at Dec 2 12:00? Noon on the 1st already passed, so Monday Dec 7 12:00 vs Jan 1.
  const r = cronNextRuns('0 12 1 * 1', new Date(2026, 11, 18, 13, 0), 3);
  assert.ok(r.ok);
  if (!r.ok) return;
  // Mondays Dec 21 and Dec 28 (weekday match) plus Jan 1 2027 (day-of-month match)
  assert.deepEqual(r.value.map((d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()]), [[2026, 12, 21], [2026, 12, 28], [2027, 1, 1]]);
});

test('cronNextRuns returns error for impossible dates (Feb 31)', () => {
  const r = cronNextRuns('0 0 31 2 *', new Date(2026, 0, 1), 1);
  assert.equal(r.ok, false);
});

test('describeCron and formatCronDate', () => {
  assert.equal(describeCron('* * * * *'), 'Every minute');
  assert.match(describeCron('*/15 * * * *'), /every 15 minutes/i);
  assert.equal(describeCron('0 9 * * 1-5'), 'At 09:00, on Monday-Friday');
  assert.equal(describeCron('0 0 * * 0'), 'At 00:00, on Sunday');
  assert.match(describeCron('0 0 1 JAN *'), /January/);
  assert.match(describeCron('bad'), /5 fields/);
  assert.equal(formatCronDate(new Date(2026, 0, 5, 9, 7)), 'Mon, 2026-01-05 09:07');
});

/* ---------- lorem ---------- */

test('loremIpsum: paragraph/sentence structure, deterministic with seed, html option', () => {
  const a = loremIpsum({ paragraphs: 2, sentences: 3, words: 6, rng: mulberry32(1) });
  const b = loremIpsum({ paragraphs: 2, sentences: 3, words: 6, rng: mulberry32(1) });
  assert.equal(a, b);
  const paras = a.split('\n\n');
  assert.equal(paras.length, 2);
  assert.equal(paras[0].split('. ').length, 3);
  assert.ok(a.startsWith('Lorem ipsum dolor sit amet'));
  const html = loremIpsum({ paragraphs: 2, sentences: 1, words: 4, html: true, startWithLorem: false, rng: mulberry32(2) });
  assert.ok(html.startsWith('<p>'));
  assert.equal((html.match(/<p>/g) || []).length, 2);
  const noLorem = loremIpsum({ paragraphs: 1, sentences: 1, words: 4, startWithLorem: false, rng: mulberry32(2) });
  assert.ok(!noLorem.startsWith('Lorem ipsum'));
  assert.equal(loremIpsum({ paragraphs: 0, sentences: 0, words: 0 }).split('\n\n').length, 1);
});

/* ---------- chmod ---------- */

test('permFromOctal converts common modes to symbolic', () => {
  const cases: Array<[string, string]> = [
    ['755', 'rwxr-xr-x'],
    ['644', 'rw-r--r--'],
    ['777', 'rwxrwxrwx'],
    ['600', 'rw-------'],
    ['000', '---------'],
    ['4755', 'rwsr-xr-x'],
    ['2755', 'rwxr-sr-x'],
    ['1777', 'rwxrwxrwt'],
    ['4644', 'rwSr--r--'],
    ['1666', 'rw-rw-rwT'],
  ];
  for (const [oct, sym] of cases) {
    const r = permFromOctal(oct);
    assert.ok(r.ok, oct);
    if (r.ok) assert.equal(r.value.symbolic, sym, oct);
  }
  const r755 = permFromOctal('755');
  assert.ok(r755.ok);
  if (r755.ok) {
    assert.equal(r755.value.command, 'chmod 755 path');
    assert.deepEqual(r755.value.special, []);
  }
  const r4755 = permFromOctal('4755');
  assert.ok(r4755.ok && r4755.value.command === 'chmod 4755 path' && r4755.value.special[0] === 'setuid');
  const r0644 = permFromOctal('0644');
  assert.ok(r0644.ok && r0644.value.octal === '0644' && r0644.value.command === 'chmod 644 path');
});

test('permFromOctal rejects bad input', () => {
  assert.equal(permFromOctal('').ok, false);
  assert.equal(permFromOctal('888').ok, false);
  assert.equal(permFromOctal('75').ok, false);
  assert.equal(permFromOctal('abc').ok, false);
  assert.equal(permFromOctal('12345').ok, false);
});

test('octalFromPermission builds octal from bits', () => {
  assert.equal(octalFromPermission({ owner: 7, group: 5, other: 5 }), '755');
  assert.equal(octalFromPermission({ owner: 4, group: 4, other: 4 }), '444');
  assert.equal(octalFromPermission({ suid: true, owner: 7, group: 5, other: 5 }), '4755');
  assert.equal(octalFromPermission({ sticky: true, owner: 7, group: 7, other: 7 }), '1777');
  assert.equal(octalFromPermission({ sgid: true, owner: 6, group: 4, other: 4 }), '2644');
});

/* ---------- mock data ---------- */

test('generateMockData: row count, deterministic seeded fields, dataset shapes', () => {
  for (const ds of MOCK_DATASETS) {
    const rows = generateMockData(ds.id, 5, 7);
    assert.equal(rows.length, 5, ds.id);
    const again = generateMockData(ds.id, 5, 7);
    const strip = (r: Record<string, unknown>) => {
      const { uuid: _u, ...rest } = r;
      return rest;
    };
    assert.deepEqual(rows.map(strip), again.map(strip), ds.id + ' should be deterministic');
    for (const r of rows) assert.ok('id' in r && 'createdAt' in r, ds.id);
  }
  const users = generateMockData('users', 20, 1);
  for (const u of users) {
    assert.match(String(u.email), /^[a-z]+\.[a-z]+\d+@example\.com$/);
    assert.equal(typeof u.isActive, 'boolean');
    assert.match(String(u.createdAt), /^\d{4}-\d{2}-\d{2}T/);
  }
  const products = generateMockData('products', 20, 2);
  for (const p of products) {
    assert.ok(Number(p.price) >= 5 && Number(p.price) <= 305);
    assert.ok(Number(p.rating) >= 2.5 && Number(p.rating) <= 5);
  }
  const orders = generateMockData('orders', 20, 3);
  for (const o of orders) {
    assert.ok(Math.abs(Number(o.total) - Number(o.unitPrice) * Number(o.quantity)) < 0.011);
  }
  const companies = generateMockData('companies', 5, 4);
  for (const c of companies) assert.match(String(c.domain), /\.example\.com$/);
  assert.equal(generateMockData('users', 0).length, 1);
  assert.equal(generateMockData('users', 5000).length, 1000);
});

/* ---------- htpasswd ---------- */

test('sha1Bytes matches Node crypto for short and multi-block inputs', () => {
  for (const s of ['', 'abc', 'password', 'a'.repeat(55), 'b'.repeat(56), 'c'.repeat(64), 'hello world '.repeat(40)]) {
    const ours = Buffer.from(sha1Bytes(new TextEncoder().encode(s))).toString('hex');
    const ref = crypto.createHash('sha1').update(s, 'utf8').digest('hex');
    assert.equal(ours, ref, 'sha1 mismatch for length ' + s.length);
  }
});

test('sha1Crypt produces the {SHA} htpasswd format', () => {
  assert.equal(sha1Crypt('password'), '{SHA}W6ph5Mm5Pz8GgiULbPgzG37mj9g=');
});

test('apr1Hash matches openssl passwd -apr1 vectors', () => {
  assert.equal(apr1Hash('password', 'H6uskkkW'), '$apr1$H6uskkkW$LyEjAbLzPSldSIGrphZ///');
  assert.equal(apr1Hash('hello world', 'abcdefgh'), '$apr1$abcdefgh$CZx3qOBL3IJw7t4yUwt4J.');
  assert.equal(apr1Hash('', 'abcdefgh'), '$apr1$abcdefgh$L.PT565ESX4Tp2bqNs7Ie.');
  // salts longer than 8 chars are truncated
  assert.equal(apr1Hash('password', 'H6uskkkWEXTRA'), '$apr1$H6uskkkW$LyEjAbLzPSldSIGrphZ///');
});

test('bcryptHash emits a $2y$ hash that bcryptjs verifies', () => {
  const h = bcryptHash('correct horse', 4);
  assert.match(h, /^\$2y\$04\$[./A-Za-z0-9]{53}$/);
  assert.equal(bcrypt.compareSync('correct horse', h.replace(/^\$2y\$/, '$2b$')), true);
  assert.equal(bcrypt.compareSync('wrong', h.replace(/^\$2y\$/, '$2b$')), false);
  assert.match(bcryptHash('x', 99), /^\$2y\$12\$/);
});

test('htpasswdLine validates username/password and formats entries', () => {
  const apr = htpasswdLine('admin', 'password', 'apr1', 'H6uskkkW');
  assert.ok(apr.ok && apr.value === 'admin:$apr1$H6uskkkW$LyEjAbLzPSldSIGrphZ///');
  const sha = htpasswdLine('admin', 'password', 'sha1');
  assert.ok(sha.ok && sha.value === 'admin:{SHA}W6ph5Mm5Pz8GgiULbPgzG37mj9g=');
  const bc = htpasswdLine('admin', 'secret', 'bcrypt');
  assert.ok(bc.ok && /^admin:\$2y\$10\$/.test(bc.value));
  assert.equal(htpasswdLine('', 'x', 'sha1').ok, false);
  assert.equal(htpasswdLine('a b', 'x', 'sha1').ok, false);
  assert.equal(htpasswdLine('a:b', 'x', 'sha1').ok, false);
  assert.equal(htpasswdLine('admin', '', 'sha1').ok, false);
  // random salt is 8 chars from the apr1 alphabet
  assert.match(randomSalt(8), /^[./0-9A-Za-z]{8}$/);
  const auto = htpasswdLine('u', 'p', 'apr1');
  assert.ok(auto.ok && /^u:\$apr1\$[./0-9A-Za-z]{8}\$/.test(auto.value));
});
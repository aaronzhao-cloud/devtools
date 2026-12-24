import test from 'node:test';
import assert from 'node:assert/strict';
import { buildUtmUrl, parseUtmUrl, validateUtmFields, utmReportRows } from '../src/lib/utm-builder.ts';

const full = [
  { key: 'utm_source', value: 'newsletter' },
  { key: 'utm_medium', value: 'email' },
  { key: 'utm_campaign', value: 'spring_sale' },
];

test('utm-builder: builds a clean campaign URL', () => {
  const r = buildUtmUrl({ url: 'https://example.com/landing', params: full });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.url, 'https://example.com/landing?utm_source=newsletter&utm_medium=email&utm_campaign=spring_sale');
  assert.deepEqual(r.added, ['utm_source', 'utm_medium', 'utm_campaign']);
  assert.equal(r.warnings.length, 0);
});

test('utm-builder: adds https:// to bare domains and keeps hash', () => {
  const r = buildUtmUrl({ url: 'example.com/pricing#plans', params: full });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.url.startsWith('https://example.com/pricing?utm_source=newsletter'));
  assert.ok(r.url.endsWith('#plans'));
  assert.ok(r.warnings.some((w) => /https:\/\/ was added/.test(w)));
});

test('utm-builder: preserves non-UTM params and replaces existing UTM values', () => {
  const r = buildUtmUrl({ url: 'https://example.com/?id=42&utm_source=old&utm_source=older', params: full });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.url.includes('id=42'));
  assert.ok(r.url.includes('utm_source=newsletter'));
  assert.ok(!r.url.includes('old'));
  assert.ok(r.replaced.includes('utm_source'));
  assert.ok(r.warnings.some((w) => /already had/.test(w)));
});

test('utm-builder: encodes spaces as %20 and supports lowercase', () => {
  const r = buildUtmUrl({ url: 'https://example.com/', params: [{ key: 'UTM_SOURCE', value: ' My Newsletter ' }, { key: 'utm_medium', value: 'Email' }, { key: 'utm_campaign', value: 'Spring Sale' }], lowercase: true });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.url.includes('utm_source=my%20newsletter'));
  assert.ok(r.url.includes('utm_medium=email'));
  assert.ok(!r.url.includes('+'));
  assert.ok(r.warnings.some((w) => /spaces/.test(w)));
  assert.ok(!r.warnings.some((w) => /uppercase/.test(w)));
});

test('utm-builder: warns about missing required parameters and URL in utm_source', () => {
  const r = buildUtmUrl({ url: 'https://example.com/', params: [{ key: 'utm_source', value: 'https://google.com' }] });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.warnings.some((w) => /Missing utm_medium/.test(w)));
  assert.ok(r.warnings.some((w) => /Missing utm_campaign/.test(w)));
  assert.ok(r.warnings.some((w) => /not a full URL|should be a name/.test(w)));
});

test('utm-builder: can drop existing query params when preserveExisting is off', () => {
  const r = buildUtmUrl({ url: 'https://example.com/?ref=abc', params: full, preserveExisting: false });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(!r.url.includes('ref=abc'));
  assert.ok(r.warnings.some((w) => /Removed 1 existing/.test(w)));
});

test('utm-builder: rejects bad inputs', () => {
  assert.equal(buildUtmUrl({ url: '', params: full }).ok, false);
  assert.equal(buildUtmUrl({ url: 'mailto:hi@example.com', params: full }).ok, false);
  assert.equal(buildUtmUrl({ url: 'not a url', params: full }).ok, false);
  assert.equal(buildUtmUrl({ url: 'ftp://example.com', params: full }).ok, false);
});

test('utm-builder: parseUtmUrl separates UTM params from the rest', () => {
  const r = parseUtmUrl('https://example.com/p?utm_source=x&utm_medium=email&utm_campaign=launch&utm_term=dev+tool&id=7');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.utm.utm_source, 'x');
  assert.equal(r.utm.utm_medium, 'email');
  assert.equal(r.utm.utm_campaign, 'launch');
  assert.equal(r.utm.utm_term, 'dev tool');
  assert.deepEqual(r.others, [{ key: 'id', value: '7' }]);
  assert.equal(parseUtmUrl('').ok, false);
});

test('utm-builder: validateUtmFields reports missing fields and utmReportRows exposes help text', () => {
  const issues = validateUtmFields([{ key: 'utm_source', value: 'google' }]);
  assert.ok(issues.some((i) => i.level === 'error' && i.field === 'utm_medium'));
  const rows = utmReportRows(full);
  assert.equal(rows.length, 3);
  assert.ok(rows[0].help.includes('traffic'));
});
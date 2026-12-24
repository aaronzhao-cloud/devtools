import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUrlInput, buildUrlFromParts, paramsToObject } from '../src/lib/url-parse.ts';

test('url-parse: breaks a full URL into parts and query params', () => {
  const r = parseUrlInput('https://shop.example.com:8443/products/red%20shoe?tag=sale&tag=new&sort=price+asc&empty=&flag#reviews');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const u = r.value;
  assert.equal(u.scheme, 'https');
  assert.equal(u.hostname, 'shop.example.com');
  assert.equal(u.port, '8443');
  assert.equal(u.origin, 'https://shop.example.com:8443');
  assert.deepEqual(u.segments, ['products', 'red shoe']);
  assert.equal(u.hash, '#reviews');
  assert.deepEqual(u.params.map((p) => [p.key, p.value]), [['tag', 'sale'], ['tag', 'new'], ['sort', 'price asc'], ['empty', ''], ['flag', '']]);
  assert.deepEqual(paramsToObject(u.params), { tag: ['sale', 'new'], sort: 'price asc', empty: '', flag: '' });
  assert.ok(u.warnings.some((w) => w.includes('Duplicate query parameters')));
});

test('url-parse: assumes https for scheme-less input and strips quotes', () => {
  const r = parseUrlInput('"example.com/docs?a=1"');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value.normalized, 'https://example.com/docs?a=1');
  assert.ok(r.value.warnings.some((w) => w.includes('assumed https://')));
  const local = parseUrlInput('localhost:3000/api');
  assert.equal(local.ok, true);
  if (local.ok) assert.equal(local.value.hostname, 'localhost');
});

test('url-parse: flags default ports and embedded credentials', () => {
  const a = parseUrlInput('https://example.com:443/path');
  assert.equal(a.ok, true);
  if (!a.ok) return;
  assert.equal(a.value.port, '443');
  assert.equal(a.value.isDefaultPort, true);
  assert.ok(a.value.warnings.some((w) => w.includes('default for https')));

  const b = parseUrlInput('https://admin:secret@example.com/');
  assert.equal(b.ok, true);
  if (!b.ok) return;
  assert.equal(b.value.hasCredentials, true);
  assert.equal(b.value.username, 'admin');
  assert.ok(b.value.warnings.some((w) => w.includes('credentials')));
});

test('url-parse: handles IPv6 hosts and non-http schemes', () => {
  const r = parseUrlInput('http://[::1]:8080/status?ok=1');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value.hostname, '[::1]');
  assert.equal(r.value.port, '8080');
  const mail = parseUrlInput('mailto:ada@example.com');
  assert.equal(mail.ok, true);
  if (mail.ok) assert.equal(mail.value.scheme, 'mailto');
});

test('url-parse: reports malformed percent encoding without crashing', () => {
  const r = parseUrlInput('https://example.com/%E0%A4%A?bad=%ZZ&good=ok');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value.params.find((p) => p.key === 'bad')?.value, '%ZZ');
  assert.equal(r.value.params.find((p) => p.key === 'bad')?.decodes, false);
  assert.ok(r.value.warnings.some((w) => w.includes('percent-encoding')));
});

test('url-parse: rejects empty or clearly invalid input', () => {
  assert.equal(parseUrlInput('').ok, false);
  assert.equal(parseUrlInput('https://exa mple.com/').ok, false);
  const badPort = parseUrlInput('https://example.com:99999/');
  assert.equal(badPort.ok, false);
});

test('url-parse: rebuilds a URL from edited parts', () => {
  const b = buildUrlFromParts({ scheme: 'https', hostname: 'api.example.com', port: '8443', pathname: 'v2/items', query: '?page=2&q=a b', hash: '#top' });
  assert.equal(b.ok, true);
  if (!b.ok) return;
  assert.equal(b.url, 'https://api.example.com:8443/v2/items?page=2&q=a%20b#top');
  assert.equal(buildUrlFromParts({ scheme: 'https', hostname: '', pathname: '/' }).ok, false);
  assert.equal(buildUrlFromParts({ scheme: 'https', hostname: 'x.com', port: 'abc' }).ok, false);
});

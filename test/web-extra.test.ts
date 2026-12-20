import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRobotsTxt,
  HTTP_STATUS_CODES,
  HTTP_STATUS_CLASSES,
  searchHttpStatus,
  parseUserAgent,
} from '../src/lib/web-extra.ts';

test('robots: builds allow-all file with sitemap', () => {
  const r = buildRobotsTxt({ sitemaps: ['https://codetiny.org/sitemap-index.xml'] });
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value, 'User-agent: *\nAllow: /\n\nSitemap: https://codetiny.org/sitemap-index.xml\n');
});

test('robots: adds missing leading slashes, crawl-delay and custom user agent', () => {
  const r = buildRobotsTxt({ userAgent: 'Googlebot', allow: ['/blog'], disallow: ['admin', '/private/'], crawlDelay: 12.6 });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value, 'User-agent: Googlebot\nAllow: /blog\nDisallow: /admin\nDisallow: /private/\nCrawl-delay: 13\n');
});

test('robots: disallow-all overrides other rules', () => {
  const r = buildRobotsTxt({ disallowAll: true, disallow: ['/x'], allow: ['/y'] });
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.value, 'User-agent: *\nDisallow: /\n');
});

test('robots: rejects invalid sitemaps and newlines in user-agent', () => {
  const bad = buildRobotsTxt({ sitemaps: ['ftp://example.com/x.xml'] });
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.match(bad.message, /full URL/);
  const bad2 = buildRobotsTxt({ sitemaps: ['https://example.com/a b'] });
  assert.equal(bad2.ok, false);
  const ua = buildRobotsTxt({ userAgent: '*\nDisallow: /' });
  assert.equal(ua.ok, false);
});

test('http status: table has unique codes, all 5 classes and valid text', () => {
  const codes = HTTP_STATUS_CODES.map((s) => s.code);
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(HTTP_STATUS_CODES.length >= 60);
  for (const s of HTTP_STATUS_CODES) {
    assert.equal(s.cls, Math.floor(s.code / 100));
    assert.ok(s.name.length > 1 && s.description.length > 10, `${s.code} text`);
  }
  assert.deepEqual(HTTP_STATUS_CLASSES.map((c) => c.id), ['all', '1', '2', '3', '4', '5']);
  for (const c of ['1', '2', '3', '4', '5'] as const) {
    assert.ok(HTTP_STATUS_CODES.some((s) => String(s.cls) === c), `class ${c}`);
  }
});

test('http status: search matches code, name and description with class filter', () => {
  assert.equal(searchHttpStatus('429')[0].name, 'Too Many Requests');
  assert.equal(searchHttpStatus('418')[0].name, "I'm a Teapot");
  assert.ok(searchHttpStatus('not found').some((s) => s.code === 404));
  assert.ok(searchHttpStatus('redirect', '3').every((s) => s.cls === 3));
  assert.equal(searchHttpStatus('redirect', '3').length, 2);
  assert.equal(searchHttpStatus('', '5').length, HTTP_STATUS_CODES.filter((s) => s.cls === 5).length);
  assert.equal(searchHttpStatus('zzzz-nothing').length, 0);
  assert.equal(searchHttpStatus('').length, HTTP_STATUS_CODES.length);
});

test('user-agent: parses major desktop and mobile browsers', () => {
  const chromeMac = parseUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36');
  assert.equal(chromeMac.browser, 'Chrome');
  assert.equal(chromeMac.browserVersion, '126.0.0.0');
  assert.equal(chromeMac.engine, 'Blink');
  assert.equal(chromeMac.os, 'macOS');
  assert.equal(chromeMac.osVersion, '10.15.7');
  assert.equal(chromeMac.deviceType, 'Desktop');

  const iphone = parseUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1');
  assert.equal(iphone.browser, 'Safari');
  assert.equal(iphone.os, 'iOS');
  assert.equal(iphone.osVersion, '17.5');
  assert.equal(iphone.engine, 'WebKit');
  assert.equal(iphone.deviceType, 'Mobile');

  const edge = parseUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0');
  assert.equal(edge.browser, 'Microsoft Edge');
  assert.equal(edge.os, 'Windows');
  assert.equal(edge.osVersion, '10 / 11');
  assert.equal(edge.engine, 'Blink');

  const ff = parseUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0');
  assert.equal(ff.browser, 'Firefox');
  assert.equal(ff.engine, 'Gecko');

  const android = parseUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36');
  assert.equal(android.os, 'Android');
  assert.equal(android.osVersion, '14');
  assert.equal(android.deviceType, 'Mobile');

  const ipad = parseUserAgent('Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1');
  assert.equal(ipad.os, 'iOS');
  assert.equal(ipad.deviceType, 'Tablet');
});

test('user-agent: detects bots, CLI clients and empty input', () => {
  const g = parseUserAgent('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)');
  assert.equal(g.browser, 'Googlebot');
  assert.equal(g.isBot, true);
  assert.equal(g.deviceType, 'Bot');
  assert.equal(parseUserAgent('SomeCustomBot/1.0 (+http://x)').isBot, true);
  assert.equal(parseUserAgent('curl/8.4.0').browser, 'curl');
  assert.equal(parseUserAgent('python-requests/2.31.0').browser, 'python-requests');
  assert.equal(parseUserAgent('PostmanRuntime/7.39.0').browser, 'Postman');
  const empty = parseUserAgent('');
  assert.equal(empty.browser, 'Unknown');
  assert.equal(empty.deviceType, 'Unknown');
});

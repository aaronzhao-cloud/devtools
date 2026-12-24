import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMetaTags, escapeHtmlAttr } from '../src/lib/meta-tags.ts';

test('full input yields ordered title / description / canonical / viewport / OG / Twitter tags', () => {
  const r = generateMetaTags({
    title: 'Free JSON Formatter', description: 'Format and validate JSON in your browser.',
    url: 'https://example.com/json-formatter', image: 'https://example.com/og.png',
    siteName: 'Example', twitterHandle: '@example', locale: 'en_US',
  });
  assert.equal(r.ok, true);
  assert.deepEqual(r.tags.map((t) => (t.tag === 'title' ? 'title' : t.tag === 'link' ? 'rel:' + t.key : `${t.attr}:${t.key}`)), [
    'title', 'name:description', 'name:robots', 'name:viewport', 'rel:canonical',
    'property:og:type', 'property:og:site_name', 'property:og:title', 'property:og:description', 'property:og:url', 'property:og:image', 'property:og:locale',
    'name:twitter:site', 'name:twitter:card', 'name:twitter:title', 'name:twitter:description', 'name:twitter:image',
  ]);
  assert.match(r.html, /^<title>Free JSON Formatter<\/title>\n<meta name="description" content="Format and validate JSON in your browser\.">/);
  assert.match(r.html, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
  assert.match(r.html, /<link rel="canonical" href="https:\/\/example\.com\/json-formatter">/);
  assert.match(r.html, /<meta property="og:image" content="https:\/\/example\.com\/og\.png">/);
  assert.match(r.html, /<meta name="twitter:card" content="summary_large_image">/);
  assert.match(r.html, /<meta name="twitter:site" content="@example">/);
  assert.equal(r.titleLength, 19);
  assert.equal(r.descriptionLength, 41);
  assert.ok(r.warnings.some((w) => /Title is only 19 characters/.test(w)));
  assert.ok(r.warnings.some((w) => /Description is only 41 characters/.test(w)));
});

test('escapes quotes, ampersands and angle brackets in attributes and title', () => {
  const r = generateMetaTags({ title: 'A & B <script>', description: 'Say "hi" & \'bye\' now', url: 'https://example.com/a?x=1&y=2' });
  assert.equal(r.ok, true);
  assert.match(r.html, /<title>A &amp; B &lt;script&gt;<\/title>/);
  assert.match(r.html, /content="Say &quot;hi&quot; &amp; &#39;bye&#39; now"/);
  assert.match(r.html, /href="https:\/\/example\.com\/a\?x=1&amp;y=2"/);
  assert.equal(escapeHtmlAttr(`<a href="x">&'`), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;');
  assert.doesNotMatch(r.html, /<script>/);
});

test('URL normalization: bare domain gets https:// and warning; invalid schemes and relative images fail', () => {
  const r = generateMetaTags({ title: 'Hello', url: 'example.com/page', image: 'cdn.example.com/og.jpg' });
  assert.equal(r.ok, true);
  assert.match(r.html, /href="https:\/\/example\.com\/page"/);
  assert.match(r.html, /content="https:\/\/cdn\.example\.com\/og\.jpg"/);
  assert.ok(r.warnings.some((w) => /Canonical URL had no protocol/.test(w)));
  assert.ok(r.warnings.some((w) => /Image URL had no protocol/.test(w)));

  assert.match(generateMetaTags({ title: 'x', url: 'ftp://example.com' }).error!, /must start with http/);
  assert.match(generateMetaTags({ title: 'x', url: 'not a url' }).error!, /does not look like a valid URL/);
  assert.match(generateMetaTags({ title: 'x', image: '/og.png' }).error!, /must be absolute/);
  assert.match(generateMetaTags({ title: 'x', image: 'javascript:alert(1)' }).error!, /must start with http/);
});

test('no image → twitter:card summary; handle cleanup; robots and twitterCard overrides', () => {
  const r = generateMetaTags({ title: 'Plain page', twitterHandle: 'https://x.com/mysite/', robots: 'noindex, nofollow', includeViewport: false, twitterCard: 'summary' });
  assert.equal(r.ok, true);
  assert.doesNotMatch(r.html, /og:image/);
  assert.match(r.html, /<meta name="twitter:card" content="summary">/);
  assert.match(r.html, /<meta name="twitter:site" content="@mysite">/);
  assert.match(r.html, /<meta name="robots" content="noindex, nofollow">/);
  assert.doesNotMatch(r.html, /name="viewport"/);
  assert.ok(r.warnings.some((w) => /No description/.test(w)));
  assert.ok(r.warnings.some((w) => /No canonical URL/.test(w)));
  assert.ok(r.warnings.some((w) => /No og:image/.test(w)));
  const r2 = generateMetaTags({ title: 'x', image: 'https://e.com/a.png', twitterCard: 'summary' });
  assert.match(r2.html, /<meta name="twitter:card" content="summary">/);
});

test('length warnings trigger at thresholds and long input does not crash', () => {
  const long = generateMetaTags({ title: 'T'.repeat(61), description: 'D'.repeat(161) });
  assert.equal(long.ok, true);
  assert.ok(long.warnings.some((w) => /Title is 61 characters/.test(w)));
  assert.ok(long.warnings.some((w) => /Description is 161 characters/.test(w)));
  const edge = generateMetaTags({ title: 'T'.repeat(60), description: 'D'.repeat(160) });
  assert.equal(edge.warnings.some((w) => /characters/.test(w)), false);
  const shortTitle = generateMetaTags({ title: 'Short', description: 'A good description of about eighty characters that sits right in the sweet spot for Google.' });
  assert.ok(shortTitle.warnings.some((w) => /Title is only 5 characters/.test(w)));
  assert.equal(shortTitle.warnings.some((w) => /Description/.test(w)), false);
});

test('error on empty form; whitespace collapsed; preview reflects cleaned values', () => {
  assert.match(generateMetaTags({}).error!, /Enter at least a page title/);
  assert.match(generateMetaTags({ title: '  ', description: ' ', url: '' }).error!, /Enter at least a page title/);
  const r = generateMetaTags({ title: '  My   Page \n Title ', description: ' Line  one\n line two ', url: 'https://example.com' });
  assert.equal(r.preview.title, 'My Page Title');
  assert.equal(r.preview.description, 'Line one line two');
  assert.equal(r.preview.url, 'https://example.com/');
  assert.match(r.html, /<title>My Page Title<\/title>/);
  assert.match(r.html, /og:url" content="https:\/\/example\.com\/"/);
});

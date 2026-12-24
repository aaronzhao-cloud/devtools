import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOpenGraph, escapeAttr } from '../src/lib/open-graph.ts';

test('open graph: full input generates og and twitter tags in order', () => {
  const r = generateOpenGraph({
    url: 'https://example.com/blog/post',
    title: 'How to Ship Faster',
    description: 'A practical guide to shipping web features faster with fewer regressions and cleaner release notes for your team.',
    image: 'https://example.com/og.png',
    imageAlt: 'Release dashboard',
    imageWidth: 1200,
    imageHeight: 630,
    siteName: 'Example',
    type: 'article',
    locale: 'en_US',
    twitterSite: 'example',
    twitterCreator: '@writer',
    fbAppId: '1234567890',
  });
  assert.equal(r.ok, true);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  const map = Object.fromEntries(r.tags.map((t) => [t.key, t.content]));
  assert.equal(map['og:type'], 'article');
  assert.equal(map['og:site_name'], 'Example');
  assert.equal(map['og:title'], 'How to Ship Faster');
  assert.equal(map['og:url'], 'https://example.com/blog/post');
  assert.equal(map['og:image'], 'https://example.com/og.png');
  assert.equal(map['og:image:width'], '1200');
  assert.equal(map['og:image:height'], '630');
  assert.equal(map['og:image:alt'], 'Release dashboard');
  assert.equal(map['og:image:type'], 'image/png');
  assert.equal(map['twitter:card'], 'summary_large_image');
  assert.equal(map['twitter:site'], '@example');
  assert.equal(map['twitter:creator'], '@writer');
  assert.equal(map['twitter:title'], 'How to Ship Faster');
  assert.equal(map['fb:app_id'], '1234567890');
  assert.deepEqual(r.tags.slice(0, 7).map((t) => t.key), [
    'og:type', 'og:site_name', 'og:title', 'og:description', 'og:url', 'og:image', 'og:image:width',
  ]);
  assert.match(r.html, /^<meta property="og:type" content="article">\n/);
  assert.match(r.html, /<meta name="twitter:card" content="summary_large_image">/);
  assert.equal(r.html.split('\n').length, r.tags.length);
});

test('open graph: minimal input falls back to summary card and warns about missing pieces', () => {
  const r = generateOpenGraph({ title: 'Just a Title' });
  assert.equal(r.ok, true);
  const map = Object.fromEntries(r.tags.map((t) => [t.key, t.content]));
  assert.equal(map['og:description'], '');
  assert.equal(map['twitter:card'], 'summary');
  assert.equal(map['twitter:title'], 'Just a Title');
  assert.equal(map['og:image'], undefined);
  assert.equal(map['twitter:image'], undefined);
  assert.ok(r.warnings.some((w) => /No og:image/.test(w)));
  assert.ok(r.warnings.some((w) => /No page URL/.test(w)));
  assert.ok(r.warnings.some((w) => /No description/.test(w)));
});

test('open graph: twitter overrides win and default card is large image when image exists', () => {
  const r = generateOpenGraph({
    title: 'Page',
    description: 'Short but usable description for a card preview that is long enough to pass.',
    image: 'https://example.com/a.jpg',
    twitterTitle: 'X-only title',
    twitterDescription: 'X-only description',
    twitterImage: 'https://example.com/x.jpg',
  });
  const map = Object.fromEntries(r.tags.map((t) => [t.key, t.content]));
  assert.equal(map['twitter:card'], 'summary_large_image');
  assert.equal(map['twitter:title'], 'X-only title');
  assert.equal(map['twitter:description'], 'X-only description');
  assert.equal(map['twitter:image'], 'https://example.com/x.jpg');
  assert.equal(map['og:image'], 'https://example.com/a.jpg');
});

test('open graph: blocking errors produce no tags', () => {
  const noTitle = generateOpenGraph({ title: '  ', image: 'https://example.com/a.png' });
  assert.equal(noTitle.ok, false);
  assert.match(noTitle.errors[0], /title/i);
  assert.equal(noTitle.html, '');

  const bad = generateOpenGraph({ title: 'Ok', image: '/relative.png', url: 'ftp://x', type: 'blog', twitterImage: 'nope' });
  assert.equal(bad.ok, false);
  assert.equal(bad.errors.length, 4);
  assert.ok(bad.errors.some((e) => /og:image/.test(e)));
  assert.ok(bad.errors.some((e) => /og:url/.test(e)));
  assert.ok(bad.errors.some((e) => /og:type/.test(e)));
  assert.ok(bad.errors.some((e) => /twitter:image/.test(e)));
});

test('open graph: length, size, handle and locale warnings', () => {
  const r = generateOpenGraph({
    title: 'T'.repeat(75),
    description: 'D'.repeat(210),
    image: 'https://example.com/square.png',
    imageWidth: 800,
    imageHeight: 800,
    locale: 'english',
    twitterSite: 'this_handle_is_way_too_long',
    fbAppId: 'abc',
    twitterCard: 'player',
  });
  assert.equal(r.ok, true);
  const joined = r.warnings.join('\n');
  assert.match(joined, /Title is 75 characters/);
  assert.match(joined, /Description is 210 characters/);
  assert.match(joined, /Image is 800 × 800/);
  assert.match(joined, /aspect ratio/);
  assert.match(joined, /Locale should look like/);
  assert.match(joined, /X handle/);
  assert.match(joined, /fb:app_id/);
  const map = Object.fromEntries(r.tags.map((t) => [t.key, t.content]));
  assert.equal(map['twitter:card'], 'summary_large_image');
});

test('open graph: width without height warns and html escapes quotes', () => {
  const r = generateOpenGraph({
    title: 'Tom & "Jerry" <show>',
    image: 'https://example.com/a.jpg',
    imageWidth: 1200,
  });
  assert.equal(r.ok, true);
  assert.ok(r.warnings.some((w) => /both og:image:width and og:image:height/.test(w)));
  assert.match(r.html, /content="Tom &amp; &quot;Jerry&quot; &lt;show&gt;"/);
  assert.equal(escapeAttr(`a&"<>`), 'a&amp;&quot;&lt;&gt;');
  assert.equal(r.lengths.title, 20);
});
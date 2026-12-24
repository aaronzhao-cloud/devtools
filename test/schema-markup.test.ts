import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSchemaMarkup, schemaSample, SCHEMA_TYPES, PRODUCT_AVAILABILITY } from '../src/lib/schema-markup.ts';

test('every schema type has a valid, complete sample', () => {
  for (const t of SCHEMA_TYPES) {
    const r = generateSchemaMarkup(t.value, schemaSample(t.value));
    assert.equal(r.ok, true, t.value + ': ' + JSON.stringify(r.errors));
    assert.equal(r.ok, true);
    assert.match(r.scriptTag, /^<script type="application\/ld\+json">\n/);
    assert.match(r.scriptTag, /\n<\/script>$/);
    const parsed = JSON.parse(r.json);
    assert.equal(parsed['@context'], 'https://schema.org');
    assert.ok(parsed['@type']);
  }
});

test('FAQPage builds Question/Answer pairs and warns about Google limits', () => {
  const r = generateSchemaMarkup('faq', { questions: [{ question: 'Q1?', answer: 'A1.' }, { question: '', answer: '' }, { question: 'Q2?', answer: 'A2.' }] });
  assert.equal(r.ok, true);
  assert.equal((r.data!.mainEntity as any[]).length, 2);
  assert.deepEqual((r.data!.mainEntity as any[])[0], { '@type': 'Question', name: 'Q1?', acceptedAnswer: { '@type': 'Answer', text: 'A1.' } });
  assert.match(r.warnings[0], /government and health/);
  const bad = generateSchemaMarkup('faq', { questions: [{ question: 'Only question' }] });
  assert.equal(bad.ok, false);
  assert.match(bad.errors[0].message, /answer/);
  assert.equal(bad.scriptTag, '');
  const empty = generateSchemaMarkup('faq', { questions: [] });
  assert.equal(empty.ok, false);
});

test('Product validates price/currency/rating and builds Offer + AggregateRating', () => {
  const r = generateSchemaMarkup('product', schemaSample('product'));
  assert.equal(r.ok, true);
  const p = r.data!;
  assert.equal(p['@type'], 'Product');
  assert.deepEqual(p.offers, { '@type': 'Offer', url: 'https://example.com/products/aeropress', price: '39.95', priceCurrency: 'USD', availability: 'https://schema.org/InStock' });
  assert.deepEqual(p.aggregateRating, { '@type': 'AggregateRating', ratingValue: '4.8', reviewCount: '1250' });
  assert.deepEqual(p.brand, { '@type': 'Brand', name: 'AeroPress' });
  assert.deepEqual(p.image, ['https://example.com/images/aeropress.jpg']);

  const bad = generateSchemaMarkup('product', { name: 'X', price: '$39', priceCurrency: 'usd', availability: 'Maybe', ratingValue: '6', reviewCount: '0', image: 'not-a-url' });
  assert.equal(bad.ok, false);
  const fields = bad.errors.map((e) => e.field);
  assert.ok(fields.includes('price'));
  assert.ok(fields.includes('availability'));
  assert.ok(fields.includes('ratingValue'));
  assert.ok(fields.includes('reviewCount'));
  assert.ok(fields.includes('image'));
  assert.equal(generateSchemaMarkup('product', { name: 'Only name' }).ok, false);
  assert.equal(PRODUCT_AVAILABILITY.length, 8);
  assert.equal(generateSchemaMarkup('product', { name: 'X', price: '10', priceCurrency: 'EUR' }).ok, true);
});

test('Article requires headline, image, dates and author; dateModified falls back', () => {
  const r = generateSchemaMarkup('article', { headline: 'Hello', image: 'https://x.com/a.jpg', datePublished: '2026-12-24', authorName: 'Ada' });
  assert.equal(r.ok, true);
  assert.equal(r.data!.dateModified, '2026-12-24');
  assert.deepEqual(r.data!.author, { '@type': 'Person', name: 'Ada' });
  assert.ok(r.warnings.some((w) => /publisher/.test(w)));
  const bad = generateSchemaMarkup('article', { headline: 'x'.repeat(120), image: 'ftp://x', datePublished: '24-12-2026', authorName: '' });
  assert.equal(bad.ok, false);
  const fields = bad.errors.map((e) => e.field);
  assert.ok(fields.includes('image'));
  assert.ok(fields.includes('datePublished'));
  assert.ok(fields.includes('authorName'));
  assert.ok(bad.warnings.some((w) => /110 characters/.test(w)));
});

test('HowTo builds steps, validates totalTime and step text', () => {
  const r = generateSchemaMarkup('howto', { name: 'Reset', totalTime: 'PT5M', steps: [{ name: 'A', text: 'Do A' }, { text: 'Do B' }, { name: '', text: '' }] });
  assert.equal(r.ok, true);
  assert.equal((r.data!.step as any[]).length, 2);
  assert.deepEqual((r.data!.step as any[])[0], { '@type': 'HowToStep', name: 'A', text: 'Do A' });
  const bad = generateSchemaMarkup('howto', { name: '', totalTime: '5 minutes', steps: [{ name: 'No text' }] });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => e.field === 'totalTime'));
  assert.ok(bad.errors.some((e) => e.field === 'steps.0.text'));
});

test('BreadcrumbList numbers positions automatically and needs 2+ valid items', () => {
  const r = generateSchemaMarkup('breadcrumb', { items: [{ name: 'Home', url: 'https://x.com/' }, { name: '', url: '' }, { name: 'Page', url: 'https://x.com/page' }] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.data!.itemListElement, [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://x.com/' },
    { '@type': 'ListItem', position: 2, name: 'Page', item: 'https://x.com/page' },
  ]);
  const one = generateSchemaMarkup('breadcrumb', { items: [{ name: 'Home', url: 'https://x.com/' }] });
  assert.equal(one.ok, false);
  assert.match(one.errors[0].message, /at least 2/);
  const rel = generateSchemaMarkup('breadcrumb', { items: [{ name: 'A', url: '/a' }, { name: 'B', url: '/b' }] });
  assert.equal(rel.ok, false);
});

test('Organization parses sameAs list and validates URLs/email', () => {
  const r = generateSchemaMarkup('organization', schemaSample('organization'));
  assert.equal(r.ok, true);
  assert.deepEqual(r.data!.sameAs, ['https://x.com/example', 'https://www.linkedin.com/company/example']);
  assert.equal(r.data!.email, 'hello@example.com');
  const bad = generateSchemaMarkup('organization', { name: '', url: 'example.com', logo: 'logo.png', sameAs: 'https://ok.com\nnot-a-url', email: 'nope' });
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.errors.map((e) => e.field).sort(), ['email', 'logo', 'name', 'sameAs', 'url'].sort());
  const min = generateSchemaMarkup('organization', { name: 'Acme' });
  assert.equal(min.ok, true);
  assert.ok(min.warnings.length >= 2);
});

test('script output escapes closing script sequences', () => {
  const r = generateSchemaMarkup('faq', { questions: [{ question: 'Is </script><script>alert(1)</script> safe?', answer: 'Yes — the tag is escaped.' }] });
  assert.equal(r.ok, true);
  assert.ok(!/<\/script><script>alert/.test(r.scriptTag));
  assert.match(r.scriptTag, /\\u003c\/script>/);
  assert.equal((r.scriptTag.match(/<\/script>/g) || []).length, 1);
});

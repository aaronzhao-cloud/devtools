// JSON-LD structured data (schema.org) generator with Google Rich Results field checks.
// Pure functions shared by the browser UI and Node tests.

export type SchemaType = 'faq' | 'product' | 'article' | 'howto' | 'breadcrumb' | 'organization';

export type SchemaIssue = { field: string; message: string };

export type SchemaResult = {
  ok: boolean;
  data: Record<string, unknown> | null;
  json: string;
  scriptTag: string;
  errors: SchemaIssue[];
  warnings: string[];
};

export const SCHEMA_TYPES: { value: SchemaType; label: string; hint: string }[] = [
  { value: 'faq', label: 'FAQPage', hint: 'Question & answer blocks that are visible on the page.' },
  { value: 'product', label: 'Product', hint: 'Product page with price, availability, brand and ratings.' },
  { value: 'article', label: 'Article', hint: 'News, blog or guide article with author and publisher.' },
  { value: 'howto', label: 'HowTo', hint: 'Step-by-step instructions with ordered steps.' },
  { value: 'breadcrumb', label: 'BreadcrumbList', hint: 'Breadcrumb trail shown in search results.' },
  { value: 'organization', label: 'Organization', hint: 'Company, brand or website identity.' },
];

export const PRODUCT_AVAILABILITY = ['InStock', 'OutOfStock', 'PreOrder', 'BackOrder', 'LimitedAvailability', 'SoldOut', 'OnlineOnly', 'InStoreOnly'];

const URL_RE = /^https?:\/\/[^\s]+$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const CURRENCY_RE = /^[A-Z]{3}$/;
const ISO_DURATION_RE = /^P(\d+Y)?(\d+M)?(\d+W)?(\d+D)?(T(\d+H)?(\d+M)?(\d+(\.\d+)?S)?)?$/;

const s = (v: unknown): string => (typeof v === 'string' ? v.trim() : v === null || v === undefined ? '' : String(v).trim());
const isUrl = (v: string) => URL_RE.test(v);
const isDate = (v: string) => DATE_RE.test(v) && !Number.isNaN(Date.parse(v));
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function schemaSample(type: SchemaType): Record<string, any> {
  switch (type) {
    case 'faq':
      return { questions: [
        { question: 'How long does shipping take?', answer: 'Orders ship within 24 hours and arrive in 3–5 business days.' },
        { question: 'Can I return an item?', answer: 'Yes — unused items can be returned within 30 days for a full refund.' },
      ] };
    case 'product':
      return { name: 'AeroPress Coffee Maker', description: 'Compact manual coffee press for smooth, grit-free coffee in about a minute.', image: 'https://example.com/images/aeropress.jpg', brand: 'AeroPress', sku: 'AP-001', price: '39.95', priceCurrency: 'USD', availability: 'InStock', url: 'https://example.com/products/aeropress', ratingValue: '4.8', reviewCount: '1250' };
    case 'article':
      return { headline: 'How to Validate JSON Schema in the Browser', description: 'A practical guide to Draft 7 and Draft 2020-12 validation with real error paths.', image: 'https://example.com/images/json-schema-guide.jpg', datePublished: '2026-12-20T09:00:00Z', dateModified: '2026-12-24T10:30:00Z', authorName: 'Jordan Lee', authorUrl: 'https://example.com/authors/jordan-lee', publisherName: 'Example Tech', publisherLogo: 'https://example.com/logo.png', url: 'https://example.com/blog/json-schema-guide' };
    case 'howto':
      return { name: 'How to Reset a Wi‑Fi Router', description: 'A clean restart fixes most home Wi‑Fi issues in under five minutes.', totalTime: 'PT5M', steps: [
        { name: 'Power cycle', text: 'Unplug the router, wait 30 seconds, then plug it back in.' },
        { name: 'Wait for the lights', text: 'Wait 2 minutes until the internet and Wi‑Fi lights are solid.' },
        { name: 'Reconnect', text: 'Reconnect your device and test a web page.' },
      ] };
    case 'breadcrumb':
      return { items: [
        { name: 'Home', url: 'https://example.com/' },
        { name: 'Developer Tools', url: 'https://example.com/developer-tools/' },
        { name: 'JSON Formatter', url: 'https://example.com/json-formatter/' },
      ] };
    case 'organization':
      return { name: 'Example Tools Inc.', url: 'https://example.com', logo: 'https://example.com/logo.png', description: 'Free browser-based developer tools.', sameAs: 'https://x.com/example\nhttps://www.linkedin.com/company/example', email: 'hello@example.com' };
  }
}

function ok(data: Record<string, unknown>, errors: SchemaIssue[], warnings: string[]): SchemaResult {
  const json = JSON.stringify(data, null, 2).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const scriptTag = errors.length ? '' : `<script type="application/ld+json">\n${json}\n</script>`;
  return { ok: errors.length === 0, data, json, scriptTag, errors, warnings };
}

function buildFaq(input: Record<string, any>): SchemaResult {
  const errors: SchemaIssue[] = [];
  const warnings: string[] = [];
  const rows: any[] = Array.isArray(input.questions) ? input.questions : [];
  const mainEntity: any[] = [];
  rows.forEach((r, i) => {
    const q = s(r?.question), a = s(r?.answer);
    if (!q && !a) return; // ignore fully empty rows
    if (!q) errors.push({ field: `questions.${i}.question`, message: `Question ${i + 1} needs a question.` });
    if (!a) errors.push({ field: `questions.${i}.answer`, message: `Question ${i + 1} needs an answer.` });
    if (q && a) mainEntity.push({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } });
  });
  if (!mainEntity.length) errors.push({ field: 'questions', message: 'Add at least one question with an answer.' });
  if (warnings.length === 0) warnings.push('Google limited FAQ rich results in 2023 to authoritative government and health sites. FAQPage markup still helps Google and AI answer engines understand your Q&A — keep every Q&A visible on the page (no hidden "FAQ schema only" text).');
  return ok({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity }, errors, warnings);
}

function buildProduct(input: Record<string, any>): SchemaResult {
  const errors: SchemaIssue[] = [];
  const warnings: string[] = [];
  const name = s(input.name), image = s(input.image), desc = s(input.description), brand = s(input.brand), sku = s(input.sku), url = s(input.url);
  const price = s(input.price), currency = s(input.priceCurrency).toUpperCase(), availability = s(input.availability) || 'InStock';
  const rating = s(input.ratingValue), reviews = s(input.reviewCount);
  if (!name) errors.push({ field: 'name', message: 'Product name is required.' });
  if (image && !isUrl(image)) errors.push({ field: 'image', message: 'Image must be a full https:// URL.' });
  if (url && !isUrl(url)) errors.push({ field: 'url', message: 'Product URL must start with http:// or https://.' });
  const hasOffer = !!(price || input.priceCurrency || input.availability);
  const hasRating = !!(rating || reviews);
  if (hasOffer) {
    if (!price) errors.push({ field: 'price', message: 'Add the price when offers/availability is set.' });
    else if (!/^\d+(\.\d{1,2})?$/.test(price) || Number(price) <= 0) errors.push({ field: 'price', message: 'Price must be a positive number like 39.95 (no currency symbol).' });
    if (!currency) errors.push({ field: 'priceCurrency', message: 'Currency is required — use a 3-letter code like USD or EUR.' });
    else if (!CURRENCY_RE.test(currency)) errors.push({ field: 'priceCurrency', message: 'Currency must be a 3-letter ISO code (e.g. USD, EUR, GBP).' });
    if (!PRODUCT_AVAILABILITY.includes(availability)) errors.push({ field: 'availability', message: 'Availability must be one of: ' + PRODUCT_AVAILABILITY.join(', ') + '.' });
  }
  if (hasRating) {
    if (!rating) errors.push({ field: 'ratingValue', message: 'Add a rating value (1–5) when review count is set.' });
    else if (!/^[1-5](\.\d+)?$/.test(rating)) errors.push({ field: 'ratingValue', message: 'Rating must be between 1 and 5.' });
    if (!reviews) errors.push({ field: 'reviewCount', message: 'Add the number of reviews when rating is set.' });
    else if (!/^\d+$/.test(reviews) || Number(reviews) <= 0) errors.push({ field: 'reviewCount', message: 'Review count must be a whole number above 0.' });
  }
  if (!hasOffer && !hasRating) warnings.push('Product snippets need at least one of offers, review or aggregateRating — add a price or rating to be eligible.');
  if (!image) warnings.push('Add an image URL (at least 1200 px wide) for product rich results.');
  if (!desc) warnings.push('Add a short description — it is used in product snippets.');
  if (!brand) warnings.push('Add a brand name for better product matching.');
  if (!url) warnings.push('Add the product page URL so Google can link the offer.');
  if (!hasOffer && !hasRating) errors.push({ field: 'offers', message: 'Add either offer details (price + currency) or a rating with review count.' });
  const data: Record<string, unknown> = { '@context': 'https://schema.org', '@type': 'Product', name };
  if (image) data.image = [image];
  if (desc) data.description = desc;
  if (sku) data.sku = sku;
  if (brand) data.brand = { '@type': 'Brand', name: brand };
  if (url) data.url = url;
  if (hasOffer) {
    data.offers = { '@type': 'Offer', url: url || undefined, price, priceCurrency: currency, availability: `https://schema.org/${availability}` };
  }
  if (hasRating && rating && reviews) data.aggregateRating = { '@type': 'AggregateRating', ratingValue: rating, reviewCount: reviews };
  if (data.offers) { const o: any = data.offers; Object.keys(o).forEach((k) => o[k] === undefined && delete o[k]); }
  return ok(data, errors, warnings);
}

function buildArticle(input: Record<string, any>): SchemaResult {
  const errors: SchemaIssue[] = [];
  const warnings: string[] = [];
  const headline = s(input.headline), desc = s(input.description), image = s(input.image), published = s(input.datePublished), modified = s(input.dateModified), author = s(input.authorName), authorUrl = s(input.authorUrl), publisher = s(input.publisherName), logo = s(input.publisherLogo), url = s(input.url);
  if (!headline) errors.push({ field: 'headline', message: 'Headline is required.' });
  else if (headline.length > 110) warnings.push('Headline is longer than 110 characters — Google recommends a concise headline.');
  if (!image) errors.push({ field: 'image', message: 'Article image is required by Google (https:// URL).' });
  else if (!isUrl(image)) errors.push({ field: 'image', message: 'Image must be a full https:// URL.' });
  if (!published) errors.push({ field: 'datePublished', message: 'Published date is required (ISO 8601, e.g. 2026-12-24 or 2026-12-24T09:00:00Z).' });
  else if (!isDate(published)) errors.push({ field: 'datePublished', message: 'Published date must be ISO 8601: YYYY-MM-DD or YYYY-MM-DDTHH:MM:SSZ.' });
  if (modified && !isDate(modified)) errors.push({ field: 'dateModified', message: 'Modified date must be ISO 8601.' });
  if (!author) errors.push({ field: 'authorName', message: 'Author name is required.' });
  if (authorUrl && !isUrl(authorUrl)) errors.push({ field: 'authorUrl', message: 'Author URL must start with http:// or https://.' });
  if (!publisher) warnings.push('Add the publisher name (recommended for Top Stories and Discover).');
  if (!modified) warnings.push('Add dateModified — Google recommends showing when the article was last updated.');
  if (!desc) warnings.push('Add a description for search snippets.');
  if (url && !isUrl(url)) errors.push({ field: 'url', message: 'Article URL must start with http:// or https://.' });
  const data: Record<string, unknown> = { '@context': 'https://schema.org', '@type': 'Article', headline };
  if (image) data.image = [image];
  if (desc) data.description = desc;
  if (published) data.datePublished = published;
  data.dateModified = modified || published || undefined;
  if (author) data.author = { '@type': 'Person', name: author, ...(authorUrl ? { url: authorUrl } : {}) };
  if (publisher) data.publisher = { '@type': 'Organization', name: publisher, ...(logo ? { logo: { '@type': 'ImageObject', url: logo } } : {}) };
  if (url) data.mainEntityOfPage = { '@type': 'WebPage', '@id': url };
  if (data.dateModified === undefined) delete data.dateModified;
  return ok(data, errors, warnings);
}

function buildHowTo(input: Record<string, any>): SchemaResult {
  const errors: SchemaIssue[] = [];
  const warnings: string[] = [];
  const name = s(input.name), desc = s(input.description), totalTime = s(input.totalTime);
  const rows: any[] = Array.isArray(input.steps) ? input.steps : [];
  const steps: any[] = [];
  rows.forEach((r, i) => {
    const t = s(r?.text), n = s(r?.name);
    if (!t && !n) return;
    if (!t) errors.push({ field: `steps.${i}.text`, message: `Step ${i + 1} needs instruction text.` });
    else steps.push({ '@type': 'HowToStep', ...(n ? { name: n } : {}), text: t });
  });
  if (!name) errors.push({ field: 'name', message: 'HowTo name is required.' });
  if (!steps.length) errors.push({ field: 'steps', message: 'Add at least one step with instruction text.' });
  if (totalTime && !ISO_DURATION_RE.test(totalTime)) errors.push({ field: 'totalTime', message: 'Total time must be an ISO 8601 duration like PT5M or PT1H30M.' });
  warnings.push('Google scaled back HowTo rich results, but HowTo schema still helps search and AI systems parse instructions. Use real steps that match the visible page.');
  const data: Record<string, unknown> = { '@context': 'https://schema.org', '@type': 'HowTo', name };
  if (desc) data.description = desc;
  if (totalTime) data.totalTime = totalTime;
  data.step = steps;
  return ok(data, errors, warnings);
}

function buildBreadcrumb(input: Record<string, any>): SchemaResult {
  const errors: SchemaIssue[] = [];
  const warnings: string[] = [];
  const rows: any[] = Array.isArray(input.items) ? input.items : [];
  const items: any[] = [];
  rows.forEach((r, i) => {
    const name = s(r?.name), url = s(r?.url);
    if (!name && !url) return;
    if (!name) errors.push({ field: `items.${i}.name`, message: `Breadcrumb ${i + 1} needs a name.` });
    if (!url) errors.push({ field: `items.${i}.url`, message: `Breadcrumb ${i + 1} needs a URL.` });
    else if (!isUrl(url)) errors.push({ field: `items.${i}.url`, message: `Breadcrumb ${i + 1} URL must start with http:// or https://.` });
    if (name && url && isUrl(url)) items.push({ '@type': 'ListItem', position: items.length + 1, name, item: url });
  });
  if (items.length < 2) errors.push({ field: 'items', message: 'A breadcrumb trail needs at least 2 items (e.g. Home → Page).' });
  return ok({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items }, errors, warnings);
}

function buildOrganization(input: Record<string, any>): SchemaResult {
  const errors: SchemaIssue[] = [];
  const warnings: string[] = [];
  const name = s(input.name), url = s(input.url), logo = s(input.logo), desc = s(input.description), sameAsRaw = s(input.sameAs), email = s(input.email);
  if (!name) errors.push({ field: 'name', message: 'Organization name is required.' });
  if (url && !isUrl(url)) errors.push({ field: 'url', message: 'Website URL must start with http:// or https://.' });
  if (logo && !isUrl(logo)) errors.push({ field: 'logo', message: 'Logo must be a full https:// URL.' });
  if (email && !emailRe.test(email)) errors.push({ field: 'email', message: 'Enter a valid email address.' });
  if (!url) warnings.push('Add the official website URL.');
  if (!logo) warnings.push('Add a logo URL (at least 112×112 px) for brand panels.');
  const sameAs = sameAsRaw ? sameAsRaw.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean) : [];
  for (const u of sameAs) if (!isUrl(u)) errors.push({ field: 'sameAs', message: `Not a valid profile URL: ${u}` });
  const data: Record<string, unknown> = { '@context': 'https://schema.org', '@type': 'Organization', name };
  if (url) data.url = url;
  if (logo) data.logo = { '@type': 'ImageObject', url: logo };
  if (desc) data.description = desc;
  if (sameAs.length) data.sameAs = sameAs;
  if (email) data.email = email;
  return ok(data, errors, warnings);
}

/** Generate JSON-LD + copy-ready <script> tag for one schema type. */
export function generateSchemaMarkup(type: SchemaType, input: Record<string, any> = {}): SchemaResult {
  switch (type) {
    case 'faq': return buildFaq(input);
    case 'product': return buildProduct(input);
    case 'article': return buildArticle(input);
    case 'howto': return buildHowTo(input);
    case 'breadcrumb': return buildBreadcrumb(input);
    case 'organization': return buildOrganization(input);
    default: return { ok: false, data: null, json: '', scriptTag: '', errors: [{ field: 'type', message: 'Unknown schema type.' }], warnings: [] };
  }
}

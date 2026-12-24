// Open Graph + Twitter Card tag generator (pure functions, browser + Node).
export type OgInput = {
  url?: string;
  title?: string;
  description?: string;
  image?: string;
  imageAlt?: string;
  imageWidth?: number | null;
  imageHeight?: number | null;
  siteName?: string;
  type?: string;
  locale?: string;
  twitterCard?: string;
  twitterSite?: string;
  twitterCreator?: string;
  twitterTitle?: string;
  twitterDescription?: string;
  twitterImage?: string;
  fbAppId?: string;
};

export type OgTag = { attr: 'property' | 'name'; key: string; content: string };
export type OgResult = {
  ok: boolean;
  errors: string[];
  warnings: string[];
  tags: OgTag[];
  html: string;
  lengths: { title: number; description: number };
};

const OG_TYPES = ['website', 'article', 'product', 'profile', 'video.other', 'book'];
const CARDS = ['summary_large_image', 'summary'];

export const escapeAttr = (s: string): string =>
  String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const isAbsUrl = (s: string): boolean => {
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
};

const clean = (s: unknown): string => (typeof s === 'string' ? s.trim().replace(/\s+/g, ' ') : '');

const normHandle = (s: string): string => {
  const v = s.trim();
  if (!v) return '';
  return v.startsWith('@') ? v : '@' + v;
};

const validHandle = (h: string): boolean => /^@[A-Za-z0-9_]{1,15}$/.test(h);

export function generateOpenGraph(input: OgInput): OgResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const title = clean(input.title);
  const description = clean(input.description);
  const url = clean(input.url);
  const image = clean(input.image);
  const imageAlt = clean(input.imageAlt);
  const siteName = clean(input.siteName);
  const locale = clean(input.locale);
  const type = clean(input.type) || 'website';
  const fbAppId = clean(input.fbAppId);
  const twitterSite = normHandle(clean(input.twitterSite));
  const twitterCreator = normHandle(clean(input.twitterCreator));
  const twitterTitle = clean(input.twitterTitle) || title;
  const twitterDescription = clean(input.twitterDescription) || description;
  const twitterImage = clean(input.twitterImage) || image;

  let card = clean(input.twitterCard) || (twitterImage ? 'summary_large_image' : 'summary');
  const width = input.imageWidth == null || Number.isNaN(Number(input.imageWidth)) ? null : Math.round(Number(input.imageWidth));
  const height = input.imageHeight == null || Number.isNaN(Number(input.imageHeight)) ? null : Math.round(Number(input.imageHeight));

  if (!title) errors.push('Add a page title — it becomes og:title and the headline in every share card.');
  if (title.length > 70) warnings.push(`Title is ${title.length} characters — X cuts titles around 70 characters, and most cards show about 60.`);
  else if (title.length > 60) warnings.push(`Title is ${title.length} characters — some platforms truncate above 60.`);
  if (description.length > 200) warnings.push(`Description is ${description.length} characters — Discord shows about 200 and X about 125.`);
  else if (description && description.length < 50) warnings.push('Description is short — 110–160 characters usually gives a fuller card.');

  if (url && !isAbsUrl(url)) errors.push('og:url must be a full URL starting with http:// or https://.');
  if (!url) warnings.push('No page URL — add og:url so platforms credit the right canonical link.');

  if (image && !isAbsUrl(image)) errors.push('og:image must be a full URL starting with http:// or https:// (relative paths cannot be scraped).');
  if (!image) warnings.push('No og:image — X, Discord and Slack will show a plain text card. Use a 1200 × 630 JPG or PNG.');
  if (twitterImage && !isAbsUrl(twitterImage)) errors.push('twitter:image must be a full URL starting with http:// or https://.');

  if (!OG_TYPES.includes(type)) errors.push(`og:type "${type}" is not a standard type. Use website, article, product, profile, video.other or book.`);
  if (!CARDS.includes(card)) {
    warnings.push(`Unknown twitter:card "${card}" — falling back to summary_large_image.`);
    card = 'summary_large_image';
  }
  if (locale && !/^[a-z]{2}(_[A-Z]{2})?$/.test(locale)) warnings.push('Locale should look like en_US or en (language_TERRITORY).');
  if (twitterSite && !validHandle(twitterSite)) warnings.push('X handle should be 1–15 letters, numbers or underscores, e.g. @yoursite.');
  if (twitterCreator && !validHandle(twitterCreator)) warnings.push('X creator handle should be 1–15 letters, numbers or underscores.');
  if (fbAppId && !/^\d{6,}$/.test(fbAppId)) warnings.push('fb:app_id should be a numeric Facebook app ID.');

  if (image) {
    if ((width && !height) || (height && !width)) warnings.push('Set both og:image:width and og:image:height, or neither — scrapers read them as a pair.');
    if (width && height) {
      const ratio = width / height;
      if (width !== 1200 || height !== 630) warnings.push(`Image is ${width} × ${height} — the recommended size is 1200 × 630 (1.91:1).`);
      if (Math.abs(ratio - 1200 / 630) > 0.06) warnings.push(`Image aspect ratio is ${ratio.toFixed(2)}:1 — large cards expect 1.91:1, so the image may be cropped.`);
    }
  }
  if (!description) warnings.push('No description — add 110–160 characters so the card explains why someone should click.');

  const lengths = { title: title.length, description: description.length };
  if (errors.length) return { ok: false, errors, warnings, tags: [], html: '', lengths };

  const tags: OgTag[] = [];
  const add = (attr: 'property' | 'name', key: string, content: string) => tags.push({ attr, key, content });
  add('property', 'og:type', type);
  if (siteName) add('property', 'og:site_name', siteName);
  add('property', 'og:title', title);
  add('property', 'og:description', description);
  if (url) add('property', 'og:url', url);
  if (image) {
    add('property', 'og:image', image);
    if (width && height) {
      add('property', 'og:image:width', String(width));
      add('property', 'og:image:height', String(height));
    }
    add('property', 'og:image:alt', imageAlt || title);
    if (imageAlt) add('property', 'og:image:type', /\.png(\?|$)/i.test(image) ? 'image/png' : 'image/jpeg');
  }
  if (locale) add('property', 'og:locale', locale);
  if (fbAppId) add('property', 'fb:app_id', fbAppId);

  add('name', 'twitter:card', card);
  if (twitterSite) add('name', 'twitter:site', twitterSite);
  if (twitterCreator) add('name', 'twitter:creator', twitterCreator);
  add('name', 'twitter:title', twitterTitle);
  add('name', 'twitter:description', twitterDescription);
  if (twitterImage) add('name', 'twitter:image', twitterImage);
  if (twitterImage) add('name', 'twitter:image:alt', imageAlt || twitterTitle);

  const html = tags.map((t) => `<meta ${t.attr}="${t.key}" content="${escapeAttr(t.content)}">`).join('\n');
  return { ok: true, errors, warnings, tags, html, lengths };
}
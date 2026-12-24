// Meta tag generator (pure functions): builds <title>, description, canonical, viewport, Open Graph
// and Twitter Card tags from page info, with HTML-attribute escaping, URL checks and length hints.

export type MetaTagInput = {
  title?: string;
  description?: string;
  url?: string;
  image?: string;
  siteName?: string;
  twitterHandle?: string;
  twitterCard?: 'summary_large_image' | 'summary';
  type?: string;
  locale?: string;
  robots?: 'index, follow' | 'noindex, nofollow' | 'index, nofollow' | 'noindex, follow';
  includeViewport?: boolean;
};

export type MetaTag = {
  tag: 'title' | 'meta' | 'link';
  attr?: 'name' | 'property' | 'rel';
  key?: string;
  value?: string;
};

export type MetaTagsResult = {
  ok: boolean;
  error?: string;
  html: string;
  tags: MetaTag[];
  titleLength: number;
  descriptionLength: number;
  warnings: string[];
  preview: { title: string; description: string; url: string };
};

export function escapeHtmlAttr(s: string): string {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function escapeHtmlText(s: string): string {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function normalizeHttpUrl(raw: string, label: string): { value: string; error?: string; added?: boolean } {
  let s = raw.trim();
  if (!s) return { value: '' };
  let added = false;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) { s = 'https://' + s; added = true; }
  let u: URL;
  try { u = new URL(s); } catch { return { value: '', error: `${label} does not look like a valid URL: "${raw.trim()}".` }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { value: '', error: `${label} must start with http:// or https://.` };
  if (!u.hostname || !u.hostname.includes('.')) return { value: '', error: `${label} needs a full domain, e.g. https://example.com/page.` };
  return { value: u.href, added };
}

function cleanHandle(h: string): string {
  const t = h.trim().replace(/^https?:\/\/(www\.)?(twitter|x)\.com\//i, '').replace(/^@+/, '').replace(/[/?#].*$/, '');
  return t ? '@' + t : '';
}

function renderTag(t: MetaTag): string {
  if (t.tag === 'title') return `<title>${escapeHtmlText(t.value || '')}</title>`;
  if (t.tag === 'link') return `<link rel="${t.key}" href="${escapeHtmlAttr(t.value || '')}">`;
  return `<meta ${t.attr}="${t.key}" content="${escapeHtmlAttr(t.value || '')}">`;
}

export function generateMetaTags(input: MetaTagInput): MetaTagsResult {
  const warnings: string[] = [];
  const empty: MetaTagsResult = { ok: false, error: '', html: '', tags: [], titleLength: 0, descriptionLength: 0, warnings, preview: { title: '', description: '', url: '' } };
  const title = (input.title || '').trim().replace(/\s+/g, ' ');
  const description = (input.description || '').trim().replace(/\s+/g, ' ');
  const siteName = (input.siteName || '').trim();
  const rawUrl = (input.url || '').trim();
  const rawImage = (input.image || '').trim();
  if (!title && !description && !rawUrl) return { ...empty, error: 'Enter at least a page title to generate tags.' };

  let url = '';
  if (rawUrl) {
    const u = normalizeHttpUrl(rawUrl, 'Canonical URL');
    if (u.error) return { ...empty, error: u.error };
    url = u.value;
    if (u.added) warnings.push('Canonical URL had no protocol — https:// was added. Check that it is correct.');
  }
  let image = '';
  if (rawImage) {
    if (rawImage.startsWith('/')) return { ...empty, error: 'Image URL must be absolute (start with https://) — social platforms cannot load relative paths.' };
    const u = normalizeHttpUrl(rawImage, 'Image URL');
    if (u.error) return { ...empty, error: u.error };
    image = u.value;
    if (u.added) warnings.push('Image URL had no protocol — https:// was added.');
    if (!/\.(png|jpe?g|webp|gif|avif)(\?|#|$)/i.test(u.value)) warnings.push('Image URL has no file extension — Open Graph scrapers may still work, but a direct .jpg/.png link is safest.');
  }

  const titleLength = title.length;
  const descriptionLength = description.length;
  if (title && titleLength > 60) warnings.push(`Title is ${titleLength} characters — Google usually truncates around 55–60 chars.`);
  else if (title && titleLength < 20) warnings.push(`Title is only ${titleLength} characters — aim for 50–60 to make the most of the result snippet.`);
  if (description && descriptionLength > 160) warnings.push(`Description is ${descriptionLength} characters — Google usually truncates around 155–160 chars.`);
  else if (description && descriptionLength < 70) warnings.push(`Description is only ${descriptionLength} characters — aim for 70–160.`);
  if (!description) warnings.push('No description — search snippets and social cards will be built from page text instead.');
  if (!rawUrl) warnings.push('No canonical URL — add one so search engines know the preferred address.');
  if (!rawImage) warnings.push('No og:image — link previews on X, Facebook, Slack and WhatsApp will show text only.');
  if (!siteName) warnings.push('No site name — og:site_name helps social cards show your brand.');

  const tags: MetaTag[] = [];
  if (title) tags.push({ tag: 'title', value: title });
  if (description) tags.push({ tag: 'meta', attr: 'name', key: 'description', value: description });
  tags.push({ tag: 'meta', attr: 'name', key: 'robots', value: input.robots || 'index, follow' });
  if (input.includeViewport !== false) tags.push({ tag: 'meta', attr: 'name', key: 'viewport', value: 'width=device-width, initial-scale=1' });
  if (url) tags.push({ tag: 'link', key: 'canonical', value: url });

  tags.push({ tag: 'meta', attr: 'property', key: 'og:type', value: input.type || 'website' });
  if (siteName) tags.push({ tag: 'meta', attr: 'property', key: 'og:site_name', value: siteName });
  if (title) tags.push({ tag: 'meta', attr: 'property', key: 'og:title', value: title });
  if (description) tags.push({ tag: 'meta', attr: 'property', key: 'og:description', value: description });
  if (url) tags.push({ tag: 'meta', attr: 'property', key: 'og:url', value: url });
  if (image) tags.push({ tag: 'meta', attr: 'property', key: 'og:image', value: image });
  if (input.locale) tags.push({ tag: 'meta', attr: 'property', key: 'og:locale', value: input.locale.trim() });

  const handle = input.twitterHandle ? cleanHandle(input.twitterHandle) : '';
  if (handle) tags.push({ tag: 'meta', attr: 'name', key: 'twitter:site', value: handle });
  tags.push({ tag: 'meta', attr: 'name', key: 'twitter:card', value: image ? (input.twitterCard || 'summary_large_image') : 'summary' });
  if (title) tags.push({ tag: 'meta', attr: 'name', key: 'twitter:title', value: title });
  if (description) tags.push({ tag: 'meta', attr: 'name', key: 'twitter:description', value: description });
  if (image) tags.push({ tag: 'meta', attr: 'name', key: 'twitter:image', value: image });

  const html = tags.map(renderTag).join('\n');
  return {
    ok: true, html, tags, titleLength, descriptionLength, warnings,
    preview: { title, description, url },
  };
}

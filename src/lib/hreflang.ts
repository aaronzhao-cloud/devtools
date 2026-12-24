// hreflang tag generator + checker: builds <link rel="alternate"> tags and sitemap xhtml:link blocks,
// and validates common mistakes (bad codes, duplicates, missing x-default, relative URLs, HTTP, self-reference).

export type HreflangRow = { lang: string; url: string };

export type HreflangOptions = {
  /** Which row supplies the x-default URL. Default: 'first'. Use 'none' to skip x-default. */
  defaultRow?: 'first' | 'none' | number;
  /** The URL of the current page (used to check that a self-referencing tag exists). */
  pageUrl?: string;
};

export type HreflangCheck = {
  errors: string[];
  warnings: string[];
  rows: HreflangRow[]; // normalized rows (x-default included when generated)
};

export type HreflangBuildResult = HreflangCheck & {
  ok: boolean;
  html: string;
  tags: string[];
  sitemapXml: string;
  sitemapPages: number;
};

export const HREFLANG_CODES: Array<{ code: string; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'en-AU', label: 'English (Australia)' },
  { code: 'en-CA', label: 'English (Canada)' },
  { code: 'zh-CN', label: 'Chinese (Simplified, China)' },
  { code: 'zh-TW', label: 'Chinese (Traditional, Taiwan)' },
  { code: 'zh-HK', label: 'Chinese (Traditional, Hong Kong)' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' },
  { code: 'es', label: 'Spanish' },
  { code: 'es-ES', label: 'Spanish (Spain)' },
  { code: 'es-MX', label: 'Spanish (Mexico)' },
  { code: 'es-419', label: 'Spanish (Latin America)' },
  { code: 'fr', label: 'French' },
  { code: 'fr-FR', label: 'French (France)' },
  { code: 'fr-CA', label: 'French (Canada)' },
  { code: 'de', label: 'German' },
  { code: 'de-DE', label: 'German (Germany)' },
  { code: 'it', label: 'Italian' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'pt-BR', label: 'Portuguese (Brazil)' },
  { code: 'pt-PT', label: 'Portuguese (Portugal)' },
  { code: 'ru', label: 'Russian' },
  { code: 'ar', label: 'Arabic' },
  { code: 'he', label: 'Hebrew' },
  { code: 'hi', label: 'Hindi' },
  { code: 'id', label: 'Indonesian' },
  { code: 'ms', label: 'Malay' },
  { code: 'nl', label: 'Dutch' },
  { code: 'pl', label: 'Polish' },
  { code: 'sv', label: 'Swedish' },
  { code: 'da', label: 'Danish' },
  { code: 'no', label: 'Norwegian' },
  { code: 'fi', label: 'Finnish' },
  { code: 'tr', label: 'Turkish' },
  { code: 'th', label: 'Thai' },
  { code: 'vi', label: 'Vietnamese' },
  { code: 'uk', label: 'Ukrainian' },
  { code: 'cs', label: 'Czech' },
  { code: 'el', label: 'Greek' },
  { code: 'ro', label: 'Romanian' },
  { code: 'hu', label: 'Hungarian' },
  { code: 'x-default', label: 'Fallback for unmatched languages' },
];

const CANONICAL_RE = /^(?:x-default|[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-(?:[A-Z]{2}|\d{3}))?)$/;
const LOOSE_RE = /^(?:x-default|[A-Za-z]{2,3}(?:-[A-Za-z]{4})?(?:-(?:[A-Za-z]{2}|\d{3}))?)$/;

export type CodeCheck = { valid: boolean; canonical?: string; message?: string };

export function checkHreflangCode(raw: string): CodeCheck {
  const code = String(raw ?? '').trim();
  if (!code) return { valid: false, message: 'Language code is empty.' };
  if (CANONICAL_RE.test(code)) return { valid: true, canonical: code };
  if (LOOSE_RE.test(code)) {
    const parts = code.split('-');
    const canon = parts.map((p, i) => {
      if (i === 0) return p.toLowerCase();
      if (p.length === 4 && /^[A-Za-z]+$/.test(p)) return p[0].toUpperCase() + p.slice(1).toLowerCase();
      if (p.length === 2 && /^[A-Za-z]+$/.test(p)) return p.toUpperCase();
      return p;
    }).join('-');
    if (CANONICAL_RE.test(canon)) return { valid: true, canonical: canon, message: `Use “${canon}” — hreflang codes are lowercase language, Title-case script, UPPERCASE region.` };
  }
  return { valid: false, message: `“${code}” is not a valid hreflang code. Use a language like “en” or “en-US”, or “x-default”.` };
}

function normalizeUrl(raw: string): { url?: string; problem?: 'empty' | 'relative' | 'invalid' | 'http' } {
  const s = String(raw ?? '').trim();
  if (!s) return { problem: 'empty' };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) return { problem: 'relative' };
  let u: URL;
  try { u = new URL(s); } catch { return { problem: 'invalid' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { problem: 'invalid' };
  const out = u.toString();
  return { url: out, problem: u.protocol === 'http:' ? 'http' : undefined };
}

function stripHash(url: string): string {
  try { const u = new URL(url); u.hash = ''; return u.toString(); } catch { return url; }
}

export function validateHreflangRows(input: HreflangRow[], options: HreflangOptions = {}): HreflangCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const rows: HreflangRow[] = [];
  const seenLang = new Map<string, number>();
  const seenUrl = new Map<string, string>();
  const hosts = new Set<string>();

  const list = (input || []).map((r, i) => ({ lang: String(r?.lang ?? '').trim(), url: String(r?.url ?? '').trim(), i })).filter((r) => r.lang || r.url);
  if (!list.length) {
    errors.push('Add at least one language row (language code + absolute URL).');
    return { errors, warnings, rows };
  }

  list.forEach((r, idx) => {
    const n = idx + 1;
    if (!r.lang) errors.push(`Row ${n}: language code is empty.`);
    if (!r.url) errors.push(`Row ${n}: URL is empty.`);
    const cc = r.lang ? checkHreflangCode(r.lang) : { valid: false as const };
    if (r.lang && !cc.valid) errors.push(`Row ${n}: ${cc.message}`);
    else if (cc.message) warnings.push(`Row ${n}: ${cc.message}`);
    const lang = cc.canonical || r.lang;
    if (lang) {
      if (seenLang.has(lang)) errors.push(`Row ${n}: duplicate language “${lang}” (also on row ${seenLang.get(lang)}). Each language may appear only once per page.`);
      else seenLang.set(lang, n);
    }
    const nu = normalizeUrl(r.url);
    if (r.url && nu.problem === 'relative') errors.push(`Row ${n}: URL must be absolute (start with https://) — got “${r.url}”.`);
    else if (r.url && nu.problem === 'invalid') errors.push(`Row ${n}: “${r.url}” is not a valid URL.`);
    if (nu.problem === 'http') warnings.push(`Row ${n}: uses http:// — Google prefers https:// for hreflang URLs.`);
    if (nu.url) {
      try { hosts.add(new URL(nu.url).host); } catch { /* ignore */ }
      const key = stripHash(nu.url);
      if (seenUrl.has(key) && seenUrl.get(key) !== lang && lang !== 'x-default' && seenUrl.get(key) !== 'x-default') warnings.push(`Row ${n}: same URL as “${seenUrl.get(key)}” but a different language — make sure each language has its own URL.`);
      else if (!seenUrl.has(key)) seenUrl.set(key, lang);
    }
    if (lang || r.url) rows.push({ lang: lang || r.lang, url: nu.url || r.url });
  });

  if (hosts.size > 1) warnings.push(`Rows point to ${hosts.size} different hosts (${[...hosts].join(', ')}). Cross-domain hreflang works, but each page must still list all languages.`);

  const hasXDefaultRow = rows.some((r) => r.lang === 'x-default');
  const defaultRow = options.defaultRow ?? 'first';
  if (!hasXDefaultRow && defaultRow !== 'none') {
    let target: HreflangRow | undefined;
    if (defaultRow === 'first') target = rows.find((r) => r.lang !== 'x-default');
    else target = rows[defaultRow];
    if (target) rows.push({ lang: 'x-default', url: target.url });
    else warnings.push('Could not pick a row for x-default — add one manually.');
  }
  if (!rows.some((r) => r.lang === 'x-default')) warnings.push('No x-default tag — add one so unmatched languages get a fallback page.');
  if (rows.filter((r) => r.lang === 'x-default').length > 1) errors.push('More than one x-default row — keep only one.');

  if (options.pageUrl) {
    const pu = normalizeUrl(options.pageUrl);
    if (pu.url) {
      const key = stripHash(pu.url);
      if (!rows.some((r) => stripHash(r.url) === key && r.lang !== 'x-default')) warnings.push('This page has no self-referencing hreflang tag — every page in the set must also list itself.');
    }
  }
  if (rows.length && rows.length < 2) warnings.push('Only one language row — hreflang is pointless with a single language.');
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)], rows };
}

export function renderHreflangTags(rows: HreflangRow[], indent = ''): string[] {
  return rows.map((r) => `${indent}<link rel="alternate" hreflang="${r.lang}" href="${r.url}" />`);
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderHreflangSitemap(rows: HreflangRow[]): { xml: string; pages: number } {
  const pages = [...new Set(rows.filter((r) => r.lang !== 'x-default').map((r) => stripHash(r.url)))];
  if (!pages.length) return { xml: '', pages: 0 };
  const blocks = pages.map((loc) => {
    const links = rows.map((r) => `    <xhtml:link rel="alternate" hreflang="${r.lang}" href="${escapeXml(r.url)}" />`).join('\n');
    return `  <url>\n    <loc>${escapeXml(loc)}</loc>\n${links}\n  </url>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n        xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${blocks.join('\n')}\n</urlset>`;
  return { xml, pages: pages.length };
}

export function generateHreflang(input: HreflangRow[], options: HreflangOptions = {}): HreflangBuildResult {
  const check = validateHreflangRows(input, options);
  const ok = check.errors.length === 0;
  const tags = ok ? renderHreflangTags(check.rows) : [];
  const html = tags.join('\n');
  const sm = ok ? renderHreflangSitemap(check.rows) : { xml: '', pages: 0 };
  return { ...check, ok, html, tags, sitemapXml: sm.xml, sitemapPages: sm.pages };
}

/** Extract <link rel="alternate" hreflang="…" href="…"> tags from an HTML snippet. */
export function parseHreflangTags(html: string): HreflangRow[] {
  const s = String(html ?? '');
  const rows: HreflangRow[] = [];
  const linkRe = /<link\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = linkRe.exec(s))) {
    const tag = m[0];
    const attrs: Record<string, string> = {};
    const attrRe = /([a-zA-Z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
    let a: RegExpExecArray | null;
    while ((a = attrRe.exec(tag))) attrs[a[1].toLowerCase()] = (a[2] ?? a[3] ?? a[4] ?? '').trim();
    if ((attrs.rel || '').toLowerCase().split(/\s+/).includes('alternate') && attrs.hreflang) {
      rows.push({ lang: attrs.hreflang, url: attrs.href || '' });
    }
  }
  return rows;
}

/** Check a pasted HTML block: extracts the tags then validates them (self-reference checked when pageUrl is given). */
export function checkHreflangHtml(html: string, pageUrl?: string): HreflangCheck & { found: number } {
  const rows = parseHreflangTags(html);
  if (!rows.length) {
    return { found: 0, rows: [], errors: ['No <link rel="alternate" hreflang="…" href="…"> tags found in the pasted HTML.'], warnings: [] };
  }
  const res = validateHreflangRows(rows, { defaultRow: 'none', pageUrl });
  return { ...res, found: rows.length };
}
// UTM campaign link builder + parser (pure functions, no DOM).

export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const;
export type UtmKey = (typeof UTM_KEYS)[number];

export type UtmField = { key: string; value: string };

export type BuildUtmInput = {
  /** Base landing page URL (may already contain query params and a #hash). */
  url: string;
  params: UtmField[];
  /** Keep existing non-UTM query params on the URL. Default true. */
  preserveExisting?: boolean;
  /** Lowercase and trim UTM values before encoding. Default false. */
  lowercase?: boolean;
  /** Force https:// when the URL has no scheme. Default true. */
  assumeHttps?: boolean;
};

export type BuildUtmResult =
  | {
      ok: true;
      url: string;
      added: string[];
      replaced: string[];
      warnings: string[];
      params: Array<{ key: string; value: string; encoded: string }>;
    }
  | { ok: false; error: string };

export type UtmIssue = { level: 'error' | 'warning'; field: string; message: string };

export const UTM_HELP: Record<UtmKey, string> = {
  utm_source: 'Where the traffic comes from: google, newsletter, facebook, github…',
  utm_medium: 'The channel type: cpc, email, social, organic, referral, display, affiliate…',
  utm_campaign: 'The campaign, launch or promotion name: spring_sale, product_hunt_launch…',
  utm_term: 'Paid search keyword (mostly used with manual CPC campaigns).',
  utm_content: 'Which link or creative was clicked: hero_button, sidebar_link, variant_a…',
};

export const UTM_SOURCE_SUGGESTIONS = [
  'google', 'facebook', 'instagram', 'linkedin', 'x', 'twitter', 'youtube', 'tiktok', 'reddit',
  'pinterest', 'newsletter', 'email', 'github', 'producthunt', 'discord', 'slack', 'bing', 'partner',
];
export const UTM_MEDIUM_SUGGESTIONS = [
  'cpc', 'ppc', 'email', 'social', 'organic', 'referral', 'display', 'affiliate', 'banner', 'blog', 'video', 'qr', 'partner',
];

function normalizeBase(raw: string, assumeHttps: boolean): { ok: true; url: URL; addedScheme: boolean } | { ok: false; error: string } {
  let s = String(raw ?? '').trim();
  if (!s) return { ok: false, error: 'Enter the destination URL first (for example https://example.com/landing).' };
  let addedScheme = false;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s)) {
    if (/^(mailto:|tel:)/i.test(s)) return { ok: false, error: 'UTM parameters only work on web pages (http/https URLs), not mailto: or tel: links.' };
    if (!assumeHttps) return { ok: false, error: 'The URL has no protocol. Add https:// in front of it, or tick “Add https:// if missing”.' };
    s = 'https://' + s.replace(/^\/+/, '');
    addedScheme = true;
  }
  let url: URL;
  try { url = new URL(s); } catch { return { ok: false, error: 'That is not a valid URL — check for typos in the domain or port.' }; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false, error: 'UTM parameters only work on http:// or https:// pages.' };
  if (!url.hostname || (!url.hostname.includes('.') && url.hostname !== 'localhost' && !/^\[?[0-9a-f:]+\]?$/i.test(url.hostname))) {
    let shownHost = url.hostname;
    try { shownHost = decodeURIComponent(url.hostname); } catch { /* keep raw */ }
    return { ok: false, error: `“${shownHost}” does not look like a real domain — UTM links need a full address like https://example.com/landing.` };
  }
  return { ok: true, url, addedScheme };
}

/** Build a campaign URL from a destination URL and UTM fields. */
export function buildUtmUrl(input: BuildUtmInput): BuildUtmResult {
  const base = normalizeBase(input.url, input.assumeHttps !== false);
  if (!base.ok) return base;
  const url = base.url;
  const warnings: string[] = [];
  const added: string[] = [];
  const replaced: string[] = [];
  const outParams: Array<{ key: string; value: string; encoded: string }> = [];
  const preserve = input.preserveExisting !== false;
  const lower = Boolean(input.lowercase);

  // Start from existing query params (except UTM keys, which the form replaces).
  const existing: Array<{ key: string; value: string }> = [];
  for (const [k, v] of url.searchParams.entries()) {
    if ((UTM_KEYS as readonly string[]).includes(k.toLowerCase())) continue;
    existing.push({ key: k, value: v });
  }
  if (!preserve) {
    const dropped = existing.length;
    existing.length = 0;
    if (dropped) warnings.push(`Removed ${dropped} existing non-UTM query parameter${dropped === 1 ? '' : 's'} because “Keep existing query parameters” is off.`);
  } else {
    const already = [...url.searchParams.keys()].filter((k) => (UTM_KEYS as readonly string[]).includes(k.toLowerCase()));
    if (already.length) warnings.push(`The destination URL already had ${[...new Set(already)].join(', ')} — those will be replaced by the values below.`);
  }

  const seen = new Set<string>();
  const normalized: Array<{ key: string; value: string }> = [];
  for (const raw of input.params) {
    const key = String(raw.key ?? '').trim().toLowerCase();
    let value = String(raw.value ?? '').trim();
    if (!key) continue;
    if (!value) continue;
    if (!/^[a-z][a-z0-9_]*$/.test(key)) {
      warnings.push(`Parameter name “${raw.key}” is not a valid UTM name — use lowercase letters, numbers and underscores.`);
    }
    if (seen.has(key)) { warnings.push(`Duplicate parameter “${key}” — only the last value is kept.`); }
    seen.add(key);
    if (lower) value = value.toLowerCase();
    if (/\s/.test(value)) warnings.push(`“${key}” contains spaces — they will be encoded as %20, but underscores or hyphens are easier to read in reports.`);
    if (!lower && /[A-Z]/.test(value)) warnings.push(`“${key}” contains uppercase letters. GA4 treats “Google” and “google” as different sources — consider the lowercase option.`);
    if (/[^\x20-\x7E]/.test(value)) warnings.push(`“${key}” contains non-ASCII characters — they will be percent-encoded.`);
    if (key === 'utm_source' && /^https?:\/\//i.test(value)) warnings.push('utm_source should be a name like “google”, not a full URL.');
    normalized.push({ key, value });
  }

  // Drop empty/removed UTM params from the original URL and note replacements.
  const originalUtm = new Map<string, string>();
  for (const [k, v] of url.searchParams.entries()) {
    const lk = k.toLowerCase();
    if ((UTM_KEYS as readonly string[]).includes(lk) && !originalUtm.has(lk)) originalUtm.set(lk, v);
  }

  const next = new URL(url.toString());
  const keep = new URLSearchParams();
  for (const p of existing) keep.append(p.key, p.value);
  for (const p of normalized) {
    keep.append(p.key, p.value);
    if (originalUtm.has(p.key)) replaced.push(p.key);
    else added.push(p.key);
    outParams.push({ key: p.key, value: p.value, encoded: encodeURIComponent(p.value) });
  }
  next.search = keep.toString();
  // URLSearchParams encodes spaces as '+', which some analytics tools show literally in reports.
  const finalQuery = keep.toString().replace(/\+/g, '%20');
  const finalUrl = `${next.origin}${next.pathname}${finalQuery ? '?' + finalQuery : ''}${next.hash}`;

  for (const k of ['utm_source', 'utm_medium', 'utm_campaign'] as const) {
    if (!seen.has(k)) warnings.push(`Missing ${k} — Google Analytics needs at least utm_source, utm_medium and utm_campaign for the campaign to show up properly.`);
  }
  if (base.addedScheme) warnings.push('The destination had no protocol — https:// was added.');
  if (/\s/.test(base.url.pathname)) warnings.push('The destination path contains spaces — they were encoded as %20.');
  if (/[A-Z]/.test(base.url.hostname)) warnings.push('The domain had uppercase letters and was lowercased.');

  return { ok: true, url: finalUrl, added, replaced, warnings, params: outParams };
}

/** Read UTM parameters (and all other params) out of a URL. */
export function parseUtmUrl(raw: string): { ok: true; utm: Partial<Record<UtmKey, string>>; others: Array<{ key: string; value: string }>; warnings: string[] } | { ok: false; error: string } {
  const base = normalizeBase(raw, true);
  if (!base.ok) return base;
  const utm: Partial<Record<UtmKey, string>> = {};
  const others: Array<{ key: string; value: string }> = [];
  const warnings: string[] = [];
  for (const [k, v] of base.url.searchParams.entries()) {
    const lk = k.toLowerCase();
    if ((UTM_KEYS as readonly string[]).includes(lk)) {
      if (utm[lk as UtmKey] !== undefined) warnings.push(`Duplicate ${lk} in this URL — kept the first value (“${utm[lk as UtmKey]}”).`);
      else utm[lk as UtmKey] = v;
    } else {
      others.push({ key: k, value: v });
    }
  }
  if (!Object.keys(utm).length) warnings.push('This URL has no utm_ parameters yet.');
  return { ok: true, utm, others, warnings };
}

/** Field-level checks while the user types (before building). */
export function validateUtmFields(params: UtmField[]): UtmIssue[] {
  const issues: UtmIssue[] = [];
  const map = new Map<string, string>();
  for (const p of params) {
    const k = String(p.key ?? '').trim().toLowerCase();
    const v = String(p.value ?? '').trim();
    if (!k || !v) continue;
    if (map.has(k)) issues.push({ level: 'warning', field: k, message: `“${k}” is filled twice — the last value wins.` });
    map.set(k, v);
  }
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign'] as const) {
    if (!map.has(k)) issues.push({ level: 'error', field: k, message: `${k} is required for campaigns to be grouped in GA4.` });
  }
  for (const [k, v] of map) {
    if (v !== v.toLowerCase()) issues.push({ level: 'warning', field: k, message: `“${k}” has uppercase letters — GA4 is case-sensitive.` });
    if (/\s/.test(v)) issues.push({ level: 'warning', field: k, message: `“${k}” has spaces — use underscores or hyphens instead.` });
    if (k === 'utm_source' && /^https?:\/\//i.test(v)) issues.push({ level: 'warning', field: k, message: 'Use a source name like “google”, not a URL.' });
    if (k === 'utm_medium' && v === 'cpc' && map.get('utm_source') === 'google') {
      // GA4 auto-tags Google Ads when gclid is present; manual cpc may double count. Worth a nudge, not an error.
      issues.push({ level: 'warning', field: k, message: 'If this is a Google Ads click, auto-tagging (gclid) is preferred over manual utm_medium=cpc.' });
    }
  }
  if (map.get('utm_campaign') && /^(campaign|test|link|new)$/i.test(map.get('utm_campaign')!)) {
    issues.push({ level: 'warning', field: 'utm_campaign', message: 'That campaign name is too generic — reports will merge unrelated campaigns.' });
  }
  return issues;
}

/** One-line plain-English summary of why each UTM field is used. */
export function utmReportRows(params: UtmField[]): Array<{ key: string; value: string; help: string }> {
  return params
    .filter((p) => p.key && p.value.trim())
    .map((p) => ({ key: p.key, value: p.value.trim(), help: UTM_HELP[p.key as UtmKey] ?? 'Custom parameter passed through to analytics or the landing page.' }));
}
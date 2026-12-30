/* Content-Security-Policy builder, checker and URL tester.
   Pure functions only (no DOM, no network) so they can be unit-tested in Node. */

export type PolicyDirective = { name: string; value: string };
export type CspSeverity = 'error' | 'warning' | 'tip';
export type CspIssue = { severity: CspSeverity; directive?: string; message: string };

export type CspDirectiveGroup = 'fetch' | 'document' | 'reporting' | 'other';

export type CspDirectiveInfo = {
  name: string;
  group: CspDirectiveGroup;
  hint: string;
  placeholder: string;
  booleanOnly?: boolean;
  optionalValue?: boolean;
  deprecated?: boolean;
  notInMeta?: boolean;
  core?: boolean;
};

export const CSP_DIRECTIVES: CspDirectiveInfo[] = [
  // ---- fetch directives (core grid) ----
  { name: 'default-src', group: 'fetch', core: true, hint: 'Fallback for every fetch directive you leave empty.', placeholder: "'self'" },
  { name: 'script-src', group: 'fetch', core: true, hint: 'JavaScript: <script src>, inline scripts and event handlers.', placeholder: "'self'" },
  { name: 'style-src', group: 'fetch', core: true, hint: 'Stylesheets, <style> blocks and style="" attributes.', placeholder: "'self'" },
  { name: 'img-src', group: 'fetch', core: true, hint: 'Images, favicons and CSS background images.', placeholder: "'self' data:" },
  { name: 'font-src', group: 'fetch', core: true, hint: 'Web fonts loaded by @font-face.', placeholder: "'self'" },
  { name: 'connect-src', group: 'fetch', core: true, hint: 'fetch(), XHR, WebSocket, EventSource and sendBeacon.', placeholder: "'self'" },
  { name: 'media-src', group: 'fetch', core: true, hint: 'Audio and video from <audio>, <video> and <track>.', placeholder: "'self'" },
  { name: 'frame-src', group: 'fetch', core: true, hint: 'URLs that may be loaded in <iframe> and <frame>.', placeholder: "'self'" },
  { name: 'object-src', group: 'fetch', core: true, hint: 'Plugins: <object>, <embed>, <applet>. Keep it at \'none\'.', placeholder: "'none'" },
  { name: 'worker-src', group: 'fetch', core: false, hint: 'Web Workers, shared workers and service workers.', placeholder: "'self'" },
  { name: 'child-src', group: 'fetch', core: false, hint: 'Legacy fallback for frame-src and worker-src.', placeholder: "'self'" },
  { name: 'manifest-src', group: 'fetch', core: false, hint: 'The web app manifest.', placeholder: "'self'" },
  { name: 'script-src-elem', group: 'fetch', core: false, hint: 'Only <script> elements — overrides script-src for elements.', placeholder: "'self'" },
  { name: 'script-src-attr', group: 'fetch', core: false, hint: 'Only inline event handlers such as onclick.', placeholder: "'none'" },
  { name: 'style-src-elem', group: 'fetch', core: false, hint: 'Only <link rel="stylesheet"> and <style> elements.', placeholder: "'self'" },
  { name: 'style-src-attr', group: 'fetch', core: false, hint: 'Only style="" attributes.', placeholder: "'self'" },
  // ---- document & navigation ----
  { name: 'base-uri', group: 'document', core: true, hint: 'Which URLs a <base href> may point to.', placeholder: "'self'" },
  { name: 'form-action', group: 'document', core: true, hint: 'Where <form> elements may submit.', placeholder: "'self'" },
  { name: 'frame-ancestors', group: 'document', core: true, notInMeta: true, hint: 'Who may embed this page in a frame. Ignored in a meta tag.', placeholder: "'none'" },
  { name: 'sandbox', group: 'document', core: false, optionalValue: true, notInMeta: true, hint: 'Iframe-style sandbox for the page itself. Ignored in a meta tag.', placeholder: 'allow-scripts allow-same-origin' },
  // ---- reporting ----
  { name: 'report-uri', group: 'reporting', deprecated: true, notInMeta: true, hint: 'Legacy endpoint URL for violation reports. Ignored in a meta tag.', placeholder: 'https://example.com/csp-report' },
  { name: 'report-to', group: 'reporting', notInMeta: true, hint: 'Group name defined by a Reporting-Endpoints header. Ignored in a meta tag.', placeholder: 'csp-endpoint' },
  // ---- other ----
  { name: 'upgrade-insecure-requests', group: 'other', booleanOnly: true, hint: 'Rewrite http:// subresource URLs to https:// before fetching.', placeholder: '' },
  { name: 'block-all-mixed-content', group: 'other', booleanOnly: true, deprecated: true, hint: 'Deprecated in CSP Level 3 — prefer upgrade-insecure-requests.', placeholder: '' },
  { name: 'require-trusted-types-for', group: 'other', core: false, hint: "Currently only accepts 'script' (Trusted Types).", placeholder: "'script'" },
  { name: 'trusted-types', group: 'other', core: false, hint: 'Trusted Types policy names, or \'none\' / \'allow-duplicates\'.', placeholder: "'none'" },
];

export const CSP_DIRECTIVE_MAP: Record<string, CspDirectiveInfo> = Object.fromEntries(
  CSP_DIRECTIVES.map((d) => [d.name, d]),
);

export const CSP_CORE_FIELDS: CspDirectiveInfo[] = CSP_DIRECTIVES.filter((d) => d.core);
export const CSP_MORE_FIELDS: CspDirectiveInfo[] = CSP_DIRECTIVES.filter((d) => !d.core && d.group !== 'reporting' && d.group !== 'other' && d.name !== 'sandbox');

export type CspPreset = {
  id: string;
  label: string;
  note: string;
  directives: Record<string, string>;
  booleans?: string[];
  reportOnly?: boolean;
};

export const CSP_PRESETS: CspPreset[] = [
  {
    id: 'strict',
    label: 'Strict (recommended)',
    note: 'Same-origin everything, blocks plugins, <base> hijacking and framing.',
    directives: {
      'default-src': "'self'",
      'script-src': "'self'",
      'style-src': "'self'",
      'img-src': "'self' data:",
      'font-src': "'self'",
      'connect-src': "'self'",
      'object-src': "'none'",
      'base-uri': "'self'",
      'form-action': "'self'",
      'frame-ancestors': "'none'",
    },
  },
  {
    id: 'nonce',
    label: 'Nonce + strict-dynamic',
    note: 'For server-rendered pages: a fresh random nonce is generated below and must change on every response.',
    directives: {
      'default-src': "'self'",
      'script-src': "'nonce-{{NONCE}}' 'strict-dynamic'",
      'style-src': "'self'",
      'img-src': "'self' data:",
      'font-src': "'self'",
      'connect-src': "'self'",
      'object-src': "'none'",
      'base-uri': "'none'",
      'form-action': "'self'",
      'frame-ancestors': "'none'",
    },
  },
  {
    id: 'basic',
    label: 'Basic site',
    note: 'Lenient starter: inline styles and HTTPS images are allowed while you collect reports.',
    directives: {
      'default-src': "'self'",
      'script-src': "'self'",
      'style-src': "'self' 'unsafe-inline'",
      'img-src': "'self' data: https:",
      'font-src': "'self'",
      'connect-src': "'self'",
      'object-src': "'none'",
      'frame-ancestors': "'self'",
    },
  },
];

export type CspService = {
  id: string;
  label: string;
  note: string;
  add: Record<string, string[]>;
};

/** Hosts commonly published for third-party embeds. Confirm them against your own violation reports. */
export const CSP_SERVICES: CspService[] = [
  {
    id: 'gfonts',
    label: 'Google Fonts',
    note: 'fonts.googleapis.com for the CSS, fonts.gstatic.com for the font files.',
    add: { 'style-src': ['https://fonts.googleapis.com'], 'font-src': ['https://fonts.gstatic.com'] },
  },
  {
    id: 'ga4',
    label: 'Google Analytics 4',
    note: 'gtag.js plus the regional collect endpoints.',
    add: {
      'script-src': ['https://www.googletagmanager.com'],
      'connect-src': ['https://www.google-analytics.com', 'https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://*.googletagmanager.com'],
      'img-src': ['https://*.google-analytics.com', 'https://*.googletagmanager.com'],
    },
  },
  {
    id: 'youtube',
    label: 'YouTube embed',
    note: 'The iframe player (both domains) and its thumbnail host.',
    add: { 'frame-src': ['https://www.youtube.com', 'https://www.youtube-nocookie.com'], 'img-src': ['https://i.ytimg.com'] },
  },
  {
    id: 'stripe',
    label: 'Stripe.js',
    note: 'Stripe.js, API calls and the 3-D Secure iframes.',
    add: { 'script-src': ['https://js.stripe.com'], 'connect-src': ['https://api.stripe.com'], 'frame-src': ['https://js.stripe.com', 'https://hooks.stripe.com'] },
  },
  {
    id: 'turnstile',
    label: 'Cloudflare Turnstile',
    note: 'The Turnstile widget script and challenge iframe.',
    add: { 'script-src': ['https://challenges.cloudflare.com'], 'frame-src': ['https://challenges.cloudflare.com'] },
  },
];

/* ============================ token validation ============================ */

const BARE_KEYWORDS = ['self', 'none', 'unsafe-inline', 'unsafe-eval', 'strict-dynamic', 'unsafe-hashes', 'report-sample', 'wasm-unsafe-eval'];

const HOST_PATTERN = String.raw`(?:\*|(?:\*\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*)`;
const SOURCE_TOKEN = new RegExp(
  `^(?:'(?:self|none|unsafe-inline|unsafe-eval|strict-dynamic|unsafe-hashes|report-sample|wasm-unsafe-eval)'` +
    `|'(?:nonce|sha256|sha384|sha512)-[A-Za-z0-9+/=_-]+'` +
    `|(?:https?|wss?|data|blob|filesystem|mediastream):` +
    `|(?:https?|wss?):\\/\\/${HOST_PATTERN}(?::(?:\\d+|\\*))?(?:\\/[^\\s;'"]*)?` +
    `|${HOST_PATTERN}(?::(?:\\d+|\\*))?(?:\\/[^\\s;'"]*)?)$`,
  'i',
);

const SANDBOX_TOKENS = [
  'allow-downloads', 'allow-forms', 'allow-modals', 'allow-orientation-lock', 'allow-pointer-lock', 'allow-popups',
  'allow-popups-to-escape-sandbox', 'allow-presentation', 'allow-same-origin', 'allow-scripts',
  'allow-storage-access-by-user-activation', 'allow-top-navigation', 'allow-top-navigation-by-user-activation',
];

export type DirectiveValidation = { tokens: string[]; issues: CspIssue[] };

function base64Bytes(b64: string): number {
  const clean = b64.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  return Math.floor((clean.length * 3) / 4);
}

/** Validate the source list of one directive. Empty values are allowed only for booleans and sandbox. */
export function validateDirective(name: string, rawValue: string): DirectiveValidation {
  const info = CSP_DIRECTIVE_MAP[name];
  const value = String(rawValue ?? '').trim();
  const tokens = value ? value.split(/\s+/).filter(Boolean) : [];
  const issues: CspIssue[] = [];
  const add = (severity: CspSeverity, message: string) => issues.push({ severity, directive: name, message });

  if (info?.booleanOnly) {
    if (tokens.length) add('error', `${name} takes no value — remove "${tokens.join(' ')}".`);
    return { tokens: [], issues };
  }
  if (!tokens.length) {
    if (name === 'sandbox') return { tokens, issues };
    add('error', `${name} needs at least one source — or leave the field empty to skip it.`);
    return { tokens, issues };
  }
  if (name === 'report-uri') {
    for (const tk of tokens) {
      if (!/^https?:\/\/[^\s;'"]+$/i.test(tk)) add('error', `report-uri expects an http(s) URL; "${tk}" is not one.`);
    }
    if (tokens.length > 1) add('tip', 'report-uri accepts several URLs, but most browsers only post reports to the first one. report-to supports multiple endpoints.');
    return { tokens, issues };
  }
  if (name === 'report-to') {
    for (const tk of tokens) {
      if (!/^[A-Za-z0-9_-]+$/.test(tk)) add('error', `report-to takes a group name such as csp-endpoint, not "${tk}". The endpoint URL goes in a Reporting-Endpoints response header.`);
    }
    if (tokens.length > 1) add('error', 'report-to takes a single group name.');
    return { tokens, issues };
  }
  if (name === 'sandbox') {
    for (const tk of tokens) {
      if (!SANDBOX_TOKENS.includes(tk)) add('error', `"${tk}" is not a sandbox keyword. Allowed: ${SANDBOX_TOKENS.join(', ')}.`);
    }
    return { tokens, issues };
  }
  if (name === 'require-trusted-types-for') {
    for (const tk of tokens) if (tk !== "'script'") add('error', `require-trusted-types-for only accepts 'script'; got "${tk}".`);
    return { tokens, issues };
  }
  if (name === 'trusted-types') {
    for (const tk of tokens) {
      if (!/^(?:'(?:none|allow-duplicates|self)'|[A-Za-z0-9_-]+)$/.test(tk)) add('error', `"${tk}" is not valid in trusted-types. Use 'none', 'allow-duplicates' or a policy name.`);
    }
    return { tokens, issues };
  }

  // Standard source-list directives
  if (tokens.includes("'none'") && tokens.length > 1) add('error', "'none' must be the only source in a directive.");
  const seen = new Set<string>();
  for (const tk of tokens) {
    if (seen.has(tk)) {
      add('tip', `"${tk}" is listed twice in ${name}.`);
      continue;
    }
    seen.add(tk);
    if (tk === "'nonce-{{NONCE}}'") {
      add('tip', 'Replace {{NONCE}} with a fresh random value (at least 16 random bytes, base64) on every response.');
      continue;
    }
    const bare = tk.toLowerCase();
    if (BARE_KEYWORDS.includes(bare)) {
      add('error', `Keywords need quotes: write '${bare}' instead of ${tk} — an unquoted keyword is read as a host name.`);
      continue;
    }
    if (!SOURCE_TOKEN.test(tk)) {
      add('error', `"${tk}" is not a valid source. Use 'self', 'none', *, https://host, a scheme such as data:, or a bare host name.`);
      continue;
    }
    const nonce = /^'nonce-([A-Za-z0-9+/=_-]+)'$/.exec(tk);
    if (nonce) {
      const bytes = base64Bytes(nonce[1]);
      if (bytes < 16) add('warning', `This nonce carries only ${bytes} byte${bytes === 1 ? '' : 's'} — CSP recommends at least 16 random bytes (128 bits), base64-encoded.`);
    }
    const hash = /^'(sha256|sha384|sha512)-([A-Za-z0-9+/=_-]+)'$/.exec(tk);
    if (hash) {
      const want = hash[1] === 'sha256' ? 32 : hash[1] === 'sha384' ? 48 : 64;
      const got = base64Bytes(hash[2]);
      if (got !== want) add('warning', `${hash[1]} hashes are ${want} bytes (${Math.ceil(want / 3) * 4} base64 characters); this one decodes to ${got} byte${got === 1 ? '' : 's'} — check it was copied whole.`);
    }
  }
  return { tokens, issues };
}

/* ============================ presets & services ============================ */

export function mergeService(
  fields: Record<string, string>,
  serviceId: string,
): { fields: Record<string, string>; added: Array<{ directive: string; host: string }> } {
  const svc = CSP_SERVICES.find((s) => s.id === serviceId);
  const next = { ...fields };
  const added: Array<{ directive: string; host: string }> = [];
  if (!svc) return { fields: next, added };
  for (const [directive, hosts] of Object.entries(svc.add)) {
    const existing = String(next[directive] ?? '').trim().split(/\s+/).filter(Boolean);
    for (const h of hosts) {
      if (!existing.includes(h)) {
        existing.push(h);
        added.push({ directive, host: h });
      }
    }
    next[directive] = existing.join(' ');
  }
  return { fields: next, added };
}

export function encodeBase64(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += chars[a >> 2];
    out += chars[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? '=' : chars[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? '=' : chars[c & 63];
  }
  return out;
}

/** Base64 of 16 random bytes (128 bits) — the minimum CSP recommends for a nonce. */
export function generateNonce(bytes?: Uint8Array): string {
  const buf = bytes ?? globalThis.crypto.getRandomValues(new Uint8Array(16));
  return encodeBase64(buf);
}

export function applyNonce(fields: Record<string, string>, nonce: string): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields)) next[k] = String(v).replace(/\{\{NONCE\}\}/g, nonce);
  return next;
}

export function refreshNonce(fields: Record<string, string>, nonce: string): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields)) next[k] = String(v).replace(/'nonce-[A-Za-z0-9+/=_-]+'/g, `'nonce-${nonce}'`);
  return next;
}

/* ============================ build ============================ */

export type CspFormats = {
  header: string;
  meta: string;
  metaRemoved: string[];
  metaAllowed: boolean;
  nginx: string;
  apache: string;
  cloudflare: string;
  node: string;
};

const NOT_IN_META = ['frame-ancestors', 'report-uri', 'report-to', 'sandbox'];

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

export function toFormats(policy: string, headerName: string, reportOnly = false): CspFormats {
  const parts = policy.split(';').map((p) => p.trim()).filter(Boolean);
  const removed: string[] = [];
  const metaParts: string[] = [];
  for (const p of parts) {
    const name = p.split(/\s+/)[0].toLowerCase();
    if (NOT_IN_META.includes(name) || CSP_DIRECTIVE_MAP[name]?.notInMeta) removed.push(name);
    else metaParts.push(p);
  }
  const metaAllowed = !reportOnly && metaParts.length > 0;
  return {
    header: `${headerName}: ${policy}`,
    meta: metaAllowed ? `<meta http-equiv="Content-Security-Policy" content="${escapeAttr(metaParts.join('; '))}">` : '',
    metaRemoved: removed,
    metaAllowed,
    nginx: `add_header ${headerName} "${policy}" always;`,
    apache: `Header always set ${headerName} "${policy}"`,
    cloudflare: `/*\n  ${headerName}: ${policy}`,
    node: `res.setHeader("${headerName}", ${JSON.stringify(policy)});`,
  };
}

export type CspBuildInput = {
  fields: Record<string, string>;
  booleans?: string[];
  reportOnly?: boolean;
  reportToEndpoint?: string;
};
export type CspBuildError = { directive: string; message: string };
export type CspBuildOk = {
  ok: true;
  headerName: string;
  policy: string;
  formats: CspFormats;
  companion: string;
  directiveCount: number;
  bytes: number;
  issues: CspIssue[];
  counts: { error: number; warning: number; tip: number };
  score: number;
  grade: CspCheckResult['grade'];
};
export type CspBuildResult = CspBuildOk | { ok: false; errors: CspBuildError[] };

export function buildPolicy(input: CspBuildInput): CspBuildResult {
  const errors: CspBuildError[] = [];
  const directives: PolicyDirective[] = [];
  const booleans = input.booleans ?? [];

  for (const info of CSP_DIRECTIVES) {
    if (info.booleanOnly) {
      if (booleans.includes(info.name)) directives.push({ name: info.name, value: '' });
      continue;
    }
    const raw = String(input.fields?.[info.name] ?? '').trim();
    if (!raw) continue;
    const v = validateDirective(info.name, raw);
    for (const it of v.issues) if (it.severity === 'error') errors.push({ directive: info.name, message: it.message });
    if (v.tokens.length || info.name === 'sandbox') directives.push({ name: info.name, value: v.tokens.join(' ') });
  }

  let companion = '';
  const endpoint = String(input.reportToEndpoint ?? '').trim();
  if (endpoint) {
    if (!/^https?:\/\/[^\s;'"]+$/i.test(endpoint)) {
      errors.push({ directive: 'report-to', message: 'The report-to endpoint must be an http:// or https:// URL.' });
    } else {
      companion = `Reporting-Endpoints: csp-endpoint="${endpoint}"`;
      if (!directives.some((d) => d.name === 'report-to')) directives.push({ name: 'report-to', value: 'csp-endpoint' });
    }
  }

  if (errors.length) return { ok: false, errors };
  if (!directives.length) return { ok: false, errors: [{ directive: '', message: 'Pick a preset or fill in at least one directive to build a policy.' }] };

  const policy = directives.map((d) => (d.value ? `${d.name} ${d.value}` : d.name)).join('; ');
  const headerName = input.reportOnly ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy';
  const formats = toFormats(policy, headerName, !!input.reportOnly);
  const analyzed = analyzePolicy(directives, [], !!input.reportOnly);
  return {
    ok: true,
    headerName,
    policy,
    formats,
    companion,
    directiveCount: directives.length,
    bytes: policy.length,
    issues: analyzed.issues,
    counts: analyzed.counts,
    score: analyzed.score,
    grade: analyzed.grade,
  };
}

/* ============================ parse & check ============================ */

export type ParsedPolicy = { empty: boolean; reportOnly: boolean; directives: PolicyDirective[]; syntax: CspIssue[] };

/** Read a bare policy, a Content-Security-Policy header line, a meta tag or a header dump. */
export function parsePolicy(text: string): ParsedPolicy {
  let t = String(text ?? '').replace(/\u0000/g, '').trim();
  const syntax: CspIssue[] = [];
  if (!t) return { empty: true, reportOnly: false, directives: [], syntax };
  if (/http-equiv\s*=\s*["']?content-security-policy/i.test(t)) {
    const m = /content\s*=\s*"([^"]*)"/i.exec(t) ?? /content\s*=\s*'([^']*)'/i.exec(t);
    if (m) t = m[1];
    else syntax.push({ severity: 'error', message: 'Found a meta tag but no content="..." attribute to read.' });
  }
  let reportOnly = false;
  let picked: string | null = null;
  const lines = t.split(/\r?\n/);
  for (const line of lines) {
    const m = /^\s*(content-security-policy(-report-only)?)\s*:\s*(.*)$/i.exec(line);
    if (m) {
      picked = m[3];
      reportOnly = !!m[2];
      break;
    }
  }
  t = picked !== null ? picked : lines.join(' ');
  if (!t.trim()) return { empty: true, reportOnly, directives: [], syntax };
  const directives: PolicyDirective[] = [];
  for (const rawPart of t.split(';')) {
    const part = rawPart.trim();
    if (!part) continue;
    const bits = part.split(/\s+/);
    directives.push({ name: bits[0], value: bits.slice(1).join(' ') });
  }
  return { empty: false, reportOnly, directives, syntax };
}

export type CspCheckResult = {
  empty: boolean;
  reportOnly: boolean;
  headerName: string;
  directives: PolicyDirective[];
  issues: CspIssue[];
  counts: { error: number; warning: number; tip: number };
  score: number;
  grade: 'Strong' | 'Good' | 'Fair' | 'Weak';
};

function analyzePolicy(
  directives: PolicyDirective[],
  extra: CspIssue[],
  reportOnly: boolean,
): { issues: CspIssue[]; counts: { error: number; warning: number; tip: number }; score: number; grade: CspCheckResult['grade'] } {
  const issues: CspIssue[] = [...extra];
  const push = (severity: CspSeverity, message: string, directive?: string) => issues.push(directive ? { severity, message, directive } : { severity, message });
  const seen = new Map<string, PolicyDirective>();

  for (const d of directives) {
    const lower = d.name.toLowerCase();
    if (d.name !== lower) push('warning', `Directive "${d.name}" should be lowercase — browsers normalise directive names, but lowercase is the standard and what report tooling expects.`, d.name);
    if (seen.has(lower)) {
      push('error', `Directive "${lower}" appears more than once — browsers keep the first copy and ignore the rest.`, lower);
      continue;
    }
    seen.set(lower, d);
    const info = CSP_DIRECTIVE_MAP[lower];
    if (!info) push('tip', `"${d.name}" is not a standard CSP directive — browsers ignore names they do not know.`, d.name);
    const v = validateDirective(lower, d.value);
    for (const it of v.issues) issues.push(it);
  }

  const has = (n: string) => seen.has(n);
  const val = (n: string) => seen.get(n)?.value ?? '';
  const tokensOf = (n: string) => val(n).split(/\s+/).filter(Boolean);
  const effScript = has('script-src') ? 'script-src' : has('default-src') ? 'default-src' : '';
  const scriptTokens = effScript ? tokensOf(effScript) : [];

  if (!has('default-src')) push('warning', 'No default-src — every resource type you did not list stays unrestricted.', 'default-src');
  if (!effScript) push('warning', 'No script-src or default-src — scripts are not restricted at all.', 'script-src');
  if (scriptTokens.includes("'unsafe-inline'")) {
    const hasNonceOrHash = scriptTokens.some((t) => /^'(?:nonce|sha256|sha384|sha512)-/.test(t)) || scriptTokens.includes("'strict-dynamic'");
    if (hasNonceOrHash) push('tip', `'unsafe-inline' in ${effScript} is ignored by browsers that already support the nonce, hash or 'strict-dynamic' listed there — remove it unless you need very old browsers.`, effScript);
    else push('warning', `'unsafe-inline' in ${effScript} allows inline scripts and event handlers, which defeats much of the XSS protection a policy gives you.`, effScript);
  }
  if (scriptTokens.includes("'unsafe-eval'")) push('warning', `'unsafe-eval' in ${effScript} allows eval(), new Function() and string timers — avoid it where you can.`, effScript);
  if (scriptTokens.includes("'strict-dynamic'") && !scriptTokens.some((t) => /^'(?:nonce|sha256|sha384|sha512)-/.test(t))) {
    push('warning', `'strict-dynamic' in ${effScript} only takes effect together with a nonce or hash; without one browsers ignore it.`, effScript);
  }
  if (scriptTokens.includes('*')) push('warning', `* in ${effScript} allows scripts from any host.`, effScript);
  for (const t of scriptTokens) if (/^(?:https?|wss?):$/i.test(t)) push('warning', `${t} in ${effScript} allows scripts from any host using that scheme.`, effScript);

  for (const d of seen.values()) {
    for (const tk of tokensOf(d.name)) {
      if (/^http:\/\//i.test(tk) || tk.toLowerCase() === 'http:') push('warning', `"${tk}" in ${d.name} loads over plain HTTP — use https:// or upgrade-insecure-requests.`, d.name);
    }
  }

  if (!has('object-src')) {
    if (val('default-src').trim() !== "'none'") push('tip', "Add object-src 'none' to block plugin content (<object>, <embed>).", 'object-src');
  } else if (!tokensOf('object-src').includes("'none'")) {
    push('tip', "object-src is usually set to 'none' — plugins are rarely needed.", 'object-src');
  }
  if (!has('base-uri')) push('tip', "Add base-uri 'self' or base-uri 'none' so an injected <base> tag cannot redirect relative URLs.", 'base-uri');
  if (!has('frame-ancestors')) push('tip', "Add frame-ancestors 'none' (or 'self') to stop clickjacking — note it works only as a response header, not in a meta tag.", 'frame-ancestors');
  if (has('block-all-mixed-content')) push('tip', 'block-all-mixed-content is deprecated in CSP Level 3 — upgrade-insecure-requests replaces it.', 'block-all-mixed-content');
  if (has('report-uri')) push('tip', 'report-uri is deprecated in favour of report-to, which needs a Reporting-Endpoints header; most browsers still support report-uri.', 'report-uri');
  if (has('report-to')) push('tip', 'report-to names a group defined in a Reporting-Endpoints response header — make sure that header is sent too (keep report-uri for older browsers).', 'report-to');
  if (has('sandbox')) {
    const st = tokensOf('sandbox');
    if (st.includes('allow-scripts') && st.includes('allow-same-origin')) push('warning', 'sandbox with both allow-scripts and allow-same-origin lets the page remove its own sandbox.', 'sandbox');
  }
  if (reportOnly) push('tip', 'Report-Only policy: violations are reported to the console/report endpoint but nothing is blocked until you switch to Content-Security-Policy.');
  if (seen.has('report-to') && !seen.has('report-uri')) push('tip', 'Only report-to is set: older browsers that do not support it send no reports. Add report-uri alongside it during rollout.', 'report-to');

  const uniq = new Map<string, CspIssue>();
  for (const it of issues) {
    const k = `${it.severity}|${it.directive ?? ''}|${it.message}`;
    if (!uniq.has(k)) uniq.set(k, it);
  }
  const list = [...uniq.values()];
  const counts = { error: 0, warning: 0, tip: 0 };
  for (const it of list) counts[it.severity]++;
  const score = Math.max(0, Math.min(100, 100 - counts.error * 15 - counts.warning * 7 - counts.tip * 2));
  const grade: CspCheckResult['grade'] = score >= 90 ? 'Strong' : score >= 75 ? 'Good' : score >= 55 ? 'Fair' : 'Weak';
  return { issues: list, counts, score, grade };
}

export function checkPolicy(text: string): CspCheckResult {
  const parsed = parsePolicy(text);
  const headerName = 'Content-Security-Policy';
  if (parsed.empty) {
    return {
      empty: true,
      reportOnly: false,
      headerName,
      directives: [],
      issues: [{ severity: 'error', message: 'Paste a Content-Security-Policy value, header line or meta tag to check it.' }],
      counts: { error: 1, warning: 0, tip: 0 },
      score: 0,
      grade: 'Weak',
    };
  }
  const analyzed = analyzePolicy(parsed.directives, parsed.syntax, parsed.reportOnly);
  return {
    empty: false,
    reportOnly: parsed.reportOnly,
    headerName: parsed.reportOnly ? 'Content-Security-Policy-Report-Only' : headerName,
    directives: parsed.directives,
    ...analyzed,
  };
}

/* ============================ URL tester ============================ */

export type CspLoadSource = { source: string; match: boolean; reason: string };
export type CspLoadResult = {
  ok: boolean;
  error?: string;
  allowed?: boolean;
  reportOnly?: boolean;
  directive?: string;
  tried: string[];
  sources: CspLoadSource[];
  note: string;
};

export const RESOURCE_TYPES: Array<{ id: string; label: string; chain: string[] }> = [
  { id: 'script', label: 'Script (<script src>)', chain: ['script-src-elem', 'script-src', 'default-src'] },
  { id: 'style', label: 'Stylesheet or <style>', chain: ['style-src-elem', 'style-src', 'default-src'] },
  { id: 'img', label: 'Image', chain: ['img-src', 'default-src'] },
  { id: 'font', label: 'Font', chain: ['font-src', 'default-src'] },
  { id: 'connect', label: 'fetch / XHR / WebSocket', chain: ['connect-src', 'default-src'] },
  { id: 'media', label: 'Audio or video', chain: ['media-src', 'default-src'] },
  { id: 'frame', label: 'iframe / frame', chain: ['frame-src', 'child-src', 'default-src'] },
  { id: 'worker', label: 'Worker', chain: ['worker-src', 'child-src', 'script-src', 'default-src'] },
  { id: 'manifest', label: 'Web app manifest', chain: ['manifest-src', 'default-src'] },
  { id: 'object', label: 'Plugin (<object> / <embed>)', chain: ['object-src', 'default-src'] },
];

const DEFAULT_PORTS: Record<string, number> = { http: 80, https: 443, ws: 80, wss: 443 };
const SCHEME_UPGRADES: Record<string, string[]> = { http: ['https', 'ws'], ws: ['wss'], https: ['wss'] };

function effPort(u: URL): number {
  if (u.port) return Number(u.port);
  return DEFAULT_PORTS[u.protocol.slice(0, -1)] ?? 0;
}

function schemeMatches(srcScheme: string, targetScheme: string): boolean {
  if (srcScheme === targetScheme) return true;
  return (SCHEME_UPGRADES[srcScheme] ?? []).includes(targetScheme);
}

function selfMatches(target: URL, page: URL): boolean {
  if (target.hostname.toLowerCase() !== page.hostname.toLowerCase()) return false;
  const ps = page.protocol.slice(0, -1);
  const ts = target.protocol.slice(0, -1);
  if (ps === ts) return effPort(target) === effPort(page);
  if (ps === 'http' && ts === 'https') return effPort(target) === effPort(page) || (effPort(page) === 80 && effPort(target) === 443);
  if ((ps === 'http' || ps === 'https') && (ts === 'ws' || ts === 'wss')) {
    const wantTarget = ts === 'ws' ? 80 : 443;
    return effPort(page) === wantTarget && effPort(target) === wantTarget;
  }
  return false;
}

/** Check one CSP source expression against a target URL (CSP Level 3 matching rules, common subset). */
export function matchSource(source: string, target: URL, page: URL): { match: boolean; reason: string } {
  const s = String(source);
  const ts = target.protocol.slice(0, -1).toLowerCase();
  const ps = page.protocol.slice(0, -1).toLowerCase();
  if (s === "'none'") return { match: false, reason: "'none' blocks every URL" };
  if (s === '*') {
    return ['http', 'https', 'ws', 'wss'].includes(ts)
      ? { match: true, reason: 'wildcard * matches network schemes (http, https, ws, wss)' }
      : { match: false, reason: 'wildcard * does not match data: or blob: URLs' };
  }
  if (s === "'self'") {
    return selfMatches(target, page)
      ? { match: true, reason: `same origin (or scheme-upgraded same host) as the page ${page.origin}` }
      : { match: false, reason: `not the same origin as the page (${page.origin})` };
  }
  const schemeSrc = /^([a-z][a-z0-9+.-]*):$/i.exec(s);
  if (schemeSrc) {
    const sc = schemeSrc[1].toLowerCase();
    return schemeMatches(sc, ts)
      ? { match: true, reason: `scheme ${sc}: matches ${target.protocol}//` }
      : { match: false, reason: `scheme ${sc}: does not match ${target.protocol}//` };
  }
  const m = /^(?:([a-z][a-z0-9+.-]*):\/\/)?(\*|\*\.[^/:]+|[^/:]+)(?::(\d+|\*))?(\/.*)?$/i.exec(s);
  if (!m) return { match: false, reason: 'not a source expression this tester can evaluate' };
  const srcScheme = m[1]?.toLowerCase();
  const srcHost = m[2].toLowerCase();
  const srcPort = m[3];
  const srcPath = m[4];

  if (srcScheme) {
    if (!schemeMatches(srcScheme, ts)) return { match: false, reason: `scheme ${srcScheme}:// does not allow ${ts}://` };
  } else {
    const allowed = ps === ts || (SCHEME_UPGRADES[ps] ?? []).includes(ts) || (ps === 'http' && ts === 'ws');
    if (!allowed) return { match: false, reason: `no scheme given, so it follows the page scheme (${ps}://) and does not allow ${ts}://` };
  }

  const th = target.hostname.toLowerCase();
  if (srcHost === '*') {
    // any host
  } else if (srcHost.startsWith('*.')) {
    const base = srcHost.slice(2);
    if (!th.endsWith('.' + base)) {
      return { match: false, reason: th === base ? `wildcard *.${base} covers subdomains only, not ${base} itself` : `host ${th} is not a subdomain of ${base}` };
    }
  } else if (th !== srcHost) {
    return { match: false, reason: `host ${th} is not ${srcHost}` };
  }

  if (srcPort === '*') {
    // any port
  } else if (srcPort) {
    if (effPort(target) !== Number(srcPort)) return { match: false, reason: `port ${effPort(target)} does not match :${srcPort}` };
  } else {
    const def = DEFAULT_PORTS[ts];
    if (effPort(target) !== def) return { match: false, reason: `no port given, so only the default ${ts} port (${def}) matches — not ${effPort(target)}` };
  }

  if (srcPath) {
    const tp = target.pathname || '/';
    const okPath = srcPath.endsWith('/') ? tp.startsWith(srcPath) : tp === srcPath;
    if (!okPath) return { match: false, reason: `path ${tp} does not match ${srcPath}${srcPath.endsWith('/') ? ' (prefix match)' : ' (exact match)'}` };
  }

  const bits = [
    srcScheme ? `${srcScheme}://` : `page scheme ${ps}://`,
    srcHost === '*' ? 'any host' : srcHost.startsWith('*.') ? `subdomains of ${srcHost.slice(2)}` : `host ${srcHost}`,
    srcPort === '*' ? 'any port' : srcPort ? `port ${srcPort}` : `default port ${effPort(target)}`,
    srcPath ? `path ${srcPath}` : '',
  ].filter(Boolean);
  return { match: true, reason: `matches ${bits.join(', ')}` };
}

/** Would the browser load this URL for this resource type under the given policy? */
export function explainLoad(
  policy: string | PolicyDirective[],
  targetUrl: string,
  type: string,
  pageUrl: string,
  opts: { reportOnly?: boolean } = {},
): CspLoadResult {
  const empty: CspLoadResult = { ok: false, tried: [], sources: [], note: '', error: '' };
  const rt = RESOURCE_TYPES.find((r) => r.id === type);
  if (!rt) return { ...empty, error: `Unknown resource type "${type}".` };
  let target: URL;
  try {
    target = new URL(String(targetUrl).trim());
  } catch {
    return { ...empty, error: 'Enter a full URL including the scheme — for example https://cdn.example.com/app.js.' };
  }
  if (!/^(https?|wss?|data|blob):$/.test(target.protocol)) return { ...empty, error: 'Only http(s), ws(s), data: and blob: URLs can be tested.' };
  let page: URL;
  try {
    page = new URL(String(pageUrl || '').trim() || 'https://codetiny.org/');
  } catch {
    return { ...empty, error: 'The page URL must start with http:// or https://.' };
  }
  if (!/^https?:$/.test(page.protocol)) return { ...empty, error: 'The page URL must start with http:// or https://.' };

  let directives: PolicyDirective[];
  if (typeof policy === 'string') {
    const parsed = parsePolicy(policy);
    if (parsed.empty) return { ...empty, error: 'The policy is empty — build or paste one first.' };
    directives = parsed.directives;
  } else {
    directives = policy;
  }
  const map = new Map<string, PolicyDirective>();
  for (const d of directives) {
    const n = d.name.toLowerCase();
    if (!map.has(n)) map.set(n, d);
  }
  const tried: string[] = [];
  let found: PolicyDirective | undefined;
  for (const name of rt.chain) {
    tried.push(name);
    if (map.has(name)) {
      found = map.get(name);
      break;
    }
  }
  if (!found) {
    return {
      ok: true,
      allowed: true,
      reportOnly: !!opts.reportOnly,
      directive: '',
      tried,
      sources: [],
      note: `No directive in this policy covers ${rt.label.toLowerCase()} (checked ${rt.chain.join(' → ')}), so nothing restricts it.`,
    };
  }
  const tokens = found.value.split(/\s+/).filter(Boolean);
  const sources: CspLoadSource[] = tokens.map((tk) => {
    const r = matchSource(tk, target, page);
    return { source: tk, match: r.match, reason: r.reason };
  });
  const matched = sources.filter((x) => x.match);
  const allowed = matched.length > 0;
  const enforcedNote = matched.length
    ? `Allowed by ${found.name} — ${matched.map((x) => x.source).join(', ')}.`
    : `Blocked by ${found.name} — none of its ${sources.length} source${sources.length === 1 ? '' : 's'} match.`;
  const note = opts.reportOnly
    ? `Report-Only policy: the browser would report this instead of blocking it. If enforced, ${found.name} would ${matched.length ? 'allow' : 'block'} the request.`
    : enforcedNote;
  return { ok: true, allowed, reportOnly: !!opts.reportOnly, directive: found.name, tried, sources, note };
}

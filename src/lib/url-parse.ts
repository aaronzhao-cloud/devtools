// URL breakdown + rebuild. Uses the standard URL parser (same rules browsers use)
// and adds friendly warnings for common copy-paste mistakes.

export type UrlParam = {
  key: string;
  value: string;
  rawKey: string;
  rawValue: string;
  index: number;
  decodes: boolean;
};

export type DefaultPort = '' | '21' | '80' | '443' | '22' | '25' | '587' | '3306' | '5432' | '6379' | '8080' | '8443';

export type ParsedUrl = {
  input: string;
  normalized: string;
  scheme: string;
  username: string;
  password: string;
  hasCredentials: boolean;
  host: string;
  hostname: string;
  port: string;
  defaultPort: string;
  explicitPort: boolean;
  isDefaultPort: boolean;
  origin: string;
  pathname: string;
  segments: string[];
  query: string;
  queryPrefix: boolean;
  params: UrlParam[];
  hash: string;
  hashDecoded: string;
  warnings: string[];
};

export type UrlParseResult = { ok: true; value: ParsedUrl } | { ok: false; error: string };

const DEFAULT_PORTS: Record<string, string> = {
  http: '80', https: '443', ws: '80', wss: '443', ftp: '21', ssh: '22', smtp: '25', mysql: '3306', postgres: '5432', postgresql: '5432', redis: '6379',
};

const hasScheme = (s: string) => /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s);

function safeDecode(s: string): { value: string; ok: boolean } {
  try {
    return { value: decodeURIComponent(s.replace(/\+/g, ' ')), ok: true };
  } catch {
    return { value: s.replace(/\+/g, ' '), ok: false };
  }
}

function parseQuery(query: string): { params: UrlParam[]; badEncoding: boolean } {
  const params: UrlParam[] = [];
  let badEncoding = false;
  if (!query) return { params, badEncoding };
  const parts = query.split('&');
  let index = 0;
  for (const part of parts) {
    if (part === '') continue;
    const eq = part.indexOf('=');
    const rawKey = eq >= 0 ? part.slice(0, eq) : part;
    const rawValue = eq >= 0 ? part.slice(eq + 1) : '';
    const k = safeDecode(rawKey);
    const v = safeDecode(rawValue);
    if (!k.ok || !v.ok) badEncoding = true;
    params.push({ key: k.value, value: v.value, rawKey, rawValue, index: index++, decodes: k.ok && v.ok });
  }
  return { params, badEncoding };
}

export function parseUrlInput(raw: string): UrlParseResult {
  if (typeof raw !== 'string' || !raw.trim()) return { ok: false, error: 'Paste a URL first.' };
  let input = raw.trim();
  // Strip surrounding quotes / angle brackets copied from docs and logs
  input = input.replace(/^[<"']+|[>"']+$/g, '').trim();
  if (!input) return { ok: false, error: 'Paste a URL first.' };
  const warnings: string[] = [];
  let candidate = input;

  if (!hasScheme(candidate)) {
    if (/^\/\//.test(candidate)) {
      candidate = 'https:' + candidate;
      warnings.push('The URL started with // — assumed the https: scheme.');
    } else if (/^(localhost|\[[0-9a-fA-F:]+\]|(\d{1,3}\.){3}\d{1,3}|[a-z0-9-]+(\.[a-z0-9-]+)+)(:\d+)?([/?#]|$)/i.test(candidate)) {
      candidate = 'https://' + candidate;
      warnings.push('No scheme was given — assumed https:// to parse it.');
    } else {
      // Try as-is: URL('mailto:…') etc. work without //
      if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
        return { ok: false, error: 'That does not look like a URL — include the scheme, for example https://example.com/path?a=1.' };
      }
    }
  }

  // Reject whitespace inside the URL (browsers silently trim/encode it)
  if (/\s/.test(candidate)) {
    warnings.push('The URL contains spaces — browsers encode them automatically; consider %20 for reliable copying.');
  }

  let u: URL;
  try {
    u = new URL(candidate);
  } catch {
    return { ok: false, error: 'Invalid URL — check the host name, port number and brackets around IPv6 addresses.' };
  }

  if (u.protocol === 'http:' || u.protocol === 'https:') {
    if (!u.hostname) return { ok: false, error: 'The URL has no host name after the scheme.' };
  }

  const scheme = u.protocol.replace(/:$/, '');
  const defaultPort = DEFAULT_PORTS[scheme] ?? '';
  const explicitPort = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*@)?(\[[^\]]+\]|[^:/?#]+):(\d+)/i.test(candidate);
  const port = u.port || '';
  const isDefaultPort = !port || port === defaultPort;

  if (explicitPort && !port && defaultPort) {
    warnings.push(`Port ${defaultPort} is the default for ${scheme} — the browser and most tools drop it from the normalized URL.`);
  }
  if (explicitPort && port && port === defaultPort) {
    warnings.push(`Port ${port} is the default for ${scheme} and gets removed when the URL is normalized.`);
  }
  if (u.username || u.password) {
    warnings.push('This URL embeds credentials (user:password@host). They are sent to the server in plain text and show up in logs and Referer headers — use headers or a token instead.');
  }
  if (u.href.length > 2000) {
    warnings.push(`This URL is ${u.href.length} characters long — some servers and proxies reject URLs over about 2,000–8,000 characters.`);
  }

  const query = u.search.startsWith('?') ? u.search.slice(1) : u.search;
  const { params, badEncoding } = parseQuery(query);
  if (badEncoding) warnings.push('The query string has malformed percent-encoding (for example %ZZ or a lone %). Those parts are shown raw.');

  const segments: string[] = [];
  for (const seg of u.pathname.split('/')) {
    if (seg === '') continue;
    const d = safeDecode(seg);
    if (!d.ok) warnings.push(`Path segment "${seg}" has malformed percent-encoding and is shown raw.`);
    segments.push(d.value);
  }

  let hashDecoded = u.hash.replace(/^#/, '');
  try { hashDecoded = decodeURIComponent(hashDecoded); } catch { /* keep raw */ }

  // Duplicate keys are valid but often a bug
  const keyCount = new Map<string, number>();
  for (const p of params) keyCount.set(p.key, (keyCount.get(p.key) ?? 0) + 1);
  const dups = [...keyCount.entries()].filter(([, n]) => n > 1).map(([k]) => k);
  if (dups.length) warnings.push(`Duplicate query parameters: ${dups.slice(0, 6).join(', ')}${dups.length > 6 ? '…' : ''}. Servers may keep only one value.`);

  if (u.pathname.length > 1 && u.pathname.endsWith('/') && u.pathname.endsWith('//')) {
    warnings.push('The path contains empty segments (double slashes //). Some servers treat /a//b differently from /a/b.');
  }
  if (u.hostname.endsWith('.')) warnings.push('The host name ends with a dot (fully-qualified form). Most browsers keep it, but cookies and TLS certificates usually expect it without the trailing dot.');

  return {
    ok: true,
    value: {
      input: raw,
      normalized: u.href,
      scheme,
      username: u.username,
      password: u.password,
      hasCredentials: Boolean(u.username || u.password),
      host: u.host,
      hostname: u.hostname,
      port: port || defaultPort,
      defaultPort,
      explicitPort,
      isDefaultPort,
      origin: u.origin,
      pathname: u.pathname,
      segments,
      query,
      queryPrefix: u.search.startsWith('?'),
      params,
      hash: u.hash,
      hashDecoded,
      warnings: [...new Set(warnings)],
    },
  };
}

export type UrlPartsInput = {
  scheme: string;
  hostname: string;
  port?: string;
  pathname?: string;
  query?: string;
  hash?: string;
};

/** Rebuild a URL from edited parts; returns a normalized URL or an error. */
export function buildUrlFromParts(parts: UrlPartsInput): { ok: true; url: string } | { ok: false; error: string } {
  const scheme = (parts.scheme || 'https').trim().replace(/:$/, '').toLowerCase();
  let host = (parts.hostname || '').trim();
  if (!host) return { ok: false, error: 'Host name is required.' };
  if (host.includes('/') || /\s/.test(host)) return { ok: false, error: 'Host name must not contain slashes or spaces.' };
  if (host.includes(':') && !host.startsWith('[')) {
    // IPv6 literal without brackets
    if (/^[0-9a-fA-F:]+$/.test(host) && host.includes(':')) host = `[${host}]`;
    else return { ok: false, error: 'Host name must not contain a colon — put the port in the port field.' };
  }
  let path = parts.pathname || '';
  if (path && !path.startsWith('/')) path = '/' + path;
  let query = (parts.query || '').trim();
  if (query.startsWith('?')) query = query.slice(1);
  let hash = (parts.hash || '').trim();
  if (hash.startsWith('#')) hash = hash.slice(1);
  const port = (parts.port || '').trim();
  if (port && !/^\d+$/.test(port)) return { ok: false, error: 'Port must be a number between 1 and 65535.' };
  if (port && (Number(port) < 1 || Number(port) > 65535)) return { ok: false, error: 'Port must be a number between 1 and 65535.' };
  let url = `${scheme}://${host}${port ? ':' + port : ''}${path || '/'}`;
  if (query) url += '?' + query;
  if (hash) url += '#' + hash;
  try {
    const u = new URL(url);
    return { ok: true, url: u.href };
  } catch {
    return { ok: false, error: 'Could not build a valid URL from those parts.' };
  }
}

/** Query string → JSON-friendly object (repeated keys become arrays). */
export function paramsToObject(params: UrlParam[]): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const p of params) {
    const existing = out[p.key];
    if (existing === undefined) out[p.key] = p.value;
    else if (Array.isArray(existing)) existing.push(p.value);
    else out[p.key] = [existing, p.value];
  }
  return out;
}
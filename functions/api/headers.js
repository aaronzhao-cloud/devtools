// GET /api/headers?url=https://example.com
// Fetch a URL server-side and report status, redirect chain and response headers.

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const PRIVATE_V4 = /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|224\.|240\.)/;
function isBlockedHost(host) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.localhost')) return true;
  if (h === '::1' || h === '::' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80')) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) {
    if (PRIVATE_V4.test(h)) return true;
  }
  return false;
}

function normalizeUrl(raw) {
  let s = (raw || '').trim();
  if (!s) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s) && !/^https?:\/\//i.test(s)) return null;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u;
  } catch {
    return null;
  }
}

const SECURITY_HEADERS = [
  { key: 'strict-transport-security', label: 'Strict-Transport-Security', hint: 'Forces browsers to use HTTPS (HSTS).' },
  { key: 'content-security-policy', label: 'Content-Security-Policy', hint: 'Restricts which scripts and resources may load.' },
  { key: 'x-content-type-options', label: 'X-Content-Type-Options', hint: 'Should be nosniff to stop MIME sniffing.' },
  { key: 'x-frame-options', label: 'X-Frame-Options', hint: 'Protects against clickjacking (or use CSP frame-ancestors).' },
  { key: 'referrer-policy', label: 'Referrer-Policy', hint: 'Controls how much referrer information is sent.' },
  { key: 'permissions-policy', label: 'Permissions-Policy', hint: 'Limits access to browser features like camera or location.' },
];

async function timedFetch(url, ms, method = 'GET') {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  const start = Date.now();
  try {
    const res = await fetch(url, {
      method,
      redirect: 'manual',
      signal: ctrl.signal,
      headers: {
        'user-agent': 'CodeTiny-HeaderChecker/1.0',
        accept: '*/*',
      },
    });
    return { res, ms: Date.now() - start };
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequestGet({ request }) {
  const u = new URL(request.url);
  const target = normalizeUrl(u.searchParams.get('url'));
  if (!target) return json({ ok: false, error: 'Enter a valid http:// or https:// URL.' }, 400);
  if (isBlockedHost(target.hostname)) return json({ ok: false, error: 'That host is not allowed.' }, 400);

  const chain = [];
  let current = target;
  let finalRes = null;
  let finalMs = 0;
  try {
    for (let hop = 0; hop < 6; hop++) {
      const { res, ms } = await timedFetch(current.toString(), 10000, hop === 0 ? 'GET' : 'GET');
      const status = res.status;
      const location = res.headers.get('location') || '';
      chain.push({ url: current.toString(), status, location, ms });
      if (status >= 300 && status < 400 && location) {
        // Discard body to free resources.
        try { await res.body?.cancel(); } catch {}
        let next;
        try { next = new URL(location, current); } catch { break; }
        if (isBlockedHost(next.hostname)) {
          return json({ ok: false, error: 'Redirect target is not allowed.' }, 400);
        }
        if (next.protocol !== 'http:' && next.protocol !== 'https:') break;
        current = next;
        continue;
      }
      finalRes = res;
      finalMs = ms;
      try { await res.body?.cancel(); } catch {}
      break;
    }
  } catch (e) {
    return json({ ok: false, error: 'Could not reach that URL: ' + ((e && e.message) || 'request failed') }, 502);
  }
  if (!finalRes) {
    return json({ ok: false, error: 'Too many redirects.' }, 502);
  }

  const headers = [];
  const map = {};
  finalRes.headers.forEach((value, key) => {
    headers.push({ name: key, value });
    map[key.toLowerCase()] = value;
  });
  const security = SECURITY_HEADERS.map((h) => {
    const v = map[h.key] || '';
    let ok = Boolean(v);
    if (h.key === 'x-content-type-options') ok = /nosniff/i.test(v);
    return { key: h.key, label: h.label, hint: h.hint, present: Boolean(v), ok, value: v };
  });

  return json({
    ok: true,
    url: current.toString(),
    status: finalRes.status,
    statusText: finalRes.statusText || '',
    timeMs: finalMs,
    redirects: chain.slice(0, -1),
    security,
    headers,
  });
}

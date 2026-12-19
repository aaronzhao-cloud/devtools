// GET /api/dns?name=example.com&type=A
// Server-side DNS-over-HTTPS lookup. Returns JSON records.

const ALLOWED = new Set(['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SOA', 'CAA', 'SRV', 'PTR']);
const TYPE_NAMES = {
  1: 'A', 2: 'NS', 5: 'CNAME', 6: 'SOA', 12: 'PTR', 15: 'MX', 16: 'TXT',
  28: 'AAAA', 33: 'SRV', 257: 'CAA',
};
const RCODE = {
  0: 'NOERROR', 1: 'FORMERR', 2: 'SERVFAIL', 3: 'NXDOMAIN', 4: 'NOTIMP', 5: 'REFUSED',
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

function validName(name) {
  if (!name || name.length > 253) return false;
  const n = name.replace(/\.$/, '');
  return /^(?:[a-zA-Z0-9_](?:[a-zA-Z0-9_-]{0,61}[a-zA-Z0-9_])?\.)+[a-zA-Z]{2,63}$/.test(n) ||
    /^[a-zA-Z0-9_](?:[a-zA-Z0-9_-]{0,61}[a-zA-Z0-9_])?$/.test(n);
}

async function fetchWithTimeout(url, opts, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequestGet({ request }) {
  const u = new URL(request.url);
  const name = (u.searchParams.get('name') || '').trim().toLowerCase().replace(/\.$/, '');
  const type = (u.searchParams.get('type') || 'A').toUpperCase();
  if (!validName(name)) return json({ ok: false, error: 'Enter a valid domain name, like example.com' }, 400);
  if (!ALLOWED.has(type)) return json({ ok: false, error: 'Unsupported record type' }, 400);

  const sources = [
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
    `https://dns.alidns.com/resolve?name=${encodeURIComponent(name)}&type=${type}`,
    `https://doh.pub/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
  ];
  let data = null;
  let lastErr = '';
  for (const src of sources) {
    try {
      const res = await fetchWithTimeout(src, { headers: { accept: 'application/dns-json' } }, 6000);
      if (!res.ok) { lastErr = `upstream HTTP ${res.status}`; continue; }
      const body = await res.json();
      if (body && typeof body.Status === 'number') { data = body; break; }
    } catch (e) {
      lastErr = e && e.message ? e.message : 'network error';
    }
  }
  if (!data) return json({ ok: false, error: 'DNS lookup failed: ' + (lastErr || 'no upstream response') }, 502);

  const status = RCODE[data.Status] || `RCODE ${data.Status}`;
  const records = (data.Answer || []).map((a) => ({
    name: a.name,
    type: TYPE_NAMES[a.type] || String(a.type),
    ttl: a.TTL,
    data: a.data,
  }));
  const authority = (data.Authority || []).map((a) => ({
    name: a.name,
    type: TYPE_NAMES[a.type] || String(a.type),
    ttl: a.TTL,
    data: a.data,
  }));
  return json({ ok: true, name, type, status, records, authority });
}

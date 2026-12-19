// GET /api/ssl?domain=example.com
// Certificate data from public Certificate Transparency logs (CertSpotter, fallback crt.sh).

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const clean = (d) => (d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/:\d+$/, '').replace(/\.$/, '').replace(/^\*\./, '');
const valid = (d) => d.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d);

async function get(url, ms) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'CodeTiny-SSL/1.0 (+https://codetiny.org)' }, signal: ctrl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

export async function onRequestGet({ request }) {
  const u = new URL(request.url);
  const domain = clean(u.searchParams.get('domain'));
  if (!valid(domain)) return json({ ok: false, error: 'Enter a valid domain name, like example.com' }, 400);

  let certs = [];
  let source = 'CertSpotter';
  try {
    const arr = await get(
      `https://api.certspotter.com/v1/issuances?domain=${encodeURIComponent(domain)}&include_subdomains=false&expand=issuer&expand=dns_names`,
      10000
    );
    if (Array.isArray(arr)) {
      certs = arr.map((c) => ({
        id: String(c.id || ''),
        issuer: (c.issuer && (c.issuer.friendly_name || c.issuer.name)) || c.issuer_name || 'Unknown',
        issuerDn: (c.issuer && c.issuer.name) || c.issuer_name || '',
        notBefore: c.not_before || '',
        notAfter: c.not_after || '',
        names: c.dns_names || [],
        revoked: Boolean(c.revoked),
        fingerprint: c.cert_sha256 || '',
        serial: '',
      }));
    }
  } catch {
    // fall through to crt.sh
  }

  if (!certs.length) {
    source = 'crt.sh';
    try {
      const arr = await get(`https://crt.sh/?q=${encodeURIComponent(domain)}&output=json`, 12000);
      if (Array.isArray(arr)) {
        certs = arr
          .filter((c) => c && c.not_after)
          .map((c) => ({
            id: String(c.id || ''),
            issuer: (c.issuer_name || 'Unknown').split(',').map((p) => p.trim()).reverse().join(' / '),
            issuerDn: c.issuer_name || '',
            notBefore: c.not_before || '',
            notAfter: c.not_after || '',
            names: String(c.name_value || '').split(/\n/).map((s) => s.trim()).filter(Boolean),
            revoked: false,
            fingerprint: '',
            serial: c.serial_number || '',
          }));
      }
    } catch {
      return json({ ok: false, error: 'Could not reach the certificate lookup service. Please try again.' }, 502);
    }
  }
  if (!certs.length) return json({ ok: false, error: `No publicly logged certificates found for ${domain}.` }, 404);

  const now = Date.now();
  certs = certs
    .filter((c) => c.notAfter && !isNaN(new Date(c.notAfter).getTime()))
    .sort((a, b) => new Date(b.notAfter).getTime() - new Date(a.notAfter).getTime());
  if (!certs.length) return json({ ok: false, error: `No usable certificates found for ${domain}.` }, 404);

  const format = (c) => {
    const exp = new Date(c.notAfter).getTime();
    return {
      ...c,
      daysLeft: Math.ceil((exp - now) / 86400000),
      expired: exp < now,
    };
  };
  const list = certs.slice(0, 6).map(format);
  return json({ ok: true, domain, source, latest: list[0], certificates: list, total: certs.length });
}

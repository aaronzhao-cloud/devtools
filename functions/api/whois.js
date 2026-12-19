// GET /api/whois?domain=example.com
// Domain registration data via RDAP (the structured successor to WHOIS).

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const cleanDomain = (d) => (d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/\.$/, '');

function validDomain(d) {
  return d.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d);
}

function vcardName(entity) {
  const v = entity && entity.vcardArray;
  if (!Array.isArray(v) || !Array.isArray(v[1])) return '';
  const fn = v[1].find((row) => row[0] === 'fn');
  if (!fn) return '';
  return Array.isArray(fn[3]) ? fn[3].join(' ') : String(fn[3] || '');
}

export async function onRequestGet({ request }) {
  const u = new URL(request.url);
  const domain = cleanDomain(u.searchParams.get('domain'));
  if (!validDomain(domain)) return json({ ok: false, error: 'Enter a valid domain name, like example.com' }, 400);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  let res;
  try {
    res = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      headers: { accept: 'application/rdap+json, application/json', 'user-agent': 'CodeTiny-Whois/1.0 (+https://codetiny.org)' },
      redirect: 'follow',
      signal: ctrl.signal,
    });
  } catch (e) {
    clearTimeout(timer);
    return json({ ok: false, error: 'WHOIS lookup timed out or the registry did not respond.' }, 504);
  }
  clearTimeout(timer);
  if (res.status === 404) return json({ ok: false, error: `No WHOIS record found for ${domain}.` }, 404);
  if (!res.ok) return json({ ok: false, error: `WHOIS lookup failed (registry returned HTTP ${res.status}).` }, 502);
  let data;
  try {
    data = await res.json();
  } catch {
    return json({ ok: false, error: 'Registry returned an unexpected response.' }, 502);
  }

  const events = {};
  for (const ev of data.events || []) {
    if (ev && ev.eventAction && ev.eventDate) events[ev.eventAction] = ev.eventDate;
  }
  const registrarEntity = (data.entities || []).find(
    (e) => Array.isArray(e.roles) && e.roles.includes('registrar')
  );
  const registrar = registrarEntity ? vcardName(registrarEntity) : '';
  const registrarId = registrarEntity && Array.isArray(registrarEntity.publicIds)
    ? (registrarEntity.publicIds[0] && (registrarEntity.publicIds[0].identifier || ''))
    : '';
  const registrant = (data.entities || []).find(
    (e) => Array.isArray(e.roles) && (e.roles.includes('registrant') || e.roles.includes('registrant'))
  );

  return json({
    ok: true,
    domain: data.ldhName ? data.ldhName.toLowerCase() : domain,
    handle: data.handle || '',
    status: data.status || [],
    registrar,
    registrarIanaId: registrarId,
    created: events.registration || '',
    updated: events['last changed'] || events['last update of RDAP database'] || '',
    expires: events.expiration || '',
    transfer: events['last update of RDAP database'] || '',
    nameservers: (data.nameservers || []).map((n) => n.ldhName).filter(Boolean),
    dnssec: data.secureDNS ? (data.secureDNS.delegationSigned ? 'signed' : 'unsigned') : 'unknown',
    registrant: registrant ? vcardName(registrant) : '',
    source: 'RDAP',
    events,
  });
}

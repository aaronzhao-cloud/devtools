import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet as dnsGet } from '../functions/api/dns.js';
import { onRequestGet as whoisGet } from '../functions/api/whois.js';
import { onRequestGet as headersGet } from '../functions/api/headers.js';
import { onRequestGet as sslGet } from '../functions/api/ssl.js';

type Responder = (url: string, init?: any) => Response | Promise<Response>;

/** Run a Pages Function with fetch mocked; restores the original fetch afterwards. */
async function withFetch(fn: Responder, run: () => Promise<Response>) {
  const orig = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = typeof input === 'string' ? input : input.url;
    calls.push(url);
    return fn(url, init);
  }) as any;
  try {
    const res = await run();
    const body = await res.json();
    return { status: res.status, body, calls };
  } finally {
    globalThis.fetch = orig;
  }
}

const req = (path: string) => ({ request: new Request('https://codetiny.org' + path) });
const jsonRes = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

/* ---------------- /api/dns ---------------- */

test('dns: rejects invalid domain with 400', async () => {
  for (const bad of ['', 'not a domain', 'http://x', 'localhost']) {
    const r = await withFetch(() => { throw new Error('should not fetch'); }, () =>
      dnsGet(req('/api/dns?name=' + encodeURIComponent(bad)))
    );
    assert.equal(r.status, 400, `expected 400 for "${bad}"`);
    assert.equal(r.body.ok, false);
    assert.equal(r.calls.length, 0);
  }
});

test('dns: rejects unsupported record type', async () => {
  const r = await withFetch(() => { throw new Error('should not fetch'); }, () =>
    dnsGet(req('/api/dns?name=example.com&type=BOGUS'))
  );
  assert.equal(r.status, 400);
});

test('dns: returns parsed records from Cloudflare DoH', async () => {
  const upstream = {
    Status: 0,
    Answer: [
      { name: 'example.com.', type: 1, TTL: 300, data: '93.184.216.34' },
      { name: 'example.com.', type: 5, TTL: 60, data: 'alias.example.com.' },
    ],
    Authority: [{ name: 'com.', type: 2, TTL: 900, data: 'a.gtld-servers.net.' }],
  };
  const r = await withFetch(
    (url) => {
      assert.match(url, /cloudflare-dns\.com/);
      return jsonRes(upstream);
    },
    () => dnsGet(req('/api/dns?name=Example.COM.&type=a'))
  );
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.equal(r.body.name, 'example.com');
  assert.equal(r.body.type, 'A');
  assert.equal(r.body.status, 'NOERROR');
  assert.deepEqual(r.body.records, [
    { name: 'example.com.', type: 'A', ttl: 300, data: '93.184.216.34' },
    { name: 'example.com.', type: 'CNAME', ttl: 60, data: 'alias.example.com.' },
  ]);
  assert.equal(r.body.authority.length, 1);
  assert.equal(r.calls.length, 1);
});

test('dns: falls back to Alibaba DoH when Cloudflare fails', async () => {
  const r = await withFetch(
    (url) => {
      if (url.includes('cloudflare-dns.com')) throw new Error('network down');
      return jsonRes({ Status: 0, Answer: [{ name: 'a.com.', type: 28, TTL: 60, data: '::1' }] });
    },
    () => dnsGet(req('/api/dns?name=a.com&type=AAAA'))
  );
  assert.equal(r.status, 200);
  assert.equal(r.body.records[0].type, 'AAAA');
  assert.equal(r.calls.length, 2);
  assert.match(r.calls[1], /alidns\.com/);
});

test('dns: NXDOMAIN maps to status name with empty records', async () => {
  const r = await withFetch(() => jsonRes({ Status: 3 }), () => dnsGet(req('/api/dns?name=nope.example')));
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'NXDOMAIN');
  assert.deepEqual(r.body.records, []);
});

test('dns: returns 502 when every upstream fails', async () => {
  const r = await withFetch(
    (url) => {
      if (url.includes('doh.pub')) throw new Error('timeout');
      return new Response('bad gateway', { status: 500 });
    },
    () => dnsGet(req('/api/dns?name=example.com'))
  );
  assert.equal(r.status, 502);
  assert.equal(r.body.ok, false);
  assert.match(r.body.error, /DNS lookup failed/);
});

/* ---------------- /api/whois ---------------- */

const rdap = {
  ldhName: 'EXAMPLE.COM',
  handle: '2336799_DOMAIN_COM-VRSN',
  status: ['client delete prohibited', 'client transfer prohibited'],
  events: [
    { eventAction: 'registration', eventDate: '1995-08-14T04:00:00Z' },
    { eventAction: 'expiration', eventDate: '2027-08-13T04:00:00Z' },
    { eventAction: 'last changed', eventDate: '2026-08-14T00:00:00Z' },
  ],
  entities: [
    { roles: ['registrar'], vcardArray: ['vcard', [['version', {}, 'text', '4.0'], ['fn', {}, 'text', 'RESERVED-Internet Assigned Numbers Authority']]], publicIds: [{ type: 'IANA Registrar ID', identifier: '376' }] },
    { roles: ['registrant'], vcardArray: ['vcard', [['fn', {}, 'text', 'Example Org']]] },
  ],
  nameservers: [{ ldhName: 'A.IANA-SERVERS.NET' }, { ldhName: 'B.IANA-SERVERS.NET' }],
  secureDNS: { delegationSigned: true },
};

test('whois: rejects invalid domain with 400', async () => {
  const r = await withFetch(() => { throw new Error('should not fetch'); }, () => whoisGet(req('/api/whois?domain=bad%20domain')));
  assert.equal(r.status, 400);
  assert.equal(r.calls.length, 0);
});

test('whois: parses RDAP response into flat fields', async () => {
  const r = await withFetch(
    (url, init) => {
      assert.match(url, /^https:\/\/rdap\.org\/domain\/example\.com$/);
      assert.ok(init.headers['user-agent'].includes('CodeTiny')); // rdap.org 403s without a UA
      return jsonRes(rdap);
    },
    () => whoisGet(req('/api/whois?domain=https://Example.com/path'))
  );
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.equal(r.body.domain, 'example.com');
  assert.equal(r.body.registrar, 'RESERVED-Internet Assigned Numbers Authority');
  assert.equal(r.body.registrarIanaId, '376');
  assert.equal(r.body.registrant, 'Example Org');
  assert.equal(r.body.created, '1995-08-14T04:00:00Z');
  assert.equal(r.body.expires, '2027-08-13T04:00:00Z');
  assert.equal(r.body.updated, '2026-08-14T00:00:00Z');
  assert.deepEqual(r.body.nameservers, ['A.IANA-SERVERS.NET', 'B.IANA-SERVERS.NET']);
  assert.equal(r.body.dnssec, 'signed');
  assert.equal(r.body.source, 'RDAP');
});

test('whois: 404 → "no record" 404, other HTTP errors → 502, network error → 504', async () => {
  const r404 = await withFetch(() => new Response('{}', { status: 404 }), () => whoisGet(req('/api/whois?domain=nope.com')));
  assert.equal(r404.status, 404);
  assert.match(r404.body.error, /No WHOIS record/);

  const r502 = await withFetch(() => new Response('oops', { status: 500 }), () => whoisGet(req('/api/whois?domain=example.com')));
  assert.equal(r502.status, 502);

  const r504 = await withFetch(() => { throw new Error('aborted'); }, () => whoisGet(req('/api/whois?domain=example.com')));
  assert.equal(r504.status, 504);
});

/* ---------------- /api/headers ---------------- */

test('headers: rejects invalid URLs and private/localhost hosts', async () => {
  const bads = ['', 'ftp://example.com', 'localhost', 'http://127.0.0.1', 'http://10.0.0.5', 'http://192.168.1.1', 'http://169.254.169.254/latest', 'http://[::1]/', 'http://foo.local', 'http://service.internal'];
  for (const b of bads) {
    const r = await withFetch(() => { throw new Error('should not fetch'); }, () =>
      headersGet(req('/api/headers?url=' + encodeURIComponent(b)))
    );
    assert.equal(r.status, 400, `expected 400 for ${b}, got ${r.status}`);
    assert.equal(r.calls.length, 0, `should not fetch ${b}`);
  }
});

test('headers: reports status, chain and security headers (nosniff check)', async () => {
  const r = await withFetch(
    (url) => {
      assert.equal(url, 'https://example.com/');
      return new Response('ok', {
        status: 200,
        statusText: 'OK',
        headers: {
          'strict-transport-security': 'max-age=3600',
          'content-security-policy': "default-src 'self'",
          'x-content-type-options': 'sniff', // present but NOT nosniff → ok:false, present:true
          'referrer-policy': 'no-referrer',
        },
      });
    },
    () => headersGet(req('/api/headers?url=example.com'))
  );
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.equal(r.body.url, 'https://example.com/');
  assert.equal(r.body.status, 200);
  const sec = Object.fromEntries(r.body.security.map((s: any) => [s.key, s]));
  assert.equal(sec['strict-transport-security'].ok, true);
  assert.equal(sec['x-content-type-options'].present, true);
  assert.equal(sec['x-content-type-options'].ok, false);
  assert.equal(sec['x-frame-options'].present, false);
  assert.deepEqual(r.body.redirects, []);
});

test('headers: follows redirects up to the target and records the chain', async () => {
  const r = await withFetch(
    (url) => {
      if (url === 'https://a.example/') return new Response(null, { status: 301, headers: { location: 'https://b.example/final' } });
      if (url === 'https://b.example/final') return new Response('hi', { status: 200, headers: { 'x-content-type-options': 'nosniff' } });
      throw new Error('unexpected ' + url);
    },
    () => headersGet(req('/api/headers?url=https://a.example/'))
  );
  assert.equal(r.status, 200);
  assert.equal(r.body.url, 'https://b.example/final');
  assert.equal(r.body.status, 200);
  assert.equal(r.body.redirects.length, 1);
  assert.equal(r.body.redirects[0].status, 301);
  assert.equal(r.body.redirects[0].location, 'https://b.example/final');
  assert.equal(r.body.redirects[0].url, 'https://a.example/');
});

test('headers: blocks a redirect that points at a private address', async () => {
  const r = await withFetch(
    () => new Response(null, { status: 302, headers: { location: 'http://192.168.0.1/admin' } }),
    () => headersGet(req('/api/headers?url=https://public.example/'))
  );
  assert.equal(r.status, 400);
  assert.match(r.body.error, /Redirect target is not allowed/);
});

test('headers: upstream network error → 502', async () => {
  const r = await withFetch(() => { throw new Error('connect ECONNREFUSED'); }, () => headersGet(req('/api/headers?url=https://down.example/')));
  assert.equal(r.status, 502);
  assert.match(r.body.error, /Could not reach/);
});

/* ---------------- /api/ssl ---------------- */

test('ssl: rejects invalid domain', async () => {
  const r = await withFetch(() => { throw new Error('should not fetch'); }, () => sslGet(req('/api/ssl?domain=not_a_domain')));
  assert.equal(r.status, 400);
  assert.equal(r.calls.length, 0);
});

test('ssl: normalizes domain and maps CertSpotter certificates', async () => {
  const now = Date.now();
  const plus30 = new Date(now + 30 * 86400000).toISOString();
  const past = new Date(now - 10 * 86400000).toISOString();
  const spot = [
    { id: 1, issuer: { friendly_name: 'R1', name: 'CN=R1' }, not_before: '2026-01-01T00:00:00Z', not_after: plus30, dns_names: ['example.com', 'www.example.com'], revoked: false, cert_sha256: 'abc' },
    { id: 2, issuer: { friendly_name: 'R1' }, not_before: '2025-01-01T00:00:00Z', not_after: past, dns_names: ['example.com'], revoked: true },
  ];
  const r = await withFetch(
    (url) => {
      assert.match(url, /api\.certspotter\.com\/v1\/issuances\?domain=example\.com&include_subdomains=false&expand=issuer&expand=dns_names/);
      return jsonRes(spot);
    },
    () => sslGet(req('/api/ssl?domain=HTTPS://Example.com/path'))
  );
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.equal(r.body.domain, 'example.com');
  assert.equal(r.body.source, 'CertSpotter');
  assert.equal(r.body.total, 2);
  assert.equal(r.body.latest.id, '1');
  assert.equal(r.body.latest.issuer, 'R1');
  assert.equal(r.body.latest.daysLeft, 30);
  assert.equal(r.body.latest.expired, false);
  assert.equal(r.body.certificates[1].expired, true);
  assert.equal(r.body.certificates[1].revoked, true);
  assert.equal(r.body.certificates[1].daysLeft, -10);
});

test('ssl: falls back to crt.sh when CertSpotter fails, and formats issuer', async () => {
  const future = new Date(Date.now() + 60 * 86400000).toISOString();
  const r = await withFetch(
    (url) => {
      if (url.includes('certspotter')) return new Response('rate limited', { status: 429 });
      assert.match(url, /crt\.sh\/\?q=example\.com&output=json/);
      return jsonRes([
        { id: 9, issuer_name: 'C=US, O=Let\'s Encrypt, CN=R10', not_before: '2026-01-01T00:00:00Z', not_after: future, name_value: 'example.com\nwww.example.com', serial_number: 'DEADBEEF' },
      ]);
    },
    () => sslGet(req('/api/ssl?domain=example.com'))
  );
  assert.equal(r.status, 200);
  assert.equal(r.body.source, 'crt.sh');
  assert.equal(r.body.latest.issuer, 'CN=R10 / O=Let\'s Encrypt / C=US');
  assert.deepEqual(r.body.latest.names, ['example.com', 'www.example.com']);
  assert.equal(r.body.latest.serial, 'DEADBEEF');
  assert.equal(r.calls.length, 2);
});

test('ssl: no certificates → 404, both upstreams down → 502', async () => {
  const r404 = await withFetch(
    (url) => (url.includes('certspotter') ? jsonRes([]) : jsonRes([])),
    () => sslGet(req('/api/ssl?domain=nocert.example'))
  );
  assert.equal(r404.status, 404);
  assert.match(r404.body.error, /No publicly logged certificates/);

  const r502 = await withFetch(
    () => new Response('boom', { status: 503 }),
    () => sslGet(req('/api/ssl?domain=example.com'))
  );
  assert.equal(r502.status, 502);
  assert.match(r502.body.error, /Could not reach/);
});
// GET /api/cors?url=https://api.example.com/data&origin=https://app.example.com&method=POST&headers=content-type,authorization
// Probe a URL server-side to see which CORS headers it actually returns (preflight OPTIONS + safe actual GET/HEAD).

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

function normalizeOrigin(raw) {
  const s = (raw || '').trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.origin;
  } catch {
    return null;
  }
}

const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'];
const SIMPLE_METHODS = ['GET', 'HEAD', 'POST'];

const list = (v) => String(v || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);

function pickCorsHeaders(headers) {
  const out = {};
  headers.forEach((value, key) => {
    const k = key.toLowerCase();
    if (k.startsWith('access-control-') || k === 'vary' || k === 'content-type') out[k] = value;
  });
  return out;
}

async function probe(url, { method, headers, ms = 10000 }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  const start = Date.now();
  try {
    const res = await fetch(url, { method, redirect: 'manual', signal: ctrl.signal, headers });
    const cors = pickCorsHeaders(res.headers);
    try { await res.body?.cancel(); } catch {}
    return { ok: true, status: res.status, statusText: res.statusText || '', timeMs: Date.now() - start, headers: cors };
  } catch (e) {
    return { ok: false, error: (e && e.message) || 'request failed', timeMs: Date.now() - start, headers: {} };
  } finally {
    clearTimeout(timer);
  }
}

function evaluatePreflight(res, origin, method, reqHeaders) {
  const acao = res.headers['access-control-allow-origin'] || '';
  const acac = (res.headers['access-control-allow-credentials'] || '').toLowerCase() === 'true';
  const acam = res.headers['access-control-allow-methods'] || '';
  const acah = res.headers['access-control-allow-headers'] || '';
  const allowMethods = list(acam);
  const allowHeaders = list(acah);
  const wildcard = acao.trim() === '*';
  const originAllowed = wildcard || acao.trim().toLowerCase() === origin.toLowerCase();
  const credentialsConflict = wildcard && acac;
  const statusOk = res.status >= 200 && res.status < 300;
  const methodAllowed = allowMethods.includes('*') || allowMethods.includes(method.toLowerCase());
  const missingHeaders = reqHeaders.filter((h) => !allowHeaders.includes('*') && !allowHeaders.includes(h.toLowerCase()));
  const headersAllowed = missingHeaders.length === 0;
  const pass = statusOk && originAllowed && methodAllowed && headersAllowed && !credentialsConflict;
  return {
    sent: true,
    ...res,
    acao,
    acac,
    acam,
    acah,
    maxAge: res.headers['access-control-max-age'] || '',
    allowMethods,
    allowHeaders,
    wildcard,
    originAllowed,
    credentialsConflict,
    statusOk,
    methodAllowed,
    missingHeaders,
    headersAllowed,
    pass,
  };
}

function evaluateActual(res, origin) {
  const acao = res.headers['access-control-allow-origin'] || '';
  const acac = (res.headers['access-control-allow-credentials'] || '').toLowerCase() === 'true';
  const wildcard = acao.trim() === '*';
  const originAllowed = wildcard || acao.trim().toLowerCase() === origin.toLowerCase();
  const credentialsConflict = wildcard && acac;
  return {
    sent: true,
    ...res,
    acao,
    acac,
    wildcard,
    originAllowed,
    credentialsConflict,
    pass: originAllowed && !credentialsConflict,
  };
}

function buildFixes(origin, method, reqHeaders) {
  const methods = [...new Set([method, 'GET', 'POST', 'OPTIONS'])].join(', ');
  const headers = (reqHeaders.length ? reqHeaders : ['Content-Type', 'Authorization']).map((h) => h.replace(/(^|-)[a-z]/g, (m) => m.toUpperCase())).join(', ');
  const nginx = `location /api/ {
  add_header Access-Control-Allow-Origin "${origin}" always;
  add_header Vary "Origin" always;
  add_header Access-Control-Allow-Methods "${methods}" always;
  add_header Access-Control-Allow-Headers "${headers}" always;

  if ($request_method = OPTIONS) {
    return 204;
  }
}`;
  const express = `app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '${origin}');
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', '${methods}');
  res.setHeader('Access-Control-Allow-Headers', '${headers}');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});`;
  return { nginx, express };
}

export async function onRequestGet({ request }) {
  const u = new URL(request.url);
  const target = normalizeUrl(u.searchParams.get('url'));
  if (!target) return json({ ok: false, error: 'Enter a valid http:// or https:// URL for the API endpoint.' }, 400);
  if (isBlockedHost(target.hostname)) return json({ ok: false, error: 'That host is not allowed.' }, 400);

  const origin = normalizeOrigin(u.searchParams.get('origin'));
  if (!origin) return json({ ok: false, error: 'Enter the Origin that calls the API, e.g. https://app.example.com.' }, 400);

  const method = String(u.searchParams.get('method') || 'GET').trim().toUpperCase();
  if (!METHODS.includes(method)) return json({ ok: false, error: 'Method must be GET, HEAD, POST, PUT, PATCH or DELETE.' }, 400);

  const requested = String(u.searchParams.get('headers') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((h) => /^[a-z0-9-]+$/i.test(h))
    .slice(0, 12);
  const reqHeaders = requested.map((h) => h.toLowerCase());
  const preflightNeeded = !SIMPLE_METHODS.includes(method) || reqHeaders.length > 0;

  let preflight = null;
  if (preflightNeeded) {
    const preHeaders = {
      Origin: origin,
      'Access-Control-Request-Method': method,
      ...(reqHeaders.length ? { 'Access-Control-Request-Headers': reqHeaders.join(', ') } : {}),
      'user-agent': 'CodeTiny-CORSChecker/1.0',
    };
    const res = await probe(target.toString(), { method: 'OPTIONS', headers: preHeaders });
    if (!res.ok) {
      return json({ ok: false, error: 'Could not reach that URL: ' + res.error }, 502);
    }
    preflight = evaluatePreflight(res, origin, method, reqHeaders);
  }

  let actual = null;
  if (method === 'GET' || method === 'HEAD') {
    const res = await probe(target.toString(), { method, headers: { Origin: origin, 'user-agent': 'CodeTiny-CORSChecker/1.0', accept: '*/*' } });
    if (res.ok) actual = evaluateActual(res, origin);
    else if (!preflight) return json({ ok: false, error: 'Could not reach that URL: ' + res.error }, 502);
    else actual = { sent: true, ok: false, error: res.error, status: 0, headers: {}, pass: false };
  }

  const issues = [];
  const checks = [];
  if (preflight) {
    checks.push({
      id: 'preflight-status',
      label: 'Preflight OPTIONS status is 2xx',
      ok: Boolean(preflight.statusOk),
      detail: `Server answered OPTIONS ${target.toString()} with ${preflight.status}${preflight.statusText ? ' ' + preflight.statusText : ''}.`,
    });
    checks.push({
      id: 'preflight-origin',
      label: 'Access-Control-Allow-Origin allows your origin',
      ok: preflight.originAllowed,
      detail: preflight.acao
        ? `Access-Control-Allow-Origin: ${preflight.acao}`
        : 'No Access-Control-Allow-Origin header in the preflight response.',
    });
    checks.push({
      id: 'preflight-method',
      label: `Access-Control-Allow-Methods includes ${method}`,
      ok: preflight.methodAllowed,
      detail: preflight.acam
        ? `Access-Control-Allow-Methods: ${preflight.acam}`
        : 'No Access-Control-Allow-Methods header in the preflight response.',
    });
    if (reqHeaders.length) {
      checks.push({
        id: 'preflight-headers',
        label: 'Access-Control-Allow-Headers allows the requested headers',
        ok: preflight.headersAllowed,
        detail: preflight.missingHeaders.length
          ? `Missing from Access-Control-Allow-Headers: ${preflight.missingHeaders.join(', ')}.`
          : `Allowed headers: ${preflight.acah || '—'}.`,
      });
    }
    if (!preflight.statusOk) issues.push(`The preflight request returned HTTP ${preflight.status}. Browsers only accept a 2xx response (usually 204) to OPTIONS — make sure your server or proxy answers OPTIONS before routing.`);
    if (!preflight.originAllowed) {
      issues.push(preflight.acao
        ? `The preflight returns Access-Control-Allow-Origin: ${preflight.acao}, which does not match ${origin}.`
        : 'The preflight response has no Access-Control-Allow-Origin header, so the browser blocks the request before sending it.');
    }
    if (!preflight.methodAllowed) {
      issues.push(preflight.acam
        ? `Access-Control-Allow-Methods does not include ${method} (got: ${preflight.acam}).`
        : `The preflight does not allow ${method} — add Access-Control-Allow-Methods including ${method} and OPTIONS.`);
    }
    if (!preflight.headersAllowed) issues.push(`The preflight does not allow request header(s): ${preflight.missingHeaders.join(', ')}. Add them to Access-Control-Allow-Headers.`);
    if (preflight.credentialsConflict) issues.push('Access-Control-Allow-Origin is * together with Access-Control-Allow-Credentials: true. Browsers reject that combination — return the exact origin instead of *.');
  }
  if (actual) {
    if (!actual.ok) {
      checks.push({ id: 'actual', label: `Actual ${method} request`, ok: false, detail: `Request failed: ${actual.error}` });
      issues.push(`The actual ${method} request failed: ${actual.error}.`);
    } else {
      checks.push({
        id: 'actual-origin',
        label: 'Actual response allows your origin',
        ok: actual.originAllowed,
        detail: actual.acao ? `Access-Control-Allow-Origin: ${actual.acao}` : 'No Access-Control-Allow-Origin header in the actual response.',
      });
      if (!actual.originAllowed) {
        issues.push(actual.acao
          ? `The actual ${method} response returns Access-Control-Allow-Origin: ${actual.acao}, which does not match ${origin}.`
          : `The actual ${method} response has no Access-Control-Allow-Origin header — browsers block JavaScript from reading it.`);
      }
      if (actual.credentialsConflict) issues.push('Access-Control-Allow-Origin is * together with Access-Control-Allow-Credentials: true. Browsers reject that combination when credentials are included.');
    }
  }

  const pass = preflight
    ? preflight.pass && (!actual || actual.pass)
    : Boolean(actual && actual.pass);

  const notes = [];
  if (method !== 'GET' && method !== 'HEAD') {
    notes.push(`Only the preflight OPTIONS request was sent — the actual ${method} request was skipped so this check cannot change data on the target server.`);
  }
  if (!preflightNeeded) notes.push('Simple request: no preflight is required, so only the actual request headers were checked.');
  notes.push('This probe runs from a server, not your browser: it checks whether the server sends the right headers, but it does not reproduce browser cookie, auth or private-network rules.');

  return json({
    ok: true,
    url: target.toString(),
    origin,
    method,
    requestHeaders: reqHeaders,
    preflightNeeded,
    preflight,
    actual,
    checks,
    issues,
    pass,
    fixes: buildFixes(origin, method, reqHeaders),
    notes,
  });
}
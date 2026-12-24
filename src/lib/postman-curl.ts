// Postman collection / single request / raw HTTP → curl command generator.
// Supports collection v2.1 (and v2.0) JSON, {{variables}}, bearer/basic/apikey auth,
// raw / urlencoded / form-data / GraphQL bodies, and bash or Windows cmd quoting.

export type CurlShell = 'bash' | 'cmd';
export type CurlOptions = { shell?: CurlShell; multiline?: boolean; variables?: Record<string, string> };

export type CurlHeader = { key: string; value: string };

export type CurlBody =
  | { kind: 'none' }
  | { kind: 'raw'; text: string }
  | { kind: 'urlencoded'; pairs: Array<{ key: string; value: string }> }
  | { kind: 'formdata'; pairs: Array<{ key: string; value: string; file?: boolean }> };

export type CurlAuth =
  | { type: 'none' }
  | { type: 'bearer'; token: string }
  | { type: 'basic'; username: string; password: string }
  | { type: 'apikey'; key: string; value: string; in: 'header' | 'query' };

export type CurlRequest = {
  name?: string;
  method: string;
  url: string;
  headers: CurlHeader[];
  body: CurlBody;
  auth: CurlAuth;
};

export type CurlResult = {
  ok: boolean;
  error?: string;
  curl: string;
  commands: Array<{ name: string; curl: string }>;
  count: number;
  warnings: string[];
};

// ---------- quoting ----------

export function shellQuote(value: string, shell: CurlShell = 'bash'): string {
  const s = String(value ?? '');
  if (shell === 'cmd') {
    return `"${s.replace(/"/g, '\\"')}"`;
  }
  // eslint-disable-next-line no-control-regex
  if (/[\n\r\t\x00-\x1f\x7f]/.test(s)) {
    const esc = s
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/\t/g, '\\t')
      // eslint-disable-next-line no-control-regex
      .replace(/[\x00-\x1f\x7f]/g, (c) => `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`);
    return `$'${esc}'`;
  }
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

function hasHeader(headers: CurlHeader[], name: string): boolean {
  const n = name.toLowerCase();
  return headers.some((h) => h.key.toLowerCase() === n);
}

export function buildCurl(req: CurlRequest, options: CurlOptions = {}): string {
  const shell: CurlShell = options.shell === 'cmd' ? 'cmd' : 'bash';
  const multiline = options.multiline !== false;
  const q = (s: string) => shellQuote(s, shell);
  const parts: string[] = ['curl'];
  const method = (req.method || 'GET').toUpperCase();
  const headers: CurlHeader[] = [...req.headers];
  const warnings: string[] = [];
  let url = req.url;

  // Auth
  let basicUser = '';
  if (req.auth.type === 'bearer' && !hasHeader(headers, 'Authorization')) {
    headers.unshift({ key: 'Authorization', value: `Bearer ${req.auth.token}` });
  } else if (req.auth.type === 'basic') {
    basicUser = `${req.auth.username}:${req.auth.password}`;
    if (hasHeader(headers, 'Authorization')) headers.splice(headers.findIndex((h) => h.key.toLowerCase() === 'authorization'), 1);
  } else if (req.auth.type === 'apikey') {
    if (req.auth.in === 'header') {
      if (!hasHeader(headers, req.auth.key)) headers.push({ key: req.auth.key, value: req.auth.value });
    } else if (url) {
      url += `${url.includes('?') ? '&' : '?'}${encodeURIComponent(req.auth.key)}=${encodeURIComponent(req.auth.value)}`;
    }
  }

  // Body
  const body = req.body || { kind: 'none' };
  if (body.kind === 'raw') {
    if (body.text && !hasHeader(headers, 'Content-Type')) {
      const t = body.text.trim();
      if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) headers.push({ key: 'Content-Type', value: 'application/json' });
    }
  } else if (body.kind === 'urlencoded' && body.pairs.length && !hasHeader(headers, 'Content-Type') && shell === 'bash') {
    headers.push({ key: 'Content-Type', value: 'application/x-www-form-urlencoded' });
  }

  if (method !== 'GET' && method !== 'HEAD') parts.push('-X', method);
  if (method === 'HEAD') parts.push('-I');
  for (const h of headers) parts.push('-H', q(`${h.key}: ${h.value}`));
  if (basicUser) parts.push('-u', q(basicUser));

  if (body.kind === 'raw' && body.text) {
    parts.push('--data-raw', q(body.text));
  } else if (body.kind === 'urlencoded') {
    for (const p of body.pairs) {
      if (!p.key && !p.value) continue;
      if (shell === 'cmd') parts.push('--data-urlencode', q(`${p.key}=${p.value}`));
      else parts.push('--data-urlencode', q(`${p.key}=${p.value}`));
    }
  } else if (body.kind === 'formdata') {
    for (const p of body.pairs) {
      if (!p.key) continue;
      parts.push('-F', q(p.file ? `${p.key}=@${p.value}` : `${p.key}=${p.value}`));
    }
  }

  parts.push(q(url));
  // group flags so each `-X POST` / `-H …` stays readable on its own line
  const grouped: string[] = [parts[0]];
  for (let i = 1; i < parts.length; i++) {
    const p = parts[i];
    if (p === '-X' || p === '-H' || p === '-F' || p === '-u' || p === '--data-raw' || p === '--data-urlencode') {
      grouped.push(`${p} ${parts[i + 1]}`);
      i++;
    } else {
      grouped.push(p);
    }
  }
  if (!multiline) return grouped.join(' ');
  const cont = shell === 'cmd' ? ' ^\n  ' : ' \\\n  ';
  return grouped.join(cont) + ';';
}

// ---------- variable substitution ----------

function substituteVars(text: string, vars: Record<string, string>, unresolved: Set<string>): string {
  return text.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, name: string) => {
    if (Object.prototype.hasOwnProperty.call(vars, name)) return vars[name];
    unresolved.add(name);
    return m;
  });
}

// ---------- Postman parsing ----------

type PmPair = { key?: string; value?: string; disabled?: boolean; type?: string; src?: string };
type PmRequest = any;

function collectVariables(node: any, into: Record<string, string>): void {
  if (Array.isArray(node?.variable)) {
    for (const v of node.variable) {
      if (v && typeof v.key === 'string' && v.value !== undefined && v.value !== null) into[v.key] = String(v.value);
    }
  }
  if (Array.isArray(node?.item)) for (const it of node.item) collectVariables(it, into);
}

function normalizeAuth(auth: any, inherited: CurlAuth): CurlAuth {
  if (!auth || typeof auth !== 'object') return inherited;
  const t = String(auth.type || '').toLowerCase();
  if (t === 'noauth') return { type: 'none' };
  if (t === 'bearer') {
    const arr: PmPair[] = Array.isArray(auth.bearer) ? auth.bearer : [];
    return { type: 'bearer', token: String(arr.find((x) => x.key === 'token')?.value ?? '') };
  }
  if (t === 'basic') {
    const arr: PmPair[] = Array.isArray(auth.basic) ? auth.basic : [];
    return { type: 'basic', username: String(arr.find((x) => x.key === 'username')?.value ?? ''), password: String(arr.find((x) => x.key === 'password')?.value ?? '') };
  }
  if (t === 'apikey') {
    const arr: PmPair[] = Array.isArray(auth.apikey) ? auth.apikey : [];
    const get = (k: string) => String(arr.find((x) => x.key === k)?.value ?? '');
    return { type: 'apikey', key: get('key'), value: get('value'), in: get('in') === 'query' ? 'query' : 'header' };
  }
  return inherited;
}

function urlToString(url: any, unresolved: Set<string>, vars: Record<string, string>): string {
  if (typeof url === 'string') return url.trim();
  if (!url || typeof url !== 'object') return '';
  if (url.raw) return String(url.raw).trim();
  const proto = String(url.protocol || '').replace(/:\/\/$/, '');
  const host = Array.isArray(url.host) ? url.host.join('.') : String(url.host || '');
  const path = Array.isArray(url.path) ? url.path.join('/') : String(url.path || '').replace(/^\/+/, '');
  const port = url.port ? `:${url.port}` : '';
  let out = `${proto ? proto + '://' : ''}${host}${port}${path ? '/' + path.replace(/^\/+/, '') : ''}`;
  const query: PmPair[] = Array.isArray(url.query) ? url.query : [];
  const pairs = query.filter((q) => q && !q.disabled && q.key !== undefined).map((q) => `${q.key}=${q.value ?? ''}`);
  if (pairs.length) out += `?${pairs.join('&')}`;
  if (out && !/^[a-z][a-z0-9+.-]*:\/\//i.test(out) && !/^\{\{/.test(out)) out = `http://${out}`;
  void unresolved; void vars;
  return out;
}

function normalizeRequest(raw: PmRequest, inheritedAuth: CurlAuth, vars: Record<string, string>, unresolved: Set<string>, warnings: string[]): CurlRequest {
  const req = raw && raw.request ? raw.request : raw;
  const name = raw && raw.name ? String(raw.name) : undefined;
  const method = String(req?.method || 'GET').toUpperCase();
  let url = urlToString(req?.url, unresolved, vars);

  const headers: CurlHeader[] = [];
  const rawHeaders = Array.isArray(req?.header) ? req.header : [];
  for (const h of rawHeaders) {
    if (!h || h.disabled) continue;
    const key = String(h.key ?? '').trim();
    if (!key) continue;
    headers.push({ key, value: String(h.value ?? '') });
  }

  const auth = normalizeAuth(req?.auth, inheritedAuth);

  let body: CurlBody = { kind: 'none' };
  const b = req?.body;
  if (b && typeof b === 'object') {
    const mode = String(b.mode || '');
    if (mode === 'raw') {
      let text = String(b.raw ?? '');
      const lang = b.options?.raw?.language;
      if ((lang === 'json' || lang === 'graphql') && text && !hasHeader(headers, 'Content-Type')) headers.push({ key: 'Content-Type', value: 'application/json' });
      body = text ? { kind: 'raw', text } : { kind: 'none' };
    } else if (mode === 'urlencoded') {
      const pairs = (Array.isArray(b.urlencoded) ? b.urlencoded : []).filter((p: PmPair) => p && !p.disabled && p.key).map((p: PmPair) => ({ key: String(p.key), value: String(p.value ?? '') }));
      body = pairs.length ? { kind: 'urlencoded', pairs } : { kind: 'none' };
    } else if (mode === 'formdata') {
      const pairs = (Array.isArray(b.formdata) ? b.formdata : []).filter((p: PmPair) => p && !p.disabled && p.key).map((p: PmPair) => ({
        key: String(p.key),
        value: p.type === 'file' ? String(Array.isArray(p.src) ? p.src[0] : p.src ?? 'file') : String(p.value ?? ''),
        file: p.type === 'file',
      }));
      body = pairs.length ? { kind: 'formdata', pairs } : { kind: 'none' };
    } else if (mode === 'graphql') {
      const g = b.graphql || {};
      let variables: unknown = {};
      try { variables = g.variables ? JSON.parse(String(g.variables)) : {}; } catch { warnings.push(`${name || 'Request'}: GraphQL variables are not valid JSON — sent as an empty object.`); variables = {}; }
      const payload = JSON.stringify({ query: String(g.query ?? ''), variables });
      if (!hasHeader(headers, 'Content-Type')) headers.push({ key: 'Content-Type', value: 'application/json' });
      body = { kind: 'raw', text: payload };
    } else if (mode === 'file') {
      warnings.push(`${name || 'Request'}: binary file bodies are not exported — add the file with --data-binary @file yourself.`);
    }
  }

  url = substituteVars(url, vars, unresolved);
  for (const h of headers) { h.key = substituteVars(h.key, vars, unresolved); h.value = substituteVars(h.value, vars, unresolved); }
  if (body.kind === 'raw') body = { kind: 'raw', text: substituteVars(body.text, vars, unresolved) };
  else if (body.kind === 'urlencoded') body = { kind: 'urlencoded', pairs: body.pairs.map((p) => ({ key: substituteVars(p.key, vars, unresolved), value: substituteVars(p.value, vars, unresolved) })) };
  else if (body.kind === 'formdata') body = { kind: 'formdata', pairs: body.pairs.map((p) => ({ ...p, key: substituteVars(p.key, vars, unresolved), value: substituteVars(p.value, vars, unresolved) })) };
  if (auth.type === 'bearer') auth.token = substituteVars(auth.token, vars, unresolved);
  else if (auth.type === 'basic') { auth.username = substituteVars(auth.username, vars, unresolved); auth.password = substituteVars(auth.password, vars, unresolved); }
  else if (auth.type === 'apikey') { auth.key = substituteVars(auth.key, vars, unresolved); auth.value = substituteVars(auth.value, vars, unresolved); }

  return { name, method, url, headers, body, auth };
}

export function postmanToCurl(input: string, options: CurlOptions = {}): CurlResult {
  const warnings: string[] = [];
  const text = String(input ?? '').trim();
  const fail = (error: string): CurlResult => ({ ok: false, error, curl: '', commands: [], count: 0, warnings });
  if (!text) return fail('Paste a Postman collection or a single Postman request as JSON.');
  let data: any;
  try { data = JSON.parse(text); } catch (e) {
    return fail(`Not valid JSON — paste the collection JSON exported from Postman (Collection → … → Export). (${(e as Error).message})`);
  }
  if (!data || typeof data !== 'object') return fail('Expected a JSON object — paste a Postman collection or request.');

  const vars: Record<string, string> = { ...(options.variables || {}) };
  collectVariables(data, vars);
  const unresolved = new Set<string>();
  const commands: Array<{ name: string; curl: string }> = [];

  const rootAuth = normalizeAuth(data.auth, { type: 'none' });

  if (Array.isArray(data.item)) {
    if (!data.item.length) return fail('This collection has no requests.');
    const walk = (items: any[], inherited: CurlAuth, prefix: string) => {
      for (const it of items) {
        if (!it || typeof it !== 'object') continue;
        const folderAuth = normalizeAuth(it.auth, inherited);
        if (Array.isArray(it.item)) {
          walk(it.item, folderAuth, it.name ? `${prefix}${it.name} / ` : prefix);
        } else if (it.request) {
          const req = normalizeRequest(it, folderAuth, vars, unresolved, warnings);
          commands.push({ name: `${prefix}${it.name || req.method + ' ' + req.url}`, curl: buildCurl(req, options) });
        }
      }
    };
    walk(data.item, rootAuth, '');
    if (!commands.length) return fail('No requests found inside the collection items.');
  } else if (data.request || data.url || data.method) {
    const req = normalizeRequest(data, rootAuth, vars, unresolved, warnings);
    commands.push({ name: data.name || `${req.method} ${req.url}`, curl: buildCurl(req, options) });
  } else {
    return fail('This JSON is neither a Postman collection (with an “item” array) nor a Postman request (with “method”/“url”).');
  }

  if (unresolved.size) warnings.push(`Unresolved variables: ${[...unresolved].map((v) => `{{${v}}}`).join(', ')}. Replace them or define them in the collection variables before running.`);
  const body = commands.map((c) => c.curl).join(options.multiline === false ? '\n' : '\n\n');
  return { ok: true, curl: commands.length === 1 ? commands[0].curl : body, commands, count: commands.length, warnings: [...new Set(warnings)] };
}

// ---------- Raw HTTP → curl ----------

export function rawHttpToCurl(input: string, options: CurlOptions = {}): CurlResult {
  const warnings: string[] = [];
  const fail = (error: string): CurlResult => ({ ok: false, error, curl: '', commands: [], count: 0, warnings });
  const text = String(input ?? '').replace(/\r\n/g, '\n').trim();
  if (!text) return fail('Paste a raw HTTP request, starting with a line like “POST /api/users HTTP/1.1”.');
  const sep = text.indexOf('\n\n');
  const head = sep >= 0 ? text.slice(0, sep) : text;
  const bodyText = sep >= 0 ? text.slice(sep + 2) : '';
  const lines = head.split('\n');
  const first = lines.shift() || '';
  const m = /^([A-Za-z]+)\s+(\S+)(?:\s+HTTP\/[\d.]+)?$/.exec(first.trim());
  if (!m) return fail('The first line must look like “GET /path HTTP/1.1” (method, path or full URL, HTTP version).');
  const method = m[1].toUpperCase();
  const target = m[2];
  const headers: CurlHeader[] = [];
  let host = '';
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (key.toLowerCase() === 'host') host = value;
    else headers.push({ key, value });
  }
  let url: string;
  if (/^https?:\/\//i.test(target)) url = target;
  else {
    if (!host) return fail('No Host header found — add “Host: example.com” or use a full URL in the request line.');
    const portMatch = /:(\d+)$/.exec(host);
    const port = portMatch ? portMatch[1] : '';
    const scheme = port === '80' || port === '8080' ? 'http' : 'https';
    if (scheme === 'https' && !port) warnings.push('Assumed https:// — add a full https:// URL in the request line if the server is http only.');
    const cleanHost = port === '443' || port === '80' ? host.slice(0, -(port.length + 1)) : host;
    url = `${scheme}://${cleanHost}${target.startsWith('/') ? target : '/' + target}`;
  }
  const ct = headers.find((h) => h.key.toLowerCase() === 'content-type')?.value || '';
  let body: CurlBody = { kind: 'none' };
  if (bodyText) {
    if (/application\/x-www-form-urlencoded/i.test(ct)) {
      const pairs = bodyText.split('&').filter(Boolean).map((kv) => {
        const i = kv.indexOf('=');
        const dec = (s: string) => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; } };
        return i >= 0 ? { key: dec(kv.slice(0, i)), value: dec(kv.slice(i + 1)) } : { key: dec(kv), value: '' };
      });
      body = { kind: 'urlencoded', pairs };
    } else {
      body = { kind: 'raw', text: bodyText };
    }
  }
  const req: CurlRequest = { name: `${method} ${url}`, method, url, headers, body, auth: { type: 'none' } };
  const curl = buildCurl(req, options);
  return { ok: true, curl, commands: [{ name: req.name!, curl }], count: 1, warnings: [...new Set(warnings)] };
}
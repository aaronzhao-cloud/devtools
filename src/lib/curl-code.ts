// cURL → code (JavaScript fetch, Axios, Python requests, Go net/http)
// Pure functions, no DOM: the Astro component and unit tests share this module.

export type CurlHeader = { name: string; value: string };
export type CurlFormPart = { name: string; value: string; file: boolean };

export type CurlBody =
  | { kind: 'json'; value: unknown; raw: string }
  | { kind: 'text'; raw: string }
  | { kind: 'form'; parts: CurlFormPart[] };

export type CurlRequest = {
  method: string;
  url: string;
  headers: CurlHeader[];
  body?: CurlBody;
  insecure: boolean;
  followRedirects: boolean;
  compressed: boolean;
  warnings: string[];
};

export type CurlTarget = 'fetch' | 'axios' | 'python' | 'go';

/* ---------------- shell tokenizer ---------------- */

export function tokenizeCurl(input: string): string[] {
  const out: string[] = [];
  let cur = '';
  let started = false;
  let i = 0;
  const n = input.length;
  const push = () => {
    if (started) {
      out.push(cur);
      cur = '';
      started = false;
    }
  };
  while (i < n) {
    const c = input[i];
    if (/\s/.test(c)) {
      push();
      i++;
      continue;
    }
    if (c === '\\') {
      if (input[i + 1] === '\n') {
        i += 2;
        continue;
      }
      if (input[i + 1] === '\r' && input[i + 2] === '\n') {
        i += 3;
        continue;
      }
      if (i + 1 < n) {
        cur += input[i + 1];
        started = true;
        i += 2;
        continue;
      }
      i++;
      continue;
    }
    if (c === '$' && input[i + 1] === "'") {
      // ANSI-C quoting used by Chrome's "Copy as cURL"
      started = true;
      i += 2;
      while (i < n && input[i] !== "'") {
        if (input[i] === '\\' && i + 1 < n) {
          const e = input[i + 1];
          if (e === 'n') cur += '\n';
          else if (e === 't') cur += '\t';
          else if (e === 'r') cur += '\r';
          else if (e === '\\' || e === "'" || e === '"') cur += e;
          else if (e === 'x' && /^[0-9a-fA-F]{2}$/.test(input.slice(i + 2, i + 4))) {
            cur += String.fromCharCode(parseInt(input.slice(i + 2, i + 4), 16));
            i += 4;
            continue;
          } else if (e === 'u' && /^[0-9a-fA-F]{4}$/.test(input.slice(i + 2, i + 6))) {
            cur += String.fromCharCode(parseInt(input.slice(i + 2, i + 6), 16));
            i += 6;
            continue;
          } else cur += '\\' + e;
          i += 2;
          continue;
        }
        cur += input[i++];
      }
      if (i >= n) throw new Error('Unterminated single quote in the curl command.');
      i++;
      continue;
    }
    if (c === "'") {
      started = true;
      i++;
      const end = input.indexOf("'", i);
      if (end === -1) throw new Error('Unterminated single quote in the curl command.');
      cur += input.slice(i, end);
      i = end + 1;
      continue;
    }
    if (c === '"') {
      started = true;
      i++;
      while (i < n && input[i] !== '"') {
        if (input[i] === '\\' && i + 1 < n) {
          const e = input[i + 1];
          if (e === '\n') {
            i += 2;
            continue;
          }
          if (e === '"' || e === '\\' || e === '$' || e === '`') {
            cur += e;
            i += 2;
            continue;
          }
          cur += '\\' + e;
          i += 2;
          continue;
        }
        cur += input[i++];
      }
      if (i >= n) throw new Error('Unterminated double quote in the curl command.');
      i++;
      continue;
    }
    cur += c;
    started = true;
    i++;
  }
  push();
  return out;
}

/* ---------------- parser ---------------- */

const SHORT_WITH_VALUE = new Set(['X', 'H', 'd', 'u', 'A', 'b', 'e', 'F', 'o', 'w', 'm', 'x', 'c', 'T', 'E']);

function parseFormPart(raw: string): CurlFormPart {
  const eq = raw.indexOf('=');
  if (eq <= 0) return { name: raw.trim(), value: '', file: false };
  const name = raw.slice(0, eq).trim();
  let value = raw.slice(eq + 1);
  if (value.startsWith('@') || value.startsWith('<')) {
    const [path, ...mods] = value.slice(1).split(';');
    const fn = mods.find((m) => m.startsWith('filename='));
    const file = fn ? fn.slice(9) : path.split(/[\\/]/).pop() || 'file';
    return { name, value: path, file: true, ...(file ? { filename: file } : {}) as any };
  }
  // "name=<value" reads the value from a file; treat it as literal text here
  value = value.replace(/^=/, '=');
  return { name, value, file: false };
}

export function parseCurl(input: string): CurlRequest {
  const tokens = tokenizeCurl(input.trim());
  if (tokens.length === 0) throw new Error('Paste a curl command first.');
  const bin = tokens[0].toLowerCase().split(/[\\/]/).pop() || '';
  if (bin !== 'curl' && bin !== 'curl.exe') throw new Error('The command must start with curl.');
  let idx = 1;

  let url = '';
  let method = '';
  const headers: CurlHeader[] = [];
  const dataParts: string[] = [];
  const formParts: CurlFormPart[] = [];
  let jsonFlag = false;
  let headFlag = false;
  let getFlag = false;
  let insecure = false;
  let followRedirects = false;
  let compressed = false;
  const warnings: string[] = [];

  const nextValue = (flag: string) => {
    if (idx + 1 >= tokens.length) throw new Error(`Missing value after ${flag}.`);
    return tokens[++idx];
  };
  const setHeader = (name: string, value: string) => {
    const at = headers.findIndex((h) => h.name.toLowerCase() === name.toLowerCase());
    if (at >= 0) headers[at].value = value;
    else headers.push({ name, value });
  };
  const addHeaderRaw = (raw: string) => {
    const colon = raw.indexOf(':');
    if (colon <= 0) {
      warnings.push(`Ignored header without a colon: ${raw}`);
      return;
    }
    setHeader(raw.slice(0, colon).trim(), raw.slice(colon + 1).trim());
  };

  const handleLong = (flag: string, takeValue: () => string) => {
    switch (flag) {
      case '--request':
        method = takeValue().toUpperCase();
        break;
      case '--header':
        addHeaderRaw(takeValue());
        break;
      case '--json':
        jsonFlag = true;
        dataParts.push(takeValue());
        break;
      case '--data':
      case '--data-raw':
      case '--data-binary':
      case '--data-ascii':
      case '--data-urlencode':
        dataParts.push(takeValue());
        break;
      case '--form':
        formParts.push(parseFormPart(takeValue()));
        break;
      case '--url':
        url = takeValue();
        break;
      case '--user': {
        const v = takeValue();
        const [user, pass = ''] = v.split(/:(.*)/s);
        setHeader('Authorization', 'Basic ' + base64(`${user}:${pass}`));
        break;
      }
      case '--user-agent':
        setHeader('User-Agent', takeValue());
        break;
      case '--cookie': {
        const v = takeValue();
        if (v.includes('=')) {
          const prev = headers.find((h) => h.name.toLowerCase() === 'cookie');
          setHeader('Cookie', prev ? `${prev.value}; ${v}` : v);
        } else warnings.push(`Cookie file "${v}" is ignored — only inline cookies (-b "a=b") are converted.`);
        break;
      }
      case '--referer':
        setHeader('Referer', takeValue());
        break;
      case '--head':
        headFlag = true;
        break;
      case '--get':
        getFlag = true;
        break;
      case '--location':
        followRedirects = true;
        break;
      case '--insecure':
        insecure = true;
        break;
      case '--compressed':
        compressed = true;
        break;
      case '--connect-timeout':
      case '--max-time':
      case '--retry':
      case '--proxy':
      case '--resolve':
      case '--output':
      case '--write-out':
      case '--cookie-jar':
      case '--cert':
      case '--key':
      case '--cacert':
        takeValue();
        warnings.push(`Option ${flag} was ignored — set it in your HTTP client if you need it.`);
        break;
      case '--upload-file':
        takeValue();
        warnings.push('File uploads with -T/--upload-file are not converted.');
        break;
      default:
        // boolean long flags we do not need (--silent, --show-error, --http1.1, --fail, …)
        break;
    }
  };

  for (; idx < tokens.length; idx++) {
    const tok = tokens[idx];
    if (tok === '--') continue;
    if (tok.startsWith('--')) {
      let name = tok;
      let inline: string | undefined;
      const eq = tok.indexOf('=');
      if (eq > 0) {
        name = tok.slice(0, eq);
        inline = tok.slice(eq + 1);
      }
      const valueFlag = [
        '--request', '--header', '--json', '--data', '--data-raw', '--data-binary', '--data-ascii', '--data-urlencode',
        '--form', '--url', '--user', '--user-agent', '--cookie', '--referer', '--connect-timeout', '--max-time',
        '--retry', '--proxy', '--resolve', '--output', '--write-out', '--cookie-jar', '--cert', '--key', '--cacert',
        '--upload-file',
      ].includes(name);
      if (valueFlag) {
        let used = false;
        handleLong(name, () => {
          if (inline !== undefined && !used) {
            used = true;
            return inline;
          }
          return nextValue(name);
        });
      } else {
        handleLong(name, () => '');
      }
      continue;
    }
    if (tok.startsWith('-') && tok.length > 1) {
      let consumedValue = false;
      for (let j = 1; j < tok.length; j++) {
        const ch = tok[j];
        if (SHORT_WITH_VALUE.has(ch)) {
          const rest = tok.slice(j + 1);
          const val = rest !== '' ? rest : nextValue('-' + ch);
          consumedValue = true;
          if (ch === 'X') method = val.toUpperCase();
          else if (ch === 'H') addHeaderRaw(val);
          else if (ch === 'd') dataParts.push(val);
          else if (ch === 'F') formParts.push(parseFormPart(val));
          else if (ch === 'u') {
            const [user, pass = ''] = val.split(/:(.*)/s);
            setHeader('Authorization', 'Basic ' + base64(`${user}:${pass}`));
          } else if (ch === 'A') setHeader('User-Agent', val);
          else if (ch === 'e') setHeader('Referer', val);
          else if (ch === 'b') {
            if (val.includes('=')) {
              const prev = headers.find((h) => h.name.toLowerCase() === 'cookie');
              setHeader('Cookie', prev ? `${prev.value}; ${val}` : val);
            } else warnings.push(`Cookie file "${val}" is ignored — only inline cookies (-b "a=b") are converted.`);
          } else if (ch === 'T') warnings.push('File uploads with -T/--upload-file are not converted.');
          else if (ch === 'o' || ch === 'w' || ch === 'm' || ch === 'x' || ch === 'c') {
            warnings.push(`Option -${ch} was ignored — set it in your HTTP client if you need it.`);
          }
          // -E: value swallowed on purpose
          break;
        }
        if (ch === 'I') headFlag = true;
        else if (ch === 'G') getFlag = true;
        else if (ch === 'L') followRedirects = true;
        else if (ch === 'k') insecure = true;
        else if (ch === 's' || ch === 'S' || ch === 'i' || ch === 'v' || ch === 'f' || ch === '#' || ch === '0') {
          // silent / show-error / include / verbose / fail: no effect on generated code
        }
      }
      if (consumedValue) continue;
      continue;
    }
    if (!url) url = tok;
    else warnings.push(`Ignored extra URL argument: ${tok}`);
  }

  if (!url) throw new Error('No URL found in the curl command.');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = 'https://' + url;
  url = url.replace(/^http:\/\//i, 'http://');

  if (getFlag && dataParts.length) {
    url += (url.includes('?') ? '&' : '?') + dataParts.join('&');
    dataParts.length = 0;
  }
  if (jsonFlag) {
    if (!headers.some((h) => h.name.toLowerCase() === 'content-type')) setHeader('Content-Type', 'application/json');
    if (!headers.some((h) => h.name.toLowerCase() === 'accept')) setHeader('Accept', 'application/json');
  }
  if (compressed && !headers.some((h) => h.name.toLowerCase() === 'accept-encoding')) {
    setHeader('Accept-Encoding', 'gzip, deflate, br');
  }

  let body: CurlBody | undefined;
  const ct = headers.find((h) => h.name.toLowerCase() === 'content-type')?.value.toLowerCase() || '';
  if (formParts.length) {
    body = { kind: 'form', parts: formParts };
  } else if (dataParts.length) {
    const raw = dataParts.join('&');
    const looksJson = raw.trim().startsWith('{') || raw.trim().startsWith('[') || raw.trim().startsWith('"');
    let parsed: unknown;
    let parsedOk = false;
    if (looksJson) {
      try {
        parsed = JSON.parse(raw);
        parsedOk = true;
      } catch {
        parsedOk = false;
      }
    }
    const explicitlyJson = ct.includes('json');
    if (parsedOk && (explicitlyJson || !ct || jsonFlag)) {
      body = { kind: 'json', value: parsed, raw };
      if (!ct) setHeader('Content-Type', 'application/json');
    } else {
      if (explicitlyJson) warnings.push('The body has a JSON Content-Type but is not valid JSON — emitted as a plain string.');
      body = { kind: 'text', raw };
    }
  }

  if (!method) {
    if (headFlag) method = 'HEAD';
    else if (body) method = 'POST';
    else method = 'GET';
  }
  if (body && (method === 'GET' || method === 'HEAD')) {
    warnings.push(`A ${method} request cannot carry a body — the body was dropped.`);
    body = undefined;
  }

  return { method, url, headers, body, insecure, followRedirects, compressed, warnings };
}

/* ---------------- helpers ---------------- */

const jsStr = (s: string) => JSON.stringify(s);

function base64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : NaN;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : NaN;
    out += chars[b0 >> 2];
    out += chars[((b0 & 3) << 4) | (Number.isNaN(b1) ? 0 : b1 >> 4)];
    out += Number.isNaN(b1) ? '=' : chars[((b1 & 15) << 2) | (Number.isNaN(b2) ? 0 : b2 >> 6)];
    out += Number.isNaN(b2) ? '=' : chars[b2 & 63];
  }
  return out;
}

function indentLines(text: string, pad: string): string {
  return text
    .split('\n')
    .map((l) => (l ? pad + l : l))
    .join('\n');
}

const hasCookieHeader = (req: CurlRequest) => req.headers.some((h) => h.name.toLowerCase() === 'cookie');

const expectsJson = (req: CurlRequest): boolean => {
  if (req.body?.kind === 'json') return true;
  const accept = req.headers.find((h) => h.name.toLowerCase() === 'accept')?.value || '';
  const ct = req.headers.find((h) => h.name.toLowerCase() === 'content-type')?.value || '';
  return /json/i.test(accept) || /json/i.test(ct);
};

/* ---------------- JavaScript fetch ---------------- */

export function toFetch(req: CurlRequest): string {
  const lines: string[] = [];
  if (hasCookieHeader(req)) {
    lines.push('// Browsers cannot set the Cookie header — run this in Node.js 18+, or use credentials: "include" for same-site cookies.');
  }
  if (req.body?.kind === 'form') {
    lines.push('const form = new FormData();');
    for (const p of req.body.parts) {
      if (p.file) {
        lines.push(`// Pick the file with an <input type="file"> and pass fileInput.files[0]`);
        lines.push(`form.append(${jsStr(p.name)}, fileInput.files[0], ${jsStr((p as any).filename || p.value.split(/[\\/]/).pop() || 'file')});`);
      } else {
        lines.push(`form.append(${jsStr(p.name)}, ${jsStr(p.value)});`);
      }
    }
    lines.push('');
  }
  lines.push(`const response = await fetch(${jsStr(req.url)}, {`);
  if (req.method !== 'GET') lines.push(`  method: ${jsStr(req.method)},`);
  const forbidden = new Set(['accept-encoding', 'content-length', 'connection', 'host', 'transfer-encoding']);
  let headers = req.headers.filter((h) => !forbidden.has(h.name.toLowerCase()));
  if (req.body?.kind === 'form') headers = headers.filter((h) => h.name.toLowerCase() !== 'content-type');
  if (headers.length) {
    lines.push('  headers: {');
    for (const h of headers) lines.push(`    ${jsStr(h.name)}: ${jsStr(h.value)},`);
    lines.push('  },');
  }
  if (req.followRedirects) lines.push('  redirect: "follow",');
  if (req.body?.kind === 'json') {
    const pretty = JSON.stringify(req.body.value, null, 2);
    lines.push(`  body: JSON.stringify(${indentLines(pretty, '  ').trimStart()}),`);
  } else if (req.body?.kind === 'text') {
    lines.push(`  body: ${jsStr(req.body.raw)},`);
  } else if (req.body?.kind === 'form') {
    lines.push('  body: form,');
  }
  lines.push('});');
  lines.push('');
  lines.push('if (!response.ok) {');
  lines.push('  throw new Error(`Request failed with status ${response.status}`);');
  lines.push('}');
  lines.push('');
  if (expectsJson(req) && req.method !== 'HEAD') {
    lines.push('const data = await response.json();');
  } else {
    lines.push('const data = await response.text();');
  }
  lines.push('console.log(data);');
  return lines.join('\n') + '\n';
}

/* ---------------- Axios ---------------- */

export function toAxios(req: CurlRequest): string {
  const lines: string[] = [];
  if (hasCookieHeader(req)) {
    lines.push('// Axios in Node.js sends the Cookie header; in browsers use withCredentials: true on the same site.');
  }
  lines.push('import axios from "axios";');
  lines.push('');
  if (req.body?.kind === 'form') {
    lines.push('const form = new FormData();');
    for (const p of req.body.parts) {
      if (p.file) {
        lines.push('// Pick the file with an <input type="file"> and pass fileInput.files[0]');
        lines.push(`form.append(${jsStr(p.name)}, fileInput.files[0], ${jsStr((p as any).filename || p.value.split(/[\\/]/).pop() || 'file')});`);
      } else {
        lines.push(`form.append(${jsStr(p.name)}, ${jsStr(p.value)});`);
      }
    }
    lines.push('');
  }
  const hasOpts =
    req.method !== 'GET' || req.headers.length > 0 || req.body || req.followRedirects || req.insecure;
  lines.push('const { data } = await axios(');
  if (!hasOpts) {
    lines.push(`  ${jsStr(req.url)},`);
  } else {
    lines.push('  {');
    lines.push(`    method: ${jsStr(req.method.toLowerCase())},`);
    lines.push(`    url: ${jsStr(req.url)},`);
    if (req.body?.kind !== 'form' && req.headers.length) {
      lines.push('    headers: {');
      for (const h of req.headers) lines.push(`      ${jsStr(h.name)}: ${jsStr(h.value)},`);
      lines.push('    },');
    }
    if (req.followRedirects) lines.push('    maxRedirects: 5,');
    if (req.body?.kind === 'json') {
      const pretty = JSON.stringify(req.body.value, null, 2);
      lines.push(`    data: ${indentLines(pretty, '    ').trimStart()},`);
    } else if (req.body?.kind === 'text') {
      lines.push(`    data: ${jsStr(req.body.raw)},`);
    } else if (req.body?.kind === 'form') {
      lines.push('    data: form,');
    }
    lines.push('  },');
  }
  lines.push(');');
  lines.push('');
  lines.push('console.log(data);');
  return lines.join('\n') + '\n';
}

/* ---------------- Python requests ---------------- */

function pyStr(s: string): string {
  return JSON.stringify(s);
}

function pyLit(v: unknown, indent: string): string {
  if (v === null || v === undefined) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') return pyStr(v);
  const inner = indent + '    ';
  if (Array.isArray(v)) {
    if (v.length === 0) return '[]';
    return '[\n' + v.map((x) => `${inner}${pyLit(x, inner)},`).join('\n') + `\n${indent}]`;
  }
  if (typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>);
    if (entries.length === 0) return '{}';
    return '{\n' + entries.map(([k, x]) => `${inner}${pyStr(k)}: ${pyLit(x, inner)},`).join('\n') + `\n${indent}}`;
  }
  return pyStr(String(v));
}

export function toPython(req: CurlRequest): string {
  const lines: string[] = [];
  lines.push('import requests');
  lines.push('');
  lines.push(`url = ${pyStr(req.url)}`);
  if (req.headers.length && req.body?.kind !== 'form') {
    lines.push('headers = {');
    for (const h of req.headers) lines.push(`    ${pyStr(h.name)}: ${pyStr(h.value)},`);
    lines.push('}');
  } else if (req.headers.length && req.body?.kind === 'form') {
    const headers = req.headers.filter((h) => h.name.toLowerCase() !== 'content-type');
    if (headers.length) {
      lines.push('headers = {');
      for (const h of headers) lines.push(`    ${pyStr(h.name)}: ${pyStr(h.value)},`);
      lines.push('}');
    }
  }
  const kwargs: string[] = ['url'];
  if (req.headers.length && (req.body?.kind !== 'form' || req.headers.some((h) => h.name.toLowerCase() !== 'content-type'))) {
    kwargs.push('headers=headers');
  }
  if (req.body?.kind === 'json') {
    lines.push(`payload = ${pyLit(req.body.value, '')}`);
    kwargs.push('json=payload');
  } else if (req.body?.kind === 'text') {
    lines.push(`data = ${pyStr(req.body.raw)}`);
    kwargs.push('data=data');
  } else if (req.body?.kind === 'form') {
    const text = req.body.parts.filter((p) => !p.file);
    const files = req.body.parts.filter((p) => p.file);
    if (text.length) {
      lines.push('data = {');
      for (const p of text) lines.push(`    ${pyStr(p.name)}: ${pyStr(p.value)},`);
      lines.push('}');
      kwargs.push('data=data');
    }
    if (files.length) {
      lines.push('files = {');
      for (const p of files) lines.push(`    ${pyStr(p.name)}: open(${pyStr(p.value)}, "rb"),`);
      lines.push('}');
      kwargs.push('files=files');
    }
  }
  if (req.followRedirects && req.method !== 'GET') kwargs.push('allow_redirects=True');
  if (req.insecure) kwargs.push('verify=False');

  const verb = req.method.toLowerCase();
  const call = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'].includes(verb)
    ? `requests.${verb}(${kwargs.join(', ')})`
    : `requests.request(${pyStr(req.method)}, ${kwargs.join(', ')})`;
  lines.push(`response = ${call}`);
  lines.push('');
  lines.push('print(response.status_code)');
  if (req.method !== 'HEAD') {
    lines.push(expectsJson(req) ? 'print(response.json())' : 'print(response.text)');
  }
  return lines.join('\n') + '\n';
}

/* ---------------- Go net/http ---------------- */

function goStr(s: string): string {
  return JSON.stringify(s);
}

function goRawString(s: string): string {
  return s.includes('`') ? goStr(s) : '`' + s + '`';
}

function goBlock(parts: string[]): string {
  return parts.join('\n');
}

export function toGo(req: CurlRequest): string {
  const imports = new Set<string>(['fmt', 'io', 'net/http']);
  const setup: string[] = [];
  let bodyExpr = 'nil';

  if (req.body?.kind === 'json') {
    imports.add('strings');
    setup.push(`payload := ${goRawString(JSON.stringify(req.body.value))}`);
    bodyExpr = 'strings.NewReader(payload)';
  } else if (req.body?.kind === 'text') {
    imports.add('strings');
    setup.push(`payload := ${goStr(req.body.raw)}`);
    bodyExpr = 'strings.NewReader(payload)';
  } else if (req.body?.kind === 'form') {
    imports.add('bytes');
    imports.add('mime/multipart');
    setup.push('var buf bytes.Buffer');
    setup.push('writer := multipart.NewWriter(&buf)');
    for (const p of req.body.parts) {
      if (p.file) {
        const base = (p as any).filename || p.value.split(/[\\/]/).pop() || 'file';
        setup.push(`// File field "${p.name}": uncomment and adjust the path`);
        setup.push(`// f, err := os.Open(${goStr(p.value)})`);
        setup.push('// if err != nil { panic(err) }');
        setup.push('// defer f.Close()');
        setup.push(`// part, err := writer.CreateFormFile(${goStr(p.name)}, ${goStr(base)})`);
        setup.push('// if err != nil { panic(err) }');
        setup.push('// io.Copy(part, f)');
      } else {
        setup.push(`if err := writer.WriteField(${goStr(p.name)}, ${goStr(p.value)}); err != nil { panic(err) }`);
      }
    }
    setup.push('if err := writer.Close(); err != nil { panic(err) }');
    bodyExpr = '&buf';
  }

  if (req.insecure) imports.add('crypto/tls');

  const lines: string[] = [];
  lines.push('package main');
  lines.push('');
  lines.push('import (');
  for (const imp of [...imports].sort()) lines.push(`\t${goStr(imp)}`);
  lines.push(')');
  lines.push('');
  lines.push('func main() {');
  if (setup.length) {
    for (const s of setup) lines.push('\t' + s);
    lines.push('');
  }
  lines.push(`\treq, err := http.NewRequest(${goStr(req.method)}, ${goStr(req.url)}, ${bodyExpr})`);
  lines.push('\tif err != nil {');
  lines.push('\t\tpanic(err)');
  lines.push('\t}');
  const headers = req.body?.kind === 'form' ? req.headers.filter((h) => h.name.toLowerCase() !== 'content-type') : req.headers;
  for (const h of headers) lines.push(`\treq.Header.Set(${goStr(h.name)}, ${goStr(h.value)})`);
  if (req.body?.kind === 'form') lines.push('\treq.Header.Set("Content-Type", writer.FormDataContentType())');
  lines.push('');
  if (req.insecure) {
    lines.push('\tclient := &http.Client{Transport: &http.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}}}');
  } else {
    lines.push('\tclient := &http.Client{}');
  }
  lines.push('\tresp, err := client.Do(req)');
  lines.push('\tif err != nil {');
  lines.push('\t\tpanic(err)');
  lines.push('\t}');
  lines.push('\tdefer resp.Body.Close()');
  lines.push('');
  lines.push('\tbody, err := io.ReadAll(resp.Body)');
  lines.push('\tif err != nil {');
  lines.push('\t\tpanic(err)');
  lines.push('\t}');
  lines.push('\tfmt.Println(string(body))');
  lines.push('}');
  return goBlock(lines) + '\n';
}

/* ---------------- entry point ---------------- */

export function convertCurl(input: string, target: CurlTarget): { code: string; warnings: string[] } {
  const req = parseCurl(input);
  const code =
    target === 'fetch' ? toFetch(req) : target === 'axios' ? toAxios(req) : target === 'python' ? toPython(req) : toGo(req);
  return { code, warnings: req.warnings };
}
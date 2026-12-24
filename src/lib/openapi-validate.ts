// OpenAPI / Swagger validator — structural checks, $ref resolution, path
// parameters, operationIds and security references. Pure logic, runs locally.

import { parseDocument } from 'yaml';

export type OpenApiIssue = { level: 'error' | 'warning'; path: string; message: string };

export type OpenApiOperationInfo = {
  method: string;
  path: string;
  operationId: string;
  summary: string;
  tags: string[];
  deprecated: boolean;
};

export type OpenApiSpecKind = 'openapi-3.0' | 'openapi-3.1' | 'openapi-3.x' | 'swagger-2.0' | 'unknown';

export type OpenApiValidation = {
  ok: boolean;
  parsed: boolean;
  format: 'json' | 'yaml' | 'unknown';
  spec: OpenApiSpecKind;
  specLabel: string;
  title: string;
  apiVersion: string;
  errors: OpenApiIssue[];
  warnings: OpenApiIssue[];
  operations: OpenApiOperationInfo[];
  stats: { paths: number; operations: number; schemas: number; refs: number; externalRefs: number; securitySchemes: number };
};

const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];
const SWAGGER2_METHODS = METHODS.filter((m) => m !== 'trace');
const PATH_ITEM_KEYS = new Set([...METHODS, '$ref', 'summary', 'description', 'servers', 'parameters']);
const SCHEMA_TYPES = new Set(['string', 'number', 'integer', 'boolean', 'array', 'object', 'null']);

function lineColOf(text: string, pos: number): { line: number; col: number } {
  const before = text.slice(0, Math.max(0, pos));
  const lines = before.split('\n');
  return { line: lines.length, col: lines[lines.length - 1].length + 1 };
}

function resolvePointer(root: unknown, ref: string): { found: boolean; value?: unknown } {
  if (ref === '#') return { found: true, value: root };
  if (!ref.startsWith('#/')) return { found: false };
  const parts = ref.slice(2).split('/').map((p) => {
    let s = p;
    try { s = decodeURIComponent(p); } catch { /* keep */ }
    return s.replace(/~1/g, '/').replace(/~0/g, '~');
  });
  let cur: any = root;
  for (const part of parts) {
    if (cur === null || typeof cur !== 'object') return { found: false };
    if (Array.isArray(cur)) {
      if (!/^\d+$/.test(part) || Number(part) >= cur.length) return { found: false };
      cur = cur[Number(part)];
    } else {
      if (!(part in cur)) return { found: false };
      cur = cur[part];
    }
  }
  return { found: true, value: cur };
}

const isObj = (v: unknown): v is Record<string, any> => v !== null && typeof v === 'object' && !Array.isArray(v);

export function validateOpenApi(input: string): OpenApiValidation {
  const errors: OpenApiIssue[] = [];
  const warnings: OpenApiIssue[] = [];
  const operations: OpenApiOperationInfo[] = [];
  const result: OpenApiValidation = {
    ok: false, parsed: false, format: 'unknown', spec: 'unknown', specLabel: 'Not detected', title: '', apiVersion: '',
    errors, warnings, operations,
    stats: { paths: 0, operations: 0, schemas: 0, refs: 0, externalRefs: 0, securitySchemes: 0 },
  };
  const err = (path: string, message: string) => errors.push({ level: 'error', path, message });
  const warn = (path: string, message: string) => warnings.push({ level: 'warning', path, message });
  const vSchema = (schema: any, ptr: string) => collectSchemaIssues(schema, ptr, err, warn);

  if (typeof input !== 'string' || !input.trim()) {
    err('$', 'Paste an OpenAPI or Swagger document first.');
    return result;
  }

  const text = input.replace(/^\ufeff/, '').trim();
  const format: 'json' | 'yaml' = /^[{[]/.test(text) ? 'json' : 'yaml';
  result.format = format;
  let raw: unknown;
  if (format === 'json') {
    try {
      raw = JSON.parse(text);
    } catch (e: any) {
      const m = /position (\d+)/i.exec(e?.message || '');
      const lc = m ? lineColOf(text, Number(m[1])) : null;
      const msg = String(e?.message || 'Invalid JSON').replace(/\s*in JSON at position \d+/i, '').replace(/\s*\(line \d+ column \d+\)/i, '');
      err('$', `JSON syntax error: ${msg}${lc ? ` (line ${lc.line}, column ${lc.col})` : ''}`);
      return result;
    }
  } else {
    const doc = parseDocument(text, { prettyErrors: true, uniqueKeys: true });
    if (doc.errors.length) {
      for (const e of doc.errors.slice(0, 5)) {
        const lp = e.linePos?.[0];
        err('$', `YAML syntax error: ${e.message.split('\n')[0]}${lp ? ` (line ${lp.line}, column ${lp.col})` : ''}`);
      }
      return result;
    }
    try {
      raw = doc.toJS();
    } catch (e: any) {
      err('$', `YAML could not be converted: ${e?.message || 'unknown error'}`);
      return result;
    }
  }
  result.parsed = true;
  if (!isObj(raw)) {
    err('$', 'The document root must be an object (key/value map), not an array or scalar.');
    return result;
  }
  const doc = raw as Record<string, any>;

  // ---------- version ----------
  let kind: OpenApiSpecKind = 'unknown';
  if (typeof doc.swagger === 'string') {
    if (/^2\.0$/.test(doc.swagger)) kind = 'swagger-2.0';
    else err('$.swagger', `Unsupported Swagger version "${doc.swagger}" — only 2.0 is recognized.`);
  } else if (typeof doc.openapi === 'string') {
    if (/^3\.0(\.\d+)?(-.+)?$/.test(doc.openapi)) kind = 'openapi-3.0';
    else if (/^3\.1(\.\d+)?(-.+)?$/.test(doc.openapi)) kind = 'openapi-3.1';
    else if (/^3\.\d+(\.\d+)?/.test(doc.openapi)) {
      kind = 'openapi-3.x';
      warn('$.openapi', `OpenAPI ${doc.openapi} is newer than 3.0/3.1 — checked with 3.x rules.`);
    } else {
      err('$.openapi', `Unrecognized OpenAPI version "${doc.openapi}" — expected 3.0.x or 3.1.x.`);
    }
  } else if ('openapi' in doc) {
    err('$.openapi', 'The openapi field must be a version string such as "3.0.3".');
  } else if ('swagger' in doc) {
    err('$.swagger', 'The swagger field must be the string "2.0".');
  } else {
    err('$', 'Missing version field — add `openapi: 3.0.3` (or `swagger: "2.0"`) at the top level.');
  }
  result.spec = kind;
  const isV2 = kind === 'swagger-2.0';
  const isV31 = kind === 'openapi-3.1';
  result.specLabel = kind === 'openapi-3.0' ? 'OpenAPI 3.0' : kind === 'openapi-3.1' ? 'OpenAPI 3.1' : kind === 'openapi-3.x' ? `OpenAPI ${doc.openapi}` : kind === 'swagger-2.0' ? 'Swagger 2.0' : 'Not detected';

  // ---------- info ----------
  if (!('info' in doc)) err('$.info', 'Missing required info object (title and version).');
  else if (!isObj(doc.info)) err('$.info', 'info must be an object.');
  else {
    if (typeof doc.info.title !== 'string' || !doc.info.title.trim()) err('$.info.title', 'info.title is required and must be a non-empty string.');
    else result.title = doc.info.title;
    if (doc.info.version === undefined || doc.info.version === '') err('$.info.version', 'info.version is required (for example "1.0.0").');
    else result.apiVersion = String(doc.info.version);
    if (typeof doc.info.version === 'number') warn('$.info.version', 'info.version should be a string; quote it so it survives YAML/JSON round trips.');
    if (doc.info.description !== undefined && typeof doc.info.description !== 'string') err('$.info.description', 'info.description must be a string.');
  }

  // ---------- servers / host ----------
  if (!isV2) {
    if (doc.servers !== undefined) {
      if (!Array.isArray(doc.servers)) err('$.servers', 'servers must be an array.');
      else {
        doc.servers.forEach((s: any, i: number) => {
          const p = `$.servers[${i}]`;
          if (!isObj(s)) { err(p, 'Each server must be an object with a url.'); return; }
          if (typeof s.url !== 'string' || !s.url.trim()) err(`${p}.url`, 'Server url is required.');
          else if (!/^(https?:\/\/|\/)/.test(s.url) && !s.url.includes('{')) warn(`${p}.url`, `Server url "${s.url}" is relative or has no scheme — clients resolve it against the host serving the spec.`);
        });
      }
    } else {
      warn('$.servers', 'No servers defined — generated clients will assume the host that serves the spec (often http://localhost). Add servers[0].url.');
    }
  } else {
    if (!doc.host && !doc.basePath) warn('$', 'Swagger 2.0 without host/basePath — clients assume the spec host and root path.');
    if (doc.schemes !== undefined && !Array.isArray(doc.schemes)) err('$.schemes', 'schemes must be an array such as [https].');
  }

  // ---------- security schemes ----------
  const securitySchemes: Record<string, any> = {};
  if (isV2) {
    if (doc.securityDefinitions !== undefined) {
      if (!isObj(doc.securityDefinitions)) err('$.securityDefinitions', 'securityDefinitions must be an object.');
      else Object.assign(securitySchemes, doc.securityDefinitions);
    }
  } else if (doc.components !== undefined) {
    if (!isObj(doc.components)) err('$.components', 'components must be an object.');
    else if (doc.components.securitySchemes !== undefined) {
      if (!isObj(doc.components.securitySchemes)) err('$.components.securitySchemes', 'securitySchemes must be an object.');
      else Object.assign(securitySchemes, doc.components.securitySchemes);
    }
  }
  const schemeNames = Object.keys(securitySchemes);
  result.stats.securitySchemes = schemeNames.length;
  for (const [name, scheme] of Object.entries(securitySchemes)) {
    const base = isV2 ? `$.securityDefinitions.${name}` : `$.components.securitySchemes.${name}`;
    if (!isObj(scheme)) { err(base, `Security scheme "${name}" must be an object.`); continue; }
    const t = scheme.type;
    if (isV2) {
      if (!['basic', 'apiKey', 'oauth2'].includes(t)) err(`${base}.type`, `Swagger 2.0 security type must be basic, apiKey or oauth2 (got "${t}").`);
      if (t === 'apiKey') {
        if (!scheme.name) err(`${base}.name`, 'apiKey scheme needs name (the header or query parameter name).');
        if (!['query', 'header'].includes(scheme.in)) err(`${base}.in`, 'Swagger 2.0 apiKey "in" must be query or header.');
      }
      if (t === 'oauth2' && !scheme.flow) err(`${base}.flow`, 'oauth2 scheme needs flow (implicit, password, application or accessCode).');
    } else {
      if (!['apiKey', 'http', 'oauth2', 'openIdConnect', 'mutualTLS'].includes(t)) err(`${base}.type`, `Security scheme type must be apiKey, http, oauth2, openIdConnect or mutualTLS (got "${t}").`);
      if (t === 'apiKey') {
        if (!scheme.name) err(`${base}.name`, 'apiKey scheme needs name (the header or query parameter name).');
        if (!['query', 'header', 'cookie'].includes(scheme.in)) err(`${base}.in`, 'apiKey "in" must be query, header or cookie.');
      }
      if (t === 'http' && !scheme.scheme) err(`${base}.scheme`, 'http scheme needs scheme (for example bearer or basic).');
      if (t === 'oauth2' && !isObj(scheme.flows)) err(`${base}.flows`, 'oauth2 scheme needs a flows object.');
      if (t === 'openIdConnect' && !scheme.openIdConnectUrl) err(`${base}.openIdConnectUrl`, 'openIdConnect scheme needs openIdConnectUrl.');
    }
  }
  const checkSecurity = (req: any, path: string) => {
    if (req === undefined) return;
    if (!Array.isArray(req)) { err(path, 'security must be an array of security requirement objects.'); return; }
    for (const item of req) {
      if (!isObj(item)) { err(path, 'Each security requirement must be an object.'); continue; }
      for (const name of Object.keys(item)) {
        if (!(name in securitySchemes)) err(path, `Security requirement references "${name}", which is not defined in ${isV2 ? 'securityDefinitions' : 'components.securitySchemes'}.`);
        else if (!Array.isArray(item[name])) err(path, `Security scopes for "${name}" must be an array.`);
      }
    }
  };
  checkSecurity(doc.security, '$.security');

  // ---------- paths ----------
  const pathEntries = isObj(doc.paths) ? Object.entries(doc.paths) : [];
  if (doc.paths === undefined) {
    if (isV31 && (doc.components || doc.webhooks)) warn('$.paths', 'No paths object — valid in 3.1 only when components or webhooks describe the API.');
    else err('$.paths', 'Missing required paths object — an OpenAPI document needs at least one path.');
  } else if (!isObj(doc.paths)) {
    err('$.paths', 'paths must be an object keyed by path templates such as /users/{id}.');
  } else if (!pathEntries.some(([k]) => !k.startsWith('x-'))) {
    err('$.paths', 'paths is empty — add at least one endpoint such as /health.');
  }
  result.stats.paths = pathEntries.filter(([k]) => !k.startsWith('x-')).length;

  const operationIds = new Map<string, string>();
  const resolvedRefs = new Set<string>();

  const resolveParam = (p: unknown): Record<string, any> | null => {
    if (!isObj(p)) return null;
    if (typeof p.$ref === 'string') {
      const r = resolvePointer(doc, p.$ref);
      if (r.found && isObj(r.value)) return r.value;
      return null;
    }
    return p;
  };

  for (const [pathKey, rawItem] of pathEntries) {
    if (pathKey.startsWith('x-')) continue;
    const pathPtr = `$.paths[${JSON.stringify(pathKey)}]`;
    if (!pathKey.startsWith('/')) {
      err(pathPtr, `Path "${pathKey}" must start with a slash, for example /${pathKey.replace(/^\/+/, '')}.`);
    }
    if (!isObj(rawItem)) { err(pathPtr, 'Path item must be an object.'); continue; }
    let item: Record<string, any> = rawItem;
    if (typeof rawItem.$ref === 'string') {
      const r = resolvePointer(doc, rawItem.$ref);
      if (r.found && isObj(r.value)) item = r.value;
      else continue; // reported by the generic $ref scan
    }
    for (const k of Object.keys(rawItem)) {
      if (!PATH_ITEM_KEYS.has(k) && !k.startsWith('x-')) warn(`${pathPtr}.${k}`, `Unknown field "${k}" in path item — expected an HTTP method (${(isV2 ? SWAGGER2_METHODS : METHODS).join(', ')}) or parameters.`);
    }
    const templateParams: string[] = [];
    for (const m of pathKey.matchAll(/\{([^}]*)\}/g)) {
      if (!m[1].trim()) err(pathPtr, 'Empty path parameter {} — write a name such as {id}.');
      else if (templateParams.includes(m[1])) warn(pathPtr, `Path parameter {${m[1]}} appears more than once in the path.`);
      else templateParams.push(m[1]);
    }

    checkSecurity(item.security, `${pathPtr}.security`);
    if (item.parameters !== undefined && !Array.isArray(item.parameters)) err(`${pathPtr}.parameters`, 'parameters must be an array.');
    const pathParams: any[] = Array.isArray(item.parameters) ? item.parameters : [];

    const methods = isV2 ? SWAGGER2_METHODS : METHODS;
    const present = methods.filter((m) => item[m] !== undefined);
    if (present.length === 0 && !rawItem.$ref && item.$ref === undefined) warn(pathPtr, 'This path has no operations (get/post/put/delete…).');

    for (const method of present) {
      const op = item[method];
      const opPtr = `${pathPtr}.${method}`;
      result.stats.operations++;
      if (!isObj(op)) { err(opPtr, `${method.toUpperCase()} operation must be an object.`); continue; }

      const opId = typeof op.operationId === 'string' ? op.operationId : '';
      const summary = typeof op.summary === 'string' ? op.summary : '';
      const tags = Array.isArray(op.tags) ? op.tags.map(String) : [];
      operations.push({ method: method.toUpperCase(), path: pathKey, operationId: opId, summary, tags, deprecated: op.deprecated === true });

      if (op.operationId !== undefined) {
        if (typeof op.operationId !== 'string' || !op.operationId.trim()) err(`${opPtr}.operationId`, 'operationId must be a non-empty string.');
        else if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(op.operationId)) warn(`${opPtr}.operationId`, `operationId "${op.operationId}" has characters that code generators may rewrite — stick to letters, digits, _ . -.`);
        else if (operationIds.has(op.operationId)) err(`${opPtr}.operationId`, `Duplicate operationId "${op.operationId}" — already used at ${operationIds.get(op.operationId)}.`);
        else operationIds.set(op.operationId, opPtr);
      }
      if (op.tags !== undefined) {
        if (!Array.isArray(op.tags)) err(`${opPtr}.tags`, 'tags must be an array of strings.');
        else if (op.tags.some((t: any) => typeof t !== 'string')) err(`${opPtr}.tags`, 'Every tag must be a string.');
      }
      checkSecurity(op.security, `${opPtr}.security`);

      // parameters
      if (op.parameters !== undefined && !Array.isArray(op.parameters)) err(`${opPtr}.parameters`, 'parameters must be an array.');
      const opParams: any[] = Array.isArray(op.parameters) ? op.parameters : [];
      const allParams = [...pathParams, ...opParams];
      const declaredPath = new Map<string, { required?: boolean; ptr: string }>();
      const seenParam = new Set<string>();
      allParams.forEach((rawP, idx) => {
        const pPtr = `${opPtr}.parameters[${idx}]`;
        const p = resolveParam(rawP);
        if (!p) { err(pPtr, 'Parameter could not be resolved (broken $ref or not an object).'); return; }
        if (typeof p.name !== 'string' || !p.name) { err(pPtr, 'Parameter is missing name.'); return; }
        const loc = p.in;
        const allowed = isV2 ? ['query', 'header', 'path', 'formData', 'body'] : ['query', 'header', 'path', 'cookie'];
        if (!allowed.includes(loc)) {
          err(pPtr, `Parameter "${p.name}" has invalid in: "${loc}" — expected ${allowed.join(', ')}.`);
          return;
        }
        const key = `${loc}:${p.name}`;
        if (seenParam.has(key)) err(pPtr, `Duplicate parameter ${p.name} in ${loc}.`);
        seenParam.add(key);
        if (loc === 'path') {
          if (p.required !== true) err(pPtr, `Path parameter "${p.name}" must set required: true.`);
          declaredPath.set(p.name, { required: p.required, ptr: pPtr });
          if (!templateParams.includes(p.name)) warn(pPtr, `Path parameter "${p.name}" is declared but {${p.name}} does not appear in the path.`);
        }
        if (isV2) {
          if (loc === 'body' && p.schema === undefined) err(pPtr, 'Body parameter needs a schema.');
          if (loc !== 'body' && p.type === undefined && p.schema === undefined) warn(pPtr, `Parameter "${p.name}" has no type — Swagger 2.0 non-body parameters need type (e.g. type: string).`);
        } else {
          if (p.schema === undefined && p.content === undefined) warn(pPtr, `Parameter "${p.name}" has neither schema nor content.`);
          if (p.content !== undefined && p.schema !== undefined) warn(pPtr, `Parameter "${p.name}" has both schema and content — spec allows only one.`);
          if (isObj(p.schema)) vSchema(p.schema, `${pPtr}.schema`);
        }
      });
      for (const t of templateParams) {
        if (!declaredPath.has(t)) err(opPtr, `Path template {${t}} is not declared — add a parameter with name: ${t}, in: path, required: true.`);
      }

      // requestBody (3.x)
      if (!isV2 && op.requestBody !== undefined) {
        const rbPtr = `${opPtr}.requestBody`;
        let rb = op.requestBody;
        if (isObj(rb) && typeof rb.$ref === 'string') {
          const r = resolvePointer(doc, rb.$ref);
          rb = r.found ? r.value : undefined;
        }
        if (!isObj(rb)) {
          if (!(isObj(op.requestBody) && typeof op.requestBody.$ref === 'string')) err(rbPtr, 'requestBody must be an object.');
        } else {
          if (!isObj(rb.content) || !Object.keys(rb.content).length) err(`${rbPtr}.content`, 'requestBody needs a content map such as content: { application/json: { schema: … } }.');
          else for (const [mt, media] of Object.entries(rb.content)) {
            if (!isObj(media)) { err(`${rbPtr}.content.${mt}`, 'Media type entry must be an object.'); continue; }
            if (isObj(media.schema)) vSchema(media.schema, `${rbPtr}.content.${mt}.schema`);
          }
        }
      }
      if (isV2 && op.body !== undefined) err(`${opPtr}.body`, 'Swagger 2.0 has no requestBody/body on the operation — declare a parameter with in: body instead.');

      // responses
      if (op.responses === undefined) {
        err(`${opPtr}.responses`, `Operation ${method.toUpperCase()} ${pathKey} is missing the required responses object.`);
      } else if (!isObj(op.responses)) {
        err(`${opPtr}.responses`, 'responses must be an object keyed by status code or default.');
      } else if (!Object.keys(op.responses).some((k) => !k.startsWith('x-'))) {
        err(`${opPtr}.responses`, 'responses is empty — define at least the success response (e.g. "200").');
      } else {
        for (const [code, resp] of Object.entries(op.responses)) {
          if (code.startsWith('x-')) continue;
          const rPtr = `${opPtr}.responses.${code}`;
          const validKey = code === 'default' || /^[1-5](\d\d|XX)$/i.test(code);
          if (!validKey) err(rPtr, `Invalid response key "${code}" — use a three-digit status code such as "200", a range like "2XX" (3.x), or "default".`);
          else if (isV2 && /XX$/i.test(code)) warn(rPtr, `Wildcard response "${code}" is OpenAPI 3.x syntax — Swagger 2.0 tools may ignore it.`);
          if (!isObj(resp)) { err(rPtr, 'Response must be an object.'); continue; }
          if (typeof resp.$ref === 'string') continue;
          if (resp.description === undefined) err(`${rPtr}.description`, `Response ${code} is missing the required description.`);
          else if (typeof resp.description !== 'string') err(`${rPtr}.description`, 'Response description must be a string.');
          if (!isV2 && resp.content !== undefined) {
            if (!isObj(resp.content)) err(`${rPtr}.content`, 'content must be a map of media types.');
            else for (const [mt, media] of Object.entries(resp.content)) {
              if (isObj(media) && isObj((media as any).schema)) vSchema((media as any).schema, `${rPtr}.content.${mt}.schema`);
            }
          }
          if (isV2 && resp.schema !== undefined && isObj(resp.schema)) vSchema(resp.schema, `${rPtr}.schema`);
        }
      }
    }
  }

  // ---------- schemas ----------
  const schemaMap: Record<string, any> = {};
  if (isV2) {
    if (doc.definitions !== undefined) {
      if (!isObj(doc.definitions)) err('$.definitions', 'definitions must be an object of schema objects.');
      else Object.assign(schemaMap, doc.definitions);
    } else if (result.stats.operations > 0) {
      warn('$.definitions', 'No definitions found — request/response bodies are usually described with reusable schemas.');
    }
  } else if (isObj(doc.components)) {
    if (doc.components.schemas !== undefined) {
      if (!isObj(doc.components.schemas)) err('$.components.schemas', 'components.schemas must be an object of schema objects.');
      else Object.assign(schemaMap, doc.components.schemas);
    }
    for (const key of ['parameters', 'responses', 'requestBodies', 'headers', 'examples']) {
      if (doc.components[key] !== undefined && !isObj(doc.components[key])) err(`$.components.${key}`, `components.${key} must be an object.`);
    }
  }
  result.stats.schemas = Object.keys(schemaMap).length;
  for (const [name, schema] of Object.entries(schemaMap)) {
    const p = isV2 ? `$.definitions.${name}` : `$.components.schemas.${name}`;
    if (!isObj(schema)) err(p, 'Schema must be an object.');
    else vSchema(schema, p);
  }

  // ---------- $ref scan ----------
  const scanRefs = (node: any, ptr: string, depth: number) => {
    if (depth > 60 || node === null || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((v, i) => scanRefs(v, `${ptr}[${i}]`, depth + 1)); return; }
    for (const [k, v] of Object.entries(node)) {
      if (k === '$ref' && typeof v === 'string') {
        if (v.startsWith('#/')) {
          result.stats.refs++;
          const refKey = `${v}`;
          const r = resolvePointer(doc, v);
          if (!r.found) err(`${ptr}.$ref`, `Broken reference "${v}" — no such target in this document.`);
          else {
            resolvedRefs.add(refKey);
            // 3.0 forbids siblings next to $ref (they are ignored); 3.1 allows summary/description
            const siblings = Object.keys(node).filter((s) => s !== '$ref' && !s.startsWith('x-') && !(isV31 && (s === 'summary' || s === 'description')));
            if (siblings.length && !isV31) warn(`${ptr}.$ref`, `Properties next to $ref (${siblings.join(', ')}) are ignored in ${isV2 ? 'Swagger 2.0' : 'OpenAPI 3.0'} — move them into the referenced schema.`);
          }
        } else if (v.startsWith('#')) {
          err(`${ptr}.$ref`, `Malformed internal reference "${v}" — use "#/components/..." or "#/definitions/...".`);
        } else {
          result.stats.externalRefs++;
          warn(`${ptr}.$ref`, `External reference "${v}" was not fetched or checked — only local #/ references are validated.`);
        }
      } else {
        scanRefs(v, Array.isArray(node) ? `${ptr}[${k}]` : `${ptr}.${k}`, depth + 1);
      }
    }
  };
  scanRefs(doc, '$', 0);

  // ---------- top-level tags ----------
  if (doc.tags !== undefined) {
    if (!Array.isArray(doc.tags)) err('$.tags', 'tags must be an array of tag objects.');
    else {
      const seenTags = new Set<string>();
      doc.tags.forEach((t: any, i: number) => {
        if (!isObj(t) || typeof t.name !== 'string' || !t.name) { err(`$.tags[${i}]`, 'Each tag needs a name.'); return; }
        if (seenTags.has(t.name)) warn(`$.tags[${i}]`, `Duplicate tag "${t.name}".`);
        seenTags.add(t.name);
      });
    }
  }

  errors.sort((a, b) => a.path.localeCompare(b.path));
  result.ok = errors.length === 0;
  return result;
}

/** Stand-alone schema sanity check — exported for tests. */
export function collectSchemaIssues(
  schema: any,
  ptr: string,
  err: (p: string, m: string) => void,
  warn: (p: string, m: string) => void,
  seen = new Set<any>(),
): void {
  if (!isObj(schema) || seen.has(schema)) return;
  seen.add(schema);
  if (typeof schema.$ref === 'string') return;
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (Array.isArray(schema.type) && schema.type.some((t: any) => typeof t !== 'string')) err(`${ptr}.type`, 'type array must contain strings.');
    for (const t of types) {
      if (typeof t !== 'string' || !SCHEMA_TYPES.has(t)) err(`${ptr}.type`, `Invalid schema type "${t}" — expected string, number, integer, boolean, array, object or null.`);
      if (t === 'null' && !Array.isArray(schema.type)) err(`${ptr}.type`, 'type: null is only valid in OpenAPI 3.1 — in 3.0 use nullable: true.');
    }
    if (types.includes('array') && schema.items === undefined) warn(`${ptr}`, 'Array schema has no items — tools cannot tell what the array contains.');
  }
  if (schema.enum !== undefined && (!Array.isArray(schema.enum) || schema.enum.length === 0)) err(`${ptr}.enum`, 'enum must be a non-empty array.');
  if (schema.required !== undefined) {
    if (!Array.isArray(schema.required) || schema.required.some((r: any) => typeof r !== 'string')) err(`${ptr}.required`, 'required must be an array of property names.');
    else if (isObj(schema.properties)) {
      for (const name of schema.required) if (!(name in schema.properties)) warn(`${ptr}.required`, `Required property "${name}" is not listed in properties.`);
    }
  }
  if (schema.properties !== undefined) {
    if (!isObj(schema.properties)) err(`${ptr}.properties`, 'properties must be an object.');
    else for (const [name, sub] of Object.entries(schema.properties)) collectSchemaIssues(sub, `${ptr}.properties.${name}`, err, warn, seen);
  }
  if (schema.items !== undefined) {
    if (Array.isArray(schema.items)) err(`${ptr}.items`, 'items must be a single schema, not an array (tuples are not supported in OpenAPI 3.0).');
    else collectSchemaIssues(schema.items, `${ptr}.items`, err, warn, seen);
  }
  for (const key of ['additionalProperties', 'not']) {
    if (isObj(schema[key])) collectSchemaIssues(schema[key], `${ptr}.${key}`, err, warn, seen);
  }
  for (const key of ['allOf', 'anyOf', 'oneOf']) {
    if (schema[key] !== undefined) {
      if (!Array.isArray(schema[key]) || schema[key].length === 0) err(`${ptr}.${key}`, `${key} must be a non-empty array of schemas.`);
      else schema[key].forEach((sub: any, i: number) => collectSchemaIssues(sub, `${ptr}.${key}[${i}]`, err, warn, seen));
    }
  }
}

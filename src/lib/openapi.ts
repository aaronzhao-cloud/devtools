// JSON sample → OpenAPI 3.0 / Swagger 2.0 document (pure functions). Infers a schema from an
// example JSON payload (object or array) and wraps it in a minimal, valid API description.
import { stringify as stringifyYaml } from 'yaml';

export type OpenApiFormat = 'yaml' | 'json';
export type SpecVersion = '3.0' | '2.0';
export type OpenApiOptions = {
  title?: string;
  version?: string;
  path?: string;
  method?: string;
  operationId?: string;
  modelName?: string;
  format?: OpenApiFormat;
  specVersion?: SpecVersion;
};

export type Schema = {
  type?: string;
  format?: string;
  nullable?: boolean;
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  oneOf?: Schema[];
  description?: string;
  example?: unknown;
};

const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'];

function pascal(name: string, fallback = 'Example'): string {
  const parts = (name || '').replace(/[^A-Za-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return fallback;
  const out = parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join('');
  return /^[A-Za-z_]/.test(out) ? out.slice(0, 60) : fallback;
}

function stringFormat(s: string): string | undefined {
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return 'date';
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.test(s)) return 'date-time';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return 'email';
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return 'uuid';
  if (/^https?:\/\/\S+$/i.test(s)) return 'uri';
  return undefined;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function mergeSchemas(a: Schema, b: Schema): Schema {
  if (a.type === 'null') { const r = { ...b }; if (!r.type && !r.oneOf) r.nullable = true; else r.nullable = true; return r; }
  if (b.type === 'null') { const r = { ...a }; r.nullable = true; return r; }
  if (a.type === 'object' && b.type === 'object') {
    const keys: string[] = [];
    const seen = new Set<string>();
    for (const k of [...Object.keys(a.properties || {}), ...Object.keys(b.properties || {})]) if (!seen.has(k)) { seen.add(k); keys.push(k); }
    const reqA = new Set(a.required || []);
    const reqB = new Set(b.required || []);
    const properties: Record<string, Schema> = {};
    for (const k of keys) {
      const pa = a.properties?.[k];
      const pb = b.properties?.[k];
      if (pa && pb) properties[k] = mergeSchemas(pa, pb);
      else if (pa) properties[k] = { ...pa, nullable: true };
      else if (pb) properties[k] = { ...pb, nullable: true };
    }
    const required = keys.filter((k) => reqA.has(k) && reqB.has(k));
    const out: Schema = { type: 'object', properties };
    if (required.length) out.required = required;
    return out;
  }
  if (a.type === 'array' && b.type === 'array') {
    return { type: 'array', items: mergeSchemas(a.items || {}, b.items || {}) };
  }
  const strip = (s: Schema): Schema => {
    const c = { ...s };
    delete c.nullable; delete c.example; delete c.description;
    return c;
  };
  const same = JSON.stringify(strip(a)) === JSON.stringify(strip(b));
  if (same) {
    const out = { ...a };
    if (a.nullable || b.nullable) out.nullable = true;
    return out;
  }
  if ((a.type === 'integer' && b.type === 'number') || (a.type === 'number' && b.type === 'integer')) {
    return { type: 'number', ...(a.nullable || b.nullable ? { nullable: true } : {}) };
  }
  // Conflicting types: describe as oneOf instead of guessing one.
  const options: Schema[] = [];
  for (const s of [a, b]) for (const member of s.oneOf || [s]) {
    if (!options.some((o) => JSON.stringify(strip(o)) === JSON.stringify(strip(member)))) options.push(strip(member));
  }
  return { oneOf: options, ...(a.nullable || b.nullable ? { nullable: true } : {}) };
}

function schemaOfValue(v: unknown, depth = 0): Schema {
  if (v === null || v === undefined) return { type: 'null', nullable: true };
  if (typeof v === 'boolean') return { type: 'boolean' };
  if (typeof v === 'number') {
    if (Number.isInteger(v)) return { type: 'integer', ...(v > 2147483647 || v < -2147483648 ? { format: 'int64' } : { format: 'int32' }) };
    return { type: 'number', format: 'double' };
  }
  if (typeof v === 'string') {
    const format = stringFormat(v);
    return format ? { type: 'string', format } : { type: 'string' };
  }
  if (Array.isArray(v)) {
    if (!v.length) return { type: 'array', items: {} };
    let items = schemaOfValue(v[0], depth + 1);
    for (let i = 1; i < v.length; i++) items = mergeSchemas(items, schemaOfValue(v[i], depth + 1));
    return { type: 'array', items };
  }
  if (isObj(v)) {
    const properties: Record<string, Schema> = {};
    for (const [k, val] of Object.entries(v)) properties[k] = schemaOfValue(val, depth + 1);
    const required = Object.entries(v).filter(([, val]) => val !== null && val !== undefined).map(([k]) => k);
    const out: Schema = { type: 'object', properties };
    if (required.length) out.required = required;
    return out;
  }
  return {};
}

/** Infer an OpenAPI schema from a parsed JSON value. */
export function inferSchema(value: unknown): Schema {
  return schemaOfValue(value);
}

function cleanNulls(s: Schema): Schema {
  const c: Schema = { ...s };
  if (c.type === 'null') return { nullable: true };
  if (c.oneOf) { c.oneOf = c.oneOf.map(cleanNulls); if (!c.oneOf.length) delete c.oneOf; }
  if (c.properties) {
    const props: Record<string, Schema> = {};
    for (const [k, v] of Object.entries(c.properties)) props[k] = cleanNulls(v);
    c.properties = props;
  }
  if (c.items) c.items = cleanNulls(c.items);
  return c;
}

function toSwaggerSchema(s: Schema): Schema {
  const c: Schema = { ...s };
  delete c.nullable;
  if (c.oneOf) { delete c.oneOf; return { description: 'Mixed types in the sample — check this field.' }; }
  if (c.properties) {
    const props: Record<string, Schema> = {};
    for (const [k, v] of Object.entries(c.properties)) props[k] = toSwaggerSchema(v);
    c.properties = props;
  }
  if (c.items) {
    const it = toSwaggerSchema(c.items);
    c.items = Object.keys(it).length ? it : { type: 'string' };
  }
  return c;
}

export type OpenApiResult = {
  ok: boolean;
  error?: string;
  output: string;
  document?: Record<string, unknown>;
  schema?: Schema;
};

export function convertJsonToOpenApi(input: string, opts: OpenApiOptions = {}): OpenApiResult {
  const text = (input || '').trim();
  const fail = (error: string): OpenApiResult => ({ ok: false, error, output: '' });
  if (!text) return fail('Paste a JSON example first.');
  let sample: unknown;
  try { sample = JSON.parse(text); }
  catch (e: any) { return fail('Invalid JSON: ' + (e?.message || 'parse error')); }
  if (sample === null || typeof sample !== 'object') return fail('The JSON example must be an object or an array of objects, not a bare value.');

  const format: OpenApiFormat = opts.format === 'json' ? 'json' : 'yaml';
  const specVersion: SpecVersion = opts.specVersion === '2.0' ? '2.0' : '3.0';
  const methodRaw = (opts.method || 'get').toLowerCase();
  if (!METHODS.includes(methodRaw)) return fail(`Method "${opts.method}" is not supported. Use one of: ${METHODS.join(', ')}.`);
  const method = methodRaw;
  let path = (opts.path || '/items').trim() || '/items';
  if (!path.startsWith('/')) path = '/' + path;
  if (/\s/.test(path)) return fail('The path cannot contain spaces. Example: /users/{id}');
  const model = pascal(opts.modelName || 'Item');
  const title = (opts.title || 'Example API').trim() || 'Example API';
  const version = (opts.version || '1.0.0').trim() || '1.0.0';
  const operationId = (opts.operationId || `${method}${model}`).trim().replace(/[^A-Za-z0-9_]/g, '_') || `${method}${model}`;
  let schema = cleanNulls(inferSchema(sample));

  const hasBody = ['post', 'put', 'patch'].includes(method);
  let doc: Record<string, unknown>;
  if (specVersion === '3.0') {
    const ref = { $ref: `#/components/schemas/${model}` };
    const operation: Record<string, unknown> = {
      operationId,
      summary: `${method.toUpperCase()} ${path}`,
      responses: {
        '200': {
          description: 'Successful response',
          content: { 'application/json': { schema: ref } },
        },
      },
    };
    if (hasBody) operation.requestBody = { required: true, content: { 'application/json': { schema: ref } } };
    doc = {
      openapi: '3.0.3',
      info: { title, version },
      paths: { [path]: { [method]: operation } },
      components: { schemas: { [model]: schema } },
    };
  } else {
    const sw = toSwaggerSchema(schema);
    const ref = { $ref: `#/definitions/${model}` };
    const operation: Record<string, unknown> = {
      operationId,
      summary: `${method.toUpperCase()} ${path}`,
      produces: ['application/json'],
      responses: {
        '200': { description: 'Successful response', schema: ref },
      },
    };
    if (hasBody) {
      operation.consumes = ['application/json'];
      operation.parameters = [{ name: 'body', in: 'body', required: true, schema: ref }];
    }
    doc = {
      swagger: '2.0',
      info: { title, version },
      paths: { [path]: { [method]: operation } },
      definitions: { [model]: sw },
    };
  }

  let output: string;
  try {
    output = format === 'json' ? JSON.stringify(doc, null, 2) : stringifyYaml(doc, { lineWidth: 0 });
  } catch (e: any) {
    return fail('Could not serialize the document: ' + (e?.message || 'unknown error'));
  }
  return { ok: true, output, document: doc, schema };
}

/** Minimal structural self-check: returns a list of problems (empty = looks valid). */
export function validateOpenApiDoc(doc: Record<string, unknown>): string[] {
  const problems: string[] = [];
  const info = doc.info as Record<string, unknown> | undefined;
  if (!info || !info.title) problems.push('Missing info.title');
  if (!info || !info.version) problems.push('Missing info.version');
  const paths = doc.paths as Record<string, unknown> | undefined;
  if (!paths || typeof paths !== 'object' || !Object.keys(paths).length) problems.push('Missing paths');
  if (doc.swagger === '2.0') {
    const defs = doc.definitions as Record<string, unknown> | undefined;
    if (!defs || !Object.keys(defs).length) problems.push('Missing definitions');
  } else {
    if (!doc.openapi) problems.push('Missing openapi version');
    const comps = doc.components as Record<string, unknown> | undefined;
    const schemas = comps?.schemas as Record<string, unknown> | undefined;
    if (!schemas || !Object.keys(schemas).length) problems.push('Missing components.schemas');
  }
  return problems;
}

export { pascal };

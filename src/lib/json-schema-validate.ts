// JSON Schema validation in the browser using Ajv (bundled locally).
// Supports draft-07 and draft 2020-12 plus standard "format" keywords (email, uri, date-time, uuid…).
import Ajv07 from 'ajv';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

export type SchemaDraft = 'draft-07' | '2020-12';

export type SchemaValidationError = {
  path: string;
  message: string;
  keyword: string;
  schemaPath?: string;
};

export type SchemaValidationResult = {
  valid: boolean;
  draft: SchemaDraft;
  errors: SchemaValidationError[];
  schemaError?: string;
  dataError?: string;
  schemaInfo?: { title?: string; type?: string; propertyCount?: number; requiredCount?: number };
};

type AjvLike = { compile: (schema: any) => any };
let ajv07: AjvLike | null = null;
let ajv2020: AjvLike | null = null;

function getAjv(draft: SchemaDraft): AjvLike {
  if (draft === '2020-12') {
    if (!ajv2020) {
      const a = new (Ajv2020 as any)({ allErrors: true, strict: false, allowUnionTypes: true, logger: false });
      (addFormats as any)(a);
      ajv2020 = a;
    }
    return ajv2020;
  }
  if (!ajv07) {
    const a = new (Ajv07 as any)({ allErrors: true, strict: false, allowUnionTypes: true, logger: false });
    (addFormats as any)(a);
    ajv07 = a;
  }
  return ajv07;
}

function joinPath(base: string, seg: string | number): string {
  const s = String(seg).replace(/~/g, '~0').replace(/\//g, '~1');
  return `${base}/${s}`;
}

function humanMessage(err: any): string {
  const p = err.params || {};
  switch (err.keyword) {
    case 'required': return `missing required property “${p.missingProperty}”`;
    case 'additionalProperties': return `unexpected property “${p.additionalProperty}” (not allowed by additionalProperties)`;
    case 'type': return `must be ${Array.isArray(p.type) ? p.type.join(' or ') : p.type}`;
    case 'enum': return `must be one of: ${(p.allowedValues || []).map((v: any) => JSON.stringify(v)).join(', ')}`;
    case 'const': return `must equal ${JSON.stringify(p.allowedValue)}`;
    case 'format': return `must match format “${p.format}”`;
    case 'minimum': return `must be >= ${p.limit}`;
    case 'maximum': return `must be <= ${p.limit}`;
    case 'exclusiveMinimum': return `must be > ${p.limit}`;
    case 'exclusiveMaximum': return `must be < ${p.limit}`;
    case 'minLength': return `must be at least ${p.limit} characters`;
    case 'maxLength': return `must be at most ${p.limit} characters`;
    case 'pattern': return `must match pattern ${p.pattern}`;
    case 'minItems': return `must contain at least ${p.limit} item${p.limit === 1 ? '' : 's'}`;
    case 'maxItems': return `must contain at most ${p.limit} item${p.limit === 1 ? '' : 's'}`;
    case 'uniqueItems': return 'must not contain duplicate items';
    case 'multipleOf': return `must be a multiple of ${p.multipleOf}`;
    case 'oneOf': return 'must match exactly one schema in oneOf';
    case 'anyOf': return 'must match at least one schema in anyOf';
    case 'not': return 'must not match the schema in “not”';
    case 'patternProperties': return 'has a property that does not match the allowed pattern';
    default: return err.message || 'is invalid';
  }
}

/** Validate parsed JSON `data` against parsed JSON Schema `schema`. */
export function validateSchemaObject(schema: unknown, data: unknown, draft: SchemaDraft = 'draft-07'): SchemaValidationResult {
  const base: SchemaValidationResult = { valid: false, draft, errors: [] };
  if (schema === null || typeof schema !== 'object' || Array.isArray(schema)) {
    return { ...base, schemaError: 'The schema must be a JSON object (for example {"type":"object","properties":{…}}).' };
  }
  // A "$schema" declaration is authoritative: use the draft the schema was written for.
  const declared = (schema as any).$schema;
  if (typeof declared === 'string') {
    if (/2020-12/.test(declared)) draft = '2020-12';
    else if (/draft[-/]?0?7/i.test(declared)) draft = 'draft-07';
    base.draft = draft;
  }
  let validate: any;
  try {
    validate = getAjv(draft).compile(schema);
  } catch (e: any) {
    let msg = e?.message || 'Could not compile this schema.';
    if (/no schema with key or ref/.test(msg)) {
      msg += ' — the "$schema" value is not supported here. Only Draft-07 and Draft 2020-12 are bundled; remove or update the $schema field for older drafts.';
    }
    return { ...base, schemaError: msg };
  }
  const ok = Boolean(validate(data));
  const errors: SchemaValidationError[] = [];
  if (!ok && Array.isArray(validate.errors)) {
    for (const err of validate.errors) {
      const p = err.params || {};
      let path = err.instancePath || '';
      if (err.keyword === 'required' && p.missingProperty) path = joinPath(path, p.missingProperty);
      else if (err.keyword === 'additionalProperties' && p.additionalProperty) path = joinPath(path, p.additionalProperty);
      errors.push({ path: path || '/', message: humanMessage(err), keyword: err.keyword, schemaPath: err.schemaPath });
    }
    // de-duplicate identical path+message pairs (can happen with anyOf branches)
    const seen = new Set<string>();
    const uniq = errors.filter((e) => { const k = e.path + '|' + e.message; if (seen.has(k)) return false; seen.add(k); return true; });
    errors.length = 0;
    errors.push(...uniq);
  }
  const s: any = schema;
  const schemaInfo = {
    title: typeof s.title === 'string' ? s.title : undefined,
    type: typeof s.type === 'string' ? s.type : Array.isArray(s.type) ? s.type.join(' | ') : undefined,
    propertyCount: s.properties && typeof s.properties === 'object' ? Object.keys(s.properties).length : undefined,
    requiredCount: Array.isArray(s.required) ? s.required.length : undefined,
  };
  return { valid: ok, draft, errors, schemaInfo };
}

/** Parse both texts and validate. Returns field-level parse errors instead of throwing. */
export function validateJsonSchema(schemaText: string, dataText: string, draft: SchemaDraft = 'draft-07'): SchemaValidationResult {
  const base: SchemaValidationResult = { valid: false, draft, errors: [] };
  const st = (schemaText || '').trim();
  const dt = (dataText || '').trim();
  if (!st) return { ...base, schemaError: 'Paste a JSON Schema first.' };
  if (!dt) return { ...base, dataError: 'Paste the JSON data to validate.' };
  let schema: unknown;
  try { schema = JSON.parse(st); }
  catch (e: any) { return { ...base, schemaError: 'Schema is not valid JSON: ' + (e?.message || 'parse error') }; }
  let data: unknown;
  try { data = JSON.parse(dt); }
  catch (e: any) { return { ...base, dataError: 'Data is not valid JSON: ' + (e?.message || 'parse error') }; }
  return validateSchemaObject(schema, data, draft);
}

/** Return a minimal example payload that satisfies the schema (best effort, for the Fill example button). */
export function exampleFromSchema(schema: any, root: any = schema): unknown {
  if (!schema || typeof schema !== 'object') return null;
  if (typeof schema.$ref === 'string' && schema.$ref.startsWith('#/')) {
    let target: any = root;
    for (const seg of schema.$ref.slice(2).split('/')) {
      target = target?.[seg.replace(/~1/g, '/').replace(/~0/g, '~')];
    }
    const resolved = exampleFromSchema(target, root);
    if (resolved === null && target === undefined) return schema.$ref;
    return resolved;
  }
  if (schema.default !== undefined) return schema.default;
  if (schema.examples && Array.isArray(schema.examples) && schema.examples.length) return schema.examples[0];
  if (schema.example !== undefined) return schema.example;
  if (schema.enum && Array.isArray(schema.enum) && schema.enum.length) return schema.enum[0];
  if (schema.const !== undefined) return schema.const;
  if (Array.isArray(schema.allOf) && schema.allOf.length) {
    const merged: Record<string, unknown> = {};
    for (const part of schema.allOf) {
      const v = exampleFromSchema(part, root);
      if (v && typeof v === 'object' && !Array.isArray(v)) Object.assign(merged, v);
    }
    return merged;
  }
  const type = Array.isArray(schema.type) ? schema.type.find((t: string) => t !== 'null') : schema.type;
  if (type === 'object' || schema.properties) {
    const out: Record<string, unknown> = {};
    const props = schema.properties || {};
    const req: string[] = Array.isArray(schema.required) ? schema.required : [];
    const keys = Object.keys(props).length ? Object.keys(props) : req;
    for (const k of keys) out[k] = props[k] ? exampleFromSchema(props[k], root) : k;
    return out;
  }
  if (type === 'array') return schema.items ? [exampleFromSchema(schema.items, root)] : [];
  if (type === 'integer') return schema.minimum !== undefined ? schema.minimum : 1;
  if (type === 'number') return schema.minimum !== undefined ? schema.minimum : 1.5;
  if (type === 'boolean') return true;
  if (type === 'string') {
    if (schema.format === 'email') return 'user@example.com';
    if (schema.format === 'date') return '2025-01-15';
    if (schema.format === 'date-time') return '2025-01-15T09:30:00Z';
    if (schema.format === 'uri' || schema.format === 'url') return 'https://example.com';
    if (schema.format === 'uuid') return '00000000-0000-4000-8000-000000000000';
    return 'example';
  }
  return null;
}

// JSON → Rust serde structs. Pure functions, no DOM.

export type JsonToRustOptions = {
  /** Name of the root struct (also the item struct when the root JSON is an array of objects). Default "Root". */
  rootName?: string;
  /** Use #[serde(rename_all = "camelCase")] on structs instead of a rename attribute per field. Default true. */
  renameAll?: boolean;
  /** Emit pub fields and pub structs. Default true. */
  makePub?: boolean;
  /** Add #[serde(default, skip_serializing_if = "Option::is_none")] to Option fields. */
  skipNone?: boolean;
  /** Derive PartialEq as well. */
  partialEq?: boolean;
  indent?: string;
};

export type JsonToRustResult =
  | {
      ok: true;
      code: string;
      structs: string[];
      warnings: string[];
      stats: { lines: number; fields: number; structs: number };
    }
  | { ok: false; error: string };

type Shape = {
  kind: 'null' | 'boolean' | 'int' | 'long' | 'double' | 'string' | 'any' | 'array' | 'object';
  nullable?: boolean;
  item?: Shape;
  fields?: Map<string, Shape>;
};

const RUST_KEYWORDS = new Set([
  'as', 'async', 'await', 'break', 'const', 'continue', 'crate', 'dyn', 'else', 'enum', 'extern', 'false', 'fn', 'for',
  'if', 'impl', 'in', 'let', 'loop', 'match', 'mod', 'move', 'mut', 'pub', 'ref', 'return', 'self', 'Self', 'static',
  'struct', 'super', 'trait', 'true', 'type', 'unsafe', 'use', 'where', 'while', 'abstract', 'become', 'box', 'do',
  'final', 'macro', 'override', 'priv', 'typeof', 'unsized', 'virtual', 'yield', 'try', 'gen',
]);

const I64_MAX = 9223372036854775807n;
const I64_MIN = -9223372036854775808n;

function parseJsonLocated(input: string): { ok: true; value: unknown } | { ok: false; error: string } {
  const text = String(input ?? '').trim();
  if (!text) return { ok: false, error: 'Paste JSON first — for example {"id": 1, "name": "Ada"}.' };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (e: any) {
    const msg = String(e?.message || 'Invalid JSON');
    const posMatch = /position (\d+)/i.exec(msg);
    const lineColMatch = /line (\d+) column (\d+)/i.exec(msg);
    let where = '';
    if (lineColMatch) where = `line ${lineColMatch[1]}, column ${lineColMatch[2]}`;
    else if (posMatch) {
      const pos = Math.min(Number(posMatch[1]), text.length);
      const before = text.slice(0, pos);
      const line = before.split('\n').length;
      const col = pos - before.lastIndexOf('\n');
      where = `line ${line}, column ${col}`;
    }
    const clean = msg.replace(/\s*in JSON at position \d+.*$/i, '').replace(/\s*at line \d+ column \d+.*$/i, '');
    return { ok: false, error: `Invalid JSON${where ? ` at ${where}` : ''}: ${clean}.` };
  }
}

function inferShape(v: unknown, warnings: Set<string>, path: string): Shape {
  if (v === null) return { kind: 'null' };
  if (typeof v === 'boolean') return { kind: 'boolean' };
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) { warnings.add(`The number at ${path} is not finite (NaN/Infinity) — typed as f64.`); return { kind: 'double' }; }
    if (Number.isInteger(v)) {
      if (v <= Number.MAX_SAFE_INTEGER && v >= Number.MIN_SAFE_INTEGER) return { kind: 'int' };
      if (BigInt(v) <= I64_MAX && BigInt(v) >= I64_MIN) {
        warnings.add(`The integer at ${path} is larger than JavaScript can represent exactly (> 2^53), so the digits parsed may be rounded — typed as i64; send large IDs as JSON strings if the exact value matters.`);
        return { kind: 'long' };
      }
      warnings.add(`The integer at ${path} is larger than i64 — typed as f64; use a String or i128 if the exact digits matter.`);
      return { kind: 'double' };
    }
    return { kind: 'double' };
  }
  if (typeof v === 'string') return { kind: 'string' };
  if (Array.isArray(v)) {
    if (v.length === 0) return { kind: 'array', item: { kind: 'any' } };
    let item = inferShape(v[0], warnings, `${path}[0]`);
    for (let i = 1; i < v.length; i++) item = mergeShapes(item, inferShape(v[i], warnings, `${path}[${i}]`));
    return { kind: 'array', item };
  }
  const obj = v as Record<string, unknown>;
  const fields = new Map<string, Shape>();
  for (const k of Object.keys(obj)) fields.set(k, inferShape(obj[k], warnings, `${path}.${k}`));
  return { kind: 'object', fields };
}

function mergeShapes(a: Shape, b: Shape): Shape {
  if (a.kind === 'null' && b.kind === 'null') return { kind: 'null' };
  if (a.kind === 'null') return { ...b, nullable: true };
  if (b.kind === 'null') return { ...a, nullable: true };
  const nullable = Boolean(a.nullable || b.nullable);
  if (a.kind === b.kind) {
    if (a.kind === 'array') return { kind: 'array', nullable, item: mergeShapes(a.item as Shape, b.item as Shape) };
    if (a.kind === 'object') {
      const af = a.fields as Map<string, Shape>;
      const bf = b.fields as Map<string, Shape>;
      const fields = new Map<string, Shape>();
      for (const [k, v] of af) fields.set(k, bf.has(k) ? mergeShapes(v, bf.get(k) as Shape) : { ...v, nullable: true });
      for (const [k, v] of bf) if (!af.has(k)) fields.set(k, { ...v, nullable: true });
      return { kind: 'object', nullable, fields };
    }
    return { ...a, nullable };
  }
  const num = new Set(['int', 'long', 'double']);
  if (num.has(a.kind) && num.has(b.kind)) {
    const kinds = [a.kind, b.kind];
    const kind = kinds.includes('double') ? 'double' : kinds.includes('long') ? 'long' : 'int';
    return { kind: kind as Shape['kind'], nullable };
  }
  return { kind: 'any', nullable };
}

function canonical(s: Shape): string {
  switch (s.kind) {
    case 'array': return `[${canonical(s.item as Shape)}]${s.nullable ? '?' : ''}`;
    case 'object': {
      const parts = [...(s.fields as Map<string, Shape>).entries()].map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`);
      return `{${parts.join(',')}}${s.nullable ? '?' : ''}`;
    }
    default: return `${s.kind}${s.nullable ? '?' : ''}`;
  }
}

/* ---------------- naming ---------------- */

function words(key: string): string[] {
  return String(key)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
}

function capitalize(w: string): string {
  return w.charAt(0).toUpperCase() + w.slice(1);
}

function pascal(key: string, fallback = 'Model'): string {
  const ws = words(key);
  if (!ws.length) return fallback;
  let out = ws.map((w) => capitalize(w.toLowerCase())).join('');
  if (/^\d/.test(out)) out = 'N' + out;
  return out;
}

function singular(key: string): string {
  const w = key.toLowerCase();
  if (w.length > 3 && w.endsWith('ies')) return key.slice(0, -3) + 'y';
  if (/(ses|xes|zes|ches|shes)$/.test(w)) return key.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss') && w.length > 1) return key.slice(0, -1);
  return key;
}

/** JSON key → Rust snake_case field name (keywords get a trailing underscore). */
export function toSnakeCase(key: string): string {
  const ws = words(key);
  if (!ws.length) return 'field';
  let out = ws.map((w) => w.toLowerCase()).join('_');
  if (/^\d/.test(out)) out = 'f_' + out;
  if (RUST_KEYWORDS.has(out)) out += '_';
  return out;
}

function toCamelFromSnake(snake: string): string {
  const parts = snake.split('_').filter((p) => p.length > 0);
  if (!parts.length) return snake;
  return parts[0] + parts.slice(1).map(capitalize).join('');
}

function toStructName(key: string): string {
  let n = pascal(key);
  if (RUST_KEYWORDS.has(n)) n = n + 'Model';
  return n;
}

/* ---------------- generation ---------------- */

type Ctx = { makePub: boolean; skipNone: boolean; warnings: Set<string> };

function renderType(s: Shape, classOf: Map<Shape, string>, ctx: Ctx, keyHint: string): string {
  const nullable = Boolean(s.nullable) || s.kind === 'null';
  let base: string;
  switch (s.kind) {
    case 'null':
    case 'any':
      base = 'serde_json::Value';
      break;
    case 'boolean':
      base = 'bool';
      break;
    case 'int':
    case 'long':
      base = 'i64';
      break;
    case 'double':
      base = 'f64';
      break;
    case 'string':
      base = 'String';
      break;
    case 'object': {
      const name = classOf.get(s);
      if (!name) throw new Error('unregistered object shape for ' + keyHint);
      base = name;
      break;
    }
    case 'array': {
      const inner = renderType(s.item as Shape, classOf, ctx, singular(keyHint));
      base = `Vec<${inner}>`;
      break;
    }
  }
  return nullable ? `Option<${base}>` : base;
}

export function convertJsonToRust(input: string, options: JsonToRustOptions = {}): JsonToRustResult {
  const parsed = parseJsonLocated(input);
  if (!parsed.ok) return parsed;
  const indent = options.indent ?? '    ';
  const renameAll = options.renameAll !== false;
  const ctx: Ctx = { makePub: options.makePub !== false, skipNone: Boolean(options.skipNone), warnings: new Set() };
  const warnings = ctx.warnings;

  let rootName = toStructName((options.rootName || 'Root').trim() || 'Root');
  const rootShape = inferShape(parsed.value, warnings, '$');

  let rootObject: Shape;
  let leadingComment = '';
  if (rootShape.kind === 'object') {
    rootObject = { ...rootShape, nullable: false };
  } else if (rootShape.kind === 'array' && rootShape.item && rootShape.item.kind === 'object') {
    rootObject = { ...(rootShape.item as Shape), nullable: false };
    leadingComment = `// The root JSON value is an array — deserialize it as Vec<${rootName}> (serde_json::from_str::<Vec<${rootName}>>(json)).`;
  } else {
    return {
      ok: false,
      error: 'The root JSON value is not an object or an array of objects — paste a JSON object (or an array of objects) to generate Rust structs.',
    };
  }

  const classOf = new Map<Shape, string>();
  const canonToName = new Map<string, string>();
  const namesTaken = new Set<string>();
  const structOrder: { name: string; shape: Shape }[] = [];

  const register = (shape: Shape, suggested: string): string => {
    const existing = classOf.get(shape);
    if (existing) return existing;
    const canon = canonical(shape);
    const sameShape = canonToName.get(canon);
    if (sameShape) { classOf.set(shape, sameShape); return sameShape; }
    let name = suggested;
    let i = 2;
    while (namesTaken.has(name)) name = `${suggested}${i++}`;
    namesTaken.add(name);
    canonToName.set(canon, name);
    classOf.set(shape, name);
    structOrder.push({ name, shape });
    return name;
  };

  rootName = register(rootObject, rootName);
  for (let qi = 0; qi < structOrder.length; qi++) {
    const { shape } = structOrder[qi];
    for (const [key, child] of shape.fields as Map<string, Shape>) {
      if (child.kind === 'object') register(child, toStructName(key));
      else if (child.kind === 'array') {
        let item: Shape | undefined = child;
        let depth = 0;
        while (item && item.kind === 'array' && depth < 5) { item = item.item; depth++; }
        if (item && item.kind === 'object') register(item, toStructName(singular(key)));
      }
    }
  }

  const renamed: string[] = [];
  const structBlocks: string[] = [];
  let totalFields = 0;

  for (let si = 0; si < structOrder.length; si++) {
    const { name, shape } = structOrder[si];
    const used = new Set<string>();
    type Field = { key: string; field: string; type: string; attrs: string[] };
    const fields: Field[] = [];
    for (const [key, child] of shape.fields as Map<string, Shape>) {
      let field = toSnakeCase(key);
      if (used.has(field)) {
        let i = 2;
        while (used.has(`${field}_${i}`)) i++;
        field = `${field}_${i}`;
      }
      used.add(field);
      const type = renderType(child, classOf, ctx, key);
      let it: Shape | undefined = child;
      while (it && it.kind === 'array') it = it.item;
      if (it && it.kind === 'null') warnings.add(`Field “${key}” is null in the sample — typed as Option<serde_json::Value>; change it to the real type once you know it.`);
      if (it && it.kind === 'any' && canonical(it).indexOf('{') < 0) warnings.add(`Field “${key}” has mixed or unknown values in the sample — typed as serde_json::Value; replace it with the real type if you can.`);
      if (field !== key && field !== key.toLowerCase()) renamed.push(`${key} → ${field}`);
      const attrs: string[] = [];
      if (ctx.skipNone && type.startsWith('Option<')) attrs.push('#[serde(default, skip_serializing_if = "Option::is_none")]');
      fields.push({ key, field, type, attrs });
    }
    totalFields += fields.length;

    const needsCamel = renameAll && fields.some((f) => /[A-Z]/.test(f.key) && f.key === toCamelFromSnake(f.field) && f.key !== f.field);
    const lines: string[] = [];
    const derives = ['Debug', 'Clone', 'Serialize', 'Deserialize'];
    if (options.partialEq) derives.push('PartialEq');
    lines.push(`#[derive(${derives.join(', ')})]`);
    if (needsCamel) lines.push('#[serde(rename_all = "camelCase")]');
    lines.push(`${ctx.makePub ? 'pub ' : ''}struct ${name} {`);
    for (const f of fields) {
      for (const a of f.attrs) lines.push(`${indent}${a}`);
      // rename_all camelCase covers plain snake_case → camelCase keys; keyword fields (type_) and
      // odd keys always get an explicit rename so the wire name is never left to a rule.
      const camelCovers = needsCamel && !f.field.endsWith('_') && f.key === toCamelFromSnake(f.field);
      if (!camelCovers && f.key !== f.field) lines.push(`${indent}#[serde(rename = ${JSON.stringify(f.key)})]`);
      lines.push(`${indent}${ctx.makePub ? 'pub ' : ''}${f.field}: ${f.type},`);
    }
    lines.push('}');
    structBlocks.push(lines.join('\n'));
  }

  const out: string[] = [];
  if (leadingComment) { out.push(leadingComment); out.push(''); }
  out.push('use serde::{Deserialize, Serialize};');
  out.push('');
  out.push(structBlocks.join('\n\n'));
  const code = out.join('\n') + '\n';

  if (renamed.length && !renameAll) {
    warnings.add(`Keys renamed to snake_case fields: ${renamed.join(', ')}.`);
  }

  return {
    ok: true,
    code,
    structs: structOrder.map((s) => s.name),
    warnings: [...warnings],
    stats: { lines: code.split('\n').length - 1, fields: totalFields, structs: structOrder.length },
  };
}
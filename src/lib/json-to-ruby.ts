// JSON → Ruby: Hash literals or plain classes with attr_accessor, initialize(attrs) and to_h.
// Pure functions, no DOM.

export type JsonToRubyOptions = {
  /** 'hash' (Hash / Array literal) or 'class' (Ruby classes with attr_accessor and initialize). */
  style?: 'hash' | 'class';
  /** Class mode: root class name. Hash mode: variable name (default "data" → data = { … }). */
  rootName?: string;
  /** Hash mode: use symbol keys (:id => …) instead of string keys ("id" => …). */
  symbolKeys?: boolean;
  /** Class mode: optional module wrapper, e.g. Models → module Models … end */
  moduleName?: string;
  indent?: string;
};

export type JsonToRubyResult =
  | {
      ok: true;
      code: string;
      style: 'hash' | 'class';
      classes: string[];
      warnings: string[];
      stats: { lines: number; fields: number; classes: number };
    }
  | { ok: false; error: string };

type Shape = {
  kind: 'null' | 'boolean' | 'int' | 'long' | 'double' | 'string' | 'any' | 'array' | 'object';
  nullable?: boolean;
  item?: Shape;
  fields?: Map<string, Shape>;
};

const RUBY_KEYWORDS = new Set([
  'BEGIN', 'END', 'alias', 'and', 'begin', 'break', 'case', 'class', 'def', 'defined?', 'do', 'else', 'elsif', 'end',
  'ensure', 'false', 'for', 'if', 'in', 'module', 'next', 'nil', 'not', 'or', 'redo', 'rescue', 'retry', 'return',
  'self', 'super', 'then', 'true', 'undef', 'unless', 'until', 'when', 'while', 'yield', '__FILE__', '__LINE__',
  '__ENCODING__',
]);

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
    if (!Number.isFinite(v)) { warnings.add(`The number at ${path} is not finite (NaN/Infinity) — written as nil.`); return { kind: 'null' }; }
    if (Number.isInteger(v)) return { kind: Math.abs(v) > Number.MAX_SAFE_INTEGER ? 'long' : 'int' };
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
      const fields = new Map<string, Shape>(a.fields);
      for (const [k, v] of b.fields as Map<string, Shape>) fields.set(k, fields.has(k) ? mergeShapes(fields.get(k) as Shape, v) : v);
      return { kind: 'object', nullable, fields };
    }
    return { ...a, nullable };
  }
  const num = new Set(['int', 'long', 'double']);
  if (num.has(a.kind) && num.has(b.kind)) {
    return { kind: a.kind === 'double' || b.kind === 'double' ? 'double' : 'long', nullable };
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

/** JSON key → Ruby snake_case identifier (keywords get a trailing underscore). */
export function toRubySnake(key: string): string {
  const ws = words(key);
  if (!ws.length) return 'field';
  let out = ws.map((w) => w.toLowerCase()).join('_');
  if (/^\d/.test(out)) out = 'f_' + out;
  if (RUBY_KEYWORDS.has(out)) out += '_';
  return out;
}

function toClassName(key: string): string {
  let n = pascal(key);
  if (RUBY_KEYWORDS.has(n)) n = n + 'Model';
  return n;
}

/* ---------------- Ruby literals ---------------- */

/** Double-quoted Ruby string literal with escapes (also escapes #{ interpolation). */
export function rubyString(s: string): string {
  let out = '"';
  for (const ch of s) {
    const code = ch.codePointAt(0) as number;
    if (ch === '\\') out += '\\\\';
    else if (ch === '"') out += '\\"';
    else if (ch === '\n') out += '\\n';
    else if (ch === '\r') out += '\\r';
    else if (ch === '\t') out += '\\t';
    else if (ch === '\u0000') out += '\\0';
    else if (code < 0x20 || code === 0x7f) out += '\\x' + code.toString(16).padStart(2, '0');
    else out += ch;
  }
  out += '"';
  // Neutralise interpolation: "#{", "#$", "#@" → "\#…"
  return out.replace(/#(?=[{$@])/g, '\\#');
}

function rubyKey(key: string, symbolKeys: boolean): string {
  if (!symbolKeys) return rubyString(key);
  if (/^[A-Za-z_][A-Za-z0-9_]*[?!]?$/.test(key) && !RUBY_KEYWORDS.has(key)) return `:${key}`;
  return `:"${key.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function rubyNumber(v: number): string {
  if (!Number.isFinite(v)) return 'nil';
  if (Object.is(v, -0)) return '0';
  return String(v);
}

function isPrimitive(s: Shape): boolean {
  return s.kind !== 'object' && !(s.kind === 'array' && !isPrimitive(s.item as Shape));
}

function renderDynamic(v: unknown, opts: { indent: string; level: number; symbolKeys: boolean }): string {
  const w = new Set<string>();
  const shape = inferShape(v, w, '$');
  return renderLiteral(v, shape, opts);
}

function renderLiteral(v: unknown, shape: Shape, opts: { indent: string; level: number; symbolKeys: boolean }): string {
  const { indent, level, symbolKeys } = opts;
  switch (shape.kind) {
    case 'null': return 'nil';
    case 'boolean': return v ? 'true' : 'false';
    case 'int':
    case 'long':
    case 'double': return rubyNumber(v as number);
    case 'string': return rubyString(v as string);
    case 'any': return renderDynamic(v, opts);
    case 'array': {
      const arr = v as unknown[];
      const item = shape.item as Shape;
      if (arr.length === 0) return '[]';
      if (isPrimitive(item)) {
        const parts = arr.map((x) => renderLiteral(x, item, { ...opts, level: level + 1 }));
        const inline = '[' + parts.join(', ') + ']';
        if (inline.length <= 72) return inline;
        const pad = indent.repeat(level + 1);
        return `[\n${parts.map((p) => `${pad}${p},`).join('\n')}\n${indent.repeat(level)}]`;
      }
      const pad = indent.repeat(level + 1);
      const parts = arr.map((x) => `${pad}${renderLiteral(x, item, { ...opts, level: level + 1 })},`);
      return `[\n${parts.join('\n')}\n${indent.repeat(level)}]`;
    }
    case 'object': {
      const obj = v as Record<string, unknown>;
      const keys = Object.keys(obj);
      if (keys.length === 0) return '{}';
      const pad = indent.repeat(level + 1);
      const lines = keys.map((k) => {
        const child = (shape.fields as Map<string, Shape>).get(k) as Shape;
        return `${pad}${rubyKey(k, symbolKeys)} => ${renderLiteral(obj[k], child, { ...opts, level: level + 1 })},`;
      });
      return `{\n${lines.join('\n')}\n${indent.repeat(level)}}`;
    }
  }
}

export function convertJsonToRuby(input: string, options: JsonToRubyOptions = {}): JsonToRubyResult {
  const parsed = parseJsonLocated(input);
  if (!parsed.ok) return parsed;
  const style: 'hash' | 'class' = options.style === 'class' ? 'class' : 'hash';
  const indent = options.indent ?? '  ';
  const warnings = new Set<string>();
  const rootShape = inferShape(parsed.value, warnings, '$');
  const rootNameRaw = (options.rootName || '').trim();

  if (style === 'hash') {
    const varName = rootNameRaw || 'data';
    if (!/^[a-z_][A-Za-z0-9_]*$/.test(varName) || RUBY_KEYWORDS.has(varName)) {
      return { ok: false, error: `“${varName}” is not a valid Ruby variable name — use lowercase letters, digits and underscores (e.g. data or payload).` };
    }
    const value = renderLiteral(parsed.value, rootShape, { indent, level: 0, symbolKeys: Boolean(options.symbolKeys) });
    const code = `${varName} = ${value}\n`;
    return {
      ok: true,
      code,
      style,
      classes: [],
      warnings: [...warnings],
      stats: { lines: code.split('\n').length - 1, fields: rootShape.kind === 'object' ? (rootShape.fields as Map<string, Shape>).size : 0, classes: 0 },
    };
  }

  // class mode
  let rootName = toClassName(rootNameRaw || 'Data');
  let rootObject: Shape;
  let leadingComment = '';
  if (rootShape.kind === 'object') {
    rootObject = { ...rootShape, nullable: false };
  } else if (rootShape.kind === 'array' && rootShape.item && rootShape.item.kind === 'object') {
    rootObject = { ...(rootShape.item as Shape), nullable: false };
    leadingComment = `# The root JSON value is an array — wrap each item with ${rootName}.new(item).`;
  } else {
    return {
      ok: false,
      error: 'The root JSON value is not an object or an array of objects — paste a JSON object (or an array of objects) to generate Ruby classes.',
    };
  }

  const classOf = new Map<Shape, string>();
  const canonToName = new Map<string, string>();
  const namesTaken = new Set<string>();
  const classOrder: { name: string; shape: Shape }[] = [];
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
    classOrder.push({ name, shape });
    return name;
  };
  rootName = register(rootObject, rootName);
  for (let qi = 0; qi < classOrder.length; qi++) {
    const { shape } = classOrder[qi];
    for (const [key, child] of shape.fields as Map<string, Shape>) {
      if (child.kind === 'object') register(child, toClassName(key));
      else if (child.kind === 'array') {
        let item: Shape | undefined = child;
        let depth = 0;
        while (item && item.kind === 'array' && depth < 5) { item = item.item; depth++; }
        if (item && item.kind === 'object') register(item, toClassName(singular(key)));
      }
    }
  }

  const convertExpr = (expr: string, shape: Shape, nullable: boolean): string => {
    if (shape.kind === 'object') {
      const cls = classOf.get(shape) as string;
      return nullable ? `(${expr}.nil? ? nil : ${cls}.new(${expr}))` : `${cls}.new(${expr})`;
    }
    if (shape.kind === 'array') {
      const item = shape.item as Shape;
      if (item.kind === 'object' || (item.kind === 'array' && containsObject(item))) {
        return `(${expr} || []).map { |item| ${convertExpr('item', item, Boolean(item.nullable) || item.kind === 'null')} }`;
      }
      return expr;
    }
    return expr;
  };

  const containsObject = (s: Shape): boolean => {
    if (s.kind === 'object') return true;
    if (s.kind === 'array' && s.item) return containsObject(s.item);
    return false;
  };

  const toHExpr = (varExpr: string, shape: Shape): string => {
    if (shape.kind === 'object') return `${varExpr}&.to_h`;
    if (shape.kind === 'array') {
      const item = shape.item as Shape;
      if (item.kind === 'object') return `${varExpr}&.map(&:to_h)`;
      if (item.kind === 'array' && containsObject(item)) return `${varExpr}&.map { |row| row.map(&:to_h) }`;
      return varExpr;
    }
    return varExpr;
  };

  let totalFields = 0;
  const classBlocks: string[] = [];
  let anonCounter = 0;

  for (let ci = 0; ci < classOrder.length; ci++) {
    const { name, shape } = classOrder[ci];
    const used = new Set<string>();
    type Field = { key: string; name: string; shape: Shape; attrs: string[] };
    const fields: Field[] = [];
    for (const [key, child] of shape.fields as Map<string, Shape>) {
      let fname = toRubySnake(key);
      if (used.has(fname)) {
        let i = 2;
        while (used.has(`${fname}_${i}`)) i++;
        fname = `${fname}_${i}`;
      }
      used.add(fname);
      let it: Shape | undefined = child;
      while (it && it.kind === 'array') it = it.item;
      if (it && it.kind === 'null') warnings.add(`Field “${key}” is null in the sample — kept as nil; nothing more can be inferred.`);
      if (it && it.kind === 'any' && !containsObject(it) && canonical(it).indexOf('{') < 0) warnings.add(`Field “${key}” has mixed or unknown values in the sample — stored as-is.`);
      fields.push({ key, name: fname, shape: child, attrs: [] });
    }
    totalFields += fields.length;

    const I = indent;
    const lines: string[] = [];
    lines.push(`class ${name}`);
    if (fields.length) lines.push(`${I}attr_accessor ${fields.map((f) => `:${f.name}`).join(', ')}`);
    lines.push('');
    lines.push(`${I}def initialize(attrs = {})`);
    lines.push(`${I}${I}attrs = (attrs || {}).transform_keys(&:to_s)`);
    if (!fields.length) lines.push(`${I}${I}# no fields in the sample`);
    for (const f of fields) {
      const read = `attrs[${rubyString(f.key)}]`;
      lines.push(`${I}${I}@${f.name} = ${convertExpr(read, f.shape, Boolean(f.shape.nullable) || f.shape.kind === 'null')}`);
    }
    lines.push(`${I}end`);
    lines.push('');
    lines.push(`${I}def to_h`);
    if (!fields.length) {
      lines.push(`${I}${I}{}`);
    } else {
      lines.push(`${I}${I}{`);
      for (const f of fields) lines.push(`${I}${I}${I}${rubyString(f.key)} => ${toHExpr('@' + f.name, f.shape)},`);
      lines.push(`${I}${I}}`);
    }
    lines.push(`${I}end`);
    lines.push('end');
    classBlocks.push(lines.join('\n'));
  }

  const out: string[] = [];
  if (leadingComment) { out.push(leadingComment); out.push(''); }
  let body = classBlocks.join('\n\n');
  const mod = (options.moduleName || '').trim();
  if (mod) {
    const parts = mod.split('::').filter(Boolean);
    if (parts.some((p) => !/^[A-Z][A-Za-z0-9_]*$/.test(p))) return { ok: false, error: `“${mod}” is not a valid Ruby module name — use CamelCase such as Models or MyApp::Models.` };
    const indented = body.split('\n').map((l) => (l ? indent + l : l)).join('\n');
    body = parts.map((p) => `module ${p}\n`).join('') + indented + '\n' + parts.map(() => 'end').join('\n');
  }
  out.push(body);
  const code = out.join('\n') + '\n';

  return {
    ok: true,
    code,
    style,
    classes: classOrder.map((c) => c.name),
    warnings: [...warnings],
    stats: { lines: code.split('\n').length - 1, fields: totalFields, classes: classOrder.length },
  };
}
// JSON → Java: Java records, plain POJO classes (getters/setters) or Lombok @Data classes.
// Pure functions, no DOM.

export type JsonToJavaOptions = {
  /** 'record' (Java 16+), 'class' (POJO with getters and setters) or 'lombok' (@Data class). */
  style?: 'record' | 'class' | 'lombok';
  /** Name of the top-level class (also used for the item class when the root JSON is an array of objects). Default "Root". */
  rootName?: string;
  /** Optional package declaration, e.g. com.example.model. */
  packageName?: string;
  /** Add Jackson @JsonProperty annotations where the JSON key differs from the Java field name. */
  jackson?: boolean;
  /** Use wrapper types (Integer, Long, Double, Boolean) instead of primitives. Default true. */
  boxed?: boolean;
  /** Use BigDecimal for decimal numbers instead of double/Double. */
  bigDecimal?: boolean;
  /** Lombok mode: also add @Builder. */
  builder?: boolean;
  indent?: string;
};

export type JsonToJavaResult =
  | {
      ok: true;
      code: string;
      style: 'record' | 'class' | 'lombok';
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

const JAVA_KEYWORDS = new Set([
  'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'const', 'continue', 'default',
  'do', 'double', 'else', 'enum', 'extends', 'final', 'finally', 'float', 'for', 'goto', 'if', 'implements', 'import',
  'instanceof', 'int', 'interface', 'long', 'native', 'new', 'package', 'private', 'protected', 'public', 'return',
  'short', 'static', 'strictfp', 'super', 'switch', 'synchronized', 'this', 'throw', 'throws', 'transient', 'try',
  'void', 'volatile', 'while', 'true', 'false', 'null', 'var', 'record', 'sealed', 'permits', 'yield',
]);

const INT_MIN = -2147483648;
const INT_MAX = 2147483647;
const LONG_MAX = 9223372036854775807n;
const LONG_MIN = -9223372036854775808n;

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

/* ---------------- shape inference ---------------- */

function inferShape(v: unknown, warnings: Set<string>, path: string): Shape {
  if (v === null) return { kind: 'null' };
  if (typeof v === 'boolean') return { kind: 'boolean' };
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) { warnings.add(`The number at ${path} is not finite (NaN/Infinity) — typed as double.`); return { kind: 'double' }; }
    if (Number.isInteger(v)) {
      if (v >= INT_MIN && v <= INT_MAX) return { kind: 'int' };
      if (BigInt(v) <= LONG_MAX && BigInt(v) >= LONG_MIN) {
        if (v > Number.MAX_SAFE_INTEGER || v < Number.MIN_SAFE_INTEGER) {
          warnings.add(`The integer at ${path} is larger than JavaScript can represent exactly (> 2^53), so the digits parsed may be rounded — typed as Long; send large IDs as JSON strings if the exact value matters.`);
        }
        return { kind: 'long' };
      }
      warnings.add(`The integer at ${path} is larger than Java long — typed as double; consider BigDecimal or String if the exact digits matter.`);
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
  let out = ws.map(capitalize).join('');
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

export function toCamelCase(key: string): string {
  const ws = words(key);
  if (!ws.length) return 'field';
  let out = ws[0].toLowerCase() + ws.slice(1).map(capitalize).join('');
  if (/^\d/.test(out)) out = 'f' + out;
  if (JAVA_KEYWORDS.has(out)) out += '_';
  return out;
}

function toPascalFromKey(key: string): string {
  let name = pascal(key);
  if (JAVA_KEYWORDS.has(name.toLowerCase())) name = name + 'Model';
  return name;
}

/* ---------------- generation ---------------- */

type Ctx = {
  style: 'record' | 'class' | 'lombok';
  boxed: boolean;
  bigDecimal: boolean;
  jackson: boolean;
  indent: string;
  warnings: Set<string>;
};

function renderType(s: Shape, classOf: Map<Shape, string>, ctx: Ctx, keyForNaming: string): string {
  const nullable = Boolean(s.nullable) || s.kind === 'null';
  const wrap = ctx.boxed || nullable;
  switch (s.kind) {
    case 'null':
    case 'any':
      return 'Object';
    case 'boolean':
      return wrap ? 'Boolean' : 'boolean';
    case 'int':
      return wrap ? 'Integer' : 'int';
    case 'long':
      return wrap ? 'Long' : 'long';
    case 'double':
      return ctx.bigDecimal ? 'BigDecimal' : wrap ? 'Double' : 'double';
    case 'string':
      return 'String';
    case 'object': {
      const name = classOf.get(s);
      if (!name) throw new Error('unregistered object shape for ' + keyForNaming);
      return name;
    }
    case 'array': {
      const item = s.item as Shape;
      const inner = renderType(item, classOf, ctx, singular(keyForNaming));
      return `List<${inner}>`;
    }
  }
}

export function convertJsonToJava(input: string, options: JsonToJavaOptions = {}): JsonToJavaResult {
  const parsed = parseJsonLocated(input);
  if (!parsed.ok) return parsed;
  const style: 'record' | 'class' | 'lombok' = options.style === 'class' || options.style === 'lombok' ? options.style : 'record';
  const indent = options.indent ?? '    ';
  const warnings = new Set<string>();
  const ctx: Ctx = {
    style,
    boxed: options.boxed !== false,
    bigDecimal: Boolean(options.bigDecimal),
    jackson: Boolean(options.jackson),
    indent,
    warnings,
  };

  const rootNameRaw = (options.rootName || 'Root').trim() || 'Root';
  let rootName = pascal(rootNameRaw, 'Root');
  const rootShape = inferShape(parsed.value, warnings, '$');

  let rootObject: Shape;
  let leadingComment = '';
  let aliasNote = '';
  if (rootShape.kind === 'object') {
    rootObject = rootShape;
    rootObject = { ...rootObject, nullable: false };
  } else if (rootShape.kind === 'array' && rootShape.item && rootShape.item.kind === 'object') {
    rootObject = { ...(rootShape.item as Shape), nullable: false };
    leadingComment = `// The root JSON value is an array — deserialize it as List<${rootName}> (e.g. with Jackson’s TypeReference).`;
  } else {
    return {
      ok: false,
      error: 'The root JSON value is not an object or an array of objects — paste a JSON object (or an array of objects) to generate Java classes.',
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

  // BFS registration so parent classes come first.
  rootName = register(rootObject, rootName);
  for (let qi = 0; qi < classOrder.length; qi++) {
    const { shape } = classOrder[qi];
    for (const [key, child] of shape.fields as Map<string, Shape>) {
      if (child.kind === 'object') {
        register(child, toPascalFromKey(key));
      } else if (child.kind === 'array') {
        let item: Shape | undefined = child;
        let depth = 0;
        while (item && item.kind === 'array' && depth < 5) { item = item.item; depth++; }
        if (item && item.kind === 'object') register(item, toPascalFromKey(singular(key)));
      }
    }
  }

  const renamedKeys = new Map<string, { from: string; to: string }>();
  const fieldNameOf = (key: string, used: Set<string>): string => {
    let name = toCamelCase(key);
    if (used.has(name)) {
      let i = 2;
      while (used.has(`${name}${i}`)) i++;
      name = `${name}${i}`;
    }
    used.add(name);
    if (name !== key) renamedKeys.set(key, { from: key, to: name });
    return name;
  };

  const imports = new Set<string>();
  if (ctx.bigDecimal) imports.add('java.math.BigDecimal');
  if (ctx.jackson) imports.add('com.fasterxml.jackson.annotation.JsonProperty');
  if (style === 'lombok') {
    imports.add('lombok.Data');
    imports.add('lombok.NoArgsConstructor');
    imports.add('lombok.AllArgsConstructor');
    if (options.builder) imports.add('lombok.Builder');
  }

  type FieldLine = { origKey: string; name: string; type: string; nullable: boolean; lines: string[] };

  const buildFields = (shape: Shape): FieldLine[] => {
    const used = new Set<string>();
    const out: FieldLine[] = [];
    for (const [key, child] of shape.fields as Map<string, Shape>) {
      const name = fieldNameOf(key, used);
      const type = renderType(child, classOf, ctx, key);
      if (type.includes('List<')) imports.add('java.util.List');
      let it: Shape | undefined = child;
      while (it && it.kind === 'array') it = it.item;
      if (it && it.kind === 'null') warnings.add(`Field “${key}” is null in the sample — typed as Object; change it to the real type once you know it.`);
      if (it && it.kind === 'any') {
        const canon = canonical(it);
        if (!canon.includes('{')) warnings.add(`Field “${key}” has mixed or unknown values in the sample — typed as Object; replace it with the real type if you can.`);
      }
      const lines: string[] = [];
      const needsRename = ctx.jackson && name !== key;
      if (needsRename) lines.push(`@JsonProperty(${JSON.stringify(key)})`);
      out.push({ origKey: key, name, type, nullable: Boolean(child.nullable) || child.kind === 'null', lines });
    }
    return out;
  };

  const blocks: string[] = [];
  let totalFields = 0;

  for (let ci = 0; ci < classOrder.length; ci++) {
    const { name, shape } = classOrder[ci];
    const isRoot = ci === 0;
    const fields = buildFields(shape);
    totalFields += fields.length;
    const I = indent;
    if (style === 'record') {
      const lines: string[] = [];
      lines.push(`${isRoot ? 'public ' : ''}record ${name}(`);
      fields.forEach((f, idx) => {
        const comma = idx < fields.length - 1 ? ',' : '';
        if (f.lines.length) {
          for (const ann of f.lines) lines.push(`${I}${ann}`);
          lines.push(`${I}${f.type} ${f.name}${comma}`);
        } else {
          lines.push(`${I}${f.type} ${f.name}${comma}`);
        }
      });
      lines.push(') {}');
      blocks.push(lines.join('\n'));
    } else {
      const lines: string[] = [];
      if (style === 'lombok') {
        lines.push('@Data');
        lines.push('@NoArgsConstructor');
        lines.push('@AllArgsConstructor');
        if (options.builder) lines.push('@Builder');
      }
      lines.push(`${isRoot ? 'public ' : ''}class ${name} {`);
      if (style === 'class') {
        if (fields.length) lines.push('');
        for (const f of fields) {
          for (const ann of f.lines) lines.push(`${I}${ann}`);
          lines.push(`${I}private ${f.type} ${f.name};`);
        }
        lines.push('');
        lines.push(`${I}public ${name}() {`);
        lines.push(`${I}}`);
        for (const f of fields) {
          const cap = f.name.charAt(0).toUpperCase() + f.name.slice(1);
          const isPrimitiveBool = f.type === 'boolean';
          lines.push('');
          lines.push(`${I}public ${f.type} ${isPrimitiveBool ? 'is' : 'get'}${cap}() {`);
          lines.push(`${I}${I}return ${f.name};`);
          lines.push(`${I}}`);
          lines.push('');
          lines.push(`${I}public void set${cap}(${f.type} ${f.name}) {`);
          lines.push(`${I}${I}this.${f.name} = ${f.name};`);
          lines.push(`${I}}`);
        }
      } else {
        lines.push('');
        for (const f of fields) {
          for (const ann of f.lines) lines.push(`${I}${ann}`);
          lines.push(`${I}private ${f.type} ${f.name};`);
        }
      }
      lines.push('}');
      blocks.push(lines.join('\n'));
    }
  }

  const out: string[] = [];
  if (leadingComment) { out.push(leadingComment); out.push(''); }
  const pkg = (options.packageName || '').trim().replace(/;$/, '');
  if (pkg) {
    if (!/^[A-Za-z_][\w]*(\.[A-Za-z_][\w]*)*$/.test(pkg)) {
      return { ok: false, error: `“${options.packageName}” is not a valid Java package name — use dot-separated identifiers such as com.example.model.` };
    }
    out.push(`package ${pkg};`);
    out.push('');
  }
  if (imports.size) {
    const list = [...imports].sort((a, b) => {
      const aj = a.startsWith('java.') ? 0 : 1;
      const bj = b.startsWith('java.') ? 0 : 1;
      return aj !== bj ? aj - bj : a.localeCompare(b);
    });
    for (const imp of list) out.push(`import ${imp};`);
    out.push('');
  }
  out.push(blocks.join('\n\n'));
  const code = out.join('\n') + '\n';

  if (aliasNote) warnings.add(aliasNote);
  for (const { from, to } of renamedKeys.values()) {
    if (to !== from && !ctx.jackson) warnings.add(`Key “${from}” → field “${to}” (renamed to a valid Java identifier; enable Jackson annotations to map the original key automatically).`);
  }

  return {
    ok: true,
    code,
    style,
    classes: classOrder.map((c) => c.name),
    warnings: [...warnings],
    stats: { lines: code.split('\n').length - 1, fields: totalFields, classes: classOrder.length },
  };
}
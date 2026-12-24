// JSON → PHP: associative arrays (short [] or array()) and typed DTO classes with fromArray()/toArray().
// Pure functions, no DOM.

export type JsonToPhpOptions = {
  style?: 'array' | 'class';
  /** Class name for the root object in class mode. Default "Data" (auto-suffixed from root key names if given). */
  rootName?: string;
  /** Use short array syntax [] (default true) or legacy array(). */
  shortArray?: boolean;
  /** In array mode wrap in `$data = …;` (default "$data"). Pass "" for the bare expression. */
  wrapVariable?: string;
  /** Class mode: add declare(strict_types=1);. Default true. */
  strictTypes?: boolean;
  /** Class mode: optional namespace, e.g. App\\Dto. */
  namespace?: string;
  indent?: string;
};

export type JsonToPhpResult =
  | { ok: true; code: string; style: 'array' | 'class'; classes: string[]; warnings: string[]; stats: { lines: number; properties: number; classes: number } }
  | { ok: false; error: string };

const PHP_INT_MAX = 9223372036854775807;
const PHP_INT_MIN = -9223372036854775808;
const RESERVED_WORDS = new Set([
  'abstract', 'and', 'array', 'as', 'break', 'callable', 'case', 'catch', 'class', 'clone', 'const', 'continue', 'declare',
  'default', 'die', 'do', 'echo', 'else', 'elseif', 'empty', 'enddeclare', 'endfor', 'endforeach', 'endif', 'endswitch',
  'endwhile', 'enum', 'eval', 'exit', 'extends', 'false', 'final', 'finally', 'fn', 'for', 'foreach', 'function', 'global',
  'goto', 'if', 'implements', 'include', 'include_once', 'instanceof', 'insteadof', 'interface', 'isset', 'list', 'match',
  'namespace', 'new', 'null', 'or', 'print', 'private', 'protected', 'public', 'readonly', 'require', 'require_once', 'return',
  'static', 'switch', 'throw', 'trait', 'true', 'try', 'unset', 'use', 'var', 'while', 'xor', 'yield', 'int', 'float',
  'string', 'bool', 'void', 'iterable', 'object', 'mixed', 'never', 'self', 'parent', 'this',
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

function phpSingle(s: string): string {
  return "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
}

/** PHP string literal: single-quoted normally, double-quoted when control characters are present. */
export function phpString(s: string): string {
  if (/[\x00-\x1f\x7f]/.test(s)) {
    const body = s
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\$/g, '\\$')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/\t/g, '\\t')
      .replace(/[\x00-\x1f\x7f]/g, (c) => '\\x' + c.charCodeAt(0).toString(16).padStart(2, '0'));
    return `"${body}"`;
  }
  return phpSingle(s);
}

function phpKey(k: string): { key: string; isInt: boolean } {
  if (/^(0|-?[1-9]\d*)$/.test(k)) {
    const n = Number(k);
    if (Number.isSafeInteger(n)) return { key: String(n), isInt: true };
  }
  return { key: phpString(k), isInt: false };
}

function phpNumber(v: number, warnings: Set<string>): string {
  if (!Number.isFinite(v)) return 'null';
  if (Number.isInteger(v)) {
    if (v > PHP_INT_MAX || v < PHP_INT_MIN) {
      warnings.add('A number is larger than PHP can hold as an integer (PHP_INT_MAX) — it was written as a string to avoid overflow.');
      return phpSingle(String(v));
    }
    if (Math.abs(v) > Number.MAX_SAFE_INTEGER) {
      warnings.add('A number is larger than JavaScript can represent exactly (> 2^53). PHP gets the rounded value — quote it in the JSON if the exact digits matter (IDs, order numbers).');
    }
    return String(v === 0 ? 0 : v);
  }
  return String(v);
}

function toArrayValue(v: unknown, opts: { indent: string; shortArray: boolean; level: number; warnings: Set<string>; path: string }): string {
  const { indent, shortArray, level, warnings, path } = opts;
  if (v === null) return 'null';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return phpNumber(v, warnings);
  if (typeof v === 'string') return phpString(v);
  if (Array.isArray(v)) {
    if (v.length === 0) return '[]';
    const pad = indent.repeat(level + 1);
    const close = indent.repeat(level);
    const open = shortArray ? '[' : 'array(';
    const end = shortArray ? ']' : ')';
    const lines = v.map((item, i) => `${pad}${toArrayValue(item, { ...opts, level: level + 1, path: `${path}[${i}]` })},`);
    return `${open}\n${lines.join('\n')}\n${close}${end}`;
  }
  const obj = v as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length === 0) {
    warnings.add(`An empty object{} at ${path} became an empty PHP array []. PHP arrays cannot tell an empty map from an empty list.`);
    return '[]';
  }
  const pad = indent.repeat(level + 1);
  const close = indent.repeat(level);
  const open = shortArray ? '[' : 'array(';
  const end = shortArray ? ']' : ')';
  const lines = keys.map((k) => {
    const { key } = phpKey(k);
    return `${pad}${key} => ${toArrayValue(obj[k], { ...opts, level: level + 1, path: `${path}.${k}` })},`;
  });
  return `${open}\n${lines.join('\n')}\n${close}${end}`;
}

/** Convert any JSON value into a PHP array expression. */
export function toPhpArray(value: unknown, opts: { indent?: string; shortArray?: boolean } = {}): string {
  const warnings = new Set<string>();
  return toArrayValue(value, { indent: opts.indent ?? '    ', shortArray: opts.shortArray !== false, level: 0, warnings, path: '$' });
}

/* ---------------- DTO classes ---------------- */

type PNode =
  | { t: 'string' | 'int' | 'float' | 'bool' | 'any' | 'null' }
  | { t: 'array'; of: PNode }
  | { t: 'object'; fields: PField[] };
type PField = { key: string; node: PNode; optional: boolean };
type PNodeN = PNode & { nullable?: boolean };

function inferPhp(v: unknown): PNodeN {
  if (v === null) return { t: 'null', nullable: true };
  if (typeof v === 'string') return { t: 'string' };
  if (typeof v === 'number') return { t: Number.isInteger(v) ? 'int' : 'float' };
  if (typeof v === 'boolean') return { t: 'bool' };
  if (Array.isArray(v)) {
    if (!v.length) return { t: 'array', of: { t: 'any' } };
    let of: PNode = inferPhp(v[0]);
    for (let i = 1; i < v.length; i++) of = mergePhp(of, inferPhp(v[i]));
    return { t: 'array', of };
  }
  const o = v as Record<string, unknown>;
  return { t: 'object', fields: Object.keys(o).map((key) => ({ key, node: inferPhp(o[key]), optional: false })) };
}

function stripNullable(n: PNodeN): PNode {
  const c: any = { ...n };
  delete c.nullable;
  if (c.t === 'object') c.fields = c.fields.map((f: PField) => ({ ...f, node: stripNullable(f.node as PNodeN) }));
  if (c.t === 'array') c.of = stripNullable(c.of as PNodeN);
  return c as PNode;
}

function mergePhp(a: PNodeN, b: PNodeN): PNodeN {
  const nullable = Boolean(a.nullable || b.nullable);
  if (a.t === 'null') return { ...b, nullable: true };
  if (b.t === 'null') return { ...a, nullable: true };
  if (a.t !== b.t) {
    if (a.t === 'int' && b.t === 'float') return { t: 'float', nullable };
    if (a.t === 'float' && b.t === 'int') return { t: 'float', nullable };
    return { t: 'any', nullable };
  }
  if (a.t === 'array' && b.t === 'array') {
    const ao = a.of as PNodeN, bo = b.of as PNodeN;
    const of = ao.t === 'any' ? stripNullable(bo) : bo.t === 'any' ? stripNullable(ao) : mergePhp(ao, bo);
    return { t: 'array', of: stripNullable(of as PNodeN), nullable };
  }
  if (a.t === 'object' && b.t === 'object') {
    const keys = [...new Set([...a.fields.map((f) => f.key), ...b.fields.map((f) => f.key)])];
    const fields: PField[] = [];
    for (const k of keys) {
      const fa = a.fields.find((f) => f.key === k);
      const fb = b.fields.find((f) => f.key === k);
      if (fa && fb) fields.push({ key: k, node: mergePhp(fa.node as PNodeN, fb.node as PNodeN), optional: fa.optional || fb.optional });
      else fields.push({ key: k, node: fa ? fa.node : fb!.node, optional: true });
    }
    return { t: 'object', fields, nullable };
  }
  return { ...a, nullable };
}

const pascal = (s: string) => {
  const parts = String(s).replace(/[^a-zA-Z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const out = parts.map((w) => w[0].toUpperCase() + w.slice(1)).join('');
  return out || 'Value';
};
const camel = (s: string) => {
  const p = pascal(s);
  return p[0].toLowerCase() + p.slice(1);
};
const singular = (s: string) => {
  if (/ies$/i.test(s)) return s.replace(/ies$/i, 'y');
  if (/(sses|xes|zes|ches|shes)$/i.test(s)) return s.replace(/es$/i, '');
  if (/s$/i.test(s) && !/ss$/i.test(s) && !/us$/i.test(s)) return s.slice(0, -1);
  return s;
};
function safeClassName(name: string, used: Set<string>): string {
  let base = pascal(name);
  if (/^[0-9]/.test(base)) base = '_' + base;
  if (RESERVED_WORDS.has(base.toLowerCase())) base = base + 'Dto';
  let out = base, i = 2;
  while (used.has(out)) out = `${base}${i++}`;
  used.add(out);
  return out;
}
function safePropName(key: string, used: Set<string>, warnings: Set<string>): string {
  let name = camel(key);
  if (!name || /^[0-9]/.test(name)) name = '_' + name;
  if (name === 'this') name = 'thisValue';
  if (RESERVED_WORDS.has(name.toLowerCase()) && name.toLowerCase() !== 'this') {
    // Property names may be keywords in PHP, but promoted parameters read confusingly; keep as-is unless invalid.
  }
  if (used.has(name)) {
    let i = 2;
    while (used.has(`${name}${i}`)) i++;
    warnings.add(`Two JSON keys map to the same PHP property “${name}” (for example from “${key}”) — the second one was renamed to “${name}${i}”.`);
    name = `${name}${i}`;
  }
  used.add(name);
  return name;
}

type ClassModel = { name: string; fields: Array<{ jsonKey: string; prop: string; type: string; docType: string; nullable: boolean; kind: PNode['t']; childClass?: string; ofClass?: string; ofDoc?: string }>; };

export function toPhpClasses(root: unknown, rootName = 'Data', opts: { strictTypes?: boolean; namespace?: string; singularItems?: boolean } = {}): { code: string; classes: string[]; warnings: string[]; properties: number } {
  const warnings = new Set<string>();
  const used = new Set<string>();
  const models: ClassModel[] = [];
  const tree = inferPhp(root) as PNodeN;

  const buildClass = (objNode: Extract<PNode, { t: 'object' }>, wanted: string, nullableFields = false): string => {
    const name = safeClassName(wanted, used);
    const model: ClassModel = { name, fields: [] };
    models.push(model); // push before children so parent appears first
    const usedProps = new Set<string>();
    for (const f of objNode.fields) {
      const node = f.node as PNodeN;
      const prop = safePropName(f.key, usedProps, warnings);
      const nullable = Boolean(node.nullable || f.optional);
      let type = 'mixed';
      let docType = 'mixed';
      let kind: PNode['t'] = node.t;
      let childClass: string | undefined;
      let ofClass: string | undefined;
      let ofDoc: string | undefined;
      switch (node.t) {
        case 'string': type = 'string'; docType = 'string'; break;
        case 'int': type = 'int'; docType = 'int'; break;
        case 'float': type = 'float'; docType = 'float'; break;
        case 'bool': type = 'bool'; docType = 'bool'; break;
        case 'any': case 'null': type = 'mixed'; docType = 'mixed'; kind = 'any'; break;
        case 'array': {
          const of = node.of as PNodeN;
          type = 'array';
          if (of.t === 'object') {
            ofClass = buildClass(of, singular(f.key));
            ofDoc = ofClass + '[]';
            docType = ofDoc;
          } else if (of.t === 'any') { ofDoc = 'mixed[]'; docType = 'array'; }
          else {
            const scalar = of.t === 'int' ? 'int' : of.t === 'float' ? 'float' : of.t === 'bool' ? 'bool' : of.t === 'string' ? 'string' : 'mixed';
            ofDoc = scalar + '[]';
            docType = ofDoc;
          }
          break;
        }
        case 'object': {
          childClass = buildClass(node, f.key);
          type = childClass;
          docType = childClass;
          break;
        }
      }
      model.fields.push({ jsonKey: f.key, prop, type, docType, nullable, kind, childClass, ofClass, ofDoc });
    }
    return name;
  };

  let rootClass = '';
  let rootItems = false;
  if (tree.t === 'object') {
    rootClass = buildClass(tree, rootName);
  } else if (tree.t === 'array') {
    const of = tree.of as PNodeN;
    if (of.t === 'object') {
      rootClass = buildClass(of, singular(rootName));
      rootItems = true;
    } else {
      return { code: '', classes: [], warnings: ['DTO class mode needs a JSON object at the top level, or an array of objects (for example [{"id": 1}]).'], properties: 0 };
    }
  } else {
    return { code: '', classes: [], warnings: ['DTO class mode needs a JSON object at the top level, or an array of objects — a single string or number cannot become a class. Use PHP array mode for that.'], properties: 0 };
  }

  const lines: string[] = [];
  lines.push('<?php');
  lines.push('');
  if (opts.strictTypes !== false) { lines.push('declare(strict_types=1);'); lines.push(''); }
  const ns = String(opts.namespace ?? '').trim().replace(/^\\+|\\+$/g, '');
  if (ns) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*(\\[A-Za-z_][A-Za-z0-9_]*)*$/.test(ns)) {
      warnings.add(`Namespace “${opts.namespace}” is not a valid PHP namespace and was omitted.`);
    } else { lines.push(`namespace ${ns};`); lines.push(''); }
  }

  let totalProps = 0;
  for (const m of models) {
    const ordered = [...m.fields.filter((f) => !f.nullable), ...m.fields.filter((f) => f.nullable)];
    const docParams = ordered.filter((f) => f.kind === 'array').map((f) => `     * @param ${f.docType}${f.nullable ? '|null' : ''} $${f.prop}`);
    lines.push(`final class ${m.name}`);
    lines.push('{');
    if (docParams.length) {
      lines.push('    /**');
      lines.push(...docParams);
      lines.push('     */');
    }
    lines.push('    public function __construct(');
    for (const f of ordered) {
      totalProps++;
      const typeStr = f.nullable && f.type !== 'mixed' ? `?${f.type}` : f.type;
      lines.push(`        public ${typeStr} $${f.prop}${f.nullable ? ' = null' : ''},`);
    }
    lines.push('    ) {}');
    lines.push('');
    lines.push('    public static function fromArray(array $data): self');
    lines.push('    {');
    lines.push('        return new self(');
    for (const f of ordered) {
      const k = phpSingle(f.jsonKey);
      let expr: string;
      if (f.kind === 'object' && f.childClass) {
        expr = `${f.childClass}::fromArray((array) $data[${k}])`;
        if (f.nullable) expr = `isset($data[${k}]) ? ${expr} : null`;
      } else if (f.kind === 'array' && f.ofClass) {
        expr = `array_map(fn ($item) => ${f.ofClass}::fromArray((array) $item), (array) $data[${k}])`;
        if (f.nullable) expr = `isset($data[${k}]) ? ${expr} : null`;
      } else if (f.kind === 'array') {
        expr = `(array) $data[${k}]`;
        if (f.nullable) expr = `isset($data[${k}]) ? (array) $data[${k}] : null`;
      } else if (f.type === 'mixed') {
        expr = `$data[${k}] ?? null`;
      } else {
        expr = `(${f.type}) $data[${k}]`;
        if (f.nullable) expr = `isset($data[${k}]) ? (${f.type}) $data[${k}] : null`;
      }
      lines.push(`            ${f.prop}: ${expr},`);
    }
    lines.push('        );');
    lines.push('    }');
    lines.push('');
    lines.push('    public function toArray(): array');
    lines.push('    {');
    lines.push('        return [');
    for (const f of ordered) {
      let expr: string;
      if (f.kind === 'object' && f.childClass) {
        expr = f.nullable ? `$this->${f.prop}?->toArray()` : `$this->${f.prop}->toArray()`;
      } else if (f.kind === 'array' && f.ofClass) {
        expr = `array_map(fn (${f.ofClass} $item) => $item->toArray(), $this->${f.prop})`;
        if (f.nullable) expr = `$this->${f.prop} === null ? null : ${expr}`;
      } else {
        expr = `$this->${f.prop}`;
      }
      lines.push(`            ${phpSingle(f.jsonKey)} => ${expr},`);
    }
    lines.push('        ];');
    lines.push('    }');
    lines.push('}');
    lines.push('');
  }

  if (rootItems) {
    lines.push('$data = json_decode($json, true);');
    lines.push(`/** @var ${rootClass}[] $items */`);
    lines.push(`$items = array_map(fn ($item) => ${rootClass}::fromArray((array) $item), $data);`);
    lines.push('');
  }

  return { code: lines.join('\n'), classes: models.map((m) => m.name), warnings: [...warnings], properties: totalProps };
}

export function convertJsonToPhp(input: string, options: JsonToPhpOptions = {}): JsonToPhpResult {
  const parsed = parseJsonLocated(input);
  if (!parsed.ok) return parsed;
  const style = options.style ?? 'array';
  const indent = options.indent ?? '    ';
  const shortArray = options.shortArray !== false;

  if (style === 'class') {
    const rootName = String(options.rootName ?? '').trim() || inferRootName(parsed.value);
    const res = toPhpClasses(parsed.value, rootName, { strictTypes: options.strictTypes !== false, namespace: options.namespace });
    if (!res.classes.length) return { ok: false, error: res.warnings[0] || 'This JSON cannot be converted into PHP classes.' };
    const code = res.code;
    return {
      ok: true,
      code,
      style,
      classes: res.classes,
      warnings: res.warnings,
      stats: { lines: code.split('\n').length, properties: res.properties, classes: res.classes.length },
    };
  }

  const warnings = new Set<string>();
  const expr = toArrayValue(parsed.value, { indent, shortArray, level: 0, warnings, path: '$' });
  if (parsed.value !== null && typeof parsed.value === 'object' && !Array.isArray(parsed.value) && Object.keys(parsed.value as object).length === 0) {
    warnings.add('The top-level object was empty and became an empty PHP array [].');
  }
  const wrap = options.wrapVariable === undefined ? '$data' : options.wrapVariable.trim();
  let code: string;
  if (wrap) {
    const v = /^\$?[A-Za-z_][A-Za-z0-9_]*$/.test(wrap) ? (wrap.startsWith('$') ? wrap : '$' + wrap) : '$data';
    if (v !== wrap && wrap) warnings.add(`“${wrap}” is not a valid PHP variable name — used $data instead.`);
    code = `<?php\n\n${v} = ${expr};\n`;
  } else {
    code = expr + '\n';
  }
  return {
    ok: true,
    code,
    style,
    classes: [],
    warnings: [...warnings],
    stats: { lines: code.split('\n').length, properties: 0, classes: 0 },
  };
}

/** Root class name guess from the top-level JSON object keys (first key or a generic "Data"). */
function inferRootName(value: unknown): string {
  if (Array.isArray(value)) return 'Item';
  if (value && typeof value === 'object') {
    const keys = Object.keys(value as object);
    if (keys.length === 1) return pascal(singular(keys[0]));
    return 'Data';
  }
  return 'Data';
}
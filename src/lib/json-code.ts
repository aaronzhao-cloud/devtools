// JSON → 类型树推断 + 三种代码生成（TS interface / Java record / JSON Schema）
// 纯函数，不碰 DOM，客户端脚本和单测都能直接用

export type Node =
  | { t: 'string' }
  | { t: 'number'; int: boolean }
  | { t: 'boolean' }
  | { t: 'null' }
  | { t: 'any' }
  | { t: 'array'; of: Node }
  | { t: 'object'; fields: Field[] };

export type Field = { key: string; node: Node; optional: boolean };

export function infer(v: unknown): Node {
  if (v === null || v === undefined) return { t: 'null' };
  if (Array.isArray(v)) {
    if (v.length === 0) return { t: 'array', of: { t: 'any' } };
    return { t: 'array', of: v.map(infer).reduce((a, b) => merge(a, b)) };
  }
  if (typeof v === 'string') return { t: 'string' };
  if (typeof v === 'number') return { t: 'number', int: Number.isInteger(v) };
  if (typeof v === 'boolean') return { t: 'boolean' };
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return {
      t: 'object',
      fields: Object.keys(o).map((k) => ({ key: k, node: infer(o[k]), optional: false })),
    };
  }
  return { t: 'any' };
}

export function merge(a: Node, b: Node): Node {
  if (a.t === 'null') return b;
  if (b.t === 'null') return a;
  if (a.t !== b.t) return { t: 'any' };
  if (a.t === 'number' && b.t === 'number') return { t: 'number', int: a.int && b.int };
  if (a.t === 'array' && b.t === 'array') {
    // An empty array infers `any` for its element; when merged with a typed array, keep the concrete type.
    const of = a.of.t === 'any' ? b.of : b.of.t === 'any' ? a.of : merge(a.of, b.of);
    return { t: 'array', of };
  }
  if (a.t === 'object' && b.t === 'object') {
    const keys = new Set([...a.fields.map((f) => f.key), ...b.fields.map((f) => f.key)]);
    const fields: Field[] = [];
    for (const k of keys) {
      const fa = a.fields.find((f) => f.key === k);
      const fb = b.fields.find((f) => f.key === k);
      if (fa && fb) fields.push({ key: k, node: merge(fa.node, fb.node), optional: false });
      else fields.push({ key: k, node: (fa ?? fb)!.node, optional: true });
    }
    return { t: 'object', fields };
  }
  return a;
}

/* ---------------- 命名 ---------------- */

const pascal = (s: string) =>
  s
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join('') || 'Value';

const camel = (s: string) => {
  const p = pascal(s);
  return p[0].toLowerCase() + p.slice(1);
};

const singular = (s: string) => {
  if (/ies$/i.test(s)) return s.replace(/ies$/i, 'y');
  if (/(ses|xes|zes|ches|shes)$/i.test(s)) return s.replace(/es$/i, '');
  if (/s$/i.test(s) && !/ss$/i.test(s)) return s.slice(0, -1);
  return s;
};

/* ---------------- TypeScript ---------------- */

export function toTypeScript(root: Node, rootName = 'Root'): string {
  const decls: string[] = [];
  const used = new Set<string>();

  const reserve = (want: string) => {
    let name = want || 'Value';
    let i = 2;
    while (used.has(name)) name = `${want}${i++}`;
    used.add(name);
    return name;
  };

  const tsType = (n: Node, hint: string): string => {
    switch (n.t) {
      case 'string':
        return 'string';
      case 'number':
        return 'number';
      case 'boolean':
        return 'boolean';
      case 'null':
      case 'any':
        return 'unknown';
      case 'array':
        return `Array<${tsType(n.of, singular(hint))}>`;
      case 'object': {
        const name = reserve(pascal(hint));
        const body = n.fields
          .map((f) => `  ${safeTsKey(f.key)}${f.optional ? '?' : ''}: ${tsType(f.node, f.key)};`)
          .join('\n');
        decls.push(`export interface ${name} {\n${body}\n}`);
        return name;
      }
    }
  };

  const rootType = tsType(root, rootName);
  // 根是对象时，接口名就是 rootName
  const head =
    root.t === 'object' ? decls.pop()!.replace(/^export interface \w+/, `export interface ${rootName}`) : `export type ${rootName} = ${rootType};`;
  return [head, ...decls.reverse()].join('\n\n') + '\n';
}

function safeTsKey(k: string) {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
}

/* ---------------- Java records ---------------- */

export function toJavaRecords(root: Node, rootName = 'Root'): string {
  const used = new Set<string>();
  const reserve = (want: string) => {
    let name = pascal(want) || 'Value';
    let i = 2;
    while (used.has(name)) name = `${pascal(want)}${i++}`;
    used.add(name);
    return name;
  };

  const javaType = (n: Node, hint: string): string => {
    switch (n.t) {
      case 'string':
        return 'String';
      case 'number':
        return n.int ? 'Long' : 'Double';
      case 'boolean':
        return 'Boolean';
      case 'null':
      case 'any':
        return 'Object';
      case 'array':
        return `List<${javaType(n.of, singular(hint))}>`;
      case 'object': {
        const name = reserve(hint);
        const comps = n.fields.map((f) => `${javaType(f.node, f.key)} ${camel(f.key)}`).join(', ');
        decls.push(`    public record ${name}(${comps}) {}`);
        return name;
      }
    }
  };
  const decls: string[] = [];

  if (root.t === 'object') {
    const comps = root.fields.map((f) => `${javaType(f.node, f.key)} ${camel(f.key)}`).join(', ');
    return `public record ${pascal(rootName)}(${comps}) {\n${decls.join('\n')}\n}\n`;
  }
  // 根是数组：包一层（数组元素本身作为 items 的类型，避免 List<List<T>>）
  const item = root.t === 'array' ? javaType(root.of, singular(rootName)) : javaType(root, rootName);
  return `public record ${pascal(rootName)}(List<${item}> items) {\n${decls.join('\n')}\n}\n`;
}

/* ---------------- JSON Schema ---------------- */

export function toJsonSchema(root: Node, title = 'Root'): string {
  const convert = (n: Node, name: string): any => {
    switch (n.t) {
      case 'string':
        return { type: 'string' };
      case 'number':
        return n.int ? { type: 'integer' } : { type: 'number' };
      case 'boolean':
        return { type: 'boolean' };
      case 'null':
        return { type: 'null' };
      case 'any':
        return {};
      case 'array':
        return { type: 'array', items: convert(n.of, singular(name)) };
      case 'object': {
        const properties: Record<string, any> = {};
        const required: string[] = [];
        for (const f of n.fields) {
          properties[f.key] = convert(f.node, f.key);
          if (!f.optional) required.push(f.key);
        }
        const out: any = { type: 'object', properties };
        if (required.length) out.required = required;
        return out;
      }
    }
  };

  const body = convert(root, title);
  return (
    JSON.stringify(
      { $schema: 'https://json-schema.org/draft/2020-12/schema', title, ...body },
      null,
      2
    ) + '\n'
  );
}

/* ---------------- C# classes ---------------- */

export function toCSharpClasses(root: Node, rootName = 'Root'): string {
  const used = new Set<string>();
  const reserve = (want: string) => {
    let base = pascal(want) || 'Value';
    let name = base;
    let i = 2;
    while (used.has(name)) name = `${base}${i++}`;
    used.add(name);
    return name;
  };
  const decls: string[] = [];

  const csType = (n: Node, hint: string): string => {
    switch (n.t) {
      case 'string':
        return 'string';
      case 'number':
        return n.int ? 'long' : 'double';
      case 'boolean':
        return 'bool';
      case 'null':
      case 'any':
        return 'object?';
      case 'array':
        return `List<${csType(n.of, singular(hint))}>`;
      case 'object': {
        const name = reserve(hint);
        const props = n.fields
          .map((f) => {
            const type = csType(f.node, f.key);
            return `    public ${type}${f.optional ? '?' : ''} ${pascal(f.key)} { get; set; }`;
          })
          .join('\n');
        decls.push(`public class ${name}\n{\n${props}\n}`);
        return name;
      }
    }
  };

  if (root.t === 'object') {
    const name = reserve(rootName);
    const props = root.fields
      .map((f) => {
        const type = csType(f.node, f.key);
        return `    public ${type}${f.optional ? '?' : ''} ${pascal(f.key)} { get; set; }`;
      })
      .join('\n');
    return [`public class ${name}\n{\n${props}\n}`, ...decls].join('\n\n') + '\n';
  }
  // Reserve the wrapper class name first so nested classes never collide with it (no duplicate class names).
  const wrapper = reserve(pascal(rootName));
  const type = csType(root, rootName);
  return [`public class ${wrapper}\n{\n    public ${type} Value { get; set; }\n}`, ...decls].join('\n\n') + '\n';
}

/* ---------------- Go structs ---------------- */

function goFieldName(key: string): string {
  const p = pascal(key);
  return /^[A-Za-z]/.test(p) ? p : 'Field' + p;
}

export function toGoStruct(root: Node, rootName = 'Root'): string {
  const decls: string[] = [];
  const used = new Set<string>();
  const reserve = (want: string) => {
    const base = pascal(want) || 'Value';
    let name = base;
    let i = 2;
    while (used.has(name)) name = `${base}${i++}`;
    used.add(name);
    return name;
  };
  const goType = (n: Node, hint: string): string => {
    switch (n.t) {
      case 'string':
        return 'string';
      case 'number':
        return n.int ? 'int64' : 'float64';
      case 'boolean':
        return 'bool';
      case 'null':
      case 'any':
        return 'interface{}';
      case 'array':
        return '[]' + goType(n.of, singular(hint));
      case 'object': {
        const name = reserve(hint);
        const fields = n.fields
          .map((f) => {
            const ft = goType(f.node, f.key);
            const tag = f.optional ? `json:"${f.key},omitempty"` : `json:"${f.key}"`;
            return `\t${goFieldName(f.key)} ${ft} \`${tag}\``;
          })
          .join('\n');
        decls.push(`type ${name} struct {\n${fields}\n}`);
        return name;
      }
    }
  };
  if (root.t === 'object') {
    const name = reserve(rootName);
    const body = root.fields
      .map((f) => {
        const ft = goType(f.node, f.key);
        const tag = f.optional ? `json:"${f.key},omitempty"` : `json:"${f.key}"`;
        return `\t${goFieldName(f.key)} ${ft} \`${tag}\``;
      })
      .join('\n');
    return [`type ${name} struct {\n${body}\n}`, ...decls.reverse()].join('\n\n') + '\n';
  }
  // Non-object root: reserve the wrapper type name first so nested types never collide with it.
  const wrapper = reserve(rootName);
  const rootType = goType(root, rootName);
  return [`type ${wrapper} ${rootType}`, ...decls.reverse()].join('\n\n') + '\n';
}

/* ---------------- Kotlin data classes ---------------- */

const KOTLIN_KEYWORDS = new Set([
  'as', 'break', 'class', 'continue', 'do', 'else', 'false', 'for', 'fun', 'if', 'in', 'interface',
  'is', 'null', 'object', 'package', 'return', 'super', 'this', 'throw', 'true', 'try', 'typealias',
  'typeof', 'val', 'var', 'when', 'while', 'by', 'catch', 'constructor', 'delegate', 'dynamic',
  'field', 'file', 'finally', 'get', 'import', 'init', 'param', 'property', 'receiver', 'set',
  'setparam', 'where', 'actual', 'abstract', 'annotation', 'companion', 'const', 'crossinline',
  'data', 'enum', 'expect', 'external', 'final', 'infix', 'inline', 'inner', 'internal', 'lateinit',
  'noinline', 'open', 'operator', 'out', 'override', 'private', 'protected', 'public', 'reified',
  'sealed', 'suspend', 'tailrec', 'vararg',
]);

export type KotlinOpts = { serializer?: 'gson' | 'kotlinx' };

/**
 * Kotlin data classes. Default output is Gson-ready (`@SerializedName`); pass
 * `{ serializer: 'kotlinx' }` for kotlinx.serialization (`@Serializable` + `@SerialName` + imports).
 */
export function toKotlinDataClasses(root: Node, rootName = 'Root', opts: KotlinOpts = {}): string {
  const kotlinx = opts.serializer === 'kotlinx';
  const decls: string[] = [];
  const used = new Set<string>();
  let usedSerialName = false;
  const reserve = (want: string) => {
    const base = pascal(want) || 'Value';
    let name = base;
    let i = 2;
    while (used.has(name)) name = `${base}${i++}`;
    used.add(name);
    return name;
  };
  const ktName = (key: string) => {
    let id = key.replace(/[^A-Za-z0-9_]/g, '_').replace(/^(\d)/, '_$1') || 'field';
    if (KOTLIN_KEYWORDS.has(id)) id = '`' + id + '`';
    return id;
  };
  const annFor = (prop: string, key: string) => {
    // A backticked keyword (e.g. `when`) is still the same property name, so it needs no annotation.
    if (prop.replace(/`/g, '') === key) return '';
    usedSerialName = true;
    const esc = key.replace(/"/g, '\\"');
    return kotlinx ? `@SerialName("${esc}") ` : `@SerializedName("${esc}") `;
  };
  const declHead = (name: string, props: string): string => {
    const prefix = kotlinx ? '@Serializable\n' : '';
    return props ? `${prefix}data class ${name}(\n${props}\n)` : `${prefix}class ${name}`;
  };
  const propsFor = (fields: Field[]): string =>
    fields
      .map((f) => {
        const prop = ktName(f.key);
        const rawType = ktType(f.node, f.key);
        const type = f.optional && !rawType.endsWith('?') ? rawType + '?' : rawType;
        const def = f.optional ? ' = null' : '';
        return `    ${annFor(prop, f.key)}val ${prop}: ${type}${def}`;
      })
      .join(',\n');
  const ktType = (n: Node, hint: string): string => {
    switch (n.t) {
      case 'string':
        return 'String';
      case 'number':
        return n.int ? 'Long' : 'Double';
      case 'boolean':
        return 'Boolean';
      case 'null':
      case 'any':
        return 'Any?';
      case 'array':
        return 'List<' + ktType(n.of, singular(hint)) + '>';
      case 'object': {
        const name = reserve(hint);
        decls.push(declHead(name, propsFor(n.fields)));
        return name;
      }
    }
  };
  let body: string;
  if (root.t === 'object') {
    body = declHead(reserve(rootName), propsFor(root.fields));
  } else {
    const wrapper = reserve(rootName);
    const t = ktType(root, rootName);
    body = `typealias ${wrapper} = ${t}`;
  }
  const rest = decls.length ? '\n' + decls.reverse().join('\n\n') + '\n' : '\n';
  // Header depends on whether any @SerialName was emitted, so compute it after the body.
  const hdr = kotlinx
    ? (usedSerialName ? 'import kotlinx.serialization.SerialName\n' : '') + 'import kotlinx.serialization.Serializable\n\n'
    : '';
  return hdr + body + rest;
}

/* ---------------- Python dataclasses / Pydantic ---------------- */

const PY_KEYWORDS = new Set([
  'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue',
  'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in',
  'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield',
]);

function pyFieldName(key: string): string {
  let s = key
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_')
    .toLowerCase();
  if (!s) s = 'field';
  if (/^\d/.test(s)) s = '_' + s;
  if (PY_KEYWORDS.has(s)) s += '_';
  return s;
}

export type PythonOpts = { model?: 'dataclass' | 'pydantic' };

/**
 * Python models from JSON. Default: standard-library `@dataclass` with type hints.
 * Pass `{ model: 'pydantic' }` for Pydantic v2 `BaseModel` classes (aliases via `Field(alias=...)`).
 */
export function toPythonDataclasses(root: Node, rootName = 'Root', opts: PythonOpts = {}): string {
  const pydantic = opts.model === 'pydantic';
  const decls: string[] = [];
  const used = new Set<string>();
  const reserve = (want: string) => {
    const base = pascal(want) || 'Value';
    let name = base;
    let i = 2;
    while (used.has(name)) name = `${base}${i++}`;
    used.add(name);
    return name;
  };
  const pyType = (n: Node, hint: string): string => {
    switch (n.t) {
      case 'string':
        return 'str';
      case 'number':
        return n.int ? 'int' : 'float';
      case 'boolean':
        return 'bool';
      case 'null':
      case 'any':
        return 'Any';
      case 'array':
        return `list[${pyType(n.of, singular(hint))}]`;
      case 'object': {
        const name = reserve(hint);
        decls.push(buildClass(name, n.fields));
        return name;
      }
    }
  };
  const buildClass = (name: string, fields: Field[]): string => {
    if (pydantic) {
      if (fields.length === 0) return `class ${name}(BaseModel):\n    pass`;
      const local = new Set<string>();
      const lines = fields.map((f) => {
        let prop = pyFieldName(f.key);
        while (local.has(prop)) prop += '_';
        local.add(prop);
        const base = pyType(f.node, f.key);
        const type = f.optional ? `Optional[${base}]` : base;
        const esc = f.key.replace(/"/g, '\\"');
        const rhs = prop !== f.key
          ? (f.optional ? ` = Field(default=None, alias="${esc}")` : ` = Field(alias="${esc}")`)
          : (f.optional ? ' = None' : '');
        return `    ${prop}: ${type}${rhs}`;
      });
      return `class ${name}(BaseModel):\n${lines.join('\n')}`;
    }
    // Fields with defaults must come after fields without defaults in a dataclass.
    const ordered = [...fields.filter((f) => !f.optional), ...fields.filter((f) => f.optional)];
    if (ordered.length === 0) return `@dataclass\nclass ${name}:\n    pass`;
    const local = new Set<string>();
    const lines = ordered.map((f) => {
      let prop = pyFieldName(f.key);
      while (local.has(prop)) prop += '_';
      local.add(prop);
      const base = pyType(f.node, f.key);
      const type = f.optional ? `Optional[${base}]` : base;
      const def = f.optional ? ' = None' : '';
      const note = prop !== f.key ? `  # JSON key: "${f.key.replace(/"/g, '\\"')}"` : '';
      return `    ${prop}: ${type}${def}${note}`;
    });
    return `@dataclass\nclass ${name}:\n${lines.join('\n')}`;
  };
  const header = pydantic
    ? 'from __future__ import annotations\nfrom typing import Any, Optional\nfrom pydantic import BaseModel, Field\n\n'
    : 'from __future__ import annotations\nfrom dataclasses import dataclass\nfrom typing import Any, Optional\n\n';
  if (root.t === 'object') {
    const name = reserve(rootName);
    const body = buildClass(name, root.fields);
    return header + [body, ...decls.reverse()].join('\n\n\n') + '\n';
  }
  const wrapper = reserve(rootName);
  const t = pyType(root, rootName);
  return header + `# Root value is ${t}\n` + (decls.length ? '\n' + decls.reverse().join('\n\n\n') + '\n' : '');
}

/* ---------------- Dart classes ---------------- */

const DART_KEYWORDS = new Set([
  'abstract', 'as', 'assert', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
  'covariant', 'default', 'deferred', 'do', 'dynamic', 'else', 'enum', 'export', 'extends', 'extension',
  'external', 'factory', 'false', 'final', 'finally', 'for', 'Function', 'get', 'hide', 'if', 'implements',
  'import', 'in', 'interface', 'is', 'late', 'library', 'mixin', 'new', 'null', 'on', 'operator', 'part',
  'required', 'rethrow', 'return', 'set', 'show', 'static', 'super', 'switch', 'sync', 'this', 'throw',
  'true', 'try', 'typedef', 'var', 'void', 'when', 'while', 'with', 'yield',
]);

function dartName(key: string): string {
  let s = camel(key).replace(/[^A-Za-z0-9_]/g, '') || 'field';
  if (/^\d/.test(s)) s = 'f' + s;
  if (DART_KEYWORDS.has(s)) s += '_';
  return s;
}

/**
 * Dart null-safe model classes with fromJson / toJson. Numbers that were
 * decimals use `(json['x'] as num).toDouble()` so an integer sample never
 * throws at runtime.
 */
export function toDartClasses(root: Node, rootName = 'Root'): string {
  const decls: string[] = [];
  const used = new Set<string>();
  const objNames = new Map<Node, string>();
  const reserve = (want: string) => {
    const base = pascal(want) || 'Value';
    let name = base;
    let i = 2;
    while (used.has(name)) name = `${base}${i++}`;
    used.add(name);
    return name;
  };
  const dartLit = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\$/g, '\\$')}'`;

  const dartType = (n: Node, hint: string): string => {
    switch (n.t) {
      case 'string':
        return 'String';
      case 'number':
        return n.int ? 'int' : 'double';
      case 'boolean':
        return 'bool';
      case 'null':
      case 'any':
        return 'dynamic';
      case 'array':
        return `List<${dartType(n.of, singular(hint))}>`;
      case 'object': {
        const cached = objNames.get(n);
        if (cached) return cached;
        const name = reserve(hint);
        objNames.set(n, name);
        decls.push(build(name, n.fields));
        return name;
      }
    }
  };

  // Expression that converts `src` into a Dart value of the field's type.
  // `nullable` means `src` may be null and the result may be null too.
  const fromExpr = (n: Node, src: string, hint: string, nullable: boolean): string => {
    switch (n.t) {
      case 'string':
        return `${src} as String${nullable ? '?' : ''}`;
      case 'boolean':
        return `${src} as bool${nullable ? '?' : ''}`;
      case 'number':
        if (n.int) return `${src} as int${nullable ? '?' : ''}`;
        return nullable ? `(${src} as num?)?.toDouble()` : `(${src} as num).toDouble()`;
      case 'null':
      case 'any':
        return src;
      case 'array': {
        const inner = `(e) => ${fromExpr(n.of, 'e', singular(hint), false)}`;
        return nullable
          ? `(${src} as List<dynamic>?)?.map(${inner}).toList()`
          : `(${src} as List<dynamic>).map(${inner}).toList()`;
      }
      case 'object': {
        const name = dartType(n, hint);
        return nullable
          ? `(${src} == null ? null : ${name}.fromJson(${src} as Map<String, dynamic>))`
          : `${name}.fromJson(${src} as Map<String, dynamic>)`;
      }
    }
  };

  // Expression that turns a Dart value back into JSON-ready data for toJson().
  const hasObject = (n: Node): boolean => (n.t === 'object' ? true : n.t === 'array' ? hasObject(n.of) : false);
  const toExpr = (n: Node, expr: string, hint: string, nullable: boolean): string => {
    if (n.t === 'object') return nullable ? `${expr}?.toJson()` : `${expr}.toJson()`;
    if (n.t === 'array' && hasObject(n.of)) {
      const inner = `(e) => ${toExpr(n.of, 'e', singular(hint), false)}`;
      return nullable ? `${expr}?.map(${inner}).toList()` : `${expr}.map(${inner}).toList()`;
    }
    return expr;
  };

  function build(name: string, fields: Field[]): string {
    const local = new Set<string>();
    const props = fields.map((f) => {
      let prop = dartName(f.key);
      while (local.has(prop)) prop += '_';
      local.add(prop);
      const baseType = dartType(f.node, f.key);
      const nullable = f.optional || f.node.t === 'null';
      const type = nullable && baseType !== 'dynamic' ? baseType + '?' : baseType;
      return { f, prop, type, nullable, jsonKey: `json[${dartLit(f.key)}]` };
    });

    if (props.length === 0) {
      return [
        `class ${name} {`,
        `  ${name}();`,
        ``,
        `  factory ${name}.fromJson(Map<String, dynamic> json) => ${name}();`,
        ``,
        `  Map<String, dynamic> toJson() => {};`,
        `}`,
      ].join('\n');
    }

    const ctorArgs = props.map((p) => (p.nullable ? `    this.${p.prop},` : `    required this.${p.prop},`)).join('\n');
    const fromArgs = props.map((p) => `        ${p.prop}: ${fromExpr(p.f.node, p.jsonKey, p.f.key, p.nullable)},`).join('\n');
    const declsOut = props.map((p) => `  final ${p.type} ${p.prop};`).join('\n');
    const toEntries = props.map((p) => `        ${dartLit(p.f.key)}: ${toExpr(p.f.node, p.prop, p.f.key, p.nullable)},`).join('\n');
    return [
      `class ${name} {`,
      `  ${name}({`,
      ctorArgs,
      `  });`,
      ``,
      `  factory ${name}.fromJson(Map<String, dynamic> json) => ${name}(`,
      fromArgs,
      `      );`,
      ``,
      declsOut,
      ``,
      `  Map<String, dynamic> toJson() => {`,
      toEntries,
      `      };`,
      `}`,
    ].join('\n');
  }

  let head: string;
  if (root.t === 'object') {
    const name = reserve(rootName);
    objNames.set(root, name);
    head = build(name, root.fields);
  } else {
    const inner = dartType(root, `${rootName}Item`);
    head = `typedef ${reserve(rootName)} = ${inner};`;
  }
  if (decls.length === 0) return head + '\n';
  return [head, ...decls.reverse()].join('\n\n') + '\n';
}

/* ---------------- Swift Codable structs ---------------- */

const SWIFT_KEYWORDS = new Set([
  'associatedtype', 'class', 'deinit', 'enum', 'extension', 'fileprivate', 'func', 'import', 'init',
  'inout', 'internal', 'let', 'open', 'operator', 'private', 'precedencegroup', 'protocol', 'public',
  'rethrows', 'static', 'struct', 'subscript', 'typealias', 'var', 'break', 'case', 'catch', 'continue',
  'default', 'defer', 'do', 'else', 'fallthrough', 'for', 'guard', 'if', 'in', 'repeat', 'return', 'throw',
  'switch', 'where', 'while', 'Any', 'as', 'await', 'false', 'is', 'nil', 'self', 'Self', 'super', 'throws',
  'true', 'try', 'async', 'some', 'any', 'Type', 'Protocol', 'weak', 'unowned', 'lazy', 'final', 'override',
  'required', 'convenience', 'dynamic', 'mutating', 'nonmutating', 'optional', 'indirect', 'get', 'set',
  'willSet', 'didSet',
]);

function swiftBaseName(key: string): string {
  let s = camel(key).replace(/[^A-Za-z0-9_]/g, '') || 'field';
  if (/^\d/.test(s)) s = '_' + s;
  return s;
}

/**
 * Swift Codable structs with optional properties, CodingKeys for keys that
 * differ from the Swift property name, and a JSONValue fallback for unknown.
 */
export function toSwiftStructs(root: Node, rootName = 'Root'): string {
  const decls: string[] = [];
  const used = new Set<string>();
  let needsJSONValue = false;
  const reserve = (want: string) => {
    const base = pascal(want) || 'Value';
    let name = base;
    let i = 2;
    while (used.has(name)) name = `${base}${i++}`;
    used.add(name);
    return name;
  };
  const swiftType = (n: Node, hint: string): string => {
    switch (n.t) {
      case 'string':
        return 'String';
      case 'number':
        return n.int ? 'Int' : 'Double';
      case 'boolean':
        return 'Bool';
      case 'null':
      case 'any':
        needsJSONValue = true;
        return 'JSONValue';
      case 'array':
        return `[${swiftType(n.of, singular(hint))}]`;
      case 'object': {
        const name = reserve(hint);
        decls.push(build(name, n.fields));
        return name;
      }
    }
  };
  const build = (name: string, fields: Field[]): string => {
    const local = new Set<string>();
    let needsKeys = false;
    const rows = fields.map((f) => {
      const raw = swiftBaseName(f.key);
      let ident = raw;
      let i = 2;
      while (local.has(ident)) ident = `${raw}${i++}`;
      local.add(ident);
      const prop = SWIFT_KEYWORDS.has(ident) ? '`' + ident + '`' : ident;
      const base = swiftType(f.node, f.key);
      const nullable = f.optional || f.node.t === 'null';
      const type = nullable ? base + '?' : base;
      if (ident !== f.key) needsKeys = true;
      return { key: f.key, prop, type };
    });
    const lines = rows.map((r) => `    let ${r.prop}: ${r.type}`);
    if (needsKeys) {
      lines.push('');
      lines.push('    enum CodingKeys: String, CodingKey {');
      for (const r of rows) {
        lines.push(r.prop.replace(/`/g, '') === r.key ? `        case ${r.prop}` : `        case ${r.prop} = ${JSON.stringify(r.key)}`);
      }
      lines.push('    }');
    }
    if (rows.length === 0) return `struct ${name}: Codable {}`;
    return `struct ${name}: Codable {\n${lines.join('\n')}\n}`;
  };
  let head: string;
  if (root.t === 'object') {
    head = build(reserve(rootName), root.fields);
  } else {
    const inner = swiftType(root, `${rootName}Item`);
    head = `typealias ${reserve(rootName)} = ${inner}`;
  }
  const parts = [head, ...decls.reverse()];
  if (needsJSONValue) {
    parts.push(
      [
        'enum JSONValue: Codable {',
        '    case string(String), number(Double), bool(Bool), array([JSONValue]), object([String: JSONValue]), null',
        '',
        '    init(from decoder: Decoder) throws {',
        '        let c = try decoder.singleValueContainer()',
        '        if c.decodeNil() { self = .null }',
        '        else if let v = try? c.decode(Bool.self) { self = .bool(v) }',
        '        else if let v = try? c.decode(Double.self) { self = .number(v) }',
        '        else if let v = try? c.decode(String.self) { self = .string(v) }',
        '        else if let v = try? c.decode([JSONValue].self) { self = .array(v) }',
        '        else if let v = try? c.decode([String: JSONValue].self) { self = .object(v) }',
        '        else { throw DecodingError.dataCorruptedError(in: c, debugDescription: "Unsupported JSON value") }',
        '    }',
        '',
        '    func encode(to encoder: Encoder) throws {',
        '        var c = encoder.singleValueContainer()',
        '        switch self {',
        '        case .string(let v): try c.encode(v)',
        '        case .number(let v): try c.encode(v)',
        '        case .bool(let v): try c.encode(v)',
        '        case .array(let v): try c.encode(v)',
        '        case .object(let v): try c.encode(v)',
        '        case .null: try c.encodeNil()',
        '        }',
        '    }',
        '}',
      ].join('\n'),
    );
  }
  return 'import Foundation\n\n' + parts.join('\n\n') + '\n';
}

/* ---------------- Zod schema ---------------- */

const ZOD_IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/**
 * Zod schema from a JSON sample: ints become z.number().int(), nested objects
 * are nested z.object() calls, keys missing from some array rows become
 * .optional(), and the inferred TypeScript type is exported alongside.
 */
export function toZodSchema(root: Node, rootName = 'Root'): string {
  const cleanRoot = ZOD_IDENT.test(rootName) ? rootName : 'Root';
  const schemaName = cleanRoot.endsWith('Schema') ? cleanRoot : `${cleanRoot}Schema`;
  const keyOut = (k: string) => (ZOD_IDENT.test(k) ? k : JSON.stringify(k));
  const expr = (n: Node, indent: string): string => {
    switch (n.t) {
      case 'string':
        return 'z.string()';
      case 'number':
        return n.int ? 'z.number().int()' : 'z.number()';
      case 'boolean':
        return 'z.boolean()';
      case 'null':
        return 'z.null()';
      case 'any':
        return 'z.unknown()';
      case 'array':
        return `z.array(${expr(n.of, indent)})`;
      case 'object': {
        if (n.fields.length === 0) return 'z.object({})';
        const inner = indent + '  ';
        const lines = n.fields.map((f) => {
          let base = expr(f.node, inner);
          if (f.optional) base += '.optional()';
          return `${inner}${keyOut(f.key)}: ${base},`;
        });
        return `z.object({\n${lines.join('\n')}\n${indent}})`;
      }
    }
  };
  const body = expr(root, '');
  return `import { z } from 'zod';\n\nexport const ${schemaName} = ${body};\n\nexport type ${cleanRoot} = z.infer<typeof ${schemaName}>;\n`;
}

/** Recursively sort object fields alphabetically (stable copy for generator output). */
export function sortTreeFields<T>(tree: T): T {
  const walk = (n: any): any => {
    if (!n || typeof n !== 'object') return n;
    if (n.t === 'object') {
      const fields = [...n.fields].sort((a: any, b: any) => String(a.key).localeCompare(String(b.key))).map((f: any) => ({ ...f, node: walk(f.node) }));
      return { ...n, fields };
    }
    if (n.t === 'array') return { ...n, of: walk(n.of) };
    return n;
  };
  return walk(tree);
}

/** Turn a JSON.parse error into a line/column + snippet for inline feedback. */
export function jsonErrorLocation(input: string, message: string): { line: number; column: number; snippet: string } {
  let pos = -1;
  const pm = /position (\d+)/i.exec(message);
  const direct = /line (\d+) column (\d+)/i.exec(message);
  if (direct) {
    const line = Number(direct[1]); const column = Number(direct[2]);
    return { line, column, snippet: snippetAt(input, line) };
  }
  if (pm) pos = Number(pm[1]);
  if (pos < 0) pos = 0;
  pos = Math.min(pos, input.length);
  const before = input.slice(0, pos);
  const line = before.split('\n').length;
  const column = pos - before.lastIndexOf('\n');
  return { line, column, snippet: snippetAt(input, line) };
}

function snippetAt(input: string, line: number): string {
  const lines = input.split('\n');
  const idx = Math.max(0, Math.min(lines.length - 1, line - 1));
  const text = lines[idx] || '';
  return text.length > 120 ? text.slice(0, 117) + '…' : text;
}

/** Download extension for each generator format. */
export function codeFileExtension(format: string): string {
  switch (format) {
    case 'ts': return 'ts';
    case 'java': return 'java';
    case 'schema': return 'schema.json';
    case 'csharp': return 'cs';
    case 'go': return 'go';
    case 'kotlin': return 'kt';
    case 'python': return 'py';
    case 'dart': return 'dart';
    case 'swift': return 'swift';
    case 'zod': return 'ts';
    default: return 'txt';
  }
}

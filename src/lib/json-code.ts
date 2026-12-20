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

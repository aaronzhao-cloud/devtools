import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { infer, toDartClasses, toSwiftStructs, toZodSchema } from '../src/lib/json-code.ts';
import {
  tokenizeCurl,
  parseCurl,
  toFetch,
  toAxios,
  toPython,
  toGo,
  convertCurl,
} from '../src/lib/curl-code.ts';
import { tools } from '../src/data/tools.ts';

const root = path.resolve(import.meta.dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

test('Dart generator: null-safe classes, fromJson/toJson, nested models and keyword-safe names', () => {
  const tree = infer({
    id: 1,
    name: 'Ada',
    score: 1.5,
    'user-name': 'ada',
    class: 7,
    active: true,
    note: null,
    tags: ['a', 'b'],
    items: [{ sku: 'X1', qty: 2 }],
    meta: { source: 'api' },
  });
  const out = toDartClasses(tree, 'Order');
  assert.match(out, /^class Order \{/);
  assert.match(out, /Order\(\{/);
  assert.match(out, /required this\.id,/);
  assert.match(out, /required this\.score,/);
  assert.match(out, /this\.note,/);
  assert.match(out, /factory Order\.fromJson\(Map<String, dynamic> json\) => Order\(/);
  assert.match(out, /id: json\['id'\] as int,/);
  assert.match(out, /score: \(json\['score'\] as num\)\.toDouble\(\),/);
  assert.match(out, /userName: json\['user-name'\] as String,/);
  assert.match(out, /class_: json\['class'\] as int,/);
  assert.match(out, /note: json\['note'\],/);
  assert.match(out, /final double score;/);
  assert.match(out, /final dynamic note;/);
  assert.match(out, /final List<Item> items;/);
  assert.match(out, /items: \(json\['items'\] as List<dynamic>\)\.map\(\(e\) => Item\.fromJson\(e as Map<String, dynamic>\)\)\.toList\(\),/);
  assert.match(out, /'items': items\.map\(\(e\) => e\.toJson\(\)\)\.toList\(\),/);
  assert.match(out, /'meta': meta\.toJson\(\),/);
  assert.match(out, /'user-name': userName,/);
  assert.match(out, /class Item \{/);
  assert.match(out, /class Meta \{/);
  // nested object toJson must call toJson so jsonEncode works
  assert.match(out, /'meta': meta\.toJson\(\),/);

  // optional fields (missing from some array rows) become nullable
  const arr = infer([{ id: 1, name: 'a' }, { id: 2, note: 'x' }]);
  const row = arr.t === 'array' ? arr.of : arr;
  const opt = toDartClasses(row, 'Row');
  assert.match(opt, /this\.note,/);
  assert.match(opt, /final String\? note;/);
  assert.match(opt, /note: json\['note'\] as String\?,/);
  // nullable nested list uses a null-aware cast
  const withList = toDartClasses(
    { t: 'object', fields: [{ key: 'items', node: { t: 'array', of: { t: 'object', fields: [{ key: 'a', node: { t: 'string' }, optional: false }] } }, optional: true }] },
    'Wrap',
  );
  assert.match(withList, /items: \(json\['items'\] as List<dynamic>\?\)\?\.map\(\(e\) => Item\.fromJson\(e as Map<String, dynamic>\)\)\.toList\(\),/);
  // top-level array root becomes a typedef with the item class
  assert.match(toDartClasses(infer([{ id: 1 }]), 'Root'), /typedef Root = List<RootItem>;/);
});

test('Swift generator: Codable structs, CodingKeys, optionals and JSONValue only when needed', () => {
  const tree = infer({ id: 1, 'user_name': 'Ada', 'user-id': 5, score: 9.5, class: 3, note: null, items: [{ sku: 'X' }] });
  const out = toSwiftStructs(tree, 'Order');
  assert.match(out, /^import Foundation\n\nstruct Order: Codable \{/);
  assert.match(out, /let id: Int\n/);
  assert.match(out, /let userName: String\n/);
  assert.match(out, /let userId: Int\n/);
  assert.match(out, /let score: Double\n/);
  assert.match(out, /let `class`: Int\n/);
  assert.match(out, /let note: JSONValue\?\n/);
  assert.match(out, /let items: \[Item\]\n/);
  assert.match(out, /enum CodingKeys: String, CodingKey \{/);
  assert.match(out, /case userName = "user_name"/);
  assert.match(out, /case userId = "user-id"/);
  assert.match(out, /case `class`\n/);
  assert.match(out, /struct Item: Codable \{\n    let sku: String\n\}/);
  assert.match(out, /enum JSONValue: Codable \{/);

  const plain = toSwiftStructs(infer({ id: 1, name: 'x' }), 'Simple');
  assert.doesNotMatch(plain, /CodingKeys/);
  assert.doesNotMatch(plain, /JSONValue/);

  const arr = infer([{ id: 1 }, { id: 2, note: 'a' }]);
  const row = arr.t === 'array' ? arr.of : arr;
  const opt = toSwiftStructs(row, 'Row');
  assert.match(opt, /let note: String\?/);
  assert.doesNotMatch(opt, /CodingKeys/); // optional but same name → synthesized keys are fine
});

test('Zod generator: inferred schema, integers, optionals, nested objects and quoted keys', () => {
  const tree = infer({ id: 1, score: 2.5, active: true, 'user-name': 'ada', tags: ['a'], items: [{ sku: 'X', qty: 2 }, { sku: 'Y' }], empty: {} });
  const out = toZodSchema(tree, 'Order');
  assert.match(out, /^import \{ z \} from 'zod';\n/);
  assert.match(out, /export const OrderSchema = z\.object\(\{/);
  assert.match(out, /  id: z\.number\(\)\.int\(\),/);
  assert.match(out, /  score: z\.number\(\),/);
  assert.match(out, /  active: z\.boolean\(\),/);
  assert.match(out, /  "user-name": z\.string\(\),/);
  assert.match(out, /  tags: z\.array\(z\.string\(\)\),/);
  assert.match(out, /    sku: z\.string\(\),/);
  assert.match(out, /    qty: z\.number\(\)\.int\(\)\.optional\(\),/);
  assert.match(out, /  empty: z\.object\(\{\}\),/);
  assert.match(out, /export type Order = z\.infer<typeof OrderSchema>;/);

  assert.match(toZodSchema(infer({ note: null }), 'Row'), /note: z\.null\(\),/);
  assert.match(toZodSchema(infer([1, 2]), 'Ids'), /export const IdsSchema = z\.array\(z\.number\(\)\.int\(\)\);/);
  // invalid identifier falls back to Root / RootSchema
  const bad = toZodSchema(infer({ a: 1 }), 'my-model');
  assert.match(bad, /export const RootSchema = /);
  assert.match(bad, /export type Root = z\.infer<typeof RootSchema>;/);
  // already-suffixed name is not doubled
  assert.match(toZodSchema(infer({ a: 1 }), 'OrderSchema'), /export const OrderSchema = /);
});

test('cURL tokenizer: single/double quotes, ANSI-C quoting, continuations and escapes', () => {
  const t = tokenizeCurl(`curl 'https://api.example.com/a b' \\\n  -H "x-note: say \\"hi\\"" \\\n  --data-raw $'{"line":"one\\ntwo"}'`);
  assert.deepEqual(t, ['curl', 'https://api.example.com/a b', '-H', 'x-note: say "hi"', '--data-raw', '{"line":"one\ntwo"}']);
  const joined = tokenizeCurl(`curl https://x.test -H'a:1' -d'{"a":1}'`);
  assert.deepEqual(joined, ['curl', 'https://x.test', '-Ha:1', '-d{"a":1}']);
  assert.throws(() => tokenizeCurl(`curl 'https://x.test`), /Unterminated single quote/);
  assert.throws(() => tokenizeCurl(`curl "https://x.test`), /Unterminated double quote/);
});

test('cURL parser: method, URL, headers, JSON body, auth, cookies, get/head and warnings', () => {
  const cmd = `curl 'https://api.example.com/v1/users?_limit=5' \\
  -H 'accept: application/json' \\
  -H 'content-type: application/json' \\
  -H 'authorization: Bearer abc' \\
  -u user:pass \\
  --data-raw '{"name":"Ada"}' \\
  --compressed -L -k`;
  const req = parseCurl(cmd);
  assert.equal(req.method, 'POST');
  assert.equal(req.url, 'https://api.example.com/v1/users?_limit=5');
  assert.equal(req.body?.kind, 'json');
  assert.deepEqual((req.body as any).value, { name: 'Ada' });
  const h = Object.fromEntries(req.headers.map((x) => [x.name.toLowerCase(), x.value]));
  assert.equal(h['accept'], 'application/json');
  assert.equal(h['authorization'], 'Basic dXNlcjpwYXNz'); // -u wins over the earlier header
  assert.equal(h['accept-encoding'], 'gzip, deflate, br');
  assert.equal(req.compressed, true);
  assert.equal(req.followRedirects, true);
  assert.equal(req.insecure, true);

  // url without scheme gets https; missing method becomes GET
  assert.equal(parseCurl('curl example.com/health').url, 'https://example.com/health');
  assert.equal(parseCurl('curl example.com/health').method, 'GET');
  assert.equal(parseCurl('curl -I https://x.test').method, 'HEAD');
  assert.equal(parseCurl('curl -d "a=1" https://x.test').method, 'POST');
  // -XPOST attached, combined boolean flags
  const attached = parseCurl("curl -sSLk -XPUT 'https://x.test' -H'x-a: 1' -b 'a=1' -b 'b=2'");
  assert.equal(attached.method, 'PUT');
  assert.equal(attached.insecure, true);
  assert.equal(attached.followRedirects, true);
  const cookie = attached.headers.find((x) => x.name === 'Cookie');
  assert.equal(cookie?.value, 'a=1; b=2');

  // -G moves data into the query string
  const g = parseCurl(`curl -G https://x.test/search -d 'q=ada' -d 'page=2'`);
  assert.equal(g.method, 'GET');
  assert.equal(g.url, 'https://x.test/search?q=ada&page=2');
  assert.equal(g.body, undefined);

  // --json sets headers and data
  const j = parseCurl(`curl --json '{"a":1}' https://x.test/api`);
  assert.equal(j.method, 'POST');
  assert.equal(j.headers.find((x) => x.name.toLowerCase() === 'accept')?.value, 'application/json');
  assert.equal(j.body?.kind, 'json');

  // non-JSON body with JSON content-type stays text and warns
  const text = parseCurl(`curl https://x.test -H 'content-type: application/json' -d 'not-json'`);
  assert.equal(text.body?.kind, 'text');
  assert.ok(text.warnings.some((w) => /not valid JSON/.test(w)));

  // form parts, including file field
  const form = parseCurl(`curl https://x.test/upload -F 'name=Ada' -F 'avatar=@/tmp/pic.png'`);
  assert.equal(form.method, 'POST');
  assert.equal(form.body?.kind, 'form');
  const parts = (form.body as any).parts;
  assert.deepEqual(parts[0], { name: 'name', value: 'Ada', file: false });
  assert.equal(parts[1].file, true);
  assert.equal(parts[1].value, '/tmp/pic.png');

  // ignored options produce warnings, GET with body drops body
  const w = parseCurl(`curl https://x.test -o out.txt --max-time 5`);
  assert.equal(w.warnings.length, 2);
  const dropped = parseCurl(`curl -X GET https://x.test -d 'a=1'`);
  assert.equal(dropped.body, undefined);
  assert.ok(dropped.warnings.some((x) => /cannot carry a body/.test(x)));

  // errors
  assert.throws(() => parseCurl('wget https://x.test'), /must start with curl/);
  assert.throws(() => parseCurl('curl -H "a: b"'), /No URL found/);
  assert.throws(() => parseCurl(''), /Paste a curl command/);
});

test('cURL → fetch / axios: valid JavaScript with JSON body, headers, form and cookie notes', () => {
  const cmd = `curl 'https://api.example.com/v1/users' \\
  -H 'accept: application/json' \\
  -H 'content-type: application/json' \\
  -H 'authorization: Bearer abc' \\
  --data-raw '{"name":"Ada","age":36}'`;
  const req = parseCurl(cmd);
  const fetchOut = toFetch(req);
  assert.match(fetchOut, /const response = await fetch\("https:\/\/api\.example\.com\/v1\/users", \{/);
  assert.match(fetchOut, /method: "POST",/);
  assert.match(fetchOut, /"authorization": "Bearer abc",/);
  assert.match(fetchOut, /body: JSON\.stringify\(\{/);
  assert.match(fetchOut, /"name": "Ada"/);
  assert.match(fetchOut, /if \(!response\.ok\)/);
  assert.match(fetchOut, /const data = await response\.json\(\);/);
  // generated fetch code must parse as a module body
  new Function('return (async () => {' + fetchOut + '})');

  const axiosOut = toAxios(req);
  assert.match(axiosOut, /^import axios from "axios";/);
  assert.match(axiosOut, /method: "post",/);
  assert.match(axiosOut, /url: "https:\/\/api\.example\.com\/v1\/users",/);
  assert.match(axiosOut, /data: \{/);
  assert.match(axiosOut, /"age": 36/);
  new Function('return (async () => {' + axiosOut.replace(/^import axios from "axios";\n/, '') + '})');

  const get = parseCurl(`curl https://x.test/ping -H 'Authorization: Bearer t' --compressed`);
  const fg = toFetch(get);
  assert.doesNotMatch(fg, /method: "GET",/);
  assert.doesNotMatch(fg, /Accept-Encoding/i); // browser-forbidden header is dropped
  assert.match(fg, /const data = await response\.text\(\);/);

  const cookie = toFetch(parseCurl(`curl https://x.test -b 'sid=1'`));
  assert.match(cookie, /Browsers cannot set the Cookie header/);

  const form = toFetch(parseCurl(`curl https://x.test/upload -F 'name=Ada' -F 'file=@/tmp/a.png'`));
  assert.match(form, /const form = new FormData\(\);/);
  assert.match(form, /form\.append\("name", "Ada"\);/);
  assert.match(form, /form\.append\("file", fileInput\.files\[0\], "a\.png"\);/);
  assert.match(form, /body: form,/);
  assert.doesNotMatch(form, /Content-Type/);

  const axForm = toAxios(parseCurl(`curl https://x.test/upload -F 'name=Ada'`));
  assert.match(axForm, /const form = new FormData\(\);/);
  assert.match(axForm, /data: form,/);
  new Function('return (async () => {' + axForm.replace(/^import axios from "axios";\n/, '') + '})');
});

test('cURL → Python requests: valid Python, json payload, forms, verify and redirect flags', () => {
  const cmd = `curl 'https://api.example.com/v1/users' -H 'content-type: application/json' -H 'authorization: Bearer abc' --data-raw '{"name":"Ada","vip":true,"note":null,"tags":["a"],"meta":{"x":1}}'`;
  const py = toPython(parseCurl(cmd));
  assert.match(py, /^import requests\n\nurl = "https:\/\/api\.example\.com\/v1\/users"/);
  assert.match(py, /headers = \{\n    "content-type": "application\/json",\n    "authorization": "Bearer abc",\n\}/);
  assert.match(py, /payload = \{\n    "name": "Ada",\n    "vip": True,\n    "note": None,\n/);
  assert.match(py, /response = requests\.post\(url, headers=headers, json=payload\)/);
  assert.match(py, /print\(response\.json\(\)\)/);
  execFileSync('python3', ['-c', 'import sys; compile(sys.stdin.read(), "<gen>", "exec")'], { input: py });

  const get = toPython(parseCurl(`curl https://x.test/ping`));
  assert.match(get, /response = requests\.get\(url\)/);
  assert.doesNotMatch(get, /headers=/);
  assert.match(get, /print\(response\.text\)/);

  const head = toPython(parseCurl(`curl -I https://x.test`));
  assert.match(head, /requests\.head\(url\)/);
  assert.doesNotMatch(head, /\.json\(\)|\.text\)/);

  const custom = toPython(parseCurl(`curl -X PURGE https://x.test/cache`));
  assert.match(custom, /requests\.request\("PURGE", url\)/);

  const form = toPython(parseCurl(`curl https://x.test/upload -F 'name=Ada' -F 'avatar=@/tmp/pic.png' -k -L -u user:pass`));
  assert.match(form, /"Authorization": "Basic dXNlcjpwYXNz",/);
  assert.match(form, /data = \{\n    "name": "Ada",\n\}/);
  assert.match(form, /files = \{\n    "avatar": open\("\/tmp\/pic\.png", "rb"\),\n\}/);
  assert.match(form, /requests\.post\(url, headers=headers, data=data, files=files, allow_redirects=True, verify=False\)/);
  assert.doesNotMatch(form, /content-type/i);
  execFileSync('python3', ['-c', 'import sys; compile(sys.stdin.read(), "<gen>", "exec")'], { input: form });

  const text = toPython(parseCurl(`curl https://x.test -d 'a=1&b=2'`));
  assert.match(text, /data = "a=1&b=2"/);
  assert.match(text, /requests\.post\(url, data=data\)/);
  execFileSync('python3', ['-c', 'import sys; compile(sys.stdin.read(), "<gen>", "exec")'], { input: text });

  // string with quotes/newlines is a valid Python literal
  const tricky = toPython(parseCurl(`curl https://x.test -H 'x-note: say "hi"' --data-raw $'line1\\nline2'`));
  execFileSync('python3', ['-c', 'import sys; compile(sys.stdin.read(), "<gen>", "exec")'], { input: tricky });
});

test('cURL → Go net/http: method, body reader, headers, multipart and TLS options', () => {
  const go = toGo(parseCurl(`curl https://api.example.com/v1/users -H 'content-type: application/json' --data-raw '{"name":"Ada"}'`));
  assert.match(go, /^package main\n\nimport \(/);
  assert.match(go, /"strings"/);
  assert.match(go, /payload := `\{"name":"Ada"\}`/);
  assert.match(go, /req, err := http\.NewRequest\("POST", "https:\/\/api\.example\.com\/v1\/users", strings\.NewReader\(payload\)\)/);
  assert.match(go, /req\.Header\.Set\("content-type", "application\/json"\)/);
  assert.match(go, /resp, err := client\.Do\(req\)/);

  const get = toGo(parseCurl(`curl https://x.test/ping`));
  assert.match(get, /http\.NewRequest\("GET", "https:\/\/x\.test\/ping", nil\)/);
  assert.doesNotMatch(get, /"strings"/);
  assert.doesNotMatch(get, /"bytes"/);

  const tls = toGo(parseCurl(`curl -k https://x.test`));
  assert.match(tls, /"crypto\/tls"/);
  assert.match(tls, /InsecureSkipVerify: true/);

  const form = toGo(parseCurl(`curl https://x.test/upload -F 'name=Ada' -F 'file=@/tmp/a.png'`));
  assert.match(form, /"bytes"/);
  assert.match(form, /"mime\/multipart"/);
  assert.match(form, /var buf bytes\.Buffer/);
  assert.match(form, /writer := multipart\.NewWriter\(&buf\)/);
  assert.match(form, /writer\.WriteField\("name", "Ada"\)/);
  assert.match(form, /\/\/ f, err := os\.Open\("\/tmp\/a\.png"\)/);
  assert.match(form, /req\.Header\.Set\("Content-Type", writer\.FormDataContentType\(\)\)/);
  // balanced braces — a quick sanity check on generated Go
  const opens = (form.match(/\{/g) || []).length;
  const closes = (form.match(/\}/g) || []).length;
  assert.equal(opens, closes);
});

test('cURL convertCurl: dispatches targets, reports warnings, and new tools are registered', () => {
  const input = `curl https://x.test -o out.txt`;
  for (const target of ['fetch', 'axios', 'python', 'go'] as const) {
    const r = convertCurl(input, target);
    assert.ok(r.code.length > 20, `${target} output should not be empty`);
    assert.ok(r.warnings.length === 1, `${target} should surface the ignored -o warning`);
  }
  // 5 new tools registered with components and pages wired
  for (const slug of ['json-to-dart', 'json-to-swift', 'json-to-zod', 'yaml-to-json', 'curl-to-code']) {
    const t = tools.find((x) => x.slug === slug);
    assert.ok(t, `missing tool ${slug}`);
    assert.ok(read('src/components/ToolPage.astro').includes(`'${slug}':`), `${slug} not in registry`);
  }
  // regression: each JSON→X tool must render JsonTool with its own format prop
  // (registering the bare JsonTool silently fell back to JSON Schema)
  const tp = read('src/components/ToolPage.astro');
  for (const [slug, comp, fmt] of [
    ['json-to-dart', 'JsonToDart', 'dart'],
    ['json-to-swift', 'JsonToSwift', 'swift'],
    ['json-to-zod', 'JsonToZod', 'zod'],
  ] as const) {
    assert.ok(tp.includes(`'${slug}': ${comp},`), `${slug} must map to ${comp}`);
    const wrapper = read(`src/components/tools/${comp}.astro`);
    assert.ok(wrapper.includes(`<JsonTool format="${fmt}" />`), `${comp} must pass format="${fmt}"`);
  }
  // yaml-to-json reuses JsonYamlTool and opens in YAML → JSON mode
  const yamlComp = read('src/components/tools/JsonYamlTool.astro');
  assert.ok(yamlComp.includes("slug === 'yaml-to-json'"));
  assert.ok(yamlComp.includes("dirSel.value = 'yaml2json'"));
  // JsonTool supports the three new formats
  const jt = read('src/components/tools/JsonTool.astro');
  for (const fmt of ['dart', 'swift', 'zod']) {
    assert.ok(jt.includes(`to${fmt[0].toUpperCase()}${fmt.slice(1)}`) || jt.includes(fmt), `JsonTool missing ${fmt}`);
  }
  assert.ok(read('src/components/tools/CurlToCodeTool.astro').includes('convertCurl'));
});
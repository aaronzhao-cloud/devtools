import test from 'node:test';
import assert from 'node:assert/strict';
import { convertToml, tomlToJson, tomlToYaml, jsonToToml, yamlToToml } from '../src/lib/toml-convert.ts';

const cargo = `[package]
name = "demo-cli"
version = "0.1.0"
edition = "2021"
authors = ["Ada Lovelace", "Grace Hopper"]

[dependencies]
serde = { version = "1.0", features = ["derive"] }
clap = "4.5"

[[bin]]
name = "demo"
path = "src/main.rs"

[profile.release]
opt-level = 3
lto = true
`;

const pyproject = `[project]
name = "sample"
version = "1.2.3"
requires-python = ">=3.11"
dependencies = ["httpx>=0.27", "pydantic"]

[tool.ruff]
line-length = 100
target-version = "py311"

[tool.ruff.lint]
select = ["E", "F", "I"]
`;

test('real Cargo.toml → JSON keeps tables, array of tables and inline tables', () => {
  const r = tomlToJson(cargo);
  assert.equal(r.ok, true);
  const obj = JSON.parse(r.output);
  assert.equal(obj.package.name, 'demo-cli');
  assert.deepEqual(obj.dependencies.serde, { version: '1.0', features: ['derive'] });
  assert.deepEqual(obj.bin, [{ name: 'demo', path: 'src/main.rs' }]);
  assert.equal(obj.profile.release.lto, true);
  assert.equal(obj.profile.release['opt-level'], 3);
});

test('real pyproject.toml → YAML keeps nested tables', () => {
  const r = tomlToYaml(pyproject);
  assert.equal(r.ok, true);
  assert.match(r.output, /^project:\n  name: sample/m);
  assert.match(r.output, /tool:\n  ruff:/m);
  assert.match(r.output, /target-version: py311/);
});

test('TOML dates and times become ISO strings in JSON output', () => {
  const r = tomlToJson('fixed = 2024-01-02\nstamp = 2024-01-02T07:32:00Z\n');
  assert.equal(r.ok, true);
  const obj = JSON.parse(r.output);
  assert.equal(obj.fixed, '2024-01-02');
  assert.equal(obj.stamp, '2024-01-02T07:32:00.000Z');
});

test('TOML syntax errors report line and column', () => {
  const r = tomlToJson('[a]\nx = ');
  assert.equal(r.ok, false);
  assert.match(r.error!, /line 2/);
  assert.equal(r.line, 2);
  const dup = tomlToJson('a = 1\na = 2');
  assert.equal(dup.ok, false);
  assert.equal(dup.line, 2);
  assert.match(dup.error!, /line 2/);
});

test('JSON → TOML round-trips through tomlToJson, skips null with a warning', () => {
  const input = JSON.stringify({ title: 'Demo', owner: { name: 'Ada', age: 36 }, tags: ['a', 'b'], nested: { x: 1, y: null, z: [true, 1.5] } });
  const r = jsonToToml(input);
  assert.equal(r.ok, true);
  assert.match(r.output, /title = "Demo"/);
  assert.match(r.output, /\[owner\]/);
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0], /nested\.y/);
  const back = tomlToJson(r.output);
  const obj = JSON.parse(back.output);
  assert.deepEqual(obj, { title: 'Demo', owner: { name: 'Ada', age: 36 }, tags: ['a', 'b'], nested: { x: 1, z: [true, 1.5] } });
});

test('JSON errors: bad syntax line number, non-object root', () => {
  const bad = jsonToToml('{"a": 1,\n "b": }');
  assert.equal(bad.ok, false);
  assert.match(bad.error!, /Invalid JSON/);
  assert.equal(bad.line, 2);
  const arr = jsonToToml('[1, 2, 3]');
  assert.equal(arr.ok, false);
  assert.match(arr.error!, /object at the top level/);
});

test('YAML → TOML handles nested maps and lists, reports syntax and empty docs', () => {
  const r = yamlToToml('name: demo\nlist:\n  - one\n  - two\nnested:\n  a: 1\n  b: true\n');
  assert.equal(r.ok, true);
  assert.match(r.output, /name = "demo"/);
  assert.match(r.output, /list = \[\n?\s*"one"/);
  assert.match(r.output, /\[nested\]/);
  const back = JSON.parse(tomlToJson(r.output).output);
  assert.deepEqual(back, { name: 'demo', list: ['one', 'two'], nested: { a: 1, b: true } });

  const bad = yamlToToml('a: [1, 2\nb: 3');
  assert.equal(bad.ok, false);
  assert.match(bad.error!, /Invalid YAML/);
  const empty = yamlToToml('# only a comment\n');
  assert.equal(empty.ok, false);
  const scalar = yamlToToml('just a string');
  assert.equal(scalar.ok, false);
  assert.match(scalar.error!, /object at the top level/);
});

test('unified convertToml modes and empty input', () => {
  assert.equal(convertToml('a = 1', 'toml-json').ok, true);
  assert.equal(convertToml('{"a":1}', 'json-toml').ok, true);
  assert.equal(convertToml('a = 1', 'toml-yaml').ok, true);
  assert.equal(convertToml('a: 1', 'yaml-toml').ok, true);
  assert.match(convertToml('  ', 'toml-json').error!, /Paste some TOML/);
  assert.match(convertToml('  ', 'json-toml').error!, /Paste some JSON/);
  assert.match(convertToml('  ', 'yaml-toml').error!, /Paste some YAML/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { parse as parseYaml } from 'yaml';
import { checkYaml, yamlSummary } from '../src/lib/yaml-validate.ts';

const GOOD = `# deploy config
name: api
version: "1.2.3"
replicas: 3
enabled: true
tags:
  - web
  - backend
env:
  NODE_ENV: production
  DEBUG: false
# database block
db:
  host: db.internal
  port: 5432
  options: { ssl: true, timeout: 30 }
`;

test('valid YAML: ok, 1 doc, formatted output preserves comments and re-parses to the same data', () => {
  const r = checkYaml(GOOD, { format: true, toJson: true });
  assert.equal(r.ok, true);
  assert.equal(r.documents, 1);
  assert.deepEqual(r.errors, []);
  assert.ok(r.formatted!.includes('# deploy config'));
  assert.ok(r.formatted!.includes('# database block'));
  const before = parseYaml(GOOD);
  const after = parseYaml(r.formatted!);
  assert.deepEqual(after, before);
  const json = JSON.parse(r.json!);
  assert.equal(json.replicas, 3);
  assert.equal(json.enabled, true);
  assert.deepEqual(json.tags, ['web', 'backend']);
  assert.equal(json.db.options.ssl, true);
});

test('formats messy indentation to clean 2-space (or chosen indent) YAML', () => {
  const messy = 'root:\n      a: 1\n      b:\n            - x\n            - y\n';
  const r = checkYaml(messy, { format: true });
  assert.equal(r.ok, true);
  assert.equal(r.formatted, 'root:\n  a: 1\n  b:\n    - x\n    - y\n');
  const r4 = checkYaml(messy, { format: true, indent: 4 });
  assert.equal(r4.ok, true);
  assert.match(r4.formatted!, /\n    a: 1/);
});

test('syntax errors report the right line and column', () => {
  const r = checkYaml('name: api\nitems: [1, 2\nnext: ok\n');
  assert.equal(r.ok, false);
  assert.ok(r.errors.length >= 1);
  assert.equal(r.errors[0].line, 3); // parser flags the line where the unterminated flow sequence is detected
  assert.match(r.errors[0].message, /flow sequence|unexpected/i);
  assert.match(r.errors[0].message, /items: \[1, 2/);
  const tab = checkYaml('a:\n\tb: 1\n');
  assert.equal(tab.ok, false);
  assert.equal(tab.errors[0].line, 2);
  assert.match(tab.errors[0].message, /tab/i);
  const colon = checkYaml('a: 1\nb: 2\n  c: 3\n');
  assert.equal(colon.ok, false);
  assert.ok(colon.errors[0].line >= 2 && colon.errors[0].line <= 3);
  assert.match(colon.errors[0].message, /Nested mappings|Implicit keys/);
});

test('duplicate keys are reported with the duplicate line', () => {
  const r = checkYaml('a: 1\nb: 2\na: 3\n');
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => /unique|duplicate/i.test(e.message)));
  assert.ok(r.errors.some((e) => e.line === 3));
});

test('multi-document YAML: counted, formatted with --- and converted to a JSON array', () => {
  const multi = 'kind: Deployment\nname: web\n---\nkind: Service\nname: web-svc\n---\n# just a comment\n';
  const r = checkYaml(multi, { format: true, toJson: true });
  assert.equal(r.ok, true);
  assert.equal(r.documents, 3);
  assert.deepEqual(JSON.parse(r.json!), [{ kind: 'Deployment', name: 'web' }, { kind: 'Service', name: 'web-svc' }, null]);
  assert.equal((r.formatted!.match(/^---$/gm) || []).length, 2);
  const parsed = r.formatted!.split('\n---\n').map((s) => parseYaml(s));
  assert.equal(parsed.length, 3);
});

test('error in a later document points at the right line', () => {
  const r = checkYaml('a: 1\n---\nb: [1, 2\n');
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.line === 4 && /b: \[1, 2/.test(e.message)));
});

test('empty, whitespace, scalars and empty values', () => {
  assert.equal(checkYaml('').ok, false);
  assert.equal(checkYaml('   \n').ok, false);
  const scalar = checkYaml('just a string\n', { toJson: true });
  assert.equal(scalar.ok, true);
  assert.equal(scalar.json, '"just a string"');
  const anchors = checkYaml('defaults: &d\n  a: 1\nprod:\n  <<: *d\n  b: 2\n', { format: true });
  assert.equal(anchors.ok, true);
  assert.ok(anchors.formatted!.includes('&d'));
  assert.equal(yamlSummary(GOOD), '1 document');
  assert.match(yamlSummary('a: [1'), /flow|unexpected/i);
});

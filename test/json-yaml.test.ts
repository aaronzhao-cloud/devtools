import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  convertJsonYaml,
  errorSnippet,
  jsonToYamlText,
  resultFileName,
  resultFileType,
  yamlToJsonText,
} from '../src/lib/json-yaml.ts';

const JSON_SAMPLE = '{\n  "name": "codetiny",\n  "version": "1.0.0",\n  "private": true,\n  "keywords": ["json", "yaml", "devtools"],\n  "config": {\n    "port": 8080,\n    "retries": 3\n  }\n}';
const YAML_SAMPLE = 'name: codetiny\nversion: 1.0.0\nprivate: true\nkeywords:\n  - json\n  - yaml\n  - devtools\nconfig:\n  port: 8080\n  retries: 3';

test('jsonToYamlText converts nested JSON with 2-space indent', () => {
  const r = jsonToYamlText(JSON_SAMPLE);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(
    r.output,
    'name: codetiny\nversion: 1.0.0\nprivate: true\nkeywords:\n  - json\n  - yaml\n  - devtools\nconfig:\n  port: 8080\n  retries: 3'
  );
  assert.equal(r.lines, 10);
  assert.equal(r.chars, r.output.length);
});

test('jsonToYamlText honours 4-space indent and sortKeys', () => {
  const r = jsonToYamlText('{"b":1,"a":{"z":true,"y":[1,2]}}', { indent: 4, sortKeys: true });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.output, 'a:\n    y:\n        - 1\n        - 2\n    z: true\nb: 1');
});

test('yamlToJsonText converts YAML to formatted JSON with 2 or 4 spaces', () => {
  const r = yamlToJsonText(YAML_SAMPLE);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(
    r.output,
    '{\n  "name": "codetiny",\n  "version": "1.0.0",\n  "private": true,\n  "keywords": [\n    "json",\n    "yaml",\n    "devtools"\n  ],\n  "config": {\n    "port": 8080,\n    "retries": 3\n  }\n}'
  );
  const four = yamlToJsonText('a:\n  b: 1', { indent: 4 });
  assert.equal(four.ok, true);
  if (four.ok) assert.equal(four.output, '{\n    "a": {\n        "b": 1\n    }\n}');
});

test('yamlToJsonText handles lists and Kubernetes manifests', () => {
  const yaml = 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web\n  labels:\n    app: web\nspec:\n  replicas: 2\n  template:\n    spec:\n      containers:\n        - name: web\n          image: nginx:1.27\n          ports:\n            - containerPort: 80\n';
  const r = yamlToJsonText(yaml, { indent: 2 });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const parsed = JSON.parse(r.output);
  assert.equal(parsed.kind, 'Deployment');
  assert.equal(parsed.spec.replicas, 2);
  assert.equal(parsed.spec.template.spec.containers[0].ports[0].containerPort, 80);
});

test('invalid JSON returns line, column and a caret snippet', () => {
  const r = jsonToYamlText('{\n  "a": 1,\n  "b": \n}');
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.ok(r.line && r.line >= 3);
  assert.ok(r.column && r.column >= 1);
  assert.match(r.snippet || '', /^3 \| /m);
  assert.match(r.snippet || '', /\^/);
});

test('invalid YAML returns line, column and a caret snippet', () => {
  const r = yamlToJsonText('a: 1\nb: [1, 2\nc: 3');
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.ok(r.line && r.line >= 1);
  assert.ok(r.column && r.column >= 1);
  assert.ok(r.snippet && r.snippet.includes('^'));
});

test('errorSnippet shows one line of context above and below', () => {
  const raw = 'one\ntwo\nthree\nfour\nfive';
  assert.equal(errorSnippet(raw, 3, 2), '2 | two\n3 | three\n  |  ^\n4 | four');
  assert.equal(errorSnippet(raw, 99, 1), '');
  assert.equal(errorSnippet(raw), '');
});

test('convertJsonYaml reports empty input and direction-aware file names', () => {
  const empty = convertJsonYaml('   ', 'json2yaml');
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.match(empty.message, /Paste some JSON/);
  const emptyYaml = convertJsonYaml('', 'yaml2json');
  assert.equal(emptyYaml.ok, false);
  if (!emptyYaml.ok) assert.match(emptyYaml.message, /Paste some YAML/);

  assert.equal(resultFileName('json2yaml'), 'data.yaml');
  assert.equal(resultFileName('yaml2json'), 'data.json');
  assert.equal(resultFileType('json2yaml'), 'application/yaml');
  assert.equal(resultFileType('yaml2json'), 'application/json');
});

test('round trip JSON → YAML → JSON keeps values', () => {
  const yaml = convertJsonYaml(JSON_SAMPLE, 'json2yaml', { indent: 2 });
  assert.equal(yaml.ok, true);
  if (!yaml.ok) return;
  const back = convertJsonYaml(yaml.output, 'yaml2json', { indent: 2 });
  assert.equal(back.ok, true);
  if (!back.ok) return;
  assert.deepEqual(JSON.parse(back.output), JSON.parse(JSON_SAMPLE));
});
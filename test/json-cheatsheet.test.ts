import test from 'node:test';
import assert from 'node:assert/strict';
import {
  diagnoseJson,
  VALID_SAMPLE,
  QUICK_SAMPLES,
  JSON_ERROR_CASES,
  JSON_RULES,
  JSON_TYPES,
  JSON_ESCAPES,
  JSON_CHEATSHEET_TOOLS,
  CHEATSHEET_DOWNLOAD_NAME,
  CHEATSHEET_DOWNLOAD_PATH,
  CHEATSHEET_URL,
  buildCheatSheetMarkdown,
  buildResultCopy,
  getNextStep,
} from '../src/lib/json-cheatsheet.ts';

test('json-cheatsheet: accepts the prefilled API sample', () => {
  const r = diagnoseJson(VALID_SAMPLE);
  assert.equal(r.ok, true);
  assert.equal(r.kind, 'valid');
  assert.equal(r.summary, 'object with 2 top-level keys');
  assert.match(r.message, /object with 2 top-level keys/);
});

test('json-cheatsheet: accepts arrays, scalars and empty containers', () => {
  assert.equal(diagnoseJson('[1, 2, 3]').summary, 'array with 3 items');
  assert.equal(diagnoseJson('[]').summary, 'empty array');
  assert.equal(diagnoseJson('"hello"').summary, 'string value');
  assert.equal(diagnoseJson('null').summary, 'null');
  assert.equal(diagnoseJson('{}').summary, 'empty object');
});

test('json-cheatsheet: reports empty input without throwing', () => {
  const r = diagnoseJson('   \n  ');
  assert.equal(r.ok, false);
  assert.equal(r.kind, 'empty');
});

test('json-cheatsheet: detects trailing commas with line and column', () => {
  const r = diagnoseJson('{\n  "name": "Maya",\n  "active": true,\n}');
  assert.equal(r.ok, false);
  assert.equal(r.kind, 'trailing-comma');
  assert.match(r.title, /Trailing comma/);
  assert.equal(r.line, 3);
  assert.ok(r.column > 1);
  assert.match(r.fix, /Delete the comma/);
});

test('json-cheatsheet: detects single quotes', () => {
  const r = diagnoseJson("{\n  'name': 'Maya'\n}");
  assert.equal(r.kind, 'single-quotes');
  assert.equal(r.line, 2);
  assert.match(r.message, /single quotes/i);
});

test('json-cheatsheet: detects unquoted keys', () => {
  const r = diagnoseJson('{\n  name: "Maya"\n}');
  assert.equal(r.kind, 'unquoted-keys');
  assert.equal(r.line, 2);
  assert.match(r.fix, /"name"/);
});

test('json-cheatsheet: detects comments', () => {
  const r = diagnoseJson('{\n  // database\n  "host": "db"\n}');
  assert.equal(r.kind, 'comments');
  assert.equal(r.line, 2);
});

test('json-cheatsheet: detects missing commas between properties', () => {
  const r = diagnoseJson('{\n  "name": "Maya"\n  "active": true\n}');
  assert.equal(r.kind, 'missing-comma');
  assert.ok(r.line >= 2);
  assert.match(r.fix, /comma/i);
});

test('json-cheatsheet: detects unclosed and mismatched brackets', () => {
  const unclosed = diagnoseJson('{\n  "users": [\n    { "id": 1 }\n  ]');
  assert.equal(unclosed.kind, 'unclosed-bracket');
  assert.equal(unclosed.line, 1);

  const mismatch = diagnoseJson('{\n  "users": [\n    { "id": 1 }\n}');
  assert.equal(mismatch.kind, 'mismatched-bracket');
  assert.match(mismatch.message, /does not match/);
});

test('json-cheatsheet: detects raw newlines inside strings', () => {
  const r = diagnoseJson('{\n  "note": "line one\nline two"\n}');
  assert.equal(r.kind, 'raw-newline');
  assert.equal(r.line, 2);
  assert.match(r.fix, /\\n/);
});

test('json-cheatsheet: detects NaN, undefined and leading zeros', () => {
  const nan = diagnoseJson('{\n  "score": NaN,\n  "count": undefined\n}');
  assert.equal(nan.kind, 'nan-undefined');
  assert.equal(nan.line, 2);

  const zero = diagnoseJson('{\n  "code": 0123\n}');
  assert.equal(zero.kind, 'leading-zero');
  assert.match(zero.message, /leading zero/);
});

test('json-cheatsheet: detects multiple top-level documents', () => {
  const r = diagnoseJson('{ "ok": true }\n{ "ok": false }');
  assert.equal(r.kind, 'multiple-documents');
  assert.equal(r.line, 2);
});

test('json-cheatsheet: detects a byte-order mark', () => {
  const r = diagnoseJson('\ufeff{"ok":true}');
  assert.equal(r.kind, 'bom');
  assert.equal(r.line, 1);
  assert.equal(r.column, 1);
});

test('json-cheatsheet: every page error case is diagnosed with the matching kind', () => {
  const expected: Record<string, string> = {
    'trailing-comma': 'trailing-comma',
    'single-quotes': 'single-quotes',
    'unquoted-keys': 'unquoted-keys',
    comments: 'comments',
    'missing-comma': 'missing-comma',
    'unclosed-bracket': 'unclosed-bracket',
    'raw-newline': 'raw-newline',
    'nan-undefined': 'nan-undefined',
  };
  for (const item of JSON_ERROR_CASES) {
    const bad = diagnoseJson(item.wrong);
    assert.equal(bad.ok, false, `${item.id} wrong should be invalid`);
    assert.equal(bad.kind, expected[item.id], `${item.id} wrong kind`);
    const good = diagnoseJson(item.right);
    assert.equal(good.ok, true, `${item.id} right should be valid`);
  }
  assert.equal(JSON_ERROR_CASES.length, 8);
});

test('json-cheatsheet: reference data covers the promised scope', () => {
  assert.equal(JSON_TYPES.length, 6);
  assert.equal(JSON_RULES.length, 4);
  assert.equal(QUICK_SAMPLES.length, 5);
  assert.equal(QUICK_SAMPLES[0].source, VALID_SAMPLE);
});

test('json-cheatsheet: Markdown export contains every reference section and tool', () => {
  const md = buildCheatSheetMarkdown();
  assert.ok(md.length > 2500);
  assert.match(md, /^# JSON Cheat Sheet$/m);
  assert.ok(md.includes(`URL: ${CHEATSHEET_URL}`));
  assert.ok(md.includes('Last checked: Dec 30, 2026'));
  assert.ok(md.includes('## JSON types'));
  for (const t of JSON_TYPES) assert.ok(md.includes(`| ${t.name} |`));
  assert.ok(md.includes('## 4 hard rules'));
  for (const r of JSON_RULES) assert.ok(md.includes(r.title));
  assert.ok(md.includes('## String escapes'));
  for (const [code] of JSON_ESCAPES) assert.ok(md.includes(`- \`${code}\``));
  assert.ok(md.includes('## Common JSON errors and fixes'));
  assert.equal((md.match(/^### /gm) || []).length, JSON_ERROR_CASES.length);
  for (const item of JSON_ERROR_CASES) {
    assert.ok(md.includes(`### ${item.title}`));
    assert.ok(md.includes(item.wrong));
    assert.ok(md.includes(item.right));
    assert.ok(md.includes(`**Fix:** ${item.fix}`));
  }
  assert.ok(md.includes('## JSON tools'));
  assert.equal(JSON_CHEATSHEET_TOOLS.length, 6);
  for (const tool of JSON_CHEATSHEET_TOOLS) {
    assert.ok(md.includes(`(${new URL(CHEATSHEET_URL).origin}${tool.href})`));
  }
  assert.ok(md.endsWith('\n'));
});

test('json-cheatsheet: Markdown export derives tool links from the configured URL', () => {
  const md = buildCheatSheetMarkdown({ url: 'https://example.test/templates/' });
  assert.ok(md.includes('URL: https://example.test/templates/'));
  assert.ok(md.includes('https://example.test/json-formatter/'));
  assert.ok(md.includes('https://example.test/json-repair/'));
  assert.ok(md.endsWith('\n'));
});

test('json-cheatsheet: copy result pretty-prints valid JSON and only copies the normalized document', () => {
  const source = '{"b":1,"a":[true,null]}';
  const d = diagnoseJson(source);
  const out = buildResultCopy(source, d);
  assert.equal(out, '{\n  "b": 1,\n  "a": [\n    true,\n    null\n  ]\n}\n');
  assert.deepEqual(JSON.parse(out), JSON.parse(source));
});

test('json-cheatsheet: copy result for invalid JSON gives location + fix without echoing input', () => {
  const source = '{\n  "name": "Maya",\n  "active": true,\n}';
  const d = diagnoseJson(source);
  const out = buildResultCopy(source, d);
  assert.match(out, /^Invalid JSON — Trailing comma/m);
  assert.match(out, /Line 3, column \d+/);
  assert.match(out, /Fix: Delete the comma/);
  assert.ok(out.includes(`Checked with JSON Cheat Sheet: ${CHEATSHEET_URL}`));
  assert.ok(!out.includes('Maya'));
  assert.equal(buildResultCopy('', diagnoseJson('   ')), '');
});

test('json-cheatsheet: next step switches between repair, formatter and JSON tools', () => {
  assert.deepEqual(getNextStep(diagnoseJson(VALID_SAMPLE)), { href: '/json-formatter/', label: 'Open in JSON Formatter' });
  assert.deepEqual(getNextStep(diagnoseJson('{"a":1,}')), { href: '/json-repair/', label: 'Repair this JSON' });
  assert.deepEqual(getNextStep(diagnoseJson('')), { href: '/json/', label: 'Browse JSON tools' });
  assert.equal(CHEATSHEET_DOWNLOAD_PATH, '/templates/json-cheat-sheet.md');
  assert.equal(CHEATSHEET_DOWNLOAD_NAME, 'codetiny-json-cheat-sheet.md');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { envToJson, jsonToEnv, parseEnv } from '../src/lib/env-json.ts';

test('parses comments, export prefix, quotes, escapes and inline comments', () => {
  const input = `# app config
NODE_ENV=production
export API_URL=https://api.example.com/v1
PORT = 3000 # http port
EMPTY=
QUOTED="hello world"
HASH_IN_QUOTES="abc # not a comment"
HASH_UNQUOTED=abc#def
SINGLE='literal \\n stays'
ESCAPED="line1\\nline2\\t\\"quoted\\" \\\\ backslash \\$dollar"
INLINE=value#nospace
`;
  const r = envToJson(input);
  assert.equal(r.ok, true, r.error);
  assert.equal(r.count, 10);
  assert.equal(r.data.NODE_ENV, 'production');
  assert.equal(r.data.API_URL, 'https://api.example.com/v1');
  assert.equal(r.data.PORT, '3000');
  assert.equal(r.data.EMPTY, '');
  assert.equal(r.data.QUOTED, 'hello world');
  assert.equal(r.data.HASH_IN_QUOTES, 'abc # not a comment');
  assert.equal(r.data.HASH_UNQUOTED, 'abc#def');
  assert.equal(r.data.SINGLE, 'literal \\n stays');
  assert.equal(r.data.ESCAPED, 'line1\nline2\t"quoted" \\ backslash $dollar');
  assert.equal(r.data.INLINE, 'value#nospace');
  assert.deepEqual(JSON.parse(r.json), r.data);
  assert.match(r.json, /"NODE_ENV": "production"/);
});

test('multiline double-quoted values, backtick and single-quoted multiline', () => {
  const pem = `PRIVATE_KEY="-----BEGIN KEY-----\\nabc\\n-----END KEY-----"
MULTI="first
second
third"
AFTER=ok
SINGLE_LINES='a
b'
`;
  const r = envToJson(pem);
  assert.equal(r.ok, true, r.error);
  assert.equal(r.data.PRIVATE_KEY, '-----BEGIN KEY-----\nabc\n-----END KEY-----');
  assert.equal(r.data.MULTI, 'first\nsecond\nthird');
  assert.equal(r.data.AFTER, 'ok');
  assert.equal(r.data.SINGLE_LINES, 'a\nb');
});

test('duplicate key warns and last value wins; BOM and CRLF handled', () => {
  const r = envToJson('\uFEFFA=1\r\nB=2\r\nA=3\r\n');
  assert.equal(r.ok, true);
  assert.equal(r.data.A, '3');
  assert.equal(r.data.B, '2');
  assert.ok(r.warnings.some((w) => /Duplicate key "A" on line 3 overrides line 1/.test(w)));
});

test('errors: blank, comments only, missing =, invalid key, unclosed quote, text after quote', () => {
  assert.match(envToJson('').error!, /Paste \.env/);
  assert.match(envToJson('# just a comment\n\n').error!, /No KEY=value pairs/);
  assert.match(parseEnv('JUST_A_KEY\n').error!, /Line 1: expected KEY=VALUE/);
  assert.match(parseEnv('1BAD=value\n').error!, /Line 1: .*not a valid variable name/);
  assert.match(parseEnv('A=1\nB="oops\nC=3\n').error!, /Line 2: unclosed double quote/);
  assert.match(parseEnv("A='oops\n").error!, /unclosed single quote/);
  assert.match(parseEnv('A="ok" trailing\n').error!, /Line 1: unexpected text after the closing quote/);
  assert.equal(parseEnv('A="ok" # fine\n').ok, true);
});

test('JSON → .env quotes values with spaces, #, quotes, newlines; safe values unquoted', () => {
  const json = JSON.stringify({
    NODE_ENV: 'production',
    PORT: 3000,
    DEBUG: true,
    EMPTY: '',
    NULLISH: null,
    GREETING: 'hello world',
    COLOR: '#ff0000',
    NOTE: 'line1\nline2 "quoted" \\ end',
    URL: 'https://api.example.com/v1?x=1&y=2',
    'BAD KEY': 'nope',
  });
  const bad = jsonToEnv(json);
  assert.equal(bad.ok, false);
  assert.match(bad.error!, /"BAD KEY" is not a valid environment variable name/);

  const good = jsonToEnv(JSON.stringify({ NODE_ENV: 'production', PORT: 3000, DEBUG: true, EMPTY: '', GT: 'hello world', COLOR: '#ff0000', NOTE: 'line1\nline2 "quoted" \\ end', URL: 'https://api.example.com/v1?x=1&y=2', OBJ: { a: 1 } }));
  assert.equal(good.ok, true);
  assert.match(good.env, /^NODE_ENV=production$/m);
  assert.match(good.env, /^PORT=3000$/m);
  assert.match(good.env, /^DEBUG=true$/m);
  assert.match(good.env, /^EMPTY=$/m);
  assert.match(good.env, /^GT="hello world"$/m);
  assert.match(good.env, /^COLOR="#ff0000"$/m);
  assert.match(good.env, /^NOTE="line1\\nline2 \\"quoted\\" \\\\ end"$/m);
  assert.match(good.env, /^URL="https:\/\/api\.example\.com\/v1\?x=1&y=2"$/m);
  assert.match(good.env, /^OBJ="\{\\"a\\":1\}"$/m);
  assert.ok(good.warnings.some((w) => /"OBJ" is a nested object/.test(w)));
});

test('round-trip: env → JSON → env → JSON keeps every value', () => {
  const src = 'A=1\nB="hello world"\nC="hash # inside"\nD="multi\\nline"\nE=\nF=\'single $literal\'\nG="quote \\"x\\" and \\\\ slash"\n';
  const first = envToJson(src);
  assert.equal(first.ok, true, first.error);
  const back = jsonToEnv(first.json, { sortKeys: true });
  assert.equal(back.ok, true, back.error);
  assert.match(back.env, /^A=1$/m);
  assert.match(back.env, /^B="hello world"$/m);
  assert.match(back.env, /^C="hash # inside"$/m);
  assert.match(back.env, /^D="multi\\nline"$/m);
  assert.match(back.env, /^E=$/m);
  assert.match(back.env, /^F="single \$literal"$/m);
  assert.match(back.env, /^G="quote \\"x\\" and \\\\ slash"$/m);
  const second = envToJson(back.env);
  assert.equal(second.ok, true, second.error);
  assert.deepEqual(second.data, first.data);
});

test('exportPrefix and sortKeys, plus JSON input errors', () => {
  const r = jsonToEnv('{"B":"2","A":"1"}', { exportPrefix: true, sortKeys: true });
  assert.equal(r.env, 'export A=1\nexport B=2\n');
  assert.match(jsonToEnv('').error!, /Paste a JSON object/);
  assert.match(jsonToEnv('{bad').error!, /Invalid JSON/);
  assert.match(jsonToEnv('[1,2]').error!, /flat object/);
  assert.match(jsonToEnv('"str"').error!, /flat object/);
  assert.match(jsonToEnv('{}').error!, /empty/);
});

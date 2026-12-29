import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  convertJsonEscape,
  escapeErrorSnippet,
  escapeFileName,
  escapeJsonDetailed,
  escapeJsonString,
  lineColumnAt,
  summaryText,
  unescapeJsonString,
} from '../src/lib/json-escape.ts';
import { toolBySlug } from '../src/data/tools.ts';

test('escapeJsonString escapes quotes, backslashes and control characters', () => {
  const input = 'He said "hi" to C:\\tools\nnext\tline';
  assert.equal(escapeJsonString(input), 'He said \\"hi\\" to C:\\\\tools\\nnext\\tline');
  assert.equal(escapeJsonString('abc', { wrap: true }), '"abc"');
  assert.equal(escapeJsonString(''), '');
  assert.equal(escapeJsonString('', { wrap: true }), '""');
});

test('escapeJsonDetailed counts what was escaped and wraps when asked', () => {
  const r = escapeJsonDetailed('"\\\n\t\u0001é', { wrap: true });
  assert.equal(r.output, '"\\"\\\\\\n\\t\\u0001é"');
  assert.deepEqual(r.summary, { quotes: 1, backslashes: 1, newlines: 1, tabs: 1, control: 1, unicode: 0, html: 0, slashes: 0, total: 5 });
  assert.match(summaryText(r.summary), /1 quote, 1 backslash, 1 line break, 1 tab, 1 control char/);
  assert.equal(summaryText({ quotes: 0, backslashes: 0, newlines: 0, tabs: 0, control: 0, unicode: 0, html: 0, slashes: 0, total: 0 }), 'Nothing needed escaping — the text is already safe inside a JSON string.');
});

test('escape options encode non-ASCII (including emoji surrogate pairs), slash and HTML characters', () => {
  assert.equal(escapeJsonString('café 👋', { escapeNonAscii: true }), 'caf\\u00e9 \\ud83d\\udc4b');
  assert.equal(escapeJsonString('a/b</script>&', { escapeSlash: true, escapeHtml: true }), 'a\\/b\\u003c\\/script\\u003e\\u0026');
  const r = escapeJsonDetailed('é<', { escapeNonAscii: true, escapeHtml: true });
  assert.equal(r.summary.unicode, 1);
  assert.equal(r.summary.html, 1);
  assert.equal(r.summary.total, 2);
  // Non-ASCII characters stay readable by default.
  assert.equal(escapeJsonString('中文 👋'), '中文 👋');
});

test('unescapeJsonString handles quoted and bare strings, unicode escapes and emoji', () => {
  const quoted = unescapeJsonString('"{\\"a\\":1,\\n\\"b\\":\\"caf\\u00e9\\"}"');
  assert.equal(quoted.ok, true);
  if (quoted.ok) {
    assert.equal(quoted.output, '{"a":1,\n"b":"café"}');
    assert.equal(quoted.decoded, 8);
    assert.equal(quoted.unicodeDecoded, 1);
  }
  const bare = unescapeJsonString('a\\"b\\\\c\\/d\\t\\u0041');
  assert.equal(bare.ok, true);
  if (bare.ok) assert.equal(bare.output, 'a"b\\c/d\tA');
  const emoji = unescapeJsonString('\\ud83d\\udc4b');
  assert.equal(emoji.ok, true);
  if (emoji.ok) assert.equal(emoji.output, '👋');
  const plain = unescapeJsonString('plain text');
  assert.equal(plain.ok, true);
  if (plain.ok) assert.equal(plain.output, 'plain text');
  assert.equal(unescapeJsonString('   ').ok, false);
});

test('unescapeJsonString round-trips an escaped JSON document with default options', () => {
  const raw = '{"path":"C:\\\\tools\\\\json","note":"He said \\"hi\\"\\nnext"}';
  const escaped = escapeJsonString(raw, { wrap: true });
  const back = unescapeJsonString(escaped);
  assert.equal(back.ok, true);
  if (back.ok) assert.equal(back.output, raw);
});

test('unescapeJsonString reports invalid escapes with line, column and caret snippet', () => {
  const bad = unescapeJsonString('"ok\\x"');
  assert.equal(bad.ok, false);
  if (!bad.ok) {
    assert.match(bad.message, /Invalid escape sequence \\x/);
    assert.equal(bad.line, 1);
    assert.equal(bad.column, 4);
    assert.match(bad.snippet || '', /\^/);
  }
  const badUnicode = unescapeJsonString('"\\u12G4"');
  assert.equal(badUnicode.ok, false);
  if (!badUnicode.ok) {
    assert.match(badUnicode.message, /Invalid \\u escape/);
    assert.equal(badUnicode.column, 2);
  }
  const multi = unescapeJsonString('line one\nbad \\q');
  assert.equal(multi.ok, false);
  if (!multi.ok) {
    assert.equal(multi.line, 2);
    assert.equal(multi.column, 5);
    assert.match(multi.snippet || '', /2 \| bad \\q/);
  }
  const trailing = unescapeJsonString('abc\\');
  assert.equal(trailing.ok, false);
  if (!trailing.ok) assert.match(trailing.message, /Trailing backslash/);
});

test('unescapeJsonString rejects missing closing quote and unescaped inner quotes', () => {
  const missing = unescapeJsonString('"abc\\n');
  assert.equal(missing.ok, false);
  if (!missing.ok) {
    assert.match(missing.message, /Missing closing double quote/);
    assert.equal(missing.line, 1);
    assert.equal(missing.column, 7);
  }
  const inner = unescapeJsonString('"a "b""');
  assert.equal(inner.ok, false);
  if (!inner.ok) {
    assert.match(inner.message, /Unescaped double quote/);
    assert.equal(inner.column, 4);
  }
});

test('minify and format validate strict JSON and return exact output', () => {
  const pretty = '{\n  "a": 1,\n  "b": [true, null]\n}';
  const min = convertJsonEscape(pretty, 'minify');
  assert.equal(min.ok, true);
  if (min.ok) {
    assert.equal(min.action, 'minify');
    assert.equal(min.output, '{"a":1,"b":[true,null]}');
    assert.equal(min.lines, 1);
  }
  const fmt = convertJsonEscape('{"a":{"b":1}}', 'format', { indent: 4 });
  assert.equal(fmt.ok, true);
  if (fmt.ok) assert.equal(fmt.output, '{\n    "a": {\n        "b": 1\n    }\n}');
  const bad = convertJsonEscape('{\n  "a": 1,\n}', 'minify');
  assert.equal(bad.ok, false);
  if (!bad.ok) {
    assert.ok(bad.line && bad.line >= 2);
    assert.ok(bad.column && bad.column >= 1);
    assert.match(bad.snippet || '', /\^/);
  }
  assert.equal(convertJsonEscape('   ', 'escape').ok, false);
});

test('auto action detects escaped input and otherwise escapes', () => {
  const q = convertJsonEscape('"hello"', 'auto');
  assert.equal(q.ok, true);
  if (q.ok) {
    assert.equal(q.action, 'unescape');
    assert.equal(q.output, 'hello');
  }
  const esc = convertJsonEscape('{\\"a\\":1}', 'auto');
  assert.equal(esc.ok, true);
  if (esc.ok) {
    assert.equal(esc.action, 'unescape');
    assert.equal(esc.output, '{"a":1}');
  }
  const doc = convertJsonEscape('{"a":1}', 'auto', { wrap: true });
  assert.equal(doc.ok, true);
  if (doc.ok) {
    assert.equal(doc.action, 'escape');
    assert.equal(doc.output, '"{\\"a\\":1}"');
  }
  const plain = convertJsonEscape('hello world', 'auto');
  assert.equal(plain.ok, true);
  if (plain.ok) assert.equal(plain.action, 'escape');
});

test('lineColumnAt, snippet and download filenames', () => {
  assert.deepEqual(lineColumnAt('one\ntwo\nthree', 4), { line: 2, column: 1 });
  assert.deepEqual(lineColumnAt('one\ntwo', 5), { line: 2, column: 2 });
  assert.equal(escapeErrorSnippet('one\ntwo\nthree\nfour', 3, 2), '2 | two\n3 | three\n  |  ^\n4 | four');
  assert.equal(escapeFileName('escape'), 'json-escaped.txt');
  assert.equal(escapeFileName('unescape'), 'json-unescaped.txt');
  assert.equal(escapeFileName('minify'), 'json-minified.json');
  assert.equal(escapeFileName('format'), 'json-formatted.json');
});

test('registry json-escape-unescape copy and computed examples stay consistent', () => {
  const tool = toolBySlug('json-escape-unescape');
  assert.ok(tool);
  assert.ok(tool!.title.length >= 55 && tool!.title.length <= 60, `title length ${tool!.title.length}`);
  assert.ok(tool!.description.length >= 140 && tool!.description.length <= 160, `description length ${tool!.description.length}`);
  assert.ok(tool!.intro.length > 120);
  assert.ok(tool!.faq.length >= 5);
  assert.ok((tool!.troubleshoot?.length || 0) >= 3);
  assert.ok((tool!.examples?.length || 0) >= 2);
  assert.equal(tool!.updated, '2026-12-30');

  const [ex1, ex2, ex3] = tool!.examples!;
  const r1 = convertJsonEscape(ex1.input, 'escape', { wrap: true });
  assert.equal(r1.ok, true);
  if (r1.ok) assert.equal(r1.output, ex1.output, 'example 1 must match real Escape output');

  const r2 = convertJsonEscape(ex2.input, 'unescape');
  assert.equal(r2.ok, true);
  if (r2.ok) assert.equal(r2.output, ex2.output, 'example 2 must match real Unescape output');

  const r3 = convertJsonEscape(ex3.input, 'escape', { escapeNonAscii: true, escapeHtml: true, wrap: false });
  assert.equal(r3.ok, true);
  if (r3.ok) assert.equal(r3.output, ex3.output, 'example 3 must match real option output');
});
import test from 'node:test';
import assert from 'node:assert/strict';
import { textToMorse, morseToText, dedupeLines, sanitizeHtml } from '../src/lib/text-tools.ts';
import { renderMarkdown } from '../src/lib/markdown.ts';

test('textToMorse encodes letters, digits and words', () => {
  assert.equal(textToMorse('SOS'), '... --- ...');
  assert.equal(textToMorse('hi there'), '.... .. / - .... . .-. .');
  assert.equal(textToMorse('A1?'), '.- .---- ..--..');
  assert.equal(textToMorse(''), '');
});

test('textToMorse marks unknown symbols with ?', () => {
  assert.equal(textToMorse('é'), '?');
});

test('morseToText round-trips text and accepts | separators', () => {
  const msg = 'HELLO WORLD 2026';
  const morse = textToMorse(msg);
  assert.equal(morseToText(morse), msg);
  assert.equal(morseToText('... --- ... / ... --- ...'), 'SOS SOS');
  assert.equal(morseToText('... --- ... | ... --- ...'), 'SOS SOS');
  assert.equal(morseToText('... --- ...   ... --- ...'), 'SOS SOS');
  assert.equal(morseToText(''), '');
});

test('morseToText unknown code becomes ?', () => {
  assert.equal(morseToText('........'), '?');
});

test('dedupeLines keeps first occurrence and reports counts', () => {
  const r = dedupeLines('a\nb\na\nc\nb');
  assert.equal(r.text, 'a\nb\nc');
  assert.equal(r.before, 5);
  assert.equal(r.after, 3);
  assert.equal(r.removed, 2);
});

test('dedupeLines options: trim, ignoreCase, removeEmpty, sort', () => {
  assert.equal(dedupeLines(' a \na', { trim: true }).text, 'a');
  assert.equal(dedupeLines('A\na', { ignoreCase: true }).text, 'A');
  assert.equal(dedupeLines('a\n\nb\n  \n', { removeEmpty: true }).after, 2);
  assert.equal(dedupeLines('b\nc\na', { sort: 'asc' }).text, 'a\nb\nc');
  assert.equal(dedupeLines('b\nc\na', { sort: 'desc' }).text, 'c\nb\na');
  assert.equal(dedupeLines('a\r\nb\r\na').text, 'a\nb');
});

test('sanitizeHtml strips scripts, event handlers and javascript urls', () => {
  const dirty = '<p onclick="alert(1)">hi</p><script>alert(2)</script><a href="javascript:alert(3)">x</a><img src=x onerror=alert(4)><iframe src="https://evil"></iframe><style>body{}</style>';
  const clean = sanitizeHtml(dirty);
  assert.ok(!/script/i.test(clean));
  assert.ok(!/onclick/i.test(clean));
  assert.ok(!/onerror/i.test(clean));
  assert.ok(!/javascript:/i.test(clean));
  assert.ok(!/iframe/i.test(clean));
  assert.ok(!/<style/i.test(clean));
  assert.ok(clean.includes('>hi</p>'));
  assert.ok(clean.includes('<img src=x>'));
});

test('renderMarkdown renders GFM and sanitizes output', () => {
  const html = renderMarkdown('# Title\n\n- one\n- **two**\n\n```js\nconst a = 1;\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1))');
  assert.ok(html.includes('<h1'));
  assert.ok(html.includes('<strong>two</strong>'));
  assert.ok(html.includes('<code'));
  assert.ok(html.includes('<table>'));
  assert.ok(!/script/i.test(html));
  assert.ok(!/javascript:/i.test(html));
});

test('renderMarkdown handles empty input', () => {
  assert.equal(renderMarkdown('').trim(), '');
});
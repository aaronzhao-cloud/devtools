import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  codePointRange,
  decodeUnicodeText,
  escapeToUnicode,
  inspectUnicodeText,
  unicodeDownloadName,
  unicodeErrorSnippet,
  unicodeInspectorTsv,
  unicodeLineColumnAt,
} from '../src/lib/unicode-tool.ts';
import { tools } from '../src/data/tools.ts';

const SAMPLE = 'Café ☕ — 世界 😀';

test('unicode escape: default JavaScript format escapes non-ASCII and uses surrogate pairs', () => {
  const r = escapeToUnicode(SAMPLE);
  assert.equal(r.output, 'Caf\\u00E9 \\u2615 \\u2014 \\u4E16\\u754C \\uD83D\\uDE00');
  assert.equal(r.stats.codePoints, 13);
  assert.equal(r.stats.escapedCount, 6);
  assert.equal(r.stats.asciiCount, 7);
  assert.equal(r.stats.nonAsciiCount, 6);
  assert.equal(r.stats.astralCount, 1);
  assert.equal(r.stats.surrogatePairs, 1);
  assert.equal(r.stats.invisibleCount, 0);
  assert.equal(r.rows.length, 13);
  assert.equal(r.rows[12].uplus, 'U+1F600');
});

test('unicode escape: every output notation formats accents, CJK and emoji correctly', () => {
  assert.equal(escapeToUnicode(SAMPLE, { format: 'es6' }).output, 'Caf\\u{00E9} \\u{2615} \\u{2014} \\u{4E16}\\u{754C} \\u{1F600}');
  assert.equal(escapeToUnicode(SAMPLE, { format: 'html' }).output, 'Caf&#xE9; &#x2615; &#x2014; &#x4E16;&#x754C; &#x1F600;');
  assert.equal(escapeToUnicode(SAMPLE, { format: 'htmlDec' }).output, 'Caf&#233; &#9749; &#8212; &#19990;&#30028; &#128512;');
  assert.equal(escapeToUnicode('Hi 世', { format: 'uplus' }).output, 'U+0048 U+0069 U+0020 U+4E16');
  assert.equal(escapeToUnicode(SAMPLE, { format: 'python' }).output, 'Caf\\u00E9 \\u2615 \\u2014 \\u4E16\\u754C \\U0001F600');
  assert.equal(escapeToUnicode(SAMPLE, { format: 'css' }).output, 'Caf\\00E9  \\2615  \\2014  \\4E16\\754C  \\01F600');
  assert.equal(escapeToUnicode('Hi 世', { format: 'url' }).output, 'Hi%20%E4%B8%96');
  assert.equal(escapeToUnicode('', { format: 'js' }).output, '');
});

test('unicode escape: scope, uppercase and normalization options are honoured', () => {
  assert.equal(escapeToUnicode('é', { uppercase: false }).output, '\\u00e9');
  assert.equal(escapeToUnicode('Hi 世', { scope: 'all' }).output, '\\u0048\\u0069\\u0020\\u4E16');
  assert.equal(escapeToUnicode('A\t世', { scope: 'nonPrint' }).output, 'A\\u0009\\u4E16');
  assert.equal(escapeToUnicode('A\t世', { scope: 'nonAscii' }).output, 'A\t\\u4E16');
  const decomposed = 'e\u0301';
  const nfc = escapeToUnicode(decomposed, { normalize: 'NFC' });
  assert.equal(nfc.output, '\\u00E9');
  assert.equal(nfc.stats.codePoints, 1);
  assert.equal(nfc.stats.normalized, true);
  const raw = escapeToUnicode(decomposed, { normalize: 'none' });
  assert.equal(raw.output, 'e\\u0301');
  assert.equal(raw.stats.codePoints, 2);
  assert.equal(raw.stats.normalized, false);
  const nfd = escapeToUnicode('é', { normalize: 'NFD' });
  assert.equal(nfd.output, 'e\\u0301');
});

test('unicode inspector: one row per code point with byte and escape details', () => {
  const insp = inspectUnicodeText('A😀\u00A0\u200B');
  assert.equal(insp.total, 4);
  assert.equal(insp.astralCount, 1);
  assert.equal(insp.invisibleCount, 2);
  assert.equal(insp.utf8Bytes, 1 + 4 + 2 + 3);
  const emoji = insp.rows[1];
  assert.equal(emoji.codePoint, 0x1f600);
  assert.equal(emoji.uplus, 'U+1F600');
  assert.equal(emoji.hex, '1F600');
  assert.equal(emoji.decimal, 128512);
  assert.equal(emoji.utf8, 'F0 9F 98 80');
  assert.equal(emoji.utf16, 'D83D DE00');
  assert.equal(emoji.js, '\\uD83D\\uDE00');
  assert.equal(emoji.es6, '\\u{1F600}');
  assert.equal(emoji.htmlHex, '&#x1F600;');
  assert.equal(emoji.htmlDec, '&#128512;');
  assert.equal(emoji.python, '\\U0001F600');
  assert.equal(emoji.range, 'Emoji');
  const nbsp = insp.rows[2];
  assert.equal(nbsp.display, 'NBSP');
  assert.equal(nbsp.invisible, true);
  assert.equal(insp.rows[3].display, 'ZWSP');
  assert.equal(insp.rows[3].invisible, true);
  assert.equal(codePointRange(0x4e16), 'CJK');
  assert.equal(codePointRange(0x41), 'ASCII');
});

test('unicode decode: mixed escapes decode in one pass and merge surrogate pairs', () => {
  const input = 'Say \\u4E2D\\u6587 \\u{1F600} U+0041 \\uD83C\\uDF89 &#x4E16; &#30028; \\x41 %E4%B8%96';
  const r = decodeUnicodeText(input);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.output, 'Say 中文 😀 A 🎉 世 界 A 世');
  assert.equal(r.replacements, 9);
  assert.equal(r.byType.js, 2);
  assert.equal(r.byType.jsPair, 1);
  assert.equal(r.byType.es6, 1);
  assert.equal(r.byType.uplus, 1);
  assert.equal(r.byType.htmlHex, 1);
  assert.equal(r.byType.htmlDec, 1);
  assert.equal(r.byType.hex, 1);
  assert.equal(r.byType.percent, 1);
  assert.equal(r.warnings.length, 0);
});

test('unicode decode: python, CSS, legacy %u and lowercase escapes work', () => {
  const r = decodeUnicodeText('\\U0001F600 \\4E16  \\754c  \\u4e16 %u754C');
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.output, '😀 世 界 世 界');
  const noPct = decodeUnicodeText('%E4%B8%96 %u4E16', { decodePercent: false });
  assert.equal(noPct.ok, true);
  if (noPct.ok) {
    assert.equal(noPct.output, '%E4%B8%96 %u4E16');
    assert.equal(noPct.replacements, 0);
    assert.equal(noPct.warnings.length, 1);
  }
});

test('unicode decode: escaped backslashes are not double-decoded', () => {
  const r = decodeUnicodeText('\\\\u0041');
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.output, '\\u0041');
  const named = decodeUnicodeText('&eacute; &amp;');
  assert.equal(named.ok, true);
  if (named.ok) assert.equal(named.output, '&eacute; &amp;');
});

test('unicode decode: malformed escapes report exact line, column, snippet and problem list', () => {
  const incomplete = decodeUnicodeText('ok\nfoo \\u12');
  assert.equal(incomplete.ok, false);
  if (!incomplete.ok) {
    assert.match(incomplete.message, /Incomplete or invalid \\uXXXX/);
    assert.equal(incomplete.line, 2);
    assert.equal(incomplete.column, 5);
    assert.match(incomplete.snippet, /> 2 \| foo \\u12/);
    assert.match(incomplete.snippet, /\^/);
    assert.equal(incomplete.problems.length, 1);
  }
  const loneHigh = decodeUnicodeText('\\uD83D');
  assert.equal(loneHigh.ok, false);
  if (!loneHigh.ok) assert.match(loneHigh.message, /Lone high surrogate/);
  const loneLow = decodeUnicodeText('\\uDE00');
  assert.equal(loneLow.ok, false);
  if (!loneLow.ok) assert.match(loneLow.message, /Lone low surrogate/);
  const outOfRange = decodeUnicodeText('\\u{110000}');
  assert.equal(outOfRange.ok, false);
  if (!outOfRange.ok) assert.match(outOfRange.message, /outside the Unicode scalar range/);
  const badHtml = decodeUnicodeText('x &#65 y');
  assert.equal(badHtml.ok, false);
  if (!badHtml.ok) {
    assert.match(badHtml.message, /missing a closing semicolon/);
    assert.equal(badHtml.column, 3);
  }
  const badPercent = decodeUnicodeText('%FF');
  assert.equal(badPercent.ok, false);
  if (!badPercent.ok) assert.match(badPercent.message, /not valid UTF-8/);
  const multi = decodeUnicodeText('\\u12\n\\x4');
  assert.equal(multi.ok, false);
  if (!multi.ok) {
    assert.equal(multi.problems.length, 2);
    assert.equal(multi.problems[0].line, 1);
    assert.equal(multi.problems[1].line, 2);
  }
});

test('unicode helpers: line/column, snippet, download names and TSV export', () => {
  assert.deepEqual(unicodeLineColumnAt('ab\ncd', 0), { line: 1, column: 1 });
  assert.deepEqual(unicodeLineColumnAt('ab\ncd', 3), { line: 2, column: 1 });
  assert.deepEqual(unicodeLineColumnAt('ab\ncd', 999), { line: 2, column: 3 });
  assert.match(unicodeErrorSnippet('ab\ncd', 3), /> 2 \| cd/);
  assert.equal(unicodeDownloadName('', 'encode'), 'text.escaped.txt');
  assert.equal(unicodeDownloadName('', 'decode'), 'text.decoded.txt');
  assert.equal(unicodeDownloadName('notes.txt', 'encode'), 'notes.escaped.txt');
  assert.equal(unicodeDownloadName('notes.decoded.txt', 'encode'), 'notes.escaped.txt');
  assert.equal(unicodeDownloadName('app.json', 'decode'), 'app.decoded.txt');
  const insp = inspectUnicodeText('A世');
  const tsv = unicodeInspectorTsv(insp.rows);
  const lines = tsv.trim().split('\n');
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^#\tChar\tDisplay\tCode point/);
  assert.match(lines[1], /\tU\+0041\t65\t41\t0041\t/);
  assert.match(lines[2], /U\+4E16\t19990\tE4 B8 96\t4E16/);
});

test('unicode-converter data: examples are computed by the real functions and fields meet the rules', () => {
  const tool = tools.find((t) => t.slug === 'unicode-converter');
  assert.ok(tool);
  if (!tool) return;
  assert.ok(tool.title.length >= 55 && tool.title.length <= 60, `title length ${tool.title.length}`);
  assert.ok(tool.description.length >= 140 && tool.description.length <= 160, `description length ${tool.description.length}`);
  assert.ok(tool.faq.length >= 5);
  assert.ok((tool.troubleshoot?.length ?? 0) >= 3);
  assert.ok((tool.examples?.length ?? 0) >= 2);
  assert.equal(tool.updated, '2026-12-30');
  const ex1 = tool.examples![0];
  assert.equal(escapeToUnicode(ex1.input).output, ex1.output);
  const ex2 = tool.examples![1];
  const decoded = decodeUnicodeText(ex2.input);
  assert.equal(decoded.ok, true);
  if (decoded.ok) assert.equal(decoded.output, ex2.output);
});

test('unicode-converter component keeps inspector, upload, keyboard and mobile contracts', () => {
  const file = path.resolve(process.cwd(), 'src/components/tools/UnicodeConverterTool.astro');
  const src = fs.readFileSync(file, 'utf8');
  for (const token of [
    'unc-mode-decode',
    'unc-table',
    'unc-inspector',
    'unc-inv-warn',
    'unc-drop',
    'unc-insp-copy',
    'stopPropagation()',
    "execCommand('copy')",
    'unicodeInspectorTsv',
    'unicodeDownloadName',
    'type="file"',
    'max-width: 720px',
  ]) {
    assert.ok(src.includes(token), `missing ${token}`);
  }
});
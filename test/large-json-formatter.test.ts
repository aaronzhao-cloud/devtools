import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  highlightJsonLine,
  largeJsonCore,
  largeJsonDownloadName,
  slicePreview,
} from '../src/lib/large-json.ts';
import { toolBySlug } from '../src/data/tools.ts';

test('largeJsonCore formats with 2, 4 and tab indents while preserving key order by default', () => {
  const raw = '{"b":2,"a":{"y":[3,4],"z":1}}';
  const two = largeJsonCore(raw);
  assert.equal(two.ok, true);
  if (two.ok) {
    assert.equal(two.output, '{\n  "b": 2,\n  "a": {\n    "y": [\n      3,\n      4\n    ],\n    "z": 1\n  }\n}');
    assert.equal(two.preview, two.output);
    assert.equal(two.previewTruncated, false);
    assert.equal(two.lineCount, 10);
  }
  const four = largeJsonCore(raw, { indent: '4' });
  assert.equal(four.ok, true);
  if (four.ok) assert.match(four.output, /\n    "b": 2,/);
  const tab = largeJsonCore(raw, { indent: 'tab' });
  assert.equal(tab.ok, true);
  if (tab.ok) assert.match(tab.output, /\n\t"b": 2,/);
});

test('largeJsonCore minifies, recursively sorts keys and keeps array order', () => {
  const min = largeJsonCore('{ "active": true, "items": [1, 2, 3] }', { mode: 'min' });
  assert.equal(min.ok, true);
  if (min.ok) {
    assert.equal(min.output, '{"active":true,"items":[1,2,3]}');
    assert.equal(min.lineCount, 1);
  }
  const sorted = largeJsonCore('{"b":2,"a":{"z":1,"y":[3,4]}}', { indent: '2', sortKeys: true });
  assert.equal(sorted.ok, true);
  if (sorted.ok) {
    assert.equal(sorted.output, '{\n  "a": {\n    "y": [\n      3,\n      4\n    ],\n    "z": 1\n  },\n  "b": 2\n}');
    assert.ok(sorted.output.indexOf('"y"') < sorted.output.indexOf('"z"'));
    assert.ok(sorted.output.indexOf('3') < sorted.output.indexOf('4'), 'array order stays unchanged');
  }
});

test('largeJsonCore reports bytes, lines, structure stats and preview truncation', () => {
  const raw = '{"users":[{"id":1,"name":"Ada"},{"id":2,"name":"Lin"}],"ok":true}';
  const full = largeJsonCore(raw);
  assert.equal(full.ok, true);
  if (full.ok) {
    assert.equal(full.inputBytes, 65);
    assert.ok(full.outputBytes > full.inputBytes);
    assert.equal(full.stats.keys, 6);
    assert.equal(full.stats.objects, 3);
    assert.equal(full.stats.arrays, 1);
    assert.equal(full.stats.maxDepth, 3);
    assert.equal(full.stats.values, 5);
  }
  const cut = largeJsonCore(raw, { previewLimit: 20 });
  assert.equal(cut.ok, true);
  if (cut.ok) {
    assert.equal(cut.preview.length, 20);
    assert.equal(cut.previewTruncated, true);
    assert.equal(cut.outputChars, cut.output.length);
    assert.ok(cut.lineCount > 1);
  }
});

test('largeJsonCore returns line, column, position and a caret snippet for invalid JSON', () => {
  const bad = largeJsonCore('{\n  "a": 1,\n  "b": \n}', { previewLimit: 100 });
  assert.equal(bad.ok, false);
  if (!bad.ok) {
    assert.ok((bad.line || 0) >= 3, `line ${bad.line}`);
    assert.ok((bad.column || 0) >= 1);
    assert.ok((bad.position || 0) > 0);
    assert.match(bad.snippet || '', /\^/);
    assert.match(bad.snippet || '', />\s+4 \| \}/);
    assert.doesNotMatch(bad.message, /is not valid JSON/i);
  }
  const trailing = largeJsonCore('{"a": 1,}', {});
  assert.equal(trailing.ok, false);
  if (!trailing.ok) {
    assert.equal(trailing.line, 1);
    assert.ok((trailing.column || 0) >= 8);
    assert.match(trailing.snippet || '', /\^/);
  }
  const empty = largeJsonCore('   \n ', {});
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.match(empty.message, /Empty input/);
});

test('slicePreview limits by lines or characters and marks truncation', () => {
  const text = Array.from({ length: 10 }, (_, i) => `line ${i + 1}`).join('\n');
  const byLines = slicePreview(text, 3, 10000);
  assert.equal(byLines.preview, 'line 1\nline 2\nline 3');
  assert.equal(byLines.truncated, true);
  assert.equal(byLines.shownLines, 3);
  const byChars = slicePreview(text, 10, 14);
  assert.equal(byChars.preview, 'line 1\nline 2');
  assert.equal(byChars.truncated, true);
  const single = slicePreview('{"a":"' + 'x'.repeat(500) + '"}', 300, 40);
  assert.equal(single.preview.length, 40);
  assert.equal(single.truncated, true);
  assert.equal(single.shownLines, 1);
  const all = slicePreview('{"a":1}', 300, 1000);
  assert.equal(all.preview, '{"a":1}');
  assert.equal(all.truncated, false);
  assert.equal(all.shownLines, 1);
});

test('highlightJsonLine escapes HTML and classifies keys, strings, numbers, booleans and null', () => {
  const html = highlightJsonLine('  "key": ["<script>&", 12.5, true, null]');
  assert.ok(html.includes('<span class="lj-key">"key"</span>'));
  assert.ok(html.includes('<span class="lj-str">"&lt;script&gt;&amp;"</span>'));
  assert.ok(html.includes('<span class="lj-num">12.5</span>'));
  assert.ok(html.includes('<span class="lj-bool">true</span>'));
  assert.ok(html.includes('<span class="lj-null">null</span>'));
  assert.equal(html.includes('<script>'), false);
});

test('largeJsonDownloadName keeps the base name and adds mode suffixes', () => {
  assert.equal(largeJsonDownloadName('orders.json', 'pretty'), 'orders.formatted.json');
  assert.equal(largeJsonDownloadName('orders.json', 'min'), 'orders.min.json');
  assert.equal(largeJsonDownloadName('data.geojson', 'pretty'), 'data.formatted.json');
  assert.equal(largeJsonDownloadName('folder/my report.txt', 'min'), 'my-report.min.json');
  assert.equal(largeJsonDownloadName(undefined, 'pretty'), 'data.formatted.json');
});

test('serialized core and slicer are self-contained for embedding in a Web Worker', () => {
  const coreFn = new Function('return (' + largeJsonCore.toString() + ')')();
  const sliceFn = new Function('return (' + slicePreview.toString() + ')')();
  const raw = '{"b":2,"a":[1,2]}';
  const direct = largeJsonCore(raw, { mode: 'pretty', indent: '2', sortKeys: true, previewLimit: 12 });
  const embedded = coreFn(raw, { mode: 'pretty', indent: '2', sortKeys: true, previewLimit: 12 });
  assert.equal(embedded.ok, true);
  assert.equal(direct.ok, true);
  if (direct.ok && embedded.ok) {
    assert.equal(embedded.output, direct.output);
    assert.equal(embedded.preview, direct.preview);
    assert.deepEqual(embedded.stats, direct.stats);
    const sliced = sliceFn(direct.output, 2, 1000);
    assert.equal(sliced.preview, direct.output.split('\n').slice(0, 2).join('\n'));
    assert.equal(sliced.truncated, true);
  }
});

test('registry large-json-formatter copy, FAQ, troubleshoot and examples stay consistent', () => {
  const tool = toolBySlug('large-json-formatter');
  assert.ok(tool);
  assert.ok(tool!.title.length >= 55 && tool!.title.length <= 60, `title length ${tool!.title.length}`);
  assert.ok(tool!.description.length >= 140 && tool!.description.length <= 160, `description length ${tool!.description.length}`);
  assert.ok(tool!.intro.length > 120);
  assert.ok(tool!.faq.length >= 5);
  assert.ok((tool!.troubleshoot?.length || 0) >= 3);
  assert.ok((tool!.examples?.length || 0) >= 2);
  assert.equal(tool!.updated, '2026-12-30');
  const copy = [tool!.intro, ...tool!.steps, ...tool!.faq.map((f) => `${f.q} ${f.a}`), ...tool!.troubleshoot!.map((t) => `${t.symptom} ${t.fix}`)].join(' ');
  assert.match(copy, /100 MB/);
  assert.match(copy, /Web Worker/);
  assert.match(copy, /never leave the tab|uploaded to a server/i);
  assert.match(copy, /commercial/i);
  assert.match(copy, /Sort keys A→Z/i);

  const [ex1, ex2] = tool!.examples!;
  const r1 = largeJsonCore(ex1.input, { mode: 'pretty', indent: '2', sortKeys: true, previewLimit: 10000 });
  assert.equal(r1.ok, true);
  if (r1.ok) assert.equal(r1.output, ex1.output, 'example 1 must match real Format + Sort keys output');
  const r2 = largeJsonCore(ex2.input, { mode: 'min', previewLimit: 10000 });
  assert.equal(r2.ok, true);
  if (r2.ok) assert.equal(r2.output, ex2.output, 'example 2 must match real Minify output');
});

test('component keeps hidden file card, loading and error blocks hidden despite flex display rules', () => {
  const src = readFileSync(new URL('../src/components/tools/LargeJsonFormatter.astro', import.meta.url), 'utf8');
  assert.match(src, /\.lj \[hidden\]\s*\{\s*display:\s*none\s*!important;/);
  assert.match(src, /class="lj-filecard" hidden/);
  assert.match(src, /class="lj-empty lj-loading" hidden/);
  assert.match(src, /class="lj-error" hidden/);
});
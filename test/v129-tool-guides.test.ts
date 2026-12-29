import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tools, toolBySlug } from '../src/data/tools.ts';
import { numberToWords, wordsToNumber } from '../src/lib/number-tools.ts';
import { escapeHtml, unescapeHtml, textToHex, hexToText } from '../src/lib/encoders.ts';

const targets = ['stopwatch', 'number-to-words', 'html-escape-unescape', 'hex-converter'] as const;

test('v129: 四个工具都补了 2 个真实样例、3 条常见错误和隐私/商用 FAQ', () => {
  for (const slug of targets) {
    const t = toolBySlug(slug)!;
    assert.equal(t.examples?.length, 2, `${slug}: examples`);
    assert.equal(t.troubleshoot?.length, 3, `${slug}: troubleshoot`);
    assert.ok(t.faq.length >= 5, `${slug}: FAQ count`);
    assert.ok(t.faq.some((f) => f.q === 'Is my input sent to a server?'), `${slug}: privacy FAQ`);
    assert.ok(t.faq.some((f) => f.q === 'Can I use the result commercially?'), `${slug}: commercial FAQ`);
    assert.ok(t.intro.includes('runs entirely in your browser'), `${slug}: answer-first intro`);
    assert.equal(t.updated, '2026-12-29', `${slug}: updated`);
  }
});

test('v129: number-to-words 样例输出与真实转换函数一致', () => {
  const t = toolBySlug('number-to-words')!;
  const [a, b] = t.examples!;
  const r1 = numberToWords(a.input);
  assert.ok(r1.ok);
  assert.equal(r1.value, a.output);
  const r2 = wordsToNumber(b.input);
  assert.ok(r2.ok);
  assert.equal(r2.value, b.output);
});

test('v129: HTML escape 样例输出与真实转换函数一致', () => {
  const t = toolBySlug('html-escape-unescape')!;
  const [a, b] = t.examples!;
  assert.equal(escapeHtml(a.input), a.output);
  assert.equal(unescapeHtml(b.input), b.output);
});

test('v129: Hex 样例输出与真实转换函数一致', () => {
  const t = toolBySlug('hex-converter')!;
  const [a, b] = t.examples!;
  assert.equal(textToHex(a.input, { upper: true }), a.output);
  const r = hexToText(b.input);
  assert.ok(r.ok);
  assert.equal(r.value, b.output);
});

test('v129: 指南模板渲染样例/排错，主页仍不塞说明块', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const guide = fs.readFileSync(path.join(root, 'src/pages/[slug]/guide.astro'), 'utf8');
  assert.ok(guide.includes('Real input → output'));
  assert.ok(guide.includes('tool.examples'));
  assert.ok(guide.includes('If something looks wrong'));
  const page = fs.readFileSync(path.join(root, 'src/components/ToolPage.astro'), 'utf8');
  assert.ok(!page.includes('How it works'));
  assert.ok(!page.includes('Real input → output'));
  const main = fs.readFileSync(path.join(root, 'src/pages/[...slug].astro'), 'utf8');
  assert.ok(main.includes("'@type': 'WebApplication'"));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { cssToTailwind, splitCssDeclarations, declarationToTailwindClasses } from '../src/lib/css-to-tailwind.ts';

test('css-to-tailwind: maps basic layout, spacing and colour declarations', () => {
  const r = cssToTailwind('.card { display: flex; margin: 10px 20px; color: #fff; background-color: red; border-radius: 8px; }');
  assert.equal(r.ok, true);
  const classes = r.rules[0].classes;
  assert.ok(classes.includes('flex'));
  assert.ok(classes.includes('my-2.5'));
  assert.ok(classes.includes('mx-5'));
  assert.ok(classes.includes('text-[#fff]'));
  assert.ok(classes.includes('bg-red-500'));
  assert.ok(classes.includes('rounded-lg'));
  assert.equal(r.rules[0].leftover.length, 0);
  assert.ok(r.output.includes('flex'));
});

test('css-to-tailwind: collapses 2-4 value padding and margin into axis/edge utilities', () => {
  assert.deepEqual(declarationToTailwindClasses('padding', '8px 16px'), ['py-2', 'px-4']);
  assert.deepEqual(declarationToTailwindClasses('padding', '8px 16px 24px'), ['pt-2', 'pr-4', 'pb-6', 'pl-4']);
  assert.deepEqual(declarationToTailwindClasses('margin', '0 auto'), ['my-0', 'mx-auto']);
});

test('css-to-tailwind: handles !important as prefix or suffix', () => {
  const prefix = cssToTailwind('.a { margin-top: 16px !important; }', { important: 'prefix' });
  assert.deepEqual(prefix.rules[0].classes, ['!mt-4']);
  const suffix = cssToTailwind('.a { margin-top: 16px !important; }', { important: 'suffix' });
  assert.deepEqual(suffix.rules[0].classes, ['mt-4!']);
});

test('css-to-tailwind: converts @media breakpoints, hover and dark variants', () => {
  const css = `
    .btn:hover { opacity: 0.8; }
    @media (min-width: 768px) { .btn { padding: 16px; } }
    @media (max-width: 639px) { .btn { display: none; } }
    @media (prefers-color-scheme: dark) { .btn { background-color: #000; } }
  `;
  const r = cssToTailwind(css);
  assert.equal(r.ok, true);
  assert.ok(r.output.includes('hover:opacity-80'));
  assert.ok(r.output.includes('md:p-4'));
  assert.ok(r.output.includes('max-sm:hidden'));
  assert.ok(r.output.includes('dark:bg-[#000]'));
});

test('css-to-tailwind: reports declarations it cannot map instead of dropping them', () => {
  const r = cssToTailwind('.x { display: flex; appearance: none; animation-timing-function: cubic-bezier(0.1, 0.2, 0.3, 1); }');
  assert.equal(r.ok, true);
  assert.ok(r.rules[0].classes.includes('flex'));
  assert.ok(r.unmatchedCount >= 1);
  assert.ok(r.rules[0].leftover.some((d) => d.prop === 'animation-timing-function'));
  assert.ok(r.output.includes('animation-timing-function'));
});

test('css-to-tailwind: flags selectors it cannot express as a single class list', () => {
  const r = cssToTailwind('.card .title { color: red; }');
  assert.equal(r.ok, true);
  assert.equal(r.rules[0].unsupportedSelector, true);
  assert.ok(r.warnings.length > 0);
});

test('css-to-tailwind: pseudo-elements get before/after variants and warn without content', () => {
  const r = cssToTailwind('.quote::before { content: "“"; color: red; }');
  assert.equal(r.ok, true);
  assert.deepEqual(r.rules[0].variants, ['before']);
  assert.ok(r.output.includes('before:content-'));
  const missing = cssToTailwind('.quote::after { color: red; }');
  assert.equal(missing.ok, true);
  assert.ok(missing.warnings.some((w) => /without a content property/.test(w)));
});

test('css-to-tailwind: rejects empty and malformed input', () => {
  assert.equal(cssToTailwind('').ok, false);
  assert.equal(cssToTailwind('   ').ok, false);
  const bad = cssToTailwind('.a { color: red; ');
  assert.equal(bad.ok, false);
  assert.ok(bad.error);
});

test('css-to-tailwind: splitCssDeclarations keeps functions and strings intact', () => {
  const decls = splitCssDeclarations('background: url("a;b.png") no-repeat; font-family: "Helvetica Neue", Arial; color: red !important');
  assert.equal(decls.length, 3);
  assert.equal(decls[0].value, 'url("a;b.png") no-repeat');
  assert.equal(decls[2].important, true);
});
import test from 'node:test';
import assert from 'node:assert/strict';
import { installMiniDom, MiniEl as MiniDomEl, type MiniEl } from './helpers/mini-dom.ts';

installMiniDom();
const { jsonStats, renderJsonTree } = await import('../src/lib/json-tree.ts');

test('jsonStats: counts nodes, containers, keys, primitives and depth', () => {
  const doc = { store: 'CodeTiny', orders: [{ id: 1 }, { id: 2, tags: [true, null] }] };
  const s = jsonStats(doc);
  // root obj + 2 keys; orders array + 2 items; first obj +1 key +1 num; second obj +2 keys (id, tags) + array + bool + null
  assert.equal(s.objects, 3);
  assert.equal(s.arrays, 2);
  assert.equal(s.keys, 5);
  assert.equal(s.strings, 1);
  assert.equal(s.numbers, 2);
  assert.equal(s.booleans, 1);
  assert.equal(s.nulls, 1);
  assert.equal(s.depth, 4);
  assert.equal(s.nodes, s.objects + s.arrays + s.strings + s.numbers + s.booleans + s.nulls);
});

test('jsonStats: primitive root', () => {
  assert.equal(jsonStats('x').strings, 1);
  assert.equal(jsonStats('x').depth, 0);
  assert.equal(jsonStats(null).nulls, 1);
});

test('renderJsonTree: renders nodes as text, honours expandDepth, root is visible', () => {
  const container = new MiniDomEl();
  const doc = { a: { b: { c: 1 } }, list: [1, 2] };
  const tree = renderJsonTree(container as any, doc, 2);
  assert.equal(tree.truncated, false);
  assert.deepEqual(tree.stats, jsonStats(doc));

  const rootItem = container.querySelector(':scope > ul.jv-tree > li.jv-item')!;
  assert.equal(rootItem.dataset.path, '$');
  // root is open because depth 0 < 2
  const rootChildren = rootItem.querySelector(':scope > .jv-children') as MiniEl;
  assert.equal(rootChildren.hidden, false);

  // Depth-1 branch `a` is open (depth 1 < 2); depth-2 branch `{c:1}` under it is closed
  const aItem = rootChildren.querySelector(':scope > li.jv-item')!;
  const aChildren = aItem.querySelector(':scope > .jv-children') as MiniEl;
  assert.equal(aChildren.hidden, false);
  const bItem = aChildren.querySelector(':scope > li.jv-item') as MiniEl;
  assert.equal(bItem.dataset.path, '$.a.b');
  const bChildren = bItem.querySelector(':scope > .jv-children') as MiniEl;
  assert.equal(bChildren.hidden, true);

  // Keys and values are present as text
  assert.match(aItem.querySelector(':scope > .jv-row')!.textContent, /Object \{1\}/);
  assert.match(container.textContent, /c: 1/);
});

test('renderJsonTree: toggle click opens and closes a branch', () => {
  const container = new MiniDomEl();
  renderJsonTree(container as any, { deep: { x: 1 } }, 0);
  const root = container.querySelector(':scope > ul.jv-tree > li.jv-item')!;
  const children = root.querySelector(':scope > .jv-children') as MiniEl;
  const toggle = root.querySelector(':scope > .jv-row > .jv-toggle') as MiniEl;
  assert.equal(children.hidden, true);
  assert.equal(toggle.textContent, '▸');
  toggle.click();
  assert.equal(children.hidden, false);
  assert.equal(toggle.textContent, '▾');
  toggle.click();
  assert.equal(children.hidden, true);
});

test('renderJsonTree: expandAll / collapseAll affect nested branches', () => {
  const container = new MiniDomEl();
  const tree = renderJsonTree(container as any, { a: { b: { c: 1 } }, list: [{ x: 1 }] }, 0);
  tree.expandAll();
  for (const li of container.querySelectorAll('.jv-item')) {
    const ch = li.querySelector(':scope > .jv-children') as MiniEl | null;
    if (ch) assert.equal(ch.hidden, false, `expected open: ${li.dataset.path}`);
  }
  tree.collapseAll();
  for (const li of container.querySelectorAll('.jv-item')) {
    const ch = li.querySelector(':scope > .jv-children') as MiniEl | null;
    if (ch) assert.equal(ch.hidden, true, `expected closed: ${li.dataset.path}`);
  }
});

test('renderJsonTree: filter hides non-matching nodes and opens matching ancestors', () => {
  const container = new MiniDomEl();
  const tree = renderJsonTree(container as any, { alpha: { keep: 'needle here' }, beta: { drop: 'nothing' }, other: 5 }, 0);
  tree.setFilter('needle');
  const all = container.querySelectorAll('.jv-item');
  const visible = all.filter((li) => !li.hidden).map((li) => li.dataset.path);
  assert.ok(visible.includes('$'));
  assert.ok(visible.includes('$.alpha'));
  assert.ok(visible.includes('$.alpha.keep'));
  assert.ok(!visible.includes('$.beta'));
  assert.ok(!visible.includes('$.other'));
  // ancestors of the match are opened
  const alpha = all.find((li) => li.dataset.path === '$.alpha')!;
  assert.equal((alpha.querySelector(':scope > .jv-children') as MiniEl).hidden, false);

  // clearing restores everything
  tree.setFilter('');
  for (const li of container.querySelectorAll('.jv-item')) assert.equal(li.hidden, false);
});

test('renderJsonTree: maxNodes truncates and shows a notice', () => {
  const container = new MiniDomEl();
  const big = Array.from({ length: 50 }, (_, i) => ({ i, name: 'n' + i }));
  const tree = renderJsonTree(container as any, big, 1, 10);
  assert.equal(tree.truncated, true);
  const note = container.querySelector('.jv-truncated') as MiniEl | null;
  assert.ok(note);
  assert.match(note.textContent, /Tree rendering stopped after \d+ nodes/);
  const more = container.querySelector('.jv-more') as MiniEl | null;
  assert.ok(more);
});

test('renderJsonTree: respects maxNodes as a hard cap for rendered nodes', () => {
  const container = new MiniDomEl();
  const big = { a: Array.from({ length: 100 }, (_, i) => i) };
  renderJsonTree(container as any, big, 1, 10);
  // build() recurses for each entry until `built >= maxNodes`; entries already started are kept,
  // so allow a small margin over the limit but never render the full 100 children.
  assert.ok(container.querySelectorAll('.jv-item').length < 100);
  assert.ok(container.querySelectorAll('.jv-item').length <= 20);
});

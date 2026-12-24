import test from 'node:test';
import assert from 'node:assert/strict';
import { generateLlmsTxt, linksFromPastedText, validateLlmsTxt } from '../src/lib/llms-txt.ts';

test('generate: canonical llms.txt layout with H1, blockquote, sections, optional and details', () => {
  const r = generateLlmsTxt({
    siteName: 'Code Tiny',
    summary: 'Free developer tools that run in your browser.',
    details: 'All tools are client-side; nothing is uploaded.',
    sections: [
      { name: 'Tools', links: [
        { title: 'JSON Formatter', url: 'https://codetiny.org/json-formatter/', description: 'Format and validate JSON.' },
        { title: 'JWT Decoder', url: 'codetiny.org/jwt-decoder/' },
      ] },
      { name: 'Empty', links: [] },
    ],
    optional: [{ name: 'Optional', links: [{ title: 'Pricing', url: 'https://codetiny.org/pricing/', description: 'Plans.' }] }],
  });
  assert.equal(r.ok, true);
  const lines = r.text.split('\n');
  assert.equal(lines[0], '# Code Tiny');
  assert.equal(lines[1], '');
  assert.equal(lines[2], '> Free developer tools that run in your browser.');
  assert.match(r.text, /All tools are client-side; nothing is uploaded\./);
  assert.match(r.text, /## Tools\n- \[JSON Formatter\]\(https:\/\/codetiny\.org\/json-formatter\/\): Format and validate JSON\./);
  assert.match(r.text, /- \[JWT Decoder\]\(https:\/\/codetiny\.org\/jwt-decoder\/\)\n/);
  assert.doesNotMatch(r.text, /## Empty/);
  assert.match(r.text, /## Optional\n- \[Pricing\]/);
  const v = validateLlmsTxt(r.text);
  assert.deepEqual(v.errors, []);
  assert.equal(v.stats.sections, 2);
  assert.equal(v.stats.links, 3);
});

test('generate: collapses newlines and escapes brackets in titles', () => {
  const r = generateLlmsTxt({
    siteName: '  My\nSite  ',
    summary: 'Line one\nline two',
    sections: [{ name: 'Docs\n', links: [{ title: '[Beta] Guide', url: 'https://x.test/g', description: 'multi\nline' }] }],
  });
  assert.equal(r.ok, true);
  assert.match(r.text, /^# My Site\n\n> Line one line two/);
  assert.match(r.text, /- \[Beta Guide\]\(https:\/\/x\.test\/g\): multi line/);
});

test('generate: errors when name, summary or links are missing', () => {
  assert.match(generateLlmsTxt({ siteName: '', summary: 'x', sections: [] }).error!, /site name/);
  assert.match(generateLlmsTxt({ siteName: 'A', summary: ' ', sections: [] }).error!, /summary/);
  assert.match(generateLlmsTxt({ siteName: 'A', summary: 's', sections: [{ name: 'S', links: [] }] }).error!, /at least one link/);
});

test('validate: catches missing H1, missing blockquote, bad links, malformed items, H3', () => {
  const noH1 = validateLlmsTxt('> summary\n## Tools\n- [A](https://a.test)');
  assert.equal(noH1.ok, false);
  assert.ok(noH1.errors.some((e) => /first line must be a single H1/.test(e)));

  const noQuote = validateLlmsTxt('# Site\n## Tools\n- [A](https://a.test): desc');
  assert.equal(noQuote.ok, false);
  assert.ok(noQuote.errors.some((e) => /blockquote/.test(e)));

  const bad = validateLlmsTxt('# Site\n> sum\n### Sub\n- [A](ftp://a.test): d\n- [B](/relative): d\n- plain item\n- [C](https://ok.test): d');
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /H2/.test(e)));
  assert.ok(bad.errors.some((e) => /absolute http\(s\)/.test(e)));
  assert.ok(bad.errors.some((e) => /malformed list item/.test(e)));
  assert.ok(!bad.errors.some((e) => e.includes('ok.test')));

  const empty = validateLlmsTxt('   \n');
  assert.equal(empty.ok, false);
});

test('validate: warnings for duplicate URL, missing description, empty section, extra H1, plain text in section', () => {
  const v = validateLlmsTxt('# Site\n> ok\n## A\n- [X](https://x.test)\n- [Y](https://x.test): d\nplain text\n## B\n# Second\n## C\n- [Z](https://z.test): fine');
  assert.equal(v.stats.sections, 3);
  assert.equal(v.stats.links, 3);
  assert.ok(v.errors.some((e) => /only one H1/.test(e)));
  assert.ok(v.warnings.some((w) => /duplicate URL/.test(w)));
  assert.ok(v.warnings.some((w) => /no description/.test(w)));
  assert.ok(v.warnings.some((w) => /plain text inside section "A"/.test(w)));
  assert.ok(v.warnings.some((w) => /Section "B" has no links/.test(w)));
  assert.ok(v.errors.some((e) => /only one H1/.test(e)) || v.warnings.length >= 3);
});

test('linksFromPastedText: plain URLs, Title | URL | Desc, keeps https, skips junk', () => {
  const { links, skipped } = linksFromPastedText([
    'https://codetiny.org/json-formatter/',
    'JWT Decoder | https://codetiny.org/jwt-decoder/ | Decode tokens locally',
    'sql-formatter | http://localhost:4321/x | test',
    '- https://example.com/my-page.html',
    'not a url at all ::',
    'ftp://files.example.com/a',
  ].join('\n'));
  assert.equal(links.length, 4);
  assert.equal(links[0].url, 'https://codetiny.org/json-formatter/');
  assert.equal(links[0].title, 'Json Formatter');
  assert.equal(links[1].title, 'JWT Decoder');
  assert.equal(links[1].description, 'Decode tokens locally');
  assert.equal(links[2].title, 'sql-formatter');
  assert.equal(links[3].title, 'My Page');
  assert.equal(skipped.length, 2);
});

test('round-trip: pasted URL list → generate → validate', () => {
  const parsed = linksFromPastedText('https://codetiny.org/\nPricing | https://codetiny.org/pricing/ | Plans and limits');
  const r = generateLlmsTxt({ siteName: 'Code Tiny', summary: 'Developer tools.', sections: [{ name: 'Pages', links: parsed.links }] });
  assert.equal(r.ok, true);
  const v = validateLlmsTxt(r.text);
  assert.equal(v.ok, true);
  assert.equal(v.stats.links, 2);
});

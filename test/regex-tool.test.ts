import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeFlags,
  compileRegex,
  findMatches,
  highlightSegments,
  replaceMatches,
  explainPattern,
  backtrackingRisk,
  codeSnippets,
  encodeShare,
  decodeShare,
  EXAMPLES,
  CHEATSHEET,
  FLAG_INFO,
  MAX_MATCHES,
} from '../src/lib/regex-tool.ts';

test('normalizeFlags: keeps valid letters, drops duplicates and junk', () => {
  assert.equal(normalizeFlags('gi'), 'gi');
  assert.equal(normalizeFlags('ig'), 'ig');
  assert.equal(normalizeFlags('ggii'), 'gi');
  assert.equal(normalizeFlags('gxiz'), 'gi');
  assert.equal(normalizeFlags(''), '');
});

test('compileRegex: reports syntax errors instead of throwing', () => {
  const bad = compileRegex('(abc', 'g');
  assert.equal(bad.ok, false);
  assert.ok(!bad.ok && bad.message.length > 0);
  const ok = compileRegex('a+', 'gx');
  assert.equal(ok.ok, true);
  assert.equal(ok.ok && ok.flags, 'g');
});

test('findMatches: numbered groups with exact positions', () => {
  const r = findMatches('(\\w+)@(\\w+)\\.(\\w+)', 'a@b.co x@y.io', 'g');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.matches.length, 2);
  assert.deepEqual(r.matches[0].groups.map((g) => g.value), ['a', 'b', 'co']);
  assert.equal(r.matches[0].match, 'a@b.co');
  assert.equal(r.matches[0].groups[0].start, 0);
  assert.equal(r.matches[0].groups[0].end, 1);
  assert.equal(r.matches[0].groups[2].start, 4);
  assert.equal(r.matches[0].groups[2].end, 6);
  assert.equal(r.matches[1].index, 7);
  assert.equal(r.matches[1].groups[0].value, 'x');
});

test('findMatches: named groups and unmatched optional groups', () => {
  const r = findMatches('(?<user>\\w+)@(?<host>[\\w.]+)(?<port>:\\d+)?', 'ada@example.com', '');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.matches.length, 1);
  const g = r.matches[0].groups;
  assert.equal(g[0].name, 'user');
  assert.equal(g[1].name, 'host');
  assert.equal(g[2].name, 'port');
  assert.equal(g[2].value, undefined);
  assert.equal(g[2].start, null);
});

test('findMatches: lists every match even when the g flag is off', () => {
  const r = findMatches('\\d+', 'a1 b22 c333', '');
  assert.equal(r.ok, true);
  assert.equal(r.ok && r.matches.length, 3);
  assert.deepEqual(r.ok && r.matches.map((m) => m.match), ['1', '22', '333']);
});

test('findMatches: zero-length matches advance instead of looping', () => {
  const r = findMatches('(?=a)', 'aba', 'g');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.matches.length, 2);
  assert.deepEqual(r.matches.map((m) => m.index), [0, 2]);
  assert.deepEqual(r.matches.map((m) => m.length), [0, 0]);
});

test('findMatches: unicode code points and the d flag are handled', () => {
  const r = findMatches('🚀', 'a🚀b🚀', 'gu');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.matches.length, 2);
  assert.equal(r.matches[0].index, 1);
  assert.equal(r.matches[0].end, 3);
  assert.equal(r.matches[1].index, 4);
});

test('findMatches: rejects over-long text and caps huge match counts', () => {
  const long = findMatches('a', 'a'.repeat(200001), 'g');
  assert.equal(long.ok, true);
  assert.equal(long.ok && long.tooLong, true);
  assert.equal(long.ok && long.matches.length, 0);

  const many = findMatches('a', 'a'.repeat(MAX_MATCHES + 3), 'g');
  assert.equal(many.ok, true);
  assert.equal(many.ok && many.matches.length, MAX_MATCHES);
  assert.equal(many.ok && many.truncated, true);

  const exact = findMatches('a', 'a'.repeat(MAX_MATCHES), 'g');
  assert.equal(exact.ok && exact.truncated, false);
});

test('findMatches: invalid pattern returns the error message', () => {
  const r = findMatches('[a-', 'text', 'g');
  assert.equal(r.ok, false);
  assert.ok(!r.ok && /Invalid regular expression/.test(r.message));
});

test('highlightSegments: splits text into plain and matched runs', () => {
  const m = findMatches('\\w+', 'one two three', 'g');
  assert.equal(m.ok, true);
  if (!m.ok) return;
  const segs = highlightSegments('one two three', m.matches);
  assert.deepEqual(segs, [
    { text: 'one', match: 0 },
    { text: ' ', match: null },
    { text: 'two', match: 1 },
    { text: ' ', match: null },
    { text: 'three', match: 2 },
  ]);
});

test('highlightSegments: zero-length matches do not produce empty highlighted runs', () => {
  const m = findMatches('(?=a)', 'aba', 'g');
  assert.equal(m.ok, true);
  if (!m.ok) return;
  const segs = highlightSegments('aba', m.matches);
  assert.ok(segs.every((s) => s.match === null));
  assert.equal(segs.map((s) => s.text).join(''), 'aba');
});

test('replaceMatches: numbered, named and special $-patterns', () => {
  const num = replaceMatches('(\\w+)@(\\w+)', 'ada@example', 'g', '$2 at $1');
  assert.deepEqual(num, { ok: true, result: 'example at ada', count: 1 });

  const named = replaceMatches('(?<y>\\d{4})-(?<m>\\d{2})', '2026-12', '', '$<m>/$<y>');
  assert.deepEqual(named, { ok: true, result: '12/2026', count: 1 });

  const amp = replaceMatches('\\d+', 'a1 b22', 'g', '[$&]');
  assert.deepEqual(amp, { ok: true, result: 'a[1] b[22]', count: 2 });

  const dollar = replaceMatches('1', '1', 'g', '$$1');
  assert.deepEqual(dollar, { ok: true, result: '$1', count: 1 });

  const alwaysAll = replaceMatches('a', 'aaa', '', 'b');
  assert.deepEqual(alwaysAll, { ok: true, result: 'bbb', count: 3 });

  const twoDigit = replaceMatches('(a)(b)', 'ab', 'g', '$2$1');
  assert.deepEqual(twoDigit, { ok: true, result: 'ba', count: 1 });
});

test('replaceMatches: invalid patterns fail cleanly', () => {
  const bad = replaceMatches('(', 'x', 'g', 'y');
  assert.equal(bad.ok, false);
});

test('explainPattern: anchors, classes and quantifiers', () => {
  const t = explainPattern('^\\d{4}-\\d{2}$');
  assert.deepEqual(t.map((x) => x.kind), ['anchor', 'escape', 'quantifier', 'literal', 'escape', 'quantifier', 'anchor']);
  assert.equal(t[1].desc, 'Any digit 0–9');
  assert.equal(t[2].text, '{4}');
  assert.match(t[2].desc, /Repeat exactly 4 times/);
  assert.match(t[0].desc, /Start of the string/);
});

test('explainPattern: capturing, named, non-capturing groups and lookaround', () => {
  const named = explainPattern('(?<year>\\d{4})');
  assert.equal(named[0].kind, 'group');
  assert.equal(named[0].text, '(?<year>');
  assert.match(named[0].desc, /named capturing group #1 "year"/);
  assert.equal(named[0].depth, 0);
  assert.equal(named[1].depth, 1);
  assert.equal(named[named.length - 1].text, ')');
  assert.equal(named[named.length - 1].depth, 0);

  const plain = explainPattern('(a)(b)');
  assert.match(plain.find((x) => x.text === '(')!.desc, /capturing group #1/);
  assert.equal(plain.filter((x) => x.text === '(').length, 2);

  const nc = explainPattern('(?:ab|cd)+');
  assert.equal(nc[0].kind, 'group');
  assert.match(nc[0].desc, /non-capturing group/);
  assert.ok(nc.some((x) => x.kind === 'alternation'));
  assert.match(nc[nc.length - 1].desc, /Repeat 1 or more times/);

  const look = explainPattern('(?=x)(?!y)(?<=z)(?<!w)');
  assert.deepEqual(look.filter((x) => x.kind === 'lookaround').map((x) => x.text), ['(?=', '(?!', '(?<=', '(?<!']);
});

test('explainPattern: character classes, escapes, backrefs and lazy quantifiers', () => {
  const cls = explainPattern('[a-z0-9_]');
  assert.equal(cls[0].kind, 'class');
  assert.equal(cls[0].desc, 'Any one character: a–z, 0–9, _');

  const neg = explainPattern('[^0-9]');
  assert.equal(neg[0].desc, 'Any character except: 0–9');

  const lazy = explainPattern('a+?b');
  assert.equal(lazy[1].text, '+?');
  assert.match(lazy[1].desc, /lazy/);
  assert.equal(lazy[2].text, 'b');

  const refs = explainPattern('(a)\\1\\k<n>');
  assert.deepEqual(refs.map((x) => x.kind), ['group', 'literal', 'group', 'backref', 'backref']);
  assert.match(refs[3].desc, /group 1/);
  assert.match(refs[4].desc, /"n"/);

  const unicode = explainPattern('\\p{L}');
  assert.equal(unicode[0].kind, 'escape');
  assert.match(unicode[0].desc, /Unicode property L/);

  const literalRun = explainPattern('abc');
  assert.equal(literalRun.length, 1);
  assert.equal(literalRun[0].kind, 'literal');
  assert.equal(literalRun[0].text, 'abc');

  const escaped = explainPattern('\\.\\*');
  assert.deepEqual(escaped.map((x) => x.desc), ['Literal "."', 'Literal "*"']);
});

test('explainPattern: optional quantifier and alternation at top level', () => {
  const t = explainPattern('colou?r|colour');
  assert.deepEqual(t.map((x) => x.kind), ['literal', 'quantifier', 'literal', 'alternation', 'literal']);
  assert.match(t[1].desc, /Optional/);
});

test('backtrackingRisk: flags nested quantifiers and quantified alternations', () => {
  assert.equal(backtrackingRisk('(a+)+'), true);
  assert.equal(backtrackingRisk('(a*)*'), true);
  assert.equal(backtrackingRisk('(a|aa)+'), true);
  assert.equal(backtrackingRisk('^(\\w+\\s?)+$'), true);
  assert.equal(backtrackingRisk('(abc)+'), false);
  assert.equal(backtrackingRisk('\\d{4}-\\d{2}-\\d{2}'), false);
  assert.equal(backtrackingRisk('(?:ab)+'), false);
  assert.equal(backtrackingRisk('[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+'), false);
});

test('codeSnippets: escapes slashes and maps flags for each language', () => {
  const snips = codeSnippets('\\d+/[a-z]+', 'i');
  assert.deepEqual(snips.map((s) => s.lang), ['JavaScript', 'Python', 'PHP', 'Java', 'Go', 'grep']);
  const by = Object.fromEntries(snips.map((s) => [s.lang, s.code]));
  assert.equal(by.JavaScript, 'const re = /\\d+\\/[a-z]+/i;\nconst matches = [...text.matchAll(re)];');
  assert.equal(by.Python, 'import re\npattern = re.compile(r"\\d+/[a-z]+", re.IGNORECASE)\nmatches = pattern.findall(text)');
  assert.equal(by.PHP, "preg_match_all('/\\d+\\/[a-z]+/i', $text, $matches);");
  assert.match(by.Java, /Pattern\.compile\("\\\\d\+\/\[a-z\]\+", Pattern\.CASE_INSENSITIVE\)/);
  assert.match(by.Go, /MustCompile\(`\(\?i\)\\d\+\/\[a-z\]\+`\)/);
  assert.match(by.grep, /^grep -Pi '/);

  const noFlags = Object.fromEntries(codeSnippets('abc', '').map((s) => [s.lang, s.code]));
  assert.equal(noFlags.JavaScript, 'const re = /abc/;\nconst matches = [...text.matchAll(re)];');
  assert.equal(noFlags.Python, 'import re\npattern = re.compile(r"abc")\nmatches = pattern.findall(text)');
  assert.equal(noFlags.Java, 'Pattern pattern = Pattern.compile("abc");\nMatcher m = pattern.matcher(text);\nwhile (m.find()) { /* m.group() */ }');
});

test('encodeShare / decodeShare: round-trips tricky characters', () => {
  const state = { pattern: '^a/b\\d+#1&x=2$', flags: 'gim', text: 'line1\nline 2 & "quoted" #hash 中文 🚀' };
  const hash = encodeShare(state);
  const back = decodeShare(hash);
  assert.deepEqual(back, state);
  assert.equal(decodeShare(''), null);
  assert.equal(decodeShare('#x=1'), null);
  const simple = decodeShare('#p=%5Cd%2B&f=ig');
  assert.deepEqual(simple, { pattern: '\\d+', flags: 'ig', text: '' });
});

test('EXAMPLES: every example compiles and finds at least one match in its own sample text', () => {
  assert.ok(EXAMPLES.length >= 6);
  for (const ex of EXAMPLES) {
    const r = findMatches(ex.pattern, ex.text, ex.flags);
    assert.equal(r.ok, true, `${ex.name}: ${!r.ok ? r.message : ''}`);
    if (r.ok) assert.ok(r.matches.length >= 1, `${ex.name}: no match in sample text`);
  }
});

test('FLAG_INFO and CHEATSHEET data is consistent', () => {
  assert.deepEqual(FLAG_INFO.map((f) => f.flag).join(''), 'gimsuvyd');
  assert.ok(CHEATSHEET.length >= 5);
  for (const g of CHEATSHEET) {
    assert.ok(g.items.length >= 3, g.title);
    for (const it of g.items) assert.ok(it.token && it.desc);
  }
});
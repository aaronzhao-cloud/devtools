import test from 'node:test';
import assert from 'node:assert/strict';
import { AI_CRAWLERS, parseRobotsTxt, evaluateRobots, robotsPathMatches, checkAiRobotsTxt, generateAiRobotsTxt, ROBOTS_PRESETS } from '../src/lib/ai-robots.ts';

test('parser handles comments, multi-agent groups, rules and sitemaps', () => {
  const txt = `# robots\nUser-agent: GPTBot\nUser-agent: CCBot\nDisallow: /private/\nAllow: /private/public/\n\nSitemap: https://example.com/sitemap.xml\n`;
  const p = parseRobotsTxt(txt);
  assert.equal(p.groups.length, 1);
  assert.deepEqual(p.groups[0].agents, ['GPTBot', 'CCBot']);
  assert.equal(p.groups[0].rules.length, 2);
  assert.equal(p.groups[0].rules[0].path, '/private/');
  assert.equal(p.groups[0].rules[1].line, 5);
  assert.deepEqual(p.sitemaps, ['https://example.com/sitemap.xml']);
  assert.equal(p.errors.length, 0);
});

test('path patterns: prefix, wildcard, end anchor and empty rule', () => {
  assert.equal(robotsPathMatches('/private/', '/private/page'), true);
  assert.equal(robotsPathMatches('/private/', '/public/private/'), false);
  assert.equal(robotsPathMatches('/private', '/privateers'), true);
  assert.equal(robotsPathMatches('/*.pdf$', '/docs/a.pdf'), true);
  assert.equal(robotsPathMatches('/*.pdf$', '/docs/a.pdf?x=1'), false);
  assert.equal(robotsPathMatches('/*?', '/page?q=1'), true);
  assert.equal(robotsPathMatches('', '/'), false);
});

test('specific user-agent group overrides wildcard; longest match wins, Allow wins ties', () => {
  const txt = `User-agent: *\nDisallow: /\n\nUser-agent: GPTBot\nAllow: /\n\nUser-agent: ClaudeBot\nDisallow: /admin/\nAllow: /admin/public/\n`;
  const p = parseRobotsTxt(txt);
  assert.equal(evaluateRobots(p, 'GPTBot').allowed, true);
  assert.equal(evaluateRobots(p, 'GPTBot').source, 'specific');
  assert.equal(evaluateRobots(p, 'CCBot').allowed, false);
  assert.equal(evaluateRobots(p, 'CCBot').source, 'wildcard');
  assert.equal(evaluateRobots(p, 'ClaudeBot', '/').allowed, true);
  assert.equal(evaluateRobots(p, 'ClaudeBot', '/admin/secret').allowed, false);
  assert.equal(evaluateRobots(p, 'ClaudeBot', '/admin/public/x').allowed, true);
  const tie = parseRobotsTxt('User-agent: X\nDisallow: /page\nAllow: /page\n');
  assert.equal(evaluateRobots(tie, 'x', '/page').allowed, true);
  const noRules = parseRobotsTxt('User-agent: X\n');
  assert.equal(evaluateRobots(noRules, 'x').allowed, true);
});

test('checkAiRobotsTxt: reports blocked vs allowed correctly', () => {
  const all = checkAiRobotsTxt('User-agent: *\nDisallow: /\n');
  assert.equal(all.ok, true);
  assert.equal(all.blockedCount, AI_CRAWLERS.length);
  assert.equal(all.allowedCount, 0);
  assert.match(all.summary, /^16 of 16 major AI crawlers blocked/);
  assert.equal(all.searchCrawlers.find((s) => s.token === 'Googlebot')!.allowed, false);
  assert.ok(all.warnings.some((w) => /Googlebot/.test(w)));

  const open = checkAiRobotsTxt('User-agent: *\nAllow: /\n');
  assert.equal(open.blockedCount, 0);
  assert.equal(open.allowedCount, AI_CRAWLERS.length);
  assert.match(open.summary, /All 16 major AI crawlers are allowed/);
  assert.ok(!open.warnings.some((w) => /Googlebot/.test(w)));

  const mixed = checkAiRobotsTxt('User-agent: GPTBot\nDisallow: /\n\nUser-agent: ClaudeBot\nDisallow: /\n\nUser-agent: CCBot\nDisallow: /\n');
  assert.equal(mixed.blockedCount, 3);
  const blockedTokens = mixed.crawlers.filter((c) => !c.allowed).map((c) => c.token);
  assert.deepEqual(blockedTokens.sort(), ['CCBot', 'ClaudeBot', 'GPTBot'].sort());
  assert.ok(mixed.warnings.some((w) => /training crawlers but allow others/.test(w)));
  assert.ok(mixed.warnings.some((w) => /voluntary/.test(w)));
});

test('checkAiRobotsTxt: errors and empty input', () => {
  assert.match(checkAiRobotsTxt('  ').error!, /Paste your robots.txt/);
  const bad = checkAiRobotsTxt('Disallow: /\nUser-agent: GPTBot\nDisallow: /\n');
  assert.equal(bad.ok, true);
  assert.ok(bad.errors.some((e) => /before any User-agent/.test(e)));
  assert.equal(bad.crawlers.find((c) => c.token === 'GPTBot')!.allowed, false);
  assert.equal(bad.crawlers.find((c) => c.token === 'GPTBot')!.rule!.path, '/');
  const partial = checkAiRobotsTxt('User-agent: GPTBot\nDisallow: /secret\n');
  assert.equal(partial.crawlers.find((c) => c.token === 'GPTBot')!.allowed, true);
});

test('generateAiRobotsTxt: blocks and explicit allows, sitemap, validation', () => {
  const r = generateAiRobotsTxt({ decisions: { GPTBot: 'block', CCBot: 'block', OAI_SearchBot: 'default', 'OAI-SearchBot': 'allow', PerplexityBot: 'default' }, site: 'example.com', sitemap: 'https://example.com/sitemap.xml' });
  assert.equal(r.ok, true);
  assert.match(r.text, /User-agent: GPTBot\nDisallow: \//);
  assert.match(r.text, /# Explicitly allow OpenAI/);
  assert.match(r.text, /User-agent: OAI-SearchBot\nAllow: \//);
  assert.match(r.text, /Sitemap: https:\/\/example\.com\/sitemap\.xml/);
  assert.deepEqual(r.blocked, ['GPTBot', 'CCBot']);
  assert.deepEqual(r.allowed, ['OAI-SearchBot']);
  // Generated output parses back and yields the same decisions
  const check = checkAiRobotsTxt(r.text);
  assert.equal(check.crawlers.find((c) => c.token === 'GPTBot')!.allowed, false);
  assert.equal(check.crawlers.find((c) => c.token === 'OAI-SearchBot')!.allowed, true);
  assert.equal(check.crawlers.find((c) => c.token === 'ClaudeBot')!.allowed, true);

  assert.match(generateAiRobotsTxt({ decisions: { GPTBot: 'default' } }).error!, /at least one/);
  assert.match(generateAiRobotsTxt({ decisions: { NotABot: 'block' } }).error!, /Unknown crawler/);
});

test('presets produce sensible rules', () => {
  const training = ROBOTS_PRESETS.find((p) => p.id === 'block-training')!;
  const r = generateAiRobotsTxt({ decisions: training.decisions });
  assert.equal(r.ok, true);
  const check = checkAiRobotsTxt(r.text);
  const gpt = check.crawlers.find((c) => c.token === 'GPTBot')!;
  const oai = check.crawlers.find((c) => c.token === 'OAI-SearchBot')!;
  assert.equal(gpt.allowed, false);
  assert.equal(oai.allowed, true);
  // Every training crawler is blocked; every search/user crawler is explicitly allowed
  for (const c of check.crawlers) assert.equal(c.allowed, c.purpose !== 'training', c.token);
  assert.equal(ROBOTS_PRESETS.length, 3);
});

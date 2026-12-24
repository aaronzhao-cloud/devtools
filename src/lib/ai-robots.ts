// AI crawler robots.txt helper: generate allow/block snippets and check an existing robots.txt
// against the best-known AI crawler user-agent tokens (GPTBot, ClaudeBot, CCBot, PerplexityBot, …).

export type CrawlerPurpose = 'training' | 'search' | 'user';

export type AiCrawler = {
  token: string;
  owner: string;
  purpose: CrawlerPurpose;
  label: string;
  note: string;
};

export const AI_CRAWLERS: AiCrawler[] = [
  { token: 'GPTBot', owner: 'OpenAI', purpose: 'training', label: 'GPTBot (OpenAI training)', note: 'Crawls pages to train OpenAI models. Blocking it does not stop ChatGPT-User or OAI-SearchBot.' },
  { token: 'OAI-SearchBot', owner: 'OpenAI', purpose: 'search', label: 'OAI-SearchBot (ChatGPT search)', note: 'Builds the ChatGPT search index and cites pages. Blocking it keeps you out of ChatGPT search answers.' },
  { token: 'ChatGPT-User', owner: 'OpenAI', purpose: 'user', label: 'ChatGPT-User (ChatGPT browsing)', note: 'Visits a page only when a ChatGPT user asks it to open that page. robots.txt is respected for browsing.' },
  { token: 'ClaudeBot', owner: 'Anthropic', purpose: 'training', label: 'ClaudeBot (Anthropic training)', note: 'Anthropic’s crawler for model training.' },
  { token: 'Claude-User', owner: 'Anthropic', purpose: 'user', label: 'Claude-User (Claude browsing)', note: 'Fetches a page when a Claude user asks for it.' },
  { token: 'Claude-SearchBot', owner: 'Anthropic', purpose: 'search', label: 'Claude-SearchBot (Claude search)', note: 'Builds search results and citations for Claude.' },
  { token: 'anthropic-ai', owner: 'Anthropic', purpose: 'training', label: 'anthropic-ai (legacy token)', note: 'Older Anthropic crawler token still seen in the wild; keep it only if you want to block legacy crawls.' },
  { token: 'CCBot', owner: 'Common Crawl', purpose: 'training', label: 'CCBot (Common Crawl)', note: 'Common Crawl data is used by many LLM trainers. Blocking CCBot does not block any single vendor’s own bot.' },
  { token: 'PerplexityBot', owner: 'Perplexity', purpose: 'search', label: 'PerplexityBot (Perplexity search)', note: 'Indexes pages for Perplexity search results and citations.' },
  { token: 'Perplexity-User', owner: 'Perplexity', purpose: 'user', label: 'Perplexity-User (user fetch)', note: 'Fetches a page when a Perplexity user asks about it.' },
  { token: 'Google-Extended', owner: 'Google', purpose: 'training', label: 'Google-Extended (Gemini training)', note: 'Controls Gemini / Vertex AI use of your content — it does not affect Google Search ranking or Googlebot.' },
  { token: 'Applebot-Extended', owner: 'Apple', purpose: 'training', label: 'Applebot-Extended (Apple Intelligence)', note: 'Controls Apple Intelligence training use; Applebot for Siri/Spotlight search is separate.' },
  { token: 'Bytespider', owner: 'ByteDance', purpose: 'training', label: 'Bytespider (ByteDance)', note: 'ByteDance/TikTok crawler, also used for model training.' },
  { token: 'Amazonbot', owner: 'Amazon', purpose: 'search', label: 'Amazonbot (Amazon / Alexa)', note: 'Amazon crawler used for search, Alexa answers and AI features.' },
  { token: 'Meta-ExternalAgent', owner: 'Meta', purpose: 'training', label: 'Meta-ExternalAgent (Meta AI)', note: 'Meta crawler used for AI training and product features.' },
  { token: 'AI2Bot', owner: 'Allen Institute for AI', purpose: 'training', label: 'AI2Bot (Allen Institute)', note: 'Non-profit research crawler for open AI datasets.' },
];

export const SEARCH_CRAWLERS = [
  { token: 'Googlebot', label: 'Googlebot (Google Search)' },
  { token: 'Bingbot', label: 'Bingbot (Bing / ChatGPT search source)' },
];

export type RobotsRule = { type: 'allow' | 'disallow'; path: string; line: number };
export type RobotsGroup = { agents: string[]; rules: RobotsRule[]; startLine: number };
export type ParsedRobots = { groups: RobotsGroup[]; sitemaps: string[]; errors: string[]; warnings: string[] };

/** Parse robots.txt into groups. Tolerant of comments, blank lines, multiple user-agents and unknown directives. */
export function parseRobotsTxt(text: string): ParsedRobots {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  let current: RobotsGroup | null = null;
  let seenRule = false;
  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1;
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) return;
    const colon = line.indexOf(':');
    if (colon < 0) { warnings.push(`Line ${lineNo}: ignored "${line.slice(0, 40)}" (not a directive).`); return; }
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === 'user-agent' || key === 'useragent' || key === 'user agent') {
      if (!value) { errors.push(`Line ${lineNo}: User-agent is empty.`); return; }
      if (!current || seenRule) { current = { agents: [], rules: [], startLine: lineNo }; groups.push(current); seenRule = false; }
      current.agents.push(value);
      return;
    }
    if (key === 'allow' || key === 'disallow') {
      if (!current) { errors.push(`Line ${lineNo}: ${key} rule appears before any User-agent line.`); return; }
      if (value && !/^[/ *]/.test(value)) { errors.push(`Line ${lineNo}: path "${value}" should start with "/" or "*".`); return; }
      current.rules.push({ type: key, path: value, line: lineNo });
      seenRule = true;
      return;
    }
    if (key === 'sitemap') { if (value) sitemaps.push(value); return; }
    // Crawl-delay, host, clean-param and similar directives are valid but ignored for AI checks.
  });
  // Merge groups that share an agent token (Google-style merging).
  const merged: RobotsGroup[] = [];
  const byAgent = new Map<string, RobotsGroup>();
  const added = new Set<RobotsGroup>();
  for (const g of groups) {
    for (const a of g.agents) {
      const k = a.toLowerCase();
      const existing = byAgent.get(k);
      if (existing) {
        if (g !== existing) {
          for (const r of g.rules) if (!existing.rules.some((x) => x.type === r.type && x.path === r.path)) existing.rules.push(r);
          for (const b of g.agents) if (!existing.agents.some((x) => x.toLowerCase() === b.toLowerCase())) existing.agents.push(b);
        }
      } else {
        byAgent.set(k, g);
        if (!added.has(g)) { added.add(g); merged.push(g); }
      }
    }
  }
  return { groups: merged, sitemaps, errors, warnings };
}

function escapeRegex(s: string): string { return s.replace(/[.+?^${}()|[\]\\]/g, '\\$&'); }

/** Does a robots path pattern match a URL path? Supports `*` wildcards and a trailing `$` end anchor. */
export function robotsPathMatches(pattern: string, path: string): boolean {
  if (!pattern) return false;
  const anchored = pattern.endsWith('$');
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const re = '^' + body.split('*').map(escapeRegex).join('.*') + (anchored ? '$' : '');
  try { return new RegExp(re).test(path); } catch { return false; }
}

export type RuleMatch = { allowed: boolean; source: 'specific' | 'wildcard' | 'none'; rule?: RobotsRule; groupLines: number[] };

/** Evaluate whether a user-agent may fetch `path` (default "/") according to parsed robots.txt. */
export function evaluateRobots(parsed: ParsedRobots, token: string, path = '/'): RuleMatch {
  const t = token.toLowerCase();
  const specific = parsed.groups.filter((g) => g.agents.some((a) => a.toLowerCase() === t));
  const wildcard = parsed.groups.filter((g) => g.agents.some((a) => a === '*'));
  const chosen = specific.length ? specific : wildcard;
  const source: 'specific' | 'wildcard' | 'none' = specific.length ? 'specific' : wildcard.length ? 'wildcard' : 'none';
  if (!chosen.length) return { allowed: true, source: 'none', groupLines: [] };
  const rules = chosen.flatMap((g) => g.rules);
  if (!rules.length) return { allowed: true, source, groupLines: chosen.map((g) => g.startLine) };
  let best: { rule: RobotsRule; len: number; allow: boolean } | null = null;
  for (const rule of rules) {
    if (rule.path === '') continue; // empty Disallow/Allow matches nothing
    if (!robotsPathMatches(rule.path, path)) continue;
    const len = rule.path.length;
    const allow = rule.type === 'allow';
    // Longest match wins; on a tie, Allow wins (Google / RFC 9309 behaviour).
    if (!best || len > best.len || (len === best.len && allow && !best.allow)) best = { rule, len, allow };
  }
  if (!best) return { allowed: true, source, groupLines: chosen.map((g) => g.startLine) };
  return { allowed: best.allow, source, rule: best.rule, groupLines: chosen.map((g) => g.startLine) };
}

export type CrawlerCheck = {
  token: string;
  owner: string;
  purpose: CrawlerPurpose;
  label: string;
  note: string;
  allowed: boolean;
  source: 'specific' | 'wildcard' | 'none';
  rule?: RobotsRule;
};

export type RobotsCheckResult = {
  ok: boolean;
  error?: string;
  crawlers: CrawlerCheck[];
  blockedCount: number;
  allowedCount: number;
  searchCrawlers: { token: string; label: string; allowed: boolean; source: string; rule?: RobotsRule }[];
  errors: string[];
  warnings: string[];
  summary: string;
};

/** Check a robots.txt against the known AI crawler tokens plus Googlebot/Bingbot sanity checks. */
export function checkAiRobotsTxt(text: string): RobotsCheckResult {
  const empty = (error: string): RobotsCheckResult => ({ ok: false, error, crawlers: [], blockedCount: 0, allowedCount: 0, searchCrawlers: [], errors: [], warnings: [], summary: '' });
  const src = String(text ?? '');
  if (!src.trim()) return empty('Paste your robots.txt content first.');
  const parsed = parseRobotsTxt(src);
  const crawlers: CrawlerCheck[] = AI_CRAWLERS.map((c) => {
    const m = evaluateRobots(parsed, c.token, '/');
    return { token: c.token, owner: c.owner, purpose: c.purpose, label: c.label, note: c.note, allowed: m.allowed, source: m.source, rule: m.rule };
  });
  const searchCrawlers = SEARCH_CRAWLERS.map((c) => {
    const m = evaluateRobots(parsed, c.token, '/');
    return { token: c.token, label: c.label, allowed: m.allowed, source: m.source, rule: m.rule };
  });
  const blocked = crawlers.filter((c) => !c.allowed);
  const allowed = crawlers.filter((c) => c.allowed);
  const warnings: string[] = [...parsed.warnings];
  for (const sc of searchCrawlers) {
    if (!sc.allowed) warnings.push(`${sc.label} is blocked from "/" — that removes your site from Google/Bing search results, not just AI. Add a dedicated group for search bots if you only want to stop AI crawlers.`);
  }
  const wildcardBlocksRoot = parsed.groups.some((g) => g.agents.includes('*') && g.rules.some((r) => r.type === 'disallow' && robotsPathMatches(r.path, '/')));
  if (wildcardBlocksRoot && blocked.length === AI_CRAWLERS.length) warnings.push('Your wildcard "User-agent: *" group disallows the whole site. Adding an Allow group for a specific AI bot overrides the wildcard for that bot.');
  if (blocked.some((c) => c.purpose === 'training') && allowed.some((c) => c.purpose === 'training')) warnings.push('You block some training crawlers but allow others — trainers that respect robots.txt can still collect the pages through the allowed bots or through Common Crawl.');
  warnings.push('robots.txt is a voluntary request: respected by OpenAI, Anthropic, Google, Apple and most major crawlers, but ignored by some scrapers. It also does not remove content already used for training.');
  const summary = blocked.length === 0
    ? `All ${crawlers.length} major AI crawlers are allowed to crawl "/".`
    : `${blocked.length} of ${crawlers.length} major AI crawlers blocked from "/", ${allowed.length} still allowed.`;
  return {
    ok: true,
    crawlers,
    blockedCount: blocked.length,
    allowedCount: allowed.length,
    searchCrawlers,
    errors: parsed.errors,
    warnings,
    summary,
  };
}

export type RobotsGenInput = {
  /** token → allow | block | default (not mentioned; crawlers follow User-agent: * or are allowed) */
  decisions: Record<string, 'allow' | 'block' | 'default'>;
  /** Optional comment header, e.g. your domain. */
  site?: string;
  /** Optional Sitemap line to append. */
  sitemap?: string;
};

export type RobotsGenResult = { ok: boolean; error?: string; text: string; blocked: string[]; allowed: string[] };

/** Generate a robots.txt snippet with explicit groups for the AI crawlers you choose to block or allow. */
export function generateAiRobotsTxt(input: RobotsGenInput): RobotsGenResult {
  const decisions = input?.decisions || {};
  const known = new Map(AI_CRAWLERS.map((c) => [c.token.toLowerCase(), c]));
  const blocked: AiCrawler[] = [];
  const allowed: AiCrawler[] = [];
  for (const c of AI_CRAWLERS) {
    const d = decisions[c.token];
    if (d === 'block') blocked.push(c);
    else if (d === 'allow') allowed.push(c);
  }
  for (const key of Object.keys(decisions)) {
    if (decisions[key] !== 'default' && !known.has(key.toLowerCase())) return { ok: false, error: `Unknown crawler token: ${key}`, text: '', blocked: [], allowed: [] };
  }
  if (!blocked.length && !allowed.length) return { ok: false, error: 'Select at least one AI crawler to block or explicitly allow.', text: '', blocked: [], allowed: [] };
  const parts: string[] = [];
  const headerLines = ['# AI crawler rules generated with CodeTiny', ...(input.site ? [`# Site: ${input.site}`] : [])];
  parts.push(headerLines.join('\n'));
  if (blocked.length) {
    for (const c of blocked) {
      parts.push(`# Block ${c.owner} — ${c.purpose === 'training' ? 'model training' : c.purpose === 'search' ? 'AI search index' : 'user-requested browsing'}\nUser-agent: ${c.token}\nDisallow: /`);
    }
  }
  if (allowed.length) {
    for (const c of allowed) {
      parts.push(`# Explicitly allow ${c.owner} (overrides any wildcard block above)\nUser-agent: ${c.token}\nAllow: /`);
    }
  }
  if (input.sitemap && input.sitemap.trim()) parts.push(`Sitemap: ${input.sitemap.trim()}`);
  return { ok: true, text: parts.join('\n\n') + '\n', blocked: blocked.map((c) => c.token), allowed: allowed.map((c) => c.token) };
}

/** Convenience presets used by the UI: which tokens to block for common policies. */
export const ROBOTS_PRESETS: { id: string; label: string; description: string; decisions: Record<string, 'allow' | 'block' | 'default'> }[] = [
  {
    id: 'block-training',
    label: 'Block AI training, keep AI search',
    description: 'Blocks training crawlers (GPTBot, ClaudeBot, CCBot, Google-Extended, …) while allowing search and user-triggered fetches.',
    decisions: Object.fromEntries(AI_CRAWLERS.map((c) => [c.token, c.purpose === 'training' ? 'block' : 'allow'])) as Record<string, 'allow' | 'block' | 'default'>,
  },
  {
    id: 'block-all',
    label: 'Block every AI crawler',
    description: 'Blocks all listed AI training, search and user-triggered agents.',
    decisions: Object.fromEntries(AI_CRAWLERS.map((c) => [c.token, 'block'])) as Record<string, 'allow' | 'block' | 'default'>,
  },
  {
    id: 'allow-all',
    label: 'Allow every AI crawler',
    description: 'Explicitly allows all listed AI crawlers (useful when your wildcard rules block bots).',
    decisions: Object.fromEntries(AI_CRAWLERS.map((c) => [c.token, c.purpose === 'training' ? 'default' : 'allow'])) as Record<string, 'allow' | 'block' | 'default'>,
  },
];

// 站点配置 —— 换域名、换品牌只改这里
const hub = {
  name: 'CodeTiny',
  brandHtml: 'code<span>tiny</span>',
  domain: process.env.SITE_DOMAIN?.trim().replace(/\/$/, '') || 'https://codetiny.org',
  tagline:
    'Fast, private developer tools. Most run in your browser tab; network lookups run on our edge helper.',
};

export const singleTool = null;
export const isSingleSite = false;

export const site = {
  name: hub.name,
  brandHtml: hub.brandHtml,
  domain: hub.domain,
  locale: 'en' as const,
  email: 'support@codetiny.org',
  tagline: hub.tagline,
  adsEnabled: false, // AdSense 过审后改 true
  adsenseClientId: '',
  gaId: 'G-FH50YWW2QB', // GA4 衡量 ID，如 "G-XXXXXXX"；也支持环境变量 PUBLIC_GA_ID（优先用环境变量）
};

export const toolDomains: Record<string, string> = {};

export const toolHref = (slug: string, _locale = 'en') => `/${slug}/`;

export const nav = [
  { label: 'All tools', href: '/' },
  { label: 'JSON', href: '/json/' },
  { label: 'Diagrams', href: '/diagram/' },
  { label: 'Text', href: '/text/' },
  { label: 'Network', href: '/network/' },
  { label: 'About', href: '/about/' },
];

export type Site = typeof site;

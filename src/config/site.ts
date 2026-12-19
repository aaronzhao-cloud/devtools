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
  adsEnabled: true, // 已放 AdSense 验证脚本，等审核通过后再放广告位
  adsenseClientId: 'ca-pub-4539828417898921',
  gaId: 'G-FH50YWW2QB',
  googleSiteVerification: '', // GSC「HTML 标记」验证的 content 值，拿到填这里 // GA4 衡量 ID，如 "G-XXXXXXX"；也支持环境变量 PUBLIC_GA_ID（优先用环境变量）
};

export const toolDomains: Record<string, string> = {};

export const toolHref = (slug: string, _locale = 'en') => `/${slug}/`;

export const nav = [
  { label: 'All tools', href: '/' },
  { label: 'JSON', href: '/json/' },
  { label: 'Diagrams', href: '/diagram/' },
  { label: 'Text', href: '/text/' },
  { label: 'Network', href: '/network/' },
  { label: 'Converters', href: '/convert/' },
  { label: 'Images', href: '/image/' },
  { label: 'Dev & Test', href: '/dev/' },
  { label: 'About', href: '/about/' },
];

export type Site = typeof site;

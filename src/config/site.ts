// 站点配置 —— 换域名、换品牌只改这里
const hub = {
  name: 'CodeTiny',
  brandHtml: 'code<span>tiny</span>',
  domain: process.env.SITE_DOMAIN?.trim().replace(/\/$/, '') || 'https://codetiny.org',
  tagline:
    'Small developer tools that run in the browser. Paste, convert, copy — no signup, no upload, no queue.',
};

export const singleTool = null;
export const isSingleSite = false;

export const site = {
  name: hub.name,
  brandHtml: hub.brandHtml,
  domain: hub.domain,
  locale: 'en' as const,
  email: 'zhaoshaolong101@gmail.com',
  tagline: hub.tagline,
  adsEnabled: false, // AdSense 过审后改 true
  adsenseClientId: '',
};

export const toolDomains: Record<string, string> = {};

export const toolHref = (slug: string, _locale = 'en') => `/${slug}/`;

export const nav = [
  { label: 'Tools', href: '/#tools' },
  { label: 'About', href: '/about/' },
];

export type Site = typeof site;

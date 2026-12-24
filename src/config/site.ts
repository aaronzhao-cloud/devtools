// 站点配置 —— 换域名、换品牌只改这里
import { CATEGORIES } from './categories.ts';
const hub = {
  name: 'CodeTiny',
  brandHtml: '<img class="brand-mark" src="/favicon.svg" alt="" width="26" height="26">code<span>tiny</span>',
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
  // AdSense 手动广告位：AdSense 后台「广告 → 按广告单元 → 展示广告」创建单元后，把 data-ad-slot 数字填到这里。
  // 留空 = 不输出该广告位（页面不会出现空框）；只靠 Auto ads 的话不用填。
  adsenseSlots: {
    toolBottom: '', // 工具操作区正下方（第一屏内，最容易看到）
    toolContent: '', // FAQ 之后、相关工具之前
    homeBottom: '', // 首页工具列表/分类区之后
  },
};

export const toolDomains: Record<string, string> = {};

export const toolHref = (slug: string, _locale = 'en') => `/${slug}/`;

export const nav = [
  { label: 'All tools', href: '/' },
  ...CATEGORIES.map((c) => ({ label: c.navLabel, href: c.href })),
  // About 留在页脚/手机胶囊条；桌面导航 10 项刚好放满 1280，别再加
  { label: 'Guide', href: '/how-it-works/' },
];

export type Site = typeof site;

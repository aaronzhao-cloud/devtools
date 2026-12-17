// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { site, toolDomains, isSingleSite } from './src/config/site';

// 已经拆到独立域名的工具：目录站里对应路径 301 过去，避免两站内容重复
const movedSlugs = isSingleSite ? [] : Object.keys(toolDomains);
const redirects = {};
for (const slug of movedSlugs) {
  redirects[`/${slug}`] = `${toolDomains[slug].replace(/\/$/, '')}/`;
}

export default defineConfig({
  site: site.domain,
  trailingSlash: 'always',
  build: { inlineStylesheets: 'auto' },
  integrations: [
    sitemap({
      filter: (page) =>
        !movedSlugs.some((slug) => page.includes(`/${slug}/`) || page.endsWith(`/${slug}`)),
    }),
  ],
  redirects,
});

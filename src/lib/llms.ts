// Generators for llms.txt companions: llms-full.txt (complete text for AI assistants / search)
// and per-page Markdown (served when a client sends `Accept: text/markdown`).
import type { Tool } from '../data/tools.ts';
import type { CategoryMeta } from '../config/categories.ts';
import { sortByPopular } from '../data/popular.ts';
import { MORE_GROUPS, moreToolUrl } from '../data/more-tools.ts';

export type SiteInfo = { name: string; domain: string; tagline: string };

const clean = (s: string) => String(s ?? '').replace(/\r\n/g, '\n').trim();

/** Full plain-text/markdown reference of every tool: description, intro, steps and FAQ. */
export function buildLlmsFull(site: SiteInfo, tools: Tool[], categories: CategoryMeta[]): string {
  const lines: string[] = [];
  lines.push(`# ${site.name} — full tool reference`);
  lines.push('');
  lines.push(`> ${clean(site.tagline)}`);
  lines.push('');
  lines.push(`Website: ${site.domain}/`);
  lines.push(`Tools: ${tools.length} free online developer and testing tools. No sign-up or account is required.`);
  lines.push('Most tools run entirely in the browser tab (input never leaves the device). Network lookups (DNS, WHOIS, SSL certificate, HTTP headers, QR decoding) run through our edge helper and results are never stored.');
  lines.push('Each tool has its own page at a stable URL ending with a slash, e.g. ' + site.domain + '/json-formatter/.');
  lines.push('');
  lines.push('## Contents');
  for (const c of categories) {
    const list = tools.filter((t) => t.category === c.id);
    if (list.length) lines.push(`- ${c.label} (${list.length}): ${c.href}`);
  }
  lines.push('');
  lines.push('---');
  for (const c of categories) {
    const list = tools.filter((t) => t.category === c.id);
    if (!list.length) continue;
    lines.push('');
    lines.push(`## ${c.label} tools`);
    lines.push('');
    lines.push(clean(c.blurb));
    for (const t of list) {
      const url = `${site.domain}/${t.slug}/`;
      lines.push('');
      lines.push(`### ${t.name}`);
      lines.push(`URL: ${url}`);
      lines.push(`Category: ${c.label}`);
      lines.push(`Summary: ${clean(t.description)}`);
      lines.push('');
      lines.push(clean(t.intro));
      lines.push('');
      lines.push('How to use:');
      t.steps.forEach((s, i) => lines.push(`${i + 1}. ${clean(s)}`));
      if (t.faq.length) {
        lines.push('');
        lines.push('FAQ:');
        for (const f of t.faq) {
          lines.push(`Q: ${clean(f.q)}`);
          lines.push(`A: ${clean(f.a)}`);
          lines.push('');
        }
        if (lines[lines.length - 1] === '') lines.pop();
      }
      lines.push('');
      lines.push(`Last updated: ${t.updated}`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

/** Markdown version of a single tool page (for Markdown for Agents / text/markdown negotiation). */
export function toolPageMarkdown(tool: Tool, category: CategoryMeta, domain: string): string {
  const url = `${domain}/${tool.slug}/`;
  const lines: string[] = [];
  lines.push(`# ${tool.name}`);
  lines.push('');
  lines.push(`URL: ${url}`);
  lines.push(`Category: ${category.label} (${domain}${category.href})`);
  lines.push('');
  lines.push(`> ${clean(tool.description)}`);
  lines.push('');
  lines.push(clean(tool.intro));
  lines.push('');
  lines.push('## How to use');
  tool.steps.forEach((s, i) => lines.push(`${i + 1}. ${clean(s)}`));
  lines.push('');
  lines.push('## FAQ');
  for (const f of tool.faq) {
    lines.push('');
    lines.push(`### ${clean(f.q)}`);
    lines.push('');
    lines.push(clean(f.a));
  }
  lines.push('');
  lines.push(`Last updated: ${tool.updated}`);
  lines.push('');
  return lines.join('\n');
}

/** Markdown version of a category listing page. */
export function categoryPageMarkdown(meta: CategoryMeta, list: Tool[], domain: string): string {
  const lines: string[] = [];
  lines.push(`# ${meta.heading}`);
  lines.push('');
  lines.push(`URL: ${domain}${meta.href}`);
  lines.push('');
  lines.push(`> ${clean(meta.description)}`);
  lines.push('');
  lines.push(clean(meta.blurb));
  lines.push('');
  lines.push('## Tools');
  for (const t of list) {
    lines.push(`- [${t.name}](${domain}/${t.slug}/): ${clean(t.description)}`);
  }
  lines.push('');
  return lines.join('\n');
}

/** Markdown version of the home page. */
export function homePageMarkdown(site: SiteInfo, tools: Tool[], categories: CategoryMeta[]): string {
  const lines: string[] = [];
  lines.push(`# ${site.name} — free online developer tools`);
  lines.push('');
  lines.push(`URL: ${site.domain}/`);
  lines.push('');
  lines.push(`> ${clean(site.tagline)}`);
  lines.push('');
  lines.push(`${tools.length} free online developer and testing tools. No signup; most run entirely in your browser tab and nothing is stored.`);
  lines.push('');
  lines.push('## Most popular tools');
  lines.push('');
  sortByPopular(tools).slice(0, 10).forEach((t, i) => lines.push(`${i + 1}. [${t.name}](${site.domain}/${t.slug}/): ${clean(t.description)}`));
  lines.push('');
  for (const c of categories) {
    const list = tools.filter((t) => t.category === c.id);
    if (!list.length) continue;
    lines.push(`## ${c.heading}`);
    lines.push('');
    lines.push(`Category page: ${site.domain}${c.href}`);
    lines.push('');
    for (const t of list) lines.push(`- [${t.name}](${site.domain}/${t.slug}/): ${clean(t.description)}`);
    lines.push('');
  }
  // 兄弟站 aivista.app 上的免费工具（不重复建页，直接指向原页面）
  lines.push('## More free tools (hosted on aivista.app)');
  lines.push('');
  lines.push(`Directory page: ${site.domain}/more-tools/`);
  lines.push('');
  for (const g of MORE_GROUPS) {
    lines.push(`### ${g.label}`);
    for (const t of g.tools) lines.push(`- [${t.name}](${moreToolUrl(t.slug)}): ${clean(t.blurb)}`);
    lines.push('');
  }
  return lines.join('\n');
}

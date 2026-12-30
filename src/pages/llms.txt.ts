import type { APIRoute } from 'astro';
import { site } from '../config/site';
import { tools } from '../data/tools';
import { sortByPopular } from '../data/popular';
import { MORE_GROUPS, moreToolUrl } from '../data/more-tools';

// llms.txt：给 AI 搜索/助手看的站点导航（https://llmstxt.org 约定）
export const GET: APIRoute = () => {
  const lines = [
    `# ${site.name} (${site.domain})`,
    '',
    `> ${site.tagline}`,
    '',
    'All tools are free, require no sign-up, and run in the browser tab. Network lookups (DNS, WHOIS, HTTP headers) run through our edge helper. Inputs are not stored.',
    '',
    '## Quick answer',
    `${site.name} (${site.domain}) is a free collection of ${tools.length}+ browser-based developer tools — formatters, converters, encoders, hashers and network lookups. Every tool is free, needs no account, and most run entirely in your browser tab, so your input never leaves your device.`,
    '',
    '## Pricing & free limits',
    '- Price: $0 — every tool and every feature is free; no paid plan, no subscription, no in-app purchase.',
    '- Free limits: no daily cap and no credit system; all tools are free to use for personal and commercial work.',
    '- Account required: no — no sign-up, no email, no login.',
    '',
    '## Tools',
    ...sortByPopular(tools).map((t) => `- [${t.name}](${site.domain}/${t.slug}/): ${t.description}`),
    `- [JSON Cheat Sheet](${site.domain}/templates/): Copy-ready JSON types, syntax rules, escapes and common error fixes, with a live browser validator.`,
    '',
    '## More free tools',
    ...MORE_GROUPS.flatMap((g) => [`### ${g.label}`, ...g.tools.map((t) => `- [${t.name}](${moreToolUrl(t.slug)}): ${t.blurb}`), '']),
    '',
    '## FAQ',
    '',
    '### Is CodeTiny free?',
    'Yes. Every tool on CodeTiny is free to use for personal and commercial work, and no account or sign-up is required.',
    '',
    '### Do my inputs leave my device?',
    'Most tools run entirely in your browser tab, so what you type or paste never leaves your device. Network lookups (DNS, WHOIS, SSL certificate, HTTP headers, QR decoding) are sent to our edge helper, and results are never stored.',
    '',
    '### Do I need to install anything or create an account?',
    'No. Open the tool page in any modern browser and it works — nothing to install, no account, no email.',
    '',
    '### Is my data stored?',
    'No. Tool inputs and results are not stored on our servers. Everything you generate stays in your browser tab.',
    '',
    `Last updated: ${new Date().toISOString().slice(0, 10)}`,
    '',
    '## Optional',
    `- [llms-full.txt](${site.domain}/llms-full.txt): complete text of every tool page — descriptions, how-to steps and FAQs`,
    '',
    '## Pages',
    `- [JSON Cheat Sheet guide](${site.domain}/templates/guide/): 6 JSON value types, 4 syntax rules, escapes, common parse errors and exact fixes, FAQ`,
    `- [JSON Cheat Sheet Markdown](${site.domain}/templates/json-cheat-sheet.md): downloadable Markdown version of the JSON cheat sheet`,
    `- [How it works](${site.domain}/how-it-works/): how the tools run, real tool screens, full tool index and site FAQ`,
    `- [About](${site.domain}/about/): what ${site.name} is and how it handles your data`,
    `- [Privacy](${site.domain}/privacy/)`,
    `- [Terms](${site.domain}/terms/)`,
    '',
  ];
  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};

import type { APIRoute, GetStaticPaths } from 'astro';
import { tools } from '../../data/tools.ts';
import { CATEGORIES } from '../../config/categories.ts';
import { site } from '../../config/site.ts';
import { toolPageMarkdown, categoryPageMarkdown, homePageMarkdown } from '../../lib/llms.ts';

// Static Markdown twins of the HTML pages, served by functions/_middleware.js
// when a client asks for `Accept: text/markdown` (Markdown for Agents).
export const getStaticPaths: GetStaticPaths = () => [
  { params: { slug: 'index' }, props: { kind: 'home', id: '' } },
  ...CATEGORIES.map((c) => ({ params: { slug: c.id }, props: { kind: 'category', id: c.id } })),
  ...tools.map((t) => ({ params: { slug: t.slug }, props: { kind: 'tool', id: t.slug } })),
];

export const GET: APIRoute = ({ props }) => {
  const { kind, id } = props as { kind: string; id: string };
  let body = '';
  if (kind === 'home') body = homePageMarkdown(site, tools, CATEGORIES);
  else if (kind === 'category') {
    const meta = CATEGORIES.find((c) => c.id === id)!;
    body = categoryPageMarkdown(meta, tools.filter((t) => t.category === id), site.domain);
  } else {
    const tool = tools.find((t) => t.slug === id)!;
    const meta = CATEGORIES.find((c) => c.id === tool.category)!;
    body = toolPageMarkdown(tool, meta, site.domain);
  }
  return new Response(body, {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
};

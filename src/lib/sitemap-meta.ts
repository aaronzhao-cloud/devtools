import { tools as allTools, type Tool } from '../data/tools.ts';
import { CATEGORIES as allCategories, type CategoryMeta } from '../config/categories.ts';

/**
 * Map of page path -> lastmod date (YYYY-MM-DD) for the XML sitemap.
 * Tool pages use their own `updated` date; category pages and the home page use the newest date in scope.
 */
export function sitemapLastmods(tools: Tool[] = allTools, categories: CategoryMeta[] = allCategories): Record<string, string> {
  const map: Record<string, string> = {};
  const newest = (dates: string[]) => dates.slice().sort().pop() || '';
  for (const t of tools) {
    map[`/${t.slug}/`] = t.updated;
    map[`/${t.slug}/guide/`] = t.updated;
  }
  for (const c of categories) {
    const latest = newest(tools.filter((t) => t.category === c.id).map((t) => t.updated));
    if (latest) map[c.href] = latest;
  }
  const latest = newest(tools.map((t) => t.updated));
  if (latest) map['/'] = latest;
  return map;
}

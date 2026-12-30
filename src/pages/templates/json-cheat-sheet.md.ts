import type { APIRoute } from 'astro';
import { site } from '../../config/site';
import { buildCheatSheetMarkdown, CHEATSHEET_DOWNLOAD_NAME } from '../../lib/json-cheatsheet';

export const GET: APIRoute = () => {
  const markdown = buildCheatSheetMarkdown({ url: `${site.domain}/templates/` });
  return new Response(markdown, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': `inline; filename="${CHEATSHEET_DOWNLOAD_NAME}"`,
    },
  });
};
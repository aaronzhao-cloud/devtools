import type { APIRoute } from 'astro';
import { site } from '../config/site.ts';
import { tools } from '../data/tools.ts';
import { CATEGORIES } from '../config/categories.ts';
import { buildLlmsFull } from '../lib/llms.ts';
import { buildCheatSheetLlmsSection } from '../lib/json-cheatsheet.ts';

// llms-full.txt: the complete text of every tool page for AI assistants and AI search.
export const GET: APIRoute = () =>
  new Response(buildLlmsFull(site, tools, CATEGORIES) + buildCheatSheetLlmsSection(site.domain), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });

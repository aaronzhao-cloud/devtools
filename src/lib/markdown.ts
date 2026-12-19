// Markdown → sanitized HTML. Uses the `marked` parser (GFM tables, task lists, fenced code).
import { marked } from 'marked';
import { sanitizeHtml } from './text-tools.ts';

export function renderMarkdown(md: string): string {
  const html = marked.parse(md, { async: false, gfm: true, breaks: false }) as string;
  return sanitizeHtml(html);
}
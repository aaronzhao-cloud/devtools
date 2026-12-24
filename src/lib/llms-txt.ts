// llms.txt generator + validator (pure functions). Follows the common llmstxt.org layout:
//   # Site name
//   > One-line summary
//   (optional details)
//   ## Section
//   - [Title](https://example.com/page): short description

export type LlmsTxtLink = { title: string; url: string; description?: string };
export type LlmsTxtSection = { name: string; links: LlmsTxtLink[] };
export type LlmsTxtInput = {
  siteName: string;
  summary: string;
  details?: string;
  sections: LlmsTxtSection[];
  optional?: LlmsTxtSection[];
};

export type LlmsTxtResult = { ok: boolean; error?: string; text: string; warnings: string[] };
function utf8Bytes(s: string): number {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
  return unescape(encodeURIComponent(s)).length;
}

export type LlmsTxtValidation = {
  ok: boolean;
  errors: string[];
  warnings: string[];
  stats: { sections: number; links: number; bytes: number };
};

function oneLine(s: string): string {
  return (s || '').replace(/\s+/g, ' ').trim();
}

function safeUrl(raw: string): string {
  const u = (raw || '').trim();
  if (!u) return '';
  if (/^https?:\/\//i.test(u)) return u;
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return u; // other schemes kept; validator will flag
  return 'https://' + u.replace(/^\/+/, '');
}

function linkLine(link: LlmsTxtLink): string {
  const title = oneLine(link.title) || link.url;
  const url = safeUrl(link.url);
  const desc = oneLine(link.description || '');
  return desc ? `- [${title.replace(/[\[\]]/g, '')}](${url}): ${desc}` : `- [${title.replace(/[\[\]]/g, '')}](${url})`;
}

export function generateLlmsTxt(input: LlmsTxtInput): LlmsTxtResult {
  const warnings: string[] = [];
  const fail = (error: string): LlmsTxtResult => ({ ok: false, error, text: '', warnings });
  const name = oneLine(input.siteName || '');
  const summary = oneLine(input.summary || '');
  const details = (input.details || '').trim();
  if (!name) return fail('Enter a site name — it becomes the H1 heading.');
  if (!summary) return fail('Enter a one-line summary — it becomes the blockquote under the H1.');
  const sections = (input.sections || []).map((s) => ({ name: oneLine(s.name), links: (s.links || []).filter((l) => (l.url || '').trim()) }));
  const optional = (input.optional || []).map((s) => ({ name: oneLine(s.name), links: (s.links || []).filter((l) => (l.url || '').trim()) }));
  const totalLinks = [...sections, ...optional].reduce((n, s) => n + s.links.length, 0);
  if (!totalLinks) return fail('Add at least one link (one per line, e.g. https://example.com/page).');
  for (const s of [...sections, ...optional]) {
    if (!s.links.length) continue;
    if (!s.name) warnings.push('A section has no name — it was named "Links".');
    const clean = s.name || 'Links';
    s.name = clean;
  }
  const lines: string[] = [`# ${name}`, '', `> ${summary}`];
  if (details) { lines.push('', details); }
  for (const s of [...sections, ...optional]) {
    if (!s.links.length) continue;
    lines.push('', `## ${s.name}`);
    for (const l of s.links) lines.push(linkLine(l));
  }
  let text = lines.join('\n').trimEnd() + '\n';
  const v = validateLlmsTxt(text);
  if (!v.ok) return fail('Generated file failed its own validation: ' + v.errors[0]);
  warnings.push(...v.warnings);
  if (text.length > 100000) warnings.push('The file is over 100 KB — consider linking to hubbed "llms-full.txt" content instead.');
  return { ok: true, text, warnings };
}

/** Turn a pasted list of URLs (one per line, optional "Title | URL | Description") into links. */
export function linksFromPastedText(text: string): { links: LlmsTxtLink[]; skipped: string[] } {
  const links: LlmsTxtLink[] = [];
  const skipped: string[] = [];
  for (const raw of (text || '').split(/\r?\n/)) {
    const line = raw.trim().replace(/^[-*]\s+/, '');
    if (!line) continue;
    const parts = line.split('|').map((p) => p.trim());
    let title = '', url = '', desc = '';
    if (parts.length >= 2 && /^(https?:\/\/|\/)/i.test(parts[1]) || /^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(parts[1] || '')) {
      title = parts[0]; url = parts[1]; desc = parts.slice(2).join(' | ');
    } else if (parts.length >= 2 && /^(https?:\/\/|[a-z0-9-]+\.[a-z0-9-]+)/i.test(parts[0])) {
      url = parts[0]; title = parts[1]; desc = parts.slice(2).join(' | ');
    } else {
      url = parts[0]; desc = parts.slice(1).join(' | ');
    }
    url = url.trim();
    if (!url) continue;
    let parsed: URL | null = null;
    try { parsed = new URL(safeUrl(url)); } catch { skipped.push(raw); continue; }
    if (!parsed || !/^https?:$/.test(parsed.protocol)) { skipped.push(raw); continue; }
    if (!title) {
      const seg = parsed.pathname.split('/').filter(Boolean).pop();
      title = seg ? decodeURIComponent(seg).replace(/[-_]+/g, ' ').replace(/\.(html?|php|aspx?)$/i, '').replace(/\b\w/g, (c) => c.toUpperCase()) : parsed.hostname.replace(/^www\./, '');
    }
    links.push({ title, url: parsed.toString(), description: desc });
  }
  return { links, skipped };
}

const LINK_RE = /^\s*[-*]\s+\[([^\]]+)\]\(([^)\s]+)\)(?::\s*(.*))?\s*$/;

export function validateLlmsTxt(text: string): LlmsTxtValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const src = (text || '').replace(/^\uFEFF/, '');
  const lines = src.split(/\r?\n/);
  let sections = 0;
  let links = 0;
  const seenUrls = new Map<string, number>();
  let firstIdx = lines.findIndex((l) => l.trim().length > 0);
  if (firstIdx === -1) {
    return { ok: false, errors: ['The file is empty — expected "# Site name" on the first line.'], warnings, stats: { sections: 0, links: 0, bytes: 0 } };
  }
  const first = lines[firstIdx].trim();
  if (!first.startsWith('# ')) errors.push(`Line ${firstIdx + 1}: the first line must be a single H1 heading ("# Site name"), found "${first.slice(0, 40)}".`);
  else if (first.length <= 2) errors.push('Line 1: the H1 heading is empty.');

  let hasQuote = false;
  let currentSection = '';
  let sectionLinks: Record<string, number> = {};
  for (let i = firstIdx + 1; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    const ln = i + 1;
    if (!line) continue;
    if (/^#\s/.test(line)) { errors.push(`Line ${ln}: only one H1 is allowed — use "## Section" for sections.`); continue; }
    if (/^###+\s/.test(line)) { errors.push(`Line ${ln}: use "## Section" (H2), not H3+ headings.`); continue; }
    if (line.startsWith('## ')) {
      const name = line.slice(3).trim();
      if (!name) errors.push(`Line ${ln}: section heading is empty.`);
      else {
        if (sectionLinks[currentSection] === 0) warnings.push(`Section "${currentSection}" has no links.`);
        sections++;
        currentSection = name;
        sectionLinks[name] = sectionLinks[name] || 0;
      }
      continue;
    }
    if (line.startsWith('>')) {
      if (!hasQuote) { hasQuote = true; if (line.length <= 2) errors.push(`Line ${ln}: the summary blockquote is empty — add one line after ">".`); if (line.length > 400) warnings.push(`Line ${ln}: the summary is ${line.length} characters — llms.txt summaries are usually under 300 characters.`); }
      continue;
    }
    const m = line.match(LINK_RE);
    if (m) {
      const url = m[2];
      links++;
      if (currentSection) sectionLinks[currentSection] = (sectionLinks[currentSection] || 0) + 1;
      if (!/^https?:\/\//i.test(url)) errors.push(`Line ${ln}: link "${url}" must be an absolute http(s) URL.`);
      else if (/\s/.test(url)) errors.push(`Line ${ln}: link "${url}" contains spaces — URL-encode them.`);
      if (!m[1].trim()) errors.push(`Line ${ln}: link has an empty title.`);
      if (seenUrls.has(url)) warnings.push(`Line ${ln}: duplicate URL "${url}" (first on line ${seenUrls.get(url)}).`);
      else seenUrls.set(url, ln);
      if (!m[3] || !m[3].trim()) warnings.push(`Line ${ln}: link has no description after ": " (recommended, not required).`);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      errors.push(`Line ${ln}: malformed list item — expected "- [Title](https://url): description".`);
      continue;
    }
    if (line.startsWith('#') && !line.startsWith('# ')) {
      errors.push(`Line ${ln}: malformed heading — headings must start with "# " or "## ".`);
      continue;
    }
    // Plain text is allowed for details/H1 preamble, but after a section it is likely a mistake.
    if (currentSection) warnings.push(`Line ${ln}: plain text inside section "${currentSection}" — links should be "- [Title](url): description" list items.`);
  }
  if (currentSection && sectionLinks[currentSection] === 0) warnings.push(`Section "${currentSection}" has no links.`);
  if (!hasQuote) errors.push('Missing summary blockquote — add a "> One-line summary" line right after the H1.');
  if (!sections && !links) errors.push('No sections or links found — add "## Section" and at least one "- [Title](url)" line.');
  if (links === 0 && sections > 0) warnings.push('No links found in any section.');
  if (links > 0 && sections === 0) warnings.push('Links exist but there are no "## Section" headings — consider grouping them.');
  return { ok: errors.length === 0, errors, warnings, stats: { sections, links, bytes: utf8Bytes(src) } };
}

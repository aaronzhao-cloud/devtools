#!/usr/bin/env node
// Live smoke check for codetiny.org: every URL in the sitemap must answer 200,
// and every tool page must carry its workspace marker (data-tool="<slug>").
//
// Usage: node scripts/live-check.mjs [baseUrl]
// Exit code 0 = all good, 1 = at least one failure (printed on stdout).

import { pathToFileURL } from 'node:url';

// Paths in the sitemap that are not tool pages.
const STATIC_PATHS = new Set([
  '/', '/about/', '/privacy/', '/terms/', '/cookies/', '/how-it-works/', '/more-tools/',
  '/json/', '/diagram/', '/text/', '/network/', '/convert/', '/image/', '/time/', '/dev/',
]);

export function parseSitemapLocs(xml) {
  const out = [];
  const re = /<loc>\s*([^<\s]+)\s*<\/loc>/g;
  let m;
  while ((m = re.exec(String(xml || '')))) out.push(m[1].replace(/&amp;/g, '&'));
  return out;
}

export function isToolPath(pathname) {
  const p = pathname.endsWith('/') ? pathname : pathname + '/';
  if (STATIC_PATHS.has(p)) return false;
  return /^\/[a-z0-9-]+\/$/.test(p) || /^\/[a-z]{2}\/[a-z0-9-]+\/$/.test(p);
}

export function toolSlugFromPath(pathname) {
  const segs = pathname.split('/').filter(Boolean);
  return segs[segs.length - 1] || '';
}

async function fetchText(fetchImpl, url, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { signal: ctrl.signal, redirect: 'follow' });
    const text = await res.text();
    return { status: res.status, text };
  } finally {
    clearTimeout(timer);
  }
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function checkSite({
  baseUrl = 'https://codetiny.org',
  fetchImpl = globalThis.fetch,
  concurrency = 6,
  timeoutMs = 20000,
} = {}) {
  const base = String(baseUrl).replace(/\/+$/, '');
  const errors = [];
  let checked = 0;
  let toolPages = 0;

  // 1) Health endpoint (functions/api/health.js) — skipped on preview hosts without Functions.
  try {
    const health = await fetchText(fetchImpl, `${base}/api/health`, timeoutMs);
    if (health.status !== 200) {
      errors.push(`/api/health → HTTP ${health.status}`);
    } else {
      try {
        const data = JSON.parse(health.text);
        if (!data || data.ok !== true) errors.push(`/api/health → unexpected body: ${health.text.slice(0, 80)}`);
      } catch {
        errors.push('/api/health → response is not JSON');
      }
    }
  } catch (err) {
    errors.push(`/api/health → request failed: ${err && err.message ? err.message : err}`);
  }

  // 2) Collect URLs from the sitemap index + child sitemaps.
  let urls = [];
  try {
    const idx = await fetchText(fetchImpl, `${base}/sitemap-index.xml`, timeoutMs);
    if (idx.status !== 200) throw new Error(`HTTP ${idx.status}`);
    const children = parseSitemapLocs(idx.text);
    if (children.length === 0) throw new Error('no <loc> entries in sitemap-index.xml');
    for (const child of children) {
      const sm = await fetchText(fetchImpl, child, timeoutMs);
      if (sm.status !== 200) {
        errors.push(`${child.replace(base, '') || child} → HTTP ${sm.status}`);
        continue;
      }
      urls.push(...parseSitemapLocs(sm.text));
    }
  } catch (err) {
    errors.push(`sitemap → ${err && err.message ? err.message : err}`);
  }
  urls = [...new Set(urls)].filter((u) => u.startsWith(base + '/') || u === base);

  // 3) Every sitemap URL must return 200; tool pages must contain their workspace marker.
  await mapLimit(urls, concurrency, async (url) => {
    checked++;
    const path = url.startsWith(base) ? url.slice(base.length) || '/' : url;
    try {
      const res = await fetchText(fetchImpl, url, timeoutMs);
      if (res.status !== 200) {
        errors.push(`${path} → HTTP ${res.status}`);
        return;
      }
      if (res.text.length < 1500) {
        errors.push(`${path} → suspiciously small page (${res.text.length} bytes)`);
        return;
      }
      if (isToolPath(path)) {
        toolPages++;
        const slug = toolSlugFromPath(path);
        if (!res.text.includes(`data-tool="${slug}"`)) {
          errors.push(`${path} → missing tool workspace marker data-tool="${slug}"`);
        }
      }
    } catch (err) {
      errors.push(`${path} → request failed: ${err && err.message ? err.message : err}`);
    }
  });

  return { ok: errors.length === 0, base, checked, toolPages, errors, urls: urls.length };
}

async function main() {
  const baseUrl = process.argv[2] || process.env.CHECK_BASE_URL || 'https://codetiny.org';
  const started = Date.now();
  const r = await checkSite({ baseUrl });
  console.log(`[live-check] ${r.base} — ${r.checked} pages (${r.toolPages} tools) checked in ${Date.now() - started} ms`);
  if (r.ok) {
    console.log('[live-check] OK — every page returned 200 and every tool workspace is present.');
    return;
  }
  console.log(`[live-check] FAILED — ${r.errors.length} problem(s):`);
  for (const e of r.errors) console.log('  - ' + e);
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error('[live-check] crashed:', err);
    process.exitCode = 1;
  });
}

// Markdown for Agents: when a client sends `Accept: text/markdown` for an HTML page,
// serve the static Markdown twin from /md/<slug>.md (built at deploy time) instead of HTML.
// Browsers and crawlers that ask for HTML/anything else pass straight through untouched.

const MD_HEADERS = {
  'content-type': 'text/markdown; charset=utf-8',
  vary: 'Accept',
  'cache-control': 'public, max-age=600',
};

export async function onRequest(context) {
  const request = context.request;
  const accept = request.headers.get('accept') || '';
  if (!/\btext\/markdown\b/i.test(accept)) return context.next();
  if (request.method !== 'GET' && request.method !== 'HEAD') return context.next();

  const url = new URL(request.url);
  const path = url.pathname;
  // Skip real files (assets, .md, .xml, .txt, images…): only HTML-style page URLs are eligible.
  if (/\.[a-z0-9]{2,6}$/i.test(path)) return context.next();
  const seg = path.replace(/^\/+|\/+$/g, '');
  if (seg.includes('/') || (seg && !/^[a-z0-9-]+$/.test(seg))) return context.next();

  const mdUrl = new URL(`/md/${seg || 'index'}.md`, url.origin).toString();
  try {
    const asset = await context.env.ASSETS.fetch(new Request(mdUrl, { method: 'GET' }));
    if (asset && asset.ok) {
      let tokenCount;
      try {
        const text = await asset.text();
        tokenCount = Math.max(1, Math.round(text.length / 4));
        const headers = { ...MD_HEADERS, 'x-markdown-tokens': String(tokenCount) };
        return new Response(request.method === 'HEAD' ? null : text, { status: 200, headers });
      } catch {}
    }
  } catch (e) {}
  return context.next();
}

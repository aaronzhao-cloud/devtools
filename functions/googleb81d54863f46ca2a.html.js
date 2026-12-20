// Google Search Console HTML-file verification for codetiny.org.
// Cloudflare Pages' default HTML handling 308-redirects "*.html" paths to the
// extensionless URL, which can break GSC's fetch of the exact verification URL.
// This route answers /googleb81d54863f46ca2a.html directly with the same body
// as public/googleb81d54863f46ca2a.html so verification gets a clean 200.
const BODY = 'google-site-verification: googleb81d54863f46ca2a.html';

export async function onRequest() {
  return new Response(BODY, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
}
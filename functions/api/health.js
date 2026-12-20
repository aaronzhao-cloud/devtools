// GET /api/health — lightweight liveness probe for uptime checks.
// Returns build info so a monitor can tell whether a deploy actually went live.

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export async function onRequestGet({ env } = {}) {
  const e = env || {};
  return json({
    ok: true,
    service: 'codetiny',
    commit: e.CF_PAGES_COMMIT_SHA || '',
    branch: e.CF_PAGES_BRANCH || '',
    time: new Date().toISOString(),
  });
}

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CSP_PRESETS,
  CSP_SERVICES,
  CSP_DIRECTIVES,
  CSP_DIRECTIVE_MAP,
  RESOURCE_TYPES,
  validateDirective,
  buildPolicy,
  checkPolicy,
  parsePolicy,
  explainLoad,
  matchSource,
  mergeService,
  applyNonce,
  refreshNonce,
  generateNonce,
  encodeBase64,
  toFormats,
} from '../src/lib/csp-tool.ts';
import { tools } from '../src/data/tools.ts';

const STRICT = CSP_PRESETS.find((p) => p.id === 'strict')!.directives;
const STRICT_POLICY =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

test('strict preset builds the documented policy and all six output formats', () => {
  const r = buildPolicy({ fields: STRICT });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.policy, STRICT_POLICY);
  assert.equal(r.headerName, 'Content-Security-Policy');
  assert.equal(r.directiveCount, 10);
  assert.equal(r.bytes, STRICT_POLICY.length);
  assert.equal(r.issues.length, 0);
  assert.equal(r.score, 100);
  assert.equal(r.grade, 'Strong');
  assert.deepEqual(r.counts, { error: 0, warning: 0, tip: 0 });
  assert.equal(
    r.formats.header,
    `Content-Security-Policy: ${STRICT_POLICY}`,
  );
  assert.ok(r.formats.meta.startsWith('<meta http-equiv="Content-Security-Policy" content="'));
  assert.ok(!r.formats.meta.includes('frame-ancestors'));
  assert.deepEqual(r.formats.metaRemoved, ['frame-ancestors']);
  assert.equal(r.formats.nginx, `add_header Content-Security-Policy "${STRICT_POLICY}" always;`);
  assert.equal(r.formats.apache, `Header always set Content-Security-Policy "${STRICT_POLICY}"`);
  assert.equal(r.formats.cloudflare, `/*\n  Content-Security-Policy: ${STRICT_POLICY}`);
  assert.equal(r.formats.node, `res.setHeader("Content-Security-Policy", ${JSON.stringify(STRICT_POLICY)});`);
  // The strict preset must itself score clean.
  const c = checkPolicy(r.policy);
  assert.equal(c.score, 100);
  assert.equal(c.grade, 'Strong');
  assert.equal(c.counts.error + c.counts.warning + c.counts.tip, 0);
});

test('validateDirective catches syntax mistakes and accepts real-world sources', () => {
  assert.ok(validateDirective('script-src', 'self').issues.some((i) => i.severity === 'error' && /quotes/.test(i.message)));
  assert.ok(validateDirective('default-src', "'none' 'self'").issues.some((i) => i.severity === 'error' && /'none'/.test(i.message)));
  assert.ok(validateDirective('script-src', "'self'; alert(1)").issues.some((i) => i.severity === 'error'));
  assert.ok(validateDirective('img-src', 'data:image/png').issues.some((i) => i.severity === 'error'));
  // wildcard subdomain inside a scheme URL is valid
  const okWild = validateDirective('img-src', "'self' data: https://*.google-analytics.com https://cdn.example.com:8443/assets/");
  assert.equal(okWild.issues.filter((i) => i.severity === 'error').length, 0);
  // duplicate token is a tip
  assert.ok(validateDirective('script-src', "'self' 'self'").issues.some((i) => i.severity === 'tip'));
  // nonce shorter than 16 bytes warns
  assert.ok(validateDirective('script-src', "'nonce-abc123'").issues.some((i) => i.severity === 'warning' && /byte/.test(i.message)));
  assert.equal(validateDirective('script-src', "'nonce-X9u//g6UL0TZ2WkrR7EitA=='").issues.length, 0);
  // wrong sha256 length warns (44 base64 chars expected)
  assert.ok(validateDirective('script-src', "'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI='").issues.length === 0);
  assert.ok(validateDirective('script-src', "'sha256-abc='").issues.some((i) => i.severity === 'warning' && /sha256/.test(i.message)));
  // report-uri must be an http(s) URL; report-to takes a group name
  assert.ok(validateDirective('report-uri', 'example.com').issues.some((i) => i.severity === 'error'));
  assert.equal(validateDirective('report-uri', 'https://example.com/csp-report').issues.filter((i) => i.severity === 'error').length, 0);
  assert.equal(validateDirective('report-to', 'csp-endpoint').issues.filter((i) => i.severity === 'error').length, 0);
  assert.ok(validateDirective('report-to', 'https://example.com/csp').issues.some((i) => i.severity === 'error'));
  // sandbox keywords, trusted types, booleans
  assert.equal(validateDirective('sandbox', '').issues.length, 0);
  assert.equal(validateDirective('sandbox', 'allow-scripts allow-forms').issues.length, 0);
  assert.ok(validateDirective('sandbox', 'allow-everything').issues.some((i) => i.severity === 'error'));
  assert.equal(validateDirective('require-trusted-types-for', "'script'").issues.length, 0);
  assert.ok(validateDirective('require-trusted-types-for', "'style'").issues.some((i) => i.severity === 'error'));
  assert.ok(validateDirective('upgrade-insecure-requests', "'self'").issues.some((i) => i.severity === 'error'));
});

test('buildPolicy reports per-directive errors, empty input and report-to companion header', () => {
  const empty = buildPolicy({ fields: {} });
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.match(empty.errors[0].message, /at least one directive/);

  const bad = buildPolicy({ fields: { ...STRICT, 'script-src': 'self' } });
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.errors[0].directive, 'script-src');

  const badEndpoint = buildPolicy({ fields: STRICT, reportToEndpoint: 'ftp://example.com' });
  assert.equal(badEndpoint.ok, false);

  const ro = buildPolicy({ fields: STRICT, reportOnly: true, reportToEndpoint: 'https://example.com/csp-report', booleans: ['upgrade-insecure-requests'] });
  assert.equal(ro.ok, true);
  if (!ro.ok) return;
  assert.equal(ro.headerName, 'Content-Security-Policy-Report-Only');
  assert.ok(ro.policy.endsWith("frame-ancestors 'none'; upgrade-insecure-requests; report-to csp-endpoint"));
  assert.equal(ro.companion, 'Reporting-Endpoints: csp-endpoint="https://example.com/csp-report"');
  assert.equal(ro.formats.metaAllowed, false);
  assert.equal(ro.formats.meta, '');
  assert.ok(ro.issues.some((i) => /Report-Only/.test(i.message)));
  assert.ok(ro.issues.some((i) => /report-to/.test(i.message)));
  assert.equal(buildPolicy({ fields: { 'default-src': "'self'" }, reportOnly: true }).ok, true);
});

test('service chips append only missing hosts and are idempotent', () => {
  const g = mergeService(STRICT, 'gfonts');
  assert.equal(g.fields['style-src'], "'self' https://fonts.googleapis.com");
  assert.equal(g.fields['font-src'], "'self' https://fonts.gstatic.com");
  assert.deepEqual(g.added.map((a) => a.directive), ['style-src', 'font-src']);

  const g2 = mergeService(g.fields, 'gfonts');
  assert.equal(g2.added.length, 0);
  assert.equal(g2.fields['style-src'], "'self' https://fonts.googleapis.com");

  const ga = mergeService(STRICT, 'ga4');
  assert.ok(ga.fields['script-src'].includes('https://www.googletagmanager.com'));
  assert.ok(ga.fields['connect-src'].includes('https://*.analytics.google.com'));
  assert.ok(ga.fields['img-src'].includes('https://*.google-analytics.com'));

  const yt = mergeService(STRICT, 'youtube');
  assert.equal(yt.fields['frame-src'], 'https://www.youtube.com https://www.youtube-nocookie.com');
  for (const svc of CSP_SERVICES) {
    const built = buildPolicy({ fields: mergeService(STRICT, svc.id).fields });
    assert.equal(built.ok, true, `${svc.id} should build`);
    if (built.ok) assert.equal(built.issues.filter((i) => i.severity === 'error' || i.severity === 'warning').length, 0, `${svc.id} should not add errors/warnings`);
  }
  assert.equal(mergeService(STRICT, 'nope').added.length, 0);
});

test('nonce helpers: base64 of 16 random bytes, placeholder apply and refresh', () => {
  const deterministic = generateNonce(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]));
  assert.equal(deterministic, 'AAECAwQFBgcICQoLDA0ODw==');
  assert.equal(encodeBase64(new Uint8Array([255, 254])), '//4=');
  const fresh = generateNonce();
  assert.equal(fresh.length, 24);
  assert.ok(fresh.endsWith('=='));
  assert.notEqual(generateNonce(), generateNonce());

  const noncePreset = CSP_PRESETS.find((p) => p.id === 'nonce')!;
  assert.ok(noncePreset.directives['script-src'].includes('{{NONCE}}'));
  const filled = applyNonce(noncePreset.directives, deterministic);
  assert.equal(filled['script-src'], `'nonce-${deterministic}' 'strict-dynamic'`);
  const built = buildPolicy({ fields: filled });
  assert.equal(built.ok, true);
  if (built.ok) {
    assert.equal(built.issues.length, 0);
    assert.ok(built.policy.includes(`script-src 'nonce-${deterministic}' 'strict-dynamic'`));
  }
  // placeholder alone builds with a tip, not an error
  const withPlaceholder = buildPolicy({ fields: noncePreset.directives });
  assert.equal(withPlaceholder.ok, true);
  if (withPlaceholder.ok) assert.ok(withPlaceholder.issues.some((i) => i.severity === 'tip' && /NONCE/.test(i.message)));

  const rotated = refreshNonce(filled, 'AAAAAAAAAAAAAAAAAAAAAA==');
  assert.equal(rotated['script-src'], "'nonce-AAAAAAAAAAAAAAAAAAAAAA==' 'strict-dynamic'");
});

test('parsePolicy reads bare policies, header lines, curl output, meta tags and report-only', () => {
  const bare = parsePolicy(STRICT_POLICY);
  assert.equal(bare.empty, false);
  assert.equal(bare.reportOnly, false);
  assert.equal(bare.directives.length, 10);
  assert.deepEqual(bare.directives[0], { name: 'default-src', value: "'self'" });

  const hdr = parsePolicy(`Content-Security-Policy-Report-Only: default-src 'self'; img-src 'self' data:`);
  assert.equal(hdr.reportOnly, true);
  assert.equal(hdr.directives.length, 2);

  const curl = parsePolicy("HTTP/2 200\ncontent-type: text/html\ncontent-security-policy: default-src 'self'; script-src 'self' https://cdn.example.com\ncache-control: max-age=60");
  assert.equal(curl.reportOnly, false);
  assert.deepEqual(curl.directives.map((d) => d.name), ['default-src', 'script-src']);

  const meta = parsePolicy(`<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src data:">`);
  assert.deepEqual(meta.directives.map((d) => d.name), ['default-src', 'img-src']);
  assert.equal(meta.directives[1].value, 'data:');

  const empty = parsePolicy('   ');
  assert.equal(empty.empty, true);
  // trailing semicolons and stray whitespace are ignored
  const messy = parsePolicy(" default-src 'self' ; ; script-src  'self'  ; ");
  assert.equal(messy.directives.length, 2);
  assert.equal(messy.directives[1].value, "'self'");
});

test('checkPolicy grades a loose policy and flags each class of mistake', () => {
  const loose = "script-src 'self' 'unsafe-inline' https:; img-src 'self' data:; report-uri https://example.com/csp";
  const r = checkPolicy(loose);
  assert.equal(r.score, 71);
  assert.equal(r.grade, 'Fair');
  assert.deepEqual(r.counts, { error: 0, warning: 3, tip: 4 });
  assert.ok(r.issues.some((i) => i.severity === 'warning' && /No default-src/.test(i.message)));
  assert.ok(r.issues.some((i) => i.severity === 'warning' && /unsafe-inline/.test(i.message)));
  assert.ok(r.issues.some((i) => i.severity === 'warning' && /https:/.test(i.message)));
  assert.ok(r.issues.some((i) => i.severity === 'tip' && i.directive === 'frame-ancestors'));
  assert.ok(r.issues.some((i) => i.severity === 'tip' && i.directive === 'report-uri'));
  assert.deepEqual(r.directives.map((d) => d.name), ['script-src', 'img-src', 'report-uri']);

  const dup = checkPolicy("Default-Src 'self'; script-src 'self'; script-src *; default-src 'none'");
  assert.ok(dup.issues.some((i) => i.severity === 'error' && /more than once/.test(i.message)));
  assert.ok(dup.issues.some((i) => i.severity === 'warning' && /lowercase/.test(i.message)));

  const weak = checkPolicy("default-src 'self'; script-src 'strict-dynamic' 'unsafe-eval'; sandbox allow-scripts allow-same-origin; made-up-directive foo; block-all-mixed-content; object-src 'self'");
  assert.ok(weak.issues.some((i) => i.severity === 'warning' && /strict-dynamic/.test(i.message)));
  assert.ok(weak.issues.some((i) => i.severity === 'warning' && /unsafe-eval/.test(i.message)));
  assert.ok(weak.issues.some((i) => i.severity === 'warning' && /remove its own sandbox/.test(i.message)));
  assert.ok(weak.issues.some((i) => i.severity === 'tip' && /not a standard CSP directive/.test(i.message)));
  assert.ok(weak.issues.some((i) => i.severity === 'tip' && /block-all-mixed-content is deprecated/.test(i.message)));

  const ro = checkPolicy("Content-Security-Policy-Report-Only: default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
  assert.equal(ro.reportOnly, true);
  assert.equal(ro.headerName, 'Content-Security-Policy-Report-Only');
  assert.ok(ro.issues.some((i) => /Report-Only/.test(i.message)));
  assert.equal(ro.counts.error + ro.counts.warning, 0);

  const empty = checkPolicy('');
  assert.equal(empty.empty, true);
  assert.equal(empty.score, 0);
  assert.equal(empty.grade, 'Weak');
});

test('matchSource follows CSP source matching rules', () => {
  const page = new URL('https://codetiny.org/docs/page');
  const m = (src: string, url: string) => matchSource(src, new URL(url), page);
  assert.equal(m("'self'", 'https://codetiny.org/app.js').match, true);
  assert.equal(m("'self'", 'https://codetiny.org:443/app.js').match, true);
  assert.equal(m("'self'", 'https://cdn.example.com/app.js').match, false);
  assert.equal(m("'self'", 'http://codetiny.org/app.js').match, false);
  assert.equal(m("'self'", 'wss://codetiny.org/socket').match, true);
  assert.equal(m("'none'", 'https://codetiny.org/app.js').match, false);
  assert.equal(m('*', 'https://anything.example/x.js').match, true);
  assert.equal(m('*', 'data:image/png;base64,AAA').match, false);
  assert.equal(m('data:', 'data:image/png;base64,AAA').match, true);
  assert.equal(m('data:', 'https://codetiny.org/x.png').match, false);
  assert.equal(m('https://*.google-analytics.com', 'https://region1.google-analytics.com/g/collect').match, true);
  const apex = m('https://*.google-analytics.com', 'https://google-analytics.com/x.png');
  assert.equal(apex.match, false);
  assert.match(apex.reason, /subdomains only/);
  assert.equal(m('https://cdn.example.com', 'https://cdn.example.com:8443/app.js').match, false);
  assert.equal(m('https://cdn.example.com:8443', 'https://cdn.example.com:8443/app.js').match, true);
  assert.equal(m('https://*', 'https://anything.example/app.js').match, true);
  assert.equal(m('https://cdn.example.com/assets/', 'https://cdn.example.com/assets/js/app.js').match, true);
  assert.equal(m('https://cdn.example.com/assets/', 'https://cdn.example.com/other/app.js').match, false);
  assert.equal(m('https://cdn.example.com/app.js', 'https://cdn.example.com/app.js?v=2').match, true);
  assert.equal(m('https://cdn.example.com/app.js', 'https://cdn.example.com/app.js.map').match, false);
  assert.equal(m('https:', 'https://any.example/x.js').match, true);
  assert.equal(m('http:', 'https://any.example/x.js').match, true);
  assert.equal(m('cdn.example.com', 'https://cdn.example.com/x.js').match, true);
  assert.equal(m('cdn.example.com', 'http://cdn.example.com/x.js').match, false);
  assert.equal(m('wss://ws.example.com', 'wss://ws.example.com/live').match, true);
});

test('explainLoad resolves directive fallbacks and explains each source', () => {
  const policy = "default-src 'self'; script-src 'self' https://cdn.example.com; img-src 'self' data:; connect-src 'self' wss://ws.example.com; frame-ancestors 'none'";
  const page = 'https://codetiny.org/';

  const okScript = explainLoad(policy, 'https://cdn.example.com/app.js', 'script', page);
  assert.equal(okScript.ok, true);
  assert.equal(okScript.allowed, true);
  assert.equal(okScript.directive, 'script-src');
  assert.deepEqual(okScript.tried, ['script-src-elem', 'script-src']);
  assert.equal(okScript.sources.length, 2);
  assert.match(okScript.note, /Allowed by script-src/);

  const blocked = explainLoad(policy, 'https://evil.example/x.js', 'script', page);
  assert.equal(blocked.allowed, false);
  assert.match(blocked.note, /Blocked by script-src/);

  // No script-src or script-src-elem -> fall back to default-src
  const fallback = explainLoad("default-src 'self'", 'https://codetiny.org/app.js', 'script', page);
  assert.equal(fallback.allowed, true);
  assert.equal(fallback.directive, 'default-src');
  assert.deepEqual(fallback.tried, ['script-src-elem', 'script-src', 'default-src']);

  // Frame falls back through child-src
  const frame = explainLoad("default-src 'self'; child-src https://www.youtube.com", 'https://www.youtube.com/embed/abc', 'frame', page);
  assert.equal(frame.allowed, true);
  assert.equal(frame.directive, 'child-src');
  assert.deepEqual(frame.tried, ['frame-src', 'child-src']);

  const dataImg = explainLoad(policy, 'data:image/png;base64,iVBORw0KGgo=', 'img', page);
  assert.equal(dataImg.allowed, true);
  assert.ok(dataImg.sources.some((s) => s.source === 'data:' && s.match));

  const ws = explainLoad(policy, 'wss://ws.example.com/live', 'connect', page);
  assert.equal(ws.allowed, true);

  // Nothing covers manifest-src, yet default-src does
  const manifest = explainLoad(policy, 'https://codetiny.org/site.webmanifest', 'manifest', page);
  assert.equal(manifest.allowed, true);
  assert.equal(manifest.directive, 'default-src');

  // No directive at all for this type -> unrestricted
  const none = explainLoad("script-src 'self'", 'https://anything.example/x.png', 'img', page);
  assert.equal(none.allowed, true);
  assert.equal(none.directive, '');
  assert.match(none.note, /No directive in this policy covers/);

  // Report-Only does not block but reports what enforcement would do
  const ro = explainLoad(policy, 'https://evil.example/x.js', 'script', page, { reportOnly: true });
  assert.equal(ro.allowed, false);
  assert.equal(ro.reportOnly, true);
  assert.match(ro.note, /Report-Only/);
  assert.match(ro.note, /would block/);

  assert.equal(explainLoad(policy, 'not a url', 'script', page).ok, false);
  assert.equal(explainLoad(policy, 'https://x.example/a', 'script', 'javascript:alert(1)').ok, false);
  assert.equal(explainLoad(policy, 'https://x.example/a', 'unknown-type', page).ok, false);
  assert.equal(explainLoad("default-src 'self'", 'https://x.example/a', 'script', page).ok, true);
  assert.ok(RESOURCE_TYPES.length >= 10);
  for (const rt of RESOURCE_TYPES) assert.ok(rt.chain[rt.chain.length - 1] === 'default-src', `${rt.id} chain ends with default-src`);
});

test('toFormats escapes the meta content attribute and leaves node output valid JS', () => {
  const f = toFormats("default-src 'self'; script-src 'self' \"evil\"", 'Content-Security-Policy');
  assert.ok(f.meta.includes('&quot;evil&quot;'));
  const n = toFormats(`default-src 'self'`, 'Content-Security-Policy').node;
  assert.equal(n, `res.setHeader("Content-Security-Policy", "default-src 'self'");`);
  const ro = toFormats("default-src 'self'; frame-ancestors 'none'", 'Content-Security-Policy-Report-Only', true);
  assert.equal(ro.metaAllowed, false);
  assert.equal(ro.meta, '');
  assert.deepEqual(ro.metaRemoved, ['frame-ancestors']);
});

test('catalog is well formed', () => {
  assert.equal(new Set(CSP_DIRECTIVES.map((d) => d.name)).size, CSP_DIRECTIVES.length);
  assert.ok(CSP_DIRECTIVES.length >= 25);
  assert.equal(CSP_DIRECTIVE_MAP['frame-ancestors'].notInMeta, true);
  assert.equal(CSP_DIRECTIVE_MAP['upgrade-insecure-requests'].booleanOnly, true);
  assert.equal(CSP_DIRECTIVE_MAP['block-all-mixed-content'].deprecated, true);
  assert.equal(CSP_DIRECTIVE_MAP['report-uri'].deprecated, true);
});

test('tools.ts data: CSP entry is complete and its examples match the library output', () => {
  const t = tools.find((x) => x.slug === 'csp-generator');
  assert.ok(t);
  if (!t) return;
  assert.equal(t.name, 'CSP Generator & Checker');
  assert.ok(t.title.length >= 55 && t.title.length <= 60, `title length ${t.title.length}`);
  assert.ok(t.description.length >= 140 && t.description.length <= 160, `desc length ${t.description.length}`);
  assert.match(t.h1, /Content-Security-Policy generator/i);
  assert.equal(t.steps.length, 3);
  assert.ok(t.faq.length >= 5);
  assert.ok((t.troubleshoot?.length ?? 0) >= 3);
  assert.ok((t.examples?.length ?? 0) >= 2);
  assert.equal(t.updated, '2026-12-30');
  for (const f of t.faq) {
    assert.ok(f.q.length > 10 && f.a.length > 40, `weak FAQ: ${f.q}`);
  }
  assert.ok(t.faq.some((f) => /sent to a server/i.test(f.q)));
  assert.ok(t.faq.some((f) => /commercially/i.test(f.q)));
  const ex = t.examples!;

  // Example 1: strict preset
  const e1 = buildPolicy({ fields: STRICT });
  assert.equal(e1.ok, true);
  if (e1.ok) assert.equal(ex[0].output, e1.formats.header);

  // Example 2: strict + Google Fonts + GA4 + report-only + report-to endpoint
  let f2 = mergeService(STRICT, 'gfonts').fields;
  f2 = mergeService(f2, 'ga4').fields;
  const e2 = buildPolicy({ fields: f2, reportOnly: true, reportToEndpoint: 'https://example.com/csp-report' });
  assert.equal(e2.ok, true);
  if (e2.ok) assert.equal(ex[1].output, e2.formats.header + '\n' + e2.companion);

  // Example 3: nonce + strict-dynamic + upgrade-insecure-requests
  const noncePreset = CSP_PRESETS.find((p) => p.id === 'nonce')!;
  const e3 = buildPolicy({
    fields: applyNonce(noncePreset.directives, 'X9u//g6UL0TZ2WkrR7EitA=='),
    booleans: ['upgrade-insecure-requests'],
  });
  assert.equal(e3.ok, true);
  if (e3.ok) assert.equal(ex[2].output, e3.formats.header);

  // Example 4: checker output
  assert.equal(ex[3].input, "script-src 'self' 'unsafe-inline' https:; img-src 'self' data:; report-uri https://example.com/csp");
  const c4 = checkPolicy(ex[3].input);
  const expected4 =
    `${c4.grade} ${c4.score}/100 — ${c4.counts.error} errors, ${c4.counts.warning} warnings, ${c4.counts.tip} tips:\n` +
    c4.issues.map((i) => `- [${i.severity}] ${i.directive}: ${i.message}`).join('\n');
  assert.equal(ex[3].output, expected4);
});

test('component static contract: controls, pure client, English only', () => {
  const comp = fs.readFileSync(path.resolve('src/components/tools/CspGeneratorTool.astro'), 'utf8');
  for (const cls of [
    'data-cspx', 'cspx-tab', 'cspx-preset', 'cspx-svc', 'cspx-input', 'cspx-reportonly', 'cspx-reportto', 'cspx-newnonce',
    'cspx-fmt', 'cspx-pre', 'cspx-copy', 'cspx-dl', 'cspx-review', 'cspx-checkin', 'cspx-checkrun', 'cspx-loadbuilder',
    'cspx-cissues', 'cspx-cdirs', 'cspx-url', 'cspx-type', 'cspx-page', 'cspx-verdict', 'cspx-vsrc',
  ]) {
    assert.ok(comp.includes(cls), `component missing ${cls}`);
  }
  assert.ok(comp.includes("from '../../lib/csp-tool'"));
  assert.ok(!/fetch\(|XMLHttpRequest|localStorage|sessionStorage|sendBeacon/.test(comp));
  assert.ok(!/[\u4e00-\u9fff]/.test(comp), 'no Chinese characters in the component');
  // SSR prefill: the first paint must already show a real policy
  assert.ok(comp.includes("'cspx-score cspx-cgrade '"), 'check grade keeps its cspx-cgrade class');
  assert.ok(comp.includes('initialHeader') && comp.includes('value={initialFields[f.name]'));

  const lib = fs.readFileSync(path.resolve('src/lib/csp-tool.ts'), 'utf8');
  assert.ok(!/[\u4e00-\u9fff]/.test(lib), 'no Chinese characters in the lib');
  assert.ok(!/\bdocument\.(querySelector|getElement|create|body)|window\.(addEventListener|setInterval|location)/.test(lib), 'lib must stay DOM-free');

  const page = fs.readFileSync(path.resolve('src/components/ToolPage.astro'), 'utf8');
  assert.ok(page.includes("import CspGeneratorTool from './tools/CspGeneratorTool.astro'"));
  assert.ok(page.includes("'csp-generator': CspGeneratorTool"));
});

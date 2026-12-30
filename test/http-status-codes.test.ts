import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  STATUS_CODES,
  STATUS_CLASSES,
  COMMON_COUNT,
  VENDOR_COUNT,
  BATCH_SAMPLES,
  BATCH_SAMPLE_TEXT,
  statusByCode,
  relatedEntries,
  classMeta,
  countByClass,
  searchStatuses,
  extractStatusCode,
  lookupInput,
  statusLine,
  statusDetailText,
  batchSummaryLine,
  lookupExampleText,
  analyzeBatch,
  batchToTsv,
  batchToJson,
  statusesToCsv,
  statusesToTsv,
  statusesToJson,
  statusEntryJson,
  downloadName,
} from '../src/lib/http-status-tool.ts';
import { tools } from '../src/data/tools.ts';

test('reference data: unique codes, classes, RFC cacheability list, causes and fixes', () => {
  const codes = STATUS_CODES.map((e) => e.code);
  assert.equal(codes.length, 68);
  assert.equal(new Set(codes).size, 68);
  assert.equal(STATUS_CODES.filter((e) => !e.vendor).length, 62);
  assert.equal(VENDOR_COUNT, 6);
  assert.ok(COMMON_COUNT >= 30 && COMMON_COUNT <= 40);
  const rfcCacheable = [200, 203, 204, 206, 300, 301, 308, 404, 405, 410, 414, 501].sort((a, b) => a - b);
  assert.deepEqual(STATUS_CODES.filter((e) => e.cacheable).map((e) => e.code).sort((a, b) => a - b), rfcCacheable);
  for (const e of STATUS_CODES) {
    assert.equal(e.cls, Math.floor(e.code / 100), `class for ${e.code}`);
    assert.ok(e.summary.length > 30, `summary for ${e.code}`);
    assert.ok(e.causes.length >= 2, `causes for ${e.code}`);
    assert.ok(e.fixes.length >= 2, `fixes for ${e.code}`);
    assert.ok(e.rfc.length > 3, `rfc for ${e.code}`);
    for (const r of e.related) assert.ok(statusByCode(r), `related ${r} of ${e.code} must exist`);
  }
  assert.equal(classMeta(4).label, '4xx Client error');
  assert.equal(classMeta(5).short, 'Server error');
  assert.equal(STATUS_CLASSES.length, 5);
  const counts = countByClass(STATUS_CODES);
  assert.equal(counts.all, 68);
  assert.equal(counts['1'] + counts['2'] + counts['3'] + counts['4'] + counts['5'], 68);
  assert.equal(counts.vendor, 6);
});

test('lookupInput: codes, status lines, arrows, keywords, unknown codes and empty input', () => {
  const a = lookupInput('404');
  assert.equal(a.kind, 'code');
  assert.equal(a.kind === 'code' && a.entry.code, 404);
  const b = lookupInput('HTTP/2 429 Too Many Requests');
  assert.equal(b.kind, 'code');
  assert.equal(b.kind === 'code' && b.entry.code, 429);
  const c = lookupInput('status=503');
  assert.equal(c.kind, 'code');
  assert.equal(c.kind === 'code' && c.entry.code, 503);
  const d = lookupInput('POST /api/orders -> 201');
  assert.equal(d.kind, 'code');
  assert.equal(d.kind === 'code' && d.entry.code, 201);
  const e = lookupInput('rate limit');
  assert.equal(e.kind, 'search');
  assert.equal(e.kind === 'search' && e.query, 'rate limit');
  const f = lookupInput('299');
  assert.deepEqual(f, { kind: 'unknown', code: 299 });
  const g = lookupInput('   ');
  assert.equal(g.kind, 'empty');
  const h = lookupInput('HTTP/1.1 520');
  assert.equal(h.kind, 'code');
  assert.equal(h.kind === 'code' && h.entry.vendor, 'Cloudflare');
  assert.equal(lookupInput('timeout').kind, 'search');
});

test('extractStatusCode handles common log formats without grabbing IDs or paths', () => {
  assert.equal(extractStatusCode('HTTP/1.1 404 Not Found'), 404);
  assert.equal(extractStatusCode('HTTP/2 200'), 200);
  assert.equal(extractStatusCode('2026-12-30 10:15:22 GET /orders status=502'), 502);
  assert.equal(extractStatusCode('POST /api/orders -> 201'), 201);
  assert.equal(extractStatusCode('GET /v2/orders/123 200'), 200);
  assert.equal(extractStatusCode('GET /v2/orders/123'), null);
  assert.equal(extractStatusCode('no code on this line'), null);
  assert.equal(extractStatusCode(''), null);
  assert.equal(extractStatusCode('  429  '), 429);
  assert.equal(extractStatusCode('http/1.0 451'), 451);
});

test('searchStatuses: keyword, class filters, essentials and vendor groups', () => {
  const rate = searchStatuses('rate limit');
  assert.equal(rate[0].code, 429);
  const redirect = searchStatuses('redirect', '3');
  assert.ok(redirect.every((x) => x.cls === 3));
  assert.ok(redirect.some((x) => x.code === 301) && redirect.some((x) => x.code === 308));
  const four = searchStatuses('', '4');
  assert.ok(four.length > 25 && four.every((x) => x.cls === 4));
  const common = searchStatuses('', 'common');
  assert.equal(common.length, COMMON_COUNT);
  assert.ok(common.every((x) => x.common));
  const vendor = searchStatuses('', 'vendor');
  assert.equal(vendor.length, 6);
  assert.ok(vendor.every((x) => x.vendor));
  assert.equal(searchStatuses('', 'all').length, 68);
  assert.equal(searchStatuses('teapot')[0].code, 418);
  assert.equal(searchStatuses('webdav', 'all').length >= 4, true);
  assert.equal(searchStatuses('zzzznothing').length, 0);
  assert.ok(searchStatuses('client timeout', 'all').some((x) => x.code === 408));
  assert.ok(searchStatuses('cloudflare', 'all').length >= 5);
});

test('status detail text and lookup examples match real function output', () => {
  const e404 = statusByCode(404)!;
  assert.equal(statusLine(e404), 'HTTP/1.1 404 Not Found');
  const text = statusDetailText(e404);
  assert.ok(text.startsWith('404 Not Found — 4xx Client error\n'));
  assert.ok(text.includes('Heuristically cacheable: yes'));
  assert.ok(text.includes('Common causes:\n- '));
  assert.ok(text.includes('First checks / fixes:\n- '));
  assert.ok(text.includes('Related: 410 Gone, 405 Method Not Allowed'));
  assert.equal(lookupExampleText('404'), text);
  assert.equal(lookupExampleText('rate limit'), '1 code found for “rate limit”:\n429 Too Many Requests');
  assert.equal(lookupExampleText('299'), '299 is not in this reference.');
  assert.equal(lookupExampleText(''), 'Showing all codes.');
  assert.deepEqual(relatedEntries(statusByCode(429)!).map((x) => x.code), [503, 408]);
  assert.equal(statusByCode(999), undefined);
});

test('analyzeBatch: mixed sample, arrows, unknown/unmatched lines and counts', () => {
  const r = analyzeBatch(BATCH_SAMPLE_TEXT);
  assert.deepEqual(r.counts, { lines: 5, matched: 5, unknown: 0, unmatched: 0, byClass: { '2': 1, '3': 1, '4': 2, '5': 1 } });
  assert.equal(r.rows.length, 5);
  assert.equal(r.rows[0].entry?.code, 200);
  assert.equal(r.rows[3].entry?.code, 429);
  assert.equal(batchSummaryLine(r), '5 lines analyzed: 5 recognized, 0 unknown code, 0 without a code.');
  const api = analyzeBatch(BATCH_SAMPLES[2].text);
  assert.equal(api.counts.matched, 5);
  assert.deepEqual(api.rows.map((x) => x.code), [201, 422, 404, 401, 429]);

  const messy = analyzeBatch('\nHTTP/1.1 302 Found\nhello world\n299\nstatus=503\n\nGET /health 200');
  assert.equal(messy.counts.lines, 5);
  assert.equal(messy.counts.matched, 3);
  assert.equal(messy.counts.unknown, 1);
  assert.equal(messy.counts.unmatched, 1);
  assert.equal(messy.rows[1].ok, false);
  assert.equal(messy.rows[1].code, null);
  assert.equal(messy.rows[2].code, 299);
  assert.equal(messy.rows[2].cls, 2);
  assert.ok(messy.rows[2].message.includes('not in this reference'));
  assert.equal(batchSummaryLine(messy), '5 lines analyzed: 3 recognized, 1 unknown code, 1 without a code.');
  assert.equal(analyzeBatch('').rows.length, 0);
  assert.equal(analyzeBatch('   \n  ').counts.lines, 0);
});

test('exports: TSV, CSV quoting, JSON and download names', () => {
  const b = analyzeBatch(BATCH_SAMPLE_TEXT);
  const tsv = batchToTsv(b);
  assert.ok(tsv.startsWith('Line\tCode\tClass\tName\tMeaning\tRaw\n'));
  assert.equal(tsv.split('\n').length, 6);
  assert.ok(tsv.includes('4\t429\tClient error\tToo Many Requests'));
  const bj = JSON.parse(batchToJson(b));
  assert.equal(bj.counts.matched, 5);
  assert.equal(bj.rows[1].code, 301);
  assert.equal(bj.rows[1].class, '3xx Redirection');

  const csv = statusesToCsv([statusByCode(418)!, statusByCode(404)!]);
  assert.ok(csv.startsWith('Code,Class,Name,Summary,RFC,Heuristically cacheable,Common,Standard,Vendor\r\n'));
  assert.ok(csv.includes("418,4xx Client error,I'm a Teapot,"));
  assert.ok(csv.includes('404,4xx Client error,Not Found,'));
  assert.ok(csv.includes(',yes,yes,yes,'));
  assert.ok(statusesToCsv([{ ...statusByCode(400)!, name: 'A, "quoted" name' }]).includes('"A, ""quoted"" name"'));
  const outTsv = statusesToTsv([statusByCode(200)!]);
  assert.ok(outTsv.startsWith('Code\tClass\tName\tSummary\tRFC\n200\t2xx Success\tOK'));
  const parsed = JSON.parse(statusesToJson([statusByCode(429)!]));
  assert.equal(parsed[0].code, 429);
  assert.equal(parsed[0].heuristicallyCacheable, false);
  assert.equal(parsed[0].vendor, null);
  assert.equal(statusEntryJson(statusByCode(520)!).vendor, 'Cloudflare');
  assert.equal(downloadName('csv'), 'http-status-codes.csv');
  assert.equal(downloadName('json'), 'http-status-codes.json');
});

test('tools.ts entry: metadata window, FAQ, examples match lib output, troubleshoot', () => {
  const t = tools.find((x) => x.slug === 'http-status-codes');
  assert.ok(t, 'tool entry exists');
  assert.ok(t.title.length >= 55 && t.title.length <= 60, `title length ${t.title.length}`);
  assert.ok(t.description.length >= 140 && t.description.length <= 160, `desc length ${t.description.length}`);
  assert.match(t.h1, /HTTP status codes/i);
  assert.equal(t.steps.length, 3);
  assert.ok(t.faq.length >= 5);
  assert.ok((t.troubleshoot?.length ?? 0) >= 3);
  assert.ok((t.examples?.length ?? 0) >= 2);
  assert.equal(t.updated, '2026-12-30');
  for (const f of t.faq) assert.ok(f.q.length > 10 && f.a.length > 40, `weak FAQ: ${f.q}`);
  assert.ok(t.faq.some((f) => /uploaded or stored/i.test(f.q)));
  assert.ok(t.faq.some((f) => /commercial/i.test(f.q)));
  const examples = t.examples ?? [];
  assert.equal(examples[0].output, lookupExampleText(examples[0].input));
  assert.equal(examples[1].output, lookupExampleText(examples[1].input));
  const batch = analyzeBatch(examples[2].input);
  assert.equal(examples[2].output, batchSummaryLine(batch) + '\n' + batchToTsv(batch));
  assert.equal(examples[3].output, lookupExampleText(examples[3].input));
  const guideTitle = `${t.name} Guide — How It Works & FAQ`;
  assert.ok(guideTitle.length >= 45 && guideTitle.length <= 68, `guide title length ${guideTitle.length}`);
});

test('component static contract: controls, SSR prefill, pure client, English only', () => {
  const comp = fs.readFileSync(path.resolve('src/components/tools/HttpStatusCodesTool.astro'), 'utf8');
  for (const cls of [
    'data-hsc', 'hsc-q', 'hsc-go', 'hsc-clear', 'hsc-example', 'hsc-detail',
    'hsc-copy-line', 'hsc-copy-detail', 'hsc-copy-list', 'hsc-dl-csv', 'hsc-dl-json',
    'hsc-filters', 'hsc-sample', 'hsc-batch-in', 'hsc-analyze', 'hsc-batch-clear',
    'hsc-batch-copy', 'hsc-batch-csv', 'hsc-batch-json', 'hsc-bsummary',
  ]) {
    assert.ok(comp.includes(cls), `component missing ${cls}`);
  }
  assert.ok(comp.includes("from '../../lib/http-status-tool'"));
  assert.ok(!/fetch\(|XMLHttpRequest|localStorage|sessionStorage|sendBeacon/.test(comp));
  assert.ok(!/[\u4e00-\u9fff]/.test(comp), 'no Chinese characters in the component');
  assert.ok(comp.includes('{initial.causes.map'), 'causes must be server-rendered');
  assert.ok(comp.includes('{initialBatch.rows.map'), 'batch rows must be server-rendered');
  assert.ok(comp.includes('{allRows.map'), 'reference table must be server-rendered');
  assert.ok(comp.includes('{BATCH_SAMPLE_TEXT}</textarea>'), 'batch textarea prefilled for SSR');
  assert.ok(comp.includes('ev.stopPropagation()'), 'must stop global shortcut propagation');

  const lib = fs.readFileSync(path.resolve('src/lib/http-status-tool.ts'), 'utf8');
  assert.ok(!/[\u4e00-\u9fff]/.test(lib), 'no Chinese characters in the lib');
  assert.ok(!/\bdocument\.(querySelector|getElement|create|body)|window\.(addEventListener|setInterval|location)/.test(lib), 'lib must stay DOM-free');

  const page = fs.readFileSync(path.resolve('src/components/ToolPage.astro'), 'utf8');
  assert.ok(page.includes("import HttpStatusCodesTool from './tools/HttpStatusCodesTool.astro'"));
  assert.ok(page.includes("'http-status-codes': HttpStatusCodesTool"));
});

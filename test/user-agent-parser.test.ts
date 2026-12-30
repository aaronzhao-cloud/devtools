import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  UA_SAMPLES,
  UA_DEFAULT_SAMPLE,
  sampleByCategory,
  extractUserAgent,
  detectBot,
  tokenizeUserAgent,
  parseUserAgentDetail,
  parseUserAgentLines,
  summarizeBatch,
  uaSummaryText,
  uaToCsv,
  uaToTsv,
  uaToJson,
  uaDownloadName,
  uaTokenLegend,
  UA_EXPORT_COLUMNS,
} from '../src/lib/user-agent-parser.ts';
import { tools } from '../src/data/tools.ts';

const CHROME_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const EDGE_WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0';
const FIREFOX_WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0';
const SAFARI_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1';
const ANDROID_PIXEL = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const ANDROID_REDUCED = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const ANDROID_SAMSUNG = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36';
const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.54 Mobile/15E148 Safari/604.1';
const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const GPTBOT = 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.1; +https://openai.com/gptbot)';
const CLAUDEBOT = 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)';
const HEADLESS = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/126.0.0.0 Safari/537.36';

test('Chrome on macOS: fields, summary, tokens and reduction notes', () => {
  const d = parseUserAgentDetail(CHROME_MAC);
  assert.equal(d.browser, 'Chrome');
  assert.equal(d.browserVersion, '126.0.0.0');
  assert.equal(d.browserMajor, '126');
  assert.equal(d.engine, 'Blink');
  assert.equal(d.engineVersion, '126.0.0.0');
  assert.equal(d.os, 'macOS');
  assert.equal(d.osVersion, '10.15.7');
  assert.equal(d.deviceType, 'Desktop');
  assert.equal(d.deviceVendor, 'Apple');
  assert.equal(d.deviceModel, 'Mac');
  assert.equal(d.cpu, 'Intel');
  assert.equal(d.isBot, false);
  assert.equal(d.summary, 'Chrome 126 on macOS 10.15.7 — Desktop');
  // Frozen version and frozen macOS are flagged.
  assert.ok(d.reductionNotes.some((n) => n.field === 'Browser version' && /major version \(126\.0\.0\.0\)/.test(n.text)));
  assert.ok(d.reductionNotes.some((n) => n.field === 'macOS version' && /10\.15\.7/.test(n.text)));
  // Token breakdown covers prefix, platform, engine, compat and browser tokens.
  assert.deepEqual(
    d.tokens.map((t) => t.kind),
    ['prefix', 'platform', 'engine', 'compat', 'browser', 'compat'],
  );
  assert.equal(d.tokens[0].text, 'Mozilla/5.0');
  assert.equal(d.tokens[1].text, '(Macintosh; Intel Mac OS X 10_15_7)');
  assert.equal(d.tokens[4].text, 'Chrome/126.0.0.0');
  assert.ok(d.tokens.every((t) => t.note.length > 5));
});

test('Edge beats Chrome, Windows maps NT 10.0, CPU is read', () => {
  const d = parseUserAgentDetail(EDGE_WIN);
  assert.equal(d.browser, 'Microsoft Edge');
  assert.equal(d.browserVersion, '126.0.0.0');
  assert.equal(d.engine, 'Blink');
  assert.equal(d.os, 'Windows');
  assert.equal(d.osVersion, '10/11');
  assert.equal(d.deviceType, 'Desktop');
  assert.equal(d.cpu, 'x86-64');
  assert.equal(d.isBot, false);
  assert.equal(d.summary, 'Microsoft Edge 126 on Windows 10/11 — Desktop');
  assert.ok(d.reductionNotes.some((n) => n.field === 'Windows version' && /Windows 10 and Windows 11/.test(n.text)));
});

test('Firefox and Safari keep their own engine and version source', () => {
  const ff = parseUserAgentDetail(FIREFOX_WIN);
  assert.equal(ff.browser, 'Firefox');
  assert.equal(ff.browserVersion, '128.0');
  assert.equal(ff.engine, 'Gecko');
  assert.equal(ff.engineVersion, '20100101');
  assert.equal(ff.summary, 'Firefox 128 on Windows 10/11 — Desktop');
  // Firefox does not send the frozen .0.0.0 version pattern.
  assert.ok(!ff.reductionNotes.some((n) => n.field === 'Browser version'));

  const sf = parseUserAgentDetail(SAFARI_MAC);
  assert.equal(sf.browser, 'Safari');
  assert.equal(sf.browserVersion, '17.5');
  assert.equal(sf.engine, 'WebKit');
  assert.equal(sf.engineVersion, '605.1.15');
  assert.equal(sf.deviceType, 'Desktop');
  assert.equal(sf.summary, 'Safari 17 on macOS 10.15.7 — Desktop');
  assert.ok(sf.reductionNotes.some((n) => n.field === 'macOS version'));
});

test('iPhone, iPad and CriOS use WebKit and the right device type', () => {
  const ip = parseUserAgentDetail(IPHONE);
  assert.equal(ip.browser, 'Safari');
  assert.equal(ip.browserVersion, '17.5');
  assert.equal(ip.engine, 'WebKit');
  assert.equal(ip.os, 'iOS');
  assert.equal(ip.osVersion, '17.5');
  assert.equal(ip.deviceType, 'Mobile');
  assert.equal(ip.deviceVendor, 'Apple');
  assert.equal(ip.deviceModel, 'iPhone');
  assert.equal(ip.summary, 'Safari 17 on iOS 17.5 — Mobile');
  assert.ok(ip.notes.some((n) => /WebKit/.test(n)));

  const pad = parseUserAgentDetail(IPAD);
  assert.equal(pad.os, 'iPadOS');
  assert.equal(pad.osVersion, '16.0');
  assert.equal(pad.deviceType, 'Tablet');
  assert.equal(pad.deviceModel, 'iPad');
  assert.equal(pad.summary, 'Safari 16 on iPadOS 16.0 — Tablet');

  const crios = parseUserAgentDetail(CHROME_IOS);
  assert.equal(crios.browser, 'Chrome');
  assert.equal(crios.browserVersion, '126.0.6478.54');
  assert.equal(crios.engine, 'WebKit');
  assert.equal(crios.os, 'iOS');
  assert.equal(crios.deviceType, 'Mobile');
  assert.ok(crios.notes.some((n) => /every browser uses WebKit/.test(n)));
});

test('Android: model and vendor, Samsung Internet, reduced "Android 10; K"', () => {
  const px = parseUserAgentDetail(ANDROID_PIXEL);
  assert.equal(px.browser, 'Chrome');
  assert.equal(px.os, 'Android');
  assert.equal(px.osVersion, '14');
  assert.equal(px.deviceType, 'Mobile');
  assert.equal(px.deviceVendor, 'Google');
  assert.equal(px.deviceModel, 'Pixel 8');
  assert.equal(px.summary, 'Chrome 126 on Android 14 — Mobile');
  assert.ok(px.reductionNotes.some((n) => n.field === 'Browser version'));

  const ss = parseUserAgentDetail(ANDROID_SAMSUNG);
  assert.equal(ss.browser, 'Samsung Internet');
  assert.equal(ss.browserVersion, '25.0');
  assert.equal(ss.engine, 'Blink');
  assert.equal(ss.deviceVendor, 'Samsung');
  assert.equal(ss.deviceModel, 'SM-S918B');

  const red = parseUserAgentDetail(ANDROID_REDUCED);
  assert.equal(red.deviceModel, 'K');
  assert.ok(red.reductionNotes.some((n) => n.field === 'Device model' && /Android 10; K/.test(n.text)));
});

test('bots and HTTP libraries: search, AI, headless, curl, generic, and no false positives', () => {
  const g = parseUserAgentDetail(GOOGLEBOT);
  assert.equal(g.isBot, true);
  assert.equal(g.botName, 'Googlebot');
  assert.equal(g.botCategory, 'Search crawler');
  assert.equal(g.deviceType, 'Bot');
  assert.equal(g.browser, 'Googlebot');
  assert.equal(g.summary, 'Googlebot · Search crawler — Bot');
  assert.ok(g.notes.some((n) => /verify search crawlers by IP/.test(n)));

  const gp = parseUserAgentDetail(GPTBOT);
  assert.equal(gp.isBot, true);
  assert.equal(gp.botName, 'GPTBot');
  assert.equal(gp.botCategory, 'AI crawler');
  assert.equal(gp.summary, 'GPTBot · AI crawler — Bot');
  assert.ok(gp.tokens.some((t) => t.kind === 'bot' && /GPTBot/.test(t.text)));

  const cl = parseUserAgentDetail(CLAUDEBOT);
  assert.equal(cl.botName, 'ClaudeBot');
  assert.equal(cl.botCategory, 'AI crawler');

  const hl = parseUserAgentDetail(HEADLESS);
  assert.equal(hl.isBot, true);
  assert.equal(hl.isHeadless, true);
  assert.equal(hl.botName, 'HeadlessChrome');
  assert.equal(hl.botCategory, 'Headless browser');
  assert.equal(hl.browser, 'Chrome');
  assert.equal(hl.deviceType, 'Bot');
  assert.ok(hl.notes.some((n) => /automated browser/.test(n)));

  const curl = parseUserAgentDetail('curl/8.4.0');
  assert.equal(curl.isBot, true);
  assert.equal(curl.botName, 'curl');
  assert.equal(curl.botCategory, 'HTTP library');
  assert.equal(curl.browser, 'curl');
  assert.equal(curl.browserVersion, '8.4.0');
  assert.equal(curl.summary, 'curl · HTTP library — Bot');

  const py = parseUserAgentDetail('python-requests/2.31.0');
  assert.equal(py.botName, 'python-requests');
  assert.equal(py.botCategory, 'HTTP library');

  const custom = detectBot('SomeCustomBot/1.0 (+http://example.com)');
  assert.equal(custom.isBot, true);
  assert.equal(custom.botName, 'SomeCustomBot');
  assert.equal(custom.botCategory, 'Generic bot');

  // A phone brand that ends in BOT must not be flagged.
  const cubot = parseUserAgentDetail('Mozilla/5.0 (Linux; Android 12; CUBOT_X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36');
  assert.equal(cubot.isBot, false);
  assert.equal(cubot.deviceModel, 'CUBOT_X30');
  assert.equal(cubot.deviceType, 'Mobile');
  assert.equal(detectBot('Mozilla/5.0 (compatible; MyBrowser/3.2)').isBot, false);
});

test('other browsers, legacy IE and unknown input', () => {
  const opera = parseUserAgentDetail('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36 OPR/111.0.0.0');
  assert.equal(opera.browser, 'Opera');
  assert.equal(opera.browserVersion, '111.0.0.0');
  assert.equal(opera.engine, 'Blink');
  const vivaldi = parseUserAgentDetail('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36 Vivaldi/6.7');
  assert.equal(vivaldi.browser, 'Vivaldi');
  const ie = parseUserAgentDetail('Mozilla/5.0 (Windows NT 6.1; Trident/7.0; rv:11.0) like Gecko');
  assert.equal(ie.browser, 'Internet Explorer');
  assert.equal(ie.browserVersion, '11');
  assert.equal(ie.engine, 'Trident');
  assert.equal(ie.os, 'Windows');
  assert.equal(ie.osVersion, '7');

  const empty = parseUserAgentDetail('');
  assert.equal(empty.browser, 'Unknown');
  assert.equal(empty.summary, 'Unknown User-Agent');
  assert.deepEqual(empty.tokens, []);
  assert.equal(empty.isBot, false);

  const junk = parseUserAgentDetail('hello world');
  assert.equal(junk.isBot, false);
  assert.equal(junk.deviceType, 'Unknown');
});

test('extractUserAgent accepts bare strings, header lines, header blocks and JSON', () => {
  assert.equal(extractUserAgent(CHROME_MAC), CHROME_MAC);
  assert.equal(extractUserAgent(`User-Agent: ${CHROME_MAC}`), CHROME_MAC);
  assert.equal(extractUserAgent(`Host: example.com\nuser-agent:   ${IPHONE}\nAccept: */*`), IPHONE);
  assert.equal(extractUserAgent(`"User-Agent": "${GOOGLEBOT}"`), GOOGLEBOT);
  assert.equal(extractUserAgent(''), '');
  // A pasted header block is unwrapped before parsing.
  const d = parseUserAgentDetail(`GET / HTTP/1.1\nHost: example.com\nUser-Agent: ${SAFARI_MAC}\nAccept: text/html`);
  assert.equal(d.browser, 'Safari');
  assert.equal(d.ua, SAFARI_MAC);
});

test('tokenizer labels tokens and mobile token', () => {
  const tokens = tokenizeUserAgent(IPHONE);
  const kinds = tokens.map((t) => `${t.kind}:${t.text}`);
  assert.ok(kinds.includes('prefix:Mozilla/5.0'));
  assert.ok(kinds.includes('engine:AppleWebKit/605.1.15'));
  assert.ok(kinds.includes('browser:Version/17.5'));
  assert.ok(tokens.some((t) => t.text === 'Mobile/15E148' && t.kind === 'platform'));
  assert.ok(tokens.some((t) => t.text === 'Safari/604.1' && t.kind === 'compat'));
  assert.deepEqual(tokenizeUserAgent(''), []);
  assert.ok(uaTokenLegend().length >= 6);
});

test('batch parsing, summary, CSV / TSV / JSON exports', () => {
  const text = [
    CHROME_MAC,
    '',
    `User-Agent: ${IPHONE}`,
    GOOGLEBOT,
    ANDROID_PIXEL,
    '   ',
  ].join('\n');
  const rows = parseUserAgentLines(text);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows.map((r) => r.line), [1, 3, 4, 5]);
  assert.equal(rows[1].ua, IPHONE);
  assert.equal(rows[1].detail.browser, 'Safari');

  const s = summarizeBatch(rows);
  assert.equal(s.total, 4);
  assert.equal(s.bots, 1);
  assert.equal(s.desktop, 1);
  assert.equal(s.mobile, 2);
  assert.equal(s.tablet, 0);
  assert.equal(s.browsers[0].name, 'Chrome');
  assert.equal(s.browsers[0].count, 2);
  // All four OSes appear once here, so they are ordered alphabetically after the count tie.
  assert.equal(s.oses.length, 4);
  assert.equal(s.oses.find((o) => o.name === 'macOS')?.count, 1);

  const csv = uaToCsv(rows);
  const csvLines = csv.trim().split('\r\n');
  assert.equal(csvLines[0], UA_EXPORT_COLUMNS.join(','));
  assert.equal(csvLines.length, 5);
  assert.ok(csvLines[1].includes('Chrome,126.0.0.0,Blink,macOS,10.15.7,Desktop,Apple,Mac,Intel,No,,'));
  assert.ok(csv.endsWith('\r\n'));

  const tsv = uaToTsv(rows);
  const tsvLines = tsv.trim().split('\n');
  assert.equal(tsvLines[0], UA_EXPORT_COLUMNS.join('\t'));
  assert.equal(tsvLines.length, 5);
  assert.equal(tsvLines[3].split('\t')[0], '4');

  const json = JSON.parse(uaToJson(rows));
  assert.equal(json.length, 4);
  assert.equal(json[0].browser, 'Chrome');
  assert.equal(json[0].deviceModel, 'Mac');
  assert.equal(json[2].isBot, true);
  assert.equal(json[2].botCategory, 'Search crawler');

  // CSV quoting keeps commas inside the UA column intact.
  const quoted = parseUserAgentLines('Mozilla/5.0 (compatible; WeirdBot/1.0; +http://example.com/a,b)');
  const qcsv = uaToCsv(quoted);
  assert.ok(qcsv.includes('"Mozilla/5.0 (compatible; WeirdBot/1.0; +http://example.com/a,b)"'));
  assert.equal(qcsv.trim().split('\r\n').length, 2);

  assert.equal(uaDownloadName('json', false), 'user-agent-parsed.json');
  assert.equal(uaDownloadName('csv', true), 'user-agent-batch.csv');
  assert.equal(parseUserAgentLines('').length, 0);

  // A full HTTP header block is one UA, not a batch of header lines.
  const block = [
    'GET / HTTP/1.1',
    'Host: example.com',
    `User-Agent: ${SAFARI_MAC}`,
    'Accept: text/html',
  ].join('\n');
  const blockRows = parseUserAgentLines(block);
  assert.equal(blockRows.length, 1);
  assert.equal(blockRows[0].ua, SAFARI_MAC);
  assert.equal(blockRows[0].detail.browser, 'Safari');
  // Two prefixed User-Agent lines are still a batch.
  const twoPrefixed = parseUserAgentLines(`User-Agent: ${CHROME_MAC}\nUser-Agent: ${IPHONE}`);
  assert.equal(twoPrefixed.length, 2);
  assert.equal(twoPrefixed[0].detail.browser, 'Chrome');
  assert.equal(twoPrefixed[1].detail.browser, 'Safari');
});

test('sample library is complete and default sample renders a real result', () => {
  assert.ok(UA_SAMPLES.length >= 10);
  assert.equal(new Set(UA_SAMPLES.map((s) => s.id)).size, UA_SAMPLES.length);
  for (const s of UA_SAMPLES) {
    const d = parseUserAgentDetail(s.ua);
    assert.notEqual(d.summary, 'Unknown User-Agent', s.id);
    assert.ok(d.summary.length > 10);
  }
  assert.equal(UA_DEFAULT_SAMPLE.id, 'chrome-mac');
  const groups = sampleByCategory();
  assert.ok(groups.length >= 3);
  assert.equal(groups.reduce((n, g) => n + g.items.length, 0), UA_SAMPLES.length);
});

test('tools.ts data: entry is complete and examples match the library output', () => {
  const t = tools.find((x) => x.slug === 'user-agent-parser');
  assert.ok(t);
  if (!t) return;
  assert.equal(t.name, 'User-Agent Parser & Analyzer');
  assert.ok(t.title.length >= 55 && t.title.length <= 60, `title length ${t.title.length}`);
  assert.ok(t.description.length >= 140 && t.description.length <= 160, `desc length ${t.description.length}`);
  assert.match(t.h1, /User-Agent parser/i);
  assert.equal(t.steps.length, 3);
  assert.ok(t.faq.length >= 5);
  assert.ok((t.troubleshoot?.length ?? 0) >= 3);
  assert.ok((t.examples?.length ?? 0) >= 2);
  assert.equal(t.updated, '2026-12-30');
  for (const f of t.faq) {
    assert.ok(f.q.length > 10 && f.a.length > 40, `weak FAQ: ${f.q}`);
  }
  assert.ok(t.faq.some((f) => /uploaded or stored/i.test(f.q)));
  assert.ok(t.faq.some((f) => /commercial/i.test(f.q)));
  // Every example output must be what the parser really returns for its input.
  for (const ex of t.examples ?? []) {
    const d = parseUserAgentDetail(ex.input);
    assert.equal(ex.output, uaSummaryText(d), `example mismatch: ${ex.title}`);
  }
  // Guide title generated from the tool name must stay in the audit window.
  const guideTitle = `${t.name} Guide — How It Works & FAQ`;
  assert.ok(guideTitle.length >= 45 && guideTitle.length <= 68, `guide title length ${guideTitle.length}`);
});

test('component static contract: controls, SSR prefill, pure client, English only', () => {
  const comp = fs.readFileSync(path.resolve('src/components/tools/UserAgentParserTool.astro'), 'utf8');
  for (const cls of [
    'data-uax', 'uax-in', 'uax-sample', 'uax-mine', 'uax-clear', 'uax-run',
    'uax-copy-summary', 'uax-copy-json', 'uax-dl-json', 'uax-dl-csv',
    'uax-copy-tsv', 'uax-dl-bcsv', 'uax-dl-bjson', 'uax-hints-btn',
    'uax-tokens', 'uax-toklist', 'uax-table', 'uax-tbody', 'uax-bulk-summary',
  ]) {
    assert.ok(comp.includes(cls), `component missing ${cls}`);
  }
  assert.ok(comp.includes("from '../../lib/user-agent-parser'"));
  assert.ok(!/fetch\(|XMLHttpRequest|localStorage|sessionStorage|sendBeacon/.test(comp));
  assert.ok(!/[\u4e00-\u9fff]/.test(comp), 'no Chinese characters in the component');
  // SSR first paint: textarea is prefilled and the parsed summary is server-rendered.
  assert.ok(comp.includes('>{initialUa}</textarea>'), 'textarea must be prefilled for SSR');
  assert.ok(comp.includes('{initial.summary}'), 'summary must be server-rendered');
  assert.ok(comp.includes('initialFields.map'), 'field cards must be server-rendered');
  assert.ok(comp.includes('initial.tokens.map'), 'token breakdown must be server-rendered');

  const lib = fs.readFileSync(path.resolve('src/lib/user-agent-parser.ts'), 'utf8');
  assert.ok(!/[\u4e00-\u9fff]/.test(lib), 'no Chinese characters in the lib');
  assert.ok(!/\bdocument\.(querySelector|getElement|create|body)|window\.(addEventListener|setInterval|location)/.test(lib), 'lib must stay DOM-free');

  const page = fs.readFileSync(path.resolve('src/components/ToolPage.astro'), 'utf8');
  assert.ok(page.includes("import UserAgentParserTool from './tools/UserAgentParserTool.astro'"));
  assert.ok(page.includes("'user-agent-parser': UserAgentParserTool"));
});

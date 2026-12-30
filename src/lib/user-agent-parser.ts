/* User-Agent parser & analyzer — pure functions, no DOM, no network.
 * Used by UserAgentParserTool.astro and covered by test/user-agent-parser.test.ts.
 */

export type UaDeviceType = 'Desktop' | 'Mobile' | 'Tablet' | 'Bot' | 'Console' | 'Smart TV' | 'Wearable' | 'Unknown';

export type UaBotCategory =
  | 'Search crawler'
  | 'AI crawler'
  | 'SEO tool'
  | 'Social preview'
  | 'HTTP library'
  | 'Headless browser'
  | 'Uptime monitor'
  | 'Generic bot'
  | '';

export type UaTokenKind = 'prefix' | 'platform' | 'engine' | 'browser' | 'compat' | 'bot' | 'other';

export type UaToken = { text: string; kind: UaTokenKind; note: string };

export type UaReductionNote = { field: string; text: string };

export type UaDetail = {
  raw: string;
  ua: string;
  browser: string;
  browserVersion: string;
  browserMajor: string;
  engine: string;
  engineVersion: string;
  os: string;
  osVersion: string;
  deviceType: UaDeviceType;
  deviceVendor: string;
  deviceModel: string;
  cpu: string;
  isBot: boolean;
  botName: string;
  botCategory: UaBotCategory;
  isHeadless: boolean;
  summary: string;
  tokens: UaToken[];
  reductionNotes: UaReductionNote[];
  notes: string[];
};

export type UaBatchRow = {
  line: number;
  raw: string;
  ua: string;
  detail: UaDetail;
};

export type UaBatchSummary = {
  total: number;
  bots: number;
  desktop: number;
  mobile: number;
  tablet: number;
  other: number;
  browsers: Array<{ name: string; count: number }>;
  oses: Array<{ name: string; count: number }>;
};

export type UaSample = { id: string; label: string; category: string; note: string; ua: string };

/* ------------------------------------------------------------------ */
/* Sample library                                                      */
/* ------------------------------------------------------------------ */

export const UA_SAMPLES: UaSample[] = [
  {
    id: 'chrome-mac',
    label: 'Chrome / macOS',
    category: 'Desktop',
    note: 'Current Chrome on a Mac; the OS token is frozen at 10.15.7 by User-Agent reduction.',
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  },
  {
    id: 'edge-win',
    label: 'Edge / Windows',
    category: 'Desktop',
    note: 'Edge sends both Chrome and Edg tokens; the Edg token wins.',
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0',
  },
  {
    id: 'firefox-win',
    label: 'Firefox / Windows',
    category: 'Desktop',
    note: 'Firefox keeps a real Gecko build date and does not send Chrome or Safari tokens.',
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0',
  },
  {
    id: 'safari-mac',
    label: 'Safari / macOS',
    category: 'Desktop',
    note: 'Safari reports its version in the Version/ token, not in Safari/.',
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  },
  {
    id: 'iphone',
    label: 'Safari / iPhone',
    category: 'Mobile & tablet',
    note: 'iOS browser; every iOS browser runs on WebKit.',
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  },
  {
    id: 'android-chrome',
    label: 'Chrome / Android',
    category: 'Mobile & tablet',
    note: 'Android Chrome with a real device model.',
    ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  },
  {
    id: 'ipad',
    label: 'Safari / iPad',
    category: 'Mobile & tablet',
    note: 'iPad sends a tablet identifier with the Mobile token removed.',
    ua: 'Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
  },
  {
    id: 'googlebot',
    label: 'Googlebot',
    category: 'Bots & crawlers',
    note: 'Google search crawler.',
    ua: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  },
  {
    id: 'gptbot',
    label: 'GPTBot',
    category: 'Bots & crawlers',
    note: 'OpenAI training crawler.',
    ua: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.1; +https://openai.com/gptbot)',
  },
  {
    id: 'claudebot',
    label: 'ClaudeBot',
    category: 'Bots & crawlers',
    note: 'Anthropic crawler.',
    ua: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
  },
  {
    id: 'curl',
    label: 'curl',
    category: 'Developers',
    note: 'Command-line HTTP client.',
    ua: 'curl/8.4.0',
  },
  {
    id: 'python',
    label: 'python-requests',
    category: 'Developers',
    note: 'Python requests library default UA.',
    ua: 'python-requests/2.31.0',
  },
];

export const UA_DEFAULT_SAMPLE = UA_SAMPLES[0];

export function sampleByCategory(): Array<{ category: string; items: UaSample[] }> {
  const order: string[] = [];
  const map = new Map<string, UaSample[]>();
  for (const s of UA_SAMPLES) {
    if (!map.has(s.category)) {
      map.set(s.category, []);
      order.push(s.category);
    }
    map.get(s.category)!.push(s);
  }
  return order.map((category) => ({ category, items: map.get(category)! }));
}

/* ------------------------------------------------------------------ */
/* Input cleanup: accept a bare UA, a header line, or a header block   */
/* ------------------------------------------------------------------ */

export function extractUserAgent(input: string): string {
  const raw = (input || '').replace(/\r/g, '\n').trim();
  if (!raw) return '';
  // A "User-Agent: ..." header line inside a pasted header block.
  const headerLine = /^[ \t]*user-agent[ \t]*:[ \t]*(.+)$/im.exec(raw);
  if (headerLine) {
    let v = headerLine[1].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1).trim();
    return v;
  }
  // JSON-ish {"user-agent": "..."} or {"User-Agent":"..."}
  const jsonVal = /"user-agent"\s*:\s*"((?:[^"\\]|\\.)+)"/i.exec(raw);
  if (jsonVal) {
    try {
      return JSON.parse(`"${jsonVal[1]}"`).trim();
    } catch {
      return jsonVal[1].trim();
    }
  }
  return raw.split('\n')[0].trim();
}

/* ------------------------------------------------------------------ */
/* Bot / crawler detection                                             */
/* ------------------------------------------------------------------ */

type BotRule = { re: RegExp; name: string; category: UaBotCategory };

const BOT_RULES: BotRule[] = [
  // Search crawlers
  { re: /Googlebot(?:-Mobile|-Image|-Video|-News)?\/([\d.]+)?/i, name: 'Googlebot', category: 'Search crawler' },
  { re: /bingbot\/([\d.]+)/i, name: 'Bingbot', category: 'Search crawler' },
  { re: /YandexBot\/([\d.]+)/i, name: 'YandexBot', category: 'Search crawler' },
  { re: /DuckDuckBot\/([\d.]+)/i, name: 'DuckDuckBot', category: 'Search crawler' },
  { re: /Baiduspider\/([\d.]+)?/i, name: 'Baiduspider', category: 'Search crawler' },
  { re: /Applebot\/([\d.]+)/i, name: 'Applebot', category: 'Search crawler' },
  { re: /Sogou web spider\/([\d.]+)/i, name: 'Sogou spider', category: 'Search crawler' },
  { re: /Yahoo! Slurp/i, name: 'Yahoo! Slurp', category: 'Search crawler' },
  // AI crawlers
  { re: /GPTBot\/([\d.]+)/i, name: 'GPTBot', category: 'AI crawler' },
  { re: /ChatGPT-User\/([\d.]+)/i, name: 'ChatGPT-User', category: 'AI crawler' },
  { re: /OAI-SearchBot\/([\d.]+)/i, name: 'OAI-SearchBot', category: 'AI crawler' },
  { re: /ClaudeBot\/([\d.]+)/i, name: 'ClaudeBot', category: 'AI crawler' },
  { re: /Claude-User\/([\d.]+)/i, name: 'Claude-User', category: 'AI crawler' },
  { re: /anthropic-ai\/([\d.]+)?/i, name: 'anthropic-ai', category: 'AI crawler' },
  { re: /PerplexityBot\/([\d.]+)?/i, name: 'PerplexityBot', category: 'AI crawler' },
  { re: /CCBot\/([\d.]+)/i, name: 'CCBot', category: 'AI crawler' },
  { re: /Amazonbot\/([\d.]+)/i, name: 'Amazonbot', category: 'AI crawler' },
  { re: /Bytespider\/([\d.]+)?/i, name: 'Bytespider', category: 'AI crawler' },
  { re: /cohere-ai/i, name: 'cohere-ai', category: 'AI crawler' },
  // SEO tools
  { re: /AhrefsBot\/([\d.]+)/i, name: 'AhrefsBot', category: 'SEO tool' },
  { re: /SemrushBot\/([\d.]+)?/i, name: 'SemrushBot', category: 'SEO tool' },
  { re: /MJ12bot\/([\d.]+)/i, name: 'MJ12bot', category: 'SEO tool' },
  { re: /DotBot\/([\d.]+)/i, name: 'DotBot', category: 'SEO tool' },
  { re: /Screaming Frog SEO Spider\/([\d.]+)/i, name: 'Screaming Frog SEO Spider', category: 'SEO tool' },
  { re: /BLEXBot\/([\d.]+)/i, name: 'BLEXBot', category: 'SEO tool' },
  // Social preview fetchers
  { re: /facebookexternalhit\/([\d.]+)/i, name: 'Facebook External Hit', category: 'Social preview' },
  { re: /Twitterbot\/([\d.]+)/i, name: 'Twitterbot', category: 'Social preview' },
  { re: /LinkedInBot\/([\d.]+)/i, name: 'LinkedInBot', category: 'Social preview' },
  { re: /Slackbot(?:-LinkExpanding)?[ /]([\d.]+)?/i, name: 'Slackbot', category: 'Social preview' },
  { re: /Discordbot\/([\d.]+)/i, name: 'Discordbot', category: 'Social preview' },
  { re: /TelegramBot \(like TwitterBot\)/i, name: 'TelegramBot', category: 'Social preview' },
  { re: /WhatsApp\/([\d.]+)/i, name: 'WhatsApp', category: 'Social preview' },
  { re: /Pinterestbot\/([\d.]+)/i, name: 'Pinterestbot', category: 'Social preview' },
  { re: /redditbot\/([\d.]+)/i, name: 'redditbot', category: 'Social preview' },
  // Headless browsers
  { re: /HeadlessChrome\/([\d.]+)/i, name: 'HeadlessChrome', category: 'Headless browser' },
  { re: /PhantomJS\/([\d.]+)/i, name: 'PhantomJS', category: 'Headless browser' },
  { re: /SlimerJS\/([\d.]+)/i, name: 'SlimerJS', category: 'Headless browser' },
  // Uptime monitors
  { re: /Pingdom(?:\.com_bot_version_[\d.]+)?/i, name: 'Pingdom', category: 'Uptime monitor' },
  { re: /UptimeRobot\/([\d.]+)/i, name: 'UptimeRobot', category: 'Uptime monitor' },
  { re: /StatusCake/i, name: 'StatusCake', category: 'Uptime monitor' },
  { re: /DatadogSynthetics/i, name: 'Datadog Synthetics', category: 'Uptime monitor' },
  // HTTP libraries & scripting clients
  { re: /^curl\/([\d.]+)/i, name: 'curl', category: 'HTTP library' },
  { re: /^Wget\/([\d.]+)/i, name: 'Wget', category: 'HTTP library' },
  { re: /^PostmanRuntime\/([\d.]+)/i, name: 'Postman', category: 'HTTP library' },
  { re: /python-requests\/([\d.]+)/i, name: 'python-requests', category: 'HTTP library' },
  { re: /python-urllib\/([\d.]+)/i, name: 'python-urllib', category: 'HTTP library' },
  { re: /aiohttp\/([\d.]+)/i, name: 'aiohttp', category: 'HTTP library' },
  { re: /^axios\/([\d.]+)/i, name: 'axios', category: 'HTTP library' },
  { re: /^okhttp\/([\d.]+)/i, name: 'okhttp', category: 'HTTP library' },
  { re: /^Go-http-client\/([\d.]+)/i, name: 'Go-http-client', category: 'HTTP library' },
  { re: /^node-fetch\/([\d.]+)/i, name: 'node-fetch', category: 'HTTP library' },
  { re: /^undici$/i, name: 'undici (Node.js fetch)', category: 'HTTP library' },
  { re: /^Java\/([\d.]+)/i, name: 'Java HTTP client', category: 'HTTP library' },
  { re: /^GuzzleHttp\/([\d.]+)/i, name: 'GuzzleHttp', category: 'HTTP library' },
  { re: /^libwww-perl\/([\d.]+)/i, name: 'libwww-perl', category: 'HTTP library' },
  { re: /Scrapy\/([\d.]+)/i, name: 'Scrapy', category: 'HTTP library' },
];

// A product token that ends in bot / crawler / spider / slurp, e.g. "MyCrawler/1.0".
// The lookbehind guard keeps device names such as CUBOT_X30 from matching.
const GENERIC_BOT_RE = /(?:^|[^a-z0-9])([a-z0-9][a-z0-9_-]*(?:bot|crawler|spider|slurp))(?:\/(\d[\d.]*))?(?=[\s;)(]|$)/i;

export function detectBot(ua: string): { isBot: boolean; botName: string; botCategory: UaBotCategory } {
  for (const rule of BOT_RULES) {
    const m = rule.re.exec(ua);
    if (m) return { isBot: true, botName: rule.name, botCategory: rule.category };
  }
  const g = GENERIC_BOT_RE.exec(ua);
  if (g && !/^cubot/i.test(g[1])) {
    return { isBot: true, botName: g[1], botCategory: 'Generic bot' };
  }
  return { isBot: false, botName: '', botCategory: '' };
}

/* ------------------------------------------------------------------ */
/* Browser / engine / OS / device                                      */
/* ------------------------------------------------------------------ */

type BrowserHit = { browser: string; version: string };

function detectBrowser(ua: string): BrowserHit {
  const grab = (re: RegExp): string => {
    const m = re.exec(ua);
    return m ? m[1] || '' : '';
  };
  if (/MicroMessenger\/([\d.]+)/i.test(ua)) return { browser: 'WeChat', version: grab(/MicroMessenger\/([\d.]+)/i) };
  if (/Edg(?:e|A|iOS)?\/([\d.]+)/.test(ua)) return { browser: 'Microsoft Edge', version: grab(/Edg(?:e|A|iOS)?\/([\d.]+)/) };
  if (/OPR\/([\d.]+)/.test(ua)) return { browser: 'Opera', version: grab(/OPR\/([\d.]+)/) };
  if (/Opera[ /]([\d.]+)/.test(ua)) return { browser: 'Opera', version: grab(/Opera[ /]([\d.]+)/) };
  if (/SamsungBrowser\/([\d.]+)/.test(ua)) return { browser: 'Samsung Internet', version: grab(/SamsungBrowser\/([\d.]+)/) };
  if (/Vivaldi\/([\d.]+)/.test(ua)) return { browser: 'Vivaldi', version: grab(/Vivaldi\/([\d.]+)/) };
  if (/YaBrowser\/([\d.]+)/.test(ua)) return { browser: 'Yandex Browser', version: grab(/YaBrowser\/([\d.]+)/) };
  if (/UCBrowser\/([\d.]+)/.test(ua)) return { browser: 'UC Browser', version: grab(/UCBrowser\/([\d.]+)/) };
  if (/Firefox\/([\d.]+)/.test(ua)) return { browser: 'Firefox', version: grab(/Firefox\/([\d.]+)/) };
  if (/FxiOS\/([\d.]+)/.test(ua)) return { browser: 'Firefox', version: grab(/FxiOS\/([\d.]+)/) };
  if (/CriOS\/([\d.]+)/.test(ua)) return { browser: 'Chrome', version: grab(/CriOS\/([\d.]+)/) };
  if (/Chrome\/([\d.]+)/.test(ua)) return { browser: 'Chrome', version: grab(/Chrome\/([\d.]+)/) };
  if (/Chromium\/([\d.]+)/.test(ua)) return { browser: 'Chromium', version: grab(/Chromium\/([\d.]+)/) };
  if (/Version\/([\d.]+).*Safari\//.test(ua)) return { browser: 'Safari', version: grab(/Version\/([\d.]+)/) };
  if (/Safari\/([\d.]+)/.test(ua) && /AppleWebKit\//.test(ua)) return { browser: 'Safari', version: '' };
  if (/MSIE ([\d.]+)/.test(ua)) return { browser: 'Internet Explorer', version: grab(/MSIE ([\d.]+)/) };
  if (/Trident\//.test(ua)) return { browser: 'Internet Explorer', version: '11' };
  if (/^curl\/([\d.]+)/i.test(ua)) return { browser: 'curl', version: grab(/^curl\/([\d.]+)/i) };
  if (/^Wget\/([\d.]+)/i.test(ua)) return { browser: 'Wget', version: grab(/^Wget\/([\d.]+)/i) };
  if (/^PostmanRuntime\/([\d.]+)/i.test(ua)) return { browser: 'Postman', version: grab(/^PostmanRuntime\/([\d.]+)/i) };
  if (/python-requests\/([\d.]+)/i.test(ua)) return { browser: 'python-requests', version: grab(/python-requests\/([\d.]+)/i) };
  if (/^Go-http-client\/([\d.]+)/i.test(ua)) return { browser: 'Go HTTP client', version: grab(/^Go-http-client\/([\d.]+)/i) };
  if (/^okhttp\/([\d.]+)/i.test(ua)) return { browser: 'okhttp', version: grab(/^okhttp\/([\d.]+)/i) };
  if (/^Java\/([\d.]+)/i.test(ua)) return { browser: 'Java HTTP client', version: grab(/^Java\/([\d.]+)/i) };
  if (/undici/i.test(ua)) return { browser: 'Node.js fetch', version: '' };
  return { browser: 'Unknown', version: '' };
}

function detectEngine(ua: string): { engine: string; version: string } {
  const ver = (re: RegExp): string => {
    const m = re.exec(ua);
    return m ? m[1] || '' : '';
  };
  if (/Trident\/([\d.]+)/.test(ua)) return { engine: 'Trident', version: ver(/Trident\/([\d.]+)/) };
  if (/Edge\/([\d.]+)/.test(ua)) return { engine: 'EdgeHTML', version: ver(/Edge\/([\d.]+)/) };
  if (/\bGecko\/\d/.test(ua) && !/AppleWebKit\//.test(ua)) return { engine: 'Gecko', version: ver(/Gecko\/(\d+)/) };
  if (/AppleWebKit\//.test(ua) && /(?:Chrome|Chromium|HeadlessChrome|Edg|EdgA|OPR|SamsungBrowser|Vivaldi|YaBrowser|UCBrowser)\//i.test(ua)) {
    const m = /(?:Chrome|Chromium|HeadlessChrome)\/([\d.]+)/i.exec(ua);
    return { engine: 'Blink', version: m ? m[1] : ver(/AppleWebKit\/([\d.]+)/) };
  }
  if (/AppleWebKit\/([\d.]+)/.test(ua)) return { engine: 'WebKit', version: ver(/AppleWebKit\/([\d.]+)/) };
  if (/Presto\/([\d.]+)/.test(ua)) return { engine: 'Presto', version: ver(/Presto\/([\d.]+)/) };
  return { engine: '', version: '' };
}

type OsHit = { os: string; version: string; model: string; note: string };

function detectOs(ua: string): OsHit {
  if (/Windows Phone/.test(ua)) return { os: 'Windows Phone', version: '', model: '', note: '' };
  const win = /Windows NT ([\d.]+)/.exec(ua);
  if (win) {
    const map: Record<string, string> = { '10.0': '10/11', '6.3': '8.1', '6.2': '8', '6.1': '7', '6.0': 'Vista', '5.2': 'XP x64', '5.1': 'XP' };
    return { os: 'Windows', version: map[win[1]] || win[1], model: '', note: '' };
  }
  if (/\b(iPhone|iPad|iPod)\b/.test(ua)) {
    const m = /(?:iPhone|iPad|iPod).*?OS ([\d_]+)/.exec(ua);
    const os = /\biPad\b/.test(ua) && !/\biPhone\b/.test(ua) ? 'iPadOS' : 'iOS';
    return { os, version: m ? m[1].replace(/_/g, '.') : '', model: '', note: '' };
  }
  const android = /Android ([\d.]+)/.exec(ua);
  if (android) {
    const modelMatch = /Android [\d.]+;\s*([^;)]+?)(?:\s+Build\/[^;)]*)?[;)]/.exec(ua);
    let model = modelMatch ? modelMatch[1].trim() : '';
    if (/^[a-z]{1,2}$/i.test(model) && model.length <= 2) model = model; // "K" from the reduced Android UA
    return { os: 'Android', version: android[1], model, note: '' };
  }
  const mac = /Mac OS X ([\d_.]+)/.exec(ua);
  if (mac) return { os: 'macOS', version: mac[1].replace(/_/g, '.'), model: '', note: '' };
  if (/CrOS/.test(ua)) return { os: 'ChromeOS', version: '', model: '', note: '' };
  if (/Ubuntu/.test(ua)) return { os: 'Ubuntu', version: '', model: '', note: '' };
  if (/Fedora/.test(ua)) return { os: 'Fedora', version: '', model: '', note: '' };
  if (/Debian/.test(ua)) return { os: 'Debian', version: '', model: '', note: '' };
  if (/Linux/.test(ua)) return { os: 'Linux', version: '', model: '', note: '' };
  return { os: 'Unknown', version: '', model: '', note: '' };
}

function detectCpu(ua: string): string {
  if (/Win64|x86_64|x64|amd64/i.test(ua)) return 'x86-64';
  if (/WOW64/i.test(ua)) return 'x86';
  if (/arm64|aarch64/i.test(ua)) return 'ARM64';
  if (/\barm(v\d+)?\b/i.test(ua)) return 'ARM';
  if (/i[3-6]86/i.test(ua)) return 'x86';
  if (/PPC|PowerPC/i.test(ua)) return 'PowerPC';
  if (/Intel/.test(ua)) return 'Intel';
  return '';
}

function vendorFromModel(model: string, os: string, ua: string): { vendor: string; model: string } {
  if (/\biPhone\b/.test(ua)) return { vendor: 'Apple', model: 'iPhone' };
  if (/\biPad\b/.test(ua)) return { vendor: 'Apple', model: 'iPad' };
  if (/\biPod\b/.test(ua)) return { vendor: 'Apple', model: 'iPod touch' };
  if (!model) return { vendor: '', model: '' };
  const m = model.trim();
  const rules: Array<[RegExp, string]> = [
    [/^SM-|^SAMSUNG/i, 'Samsung'],
    [/^Pixel/i, 'Google'],
    [/^OnePlus/i, 'OnePlus'],
    [/^(Redmi|POCO|Mi\b|MIX|Xiaomi)/i, 'Xiaomi'],
    [/^CPH|^OPPO|^Find/i, 'OPPO'],
    [/^vivo|^V\d{4}/i, 'vivo'],
    [/^moto|^XT\d/i, 'Motorola'],
    [/^LG-|^LM-/i, 'LG'],
    [/^Sony|^XQ-/i, 'Sony'],
    [/^ASUS|^ZS\d/i, 'ASUS'],
    [/^Nokia/i, 'Nokia'],
    [/^HTC/i, 'HTC'],
    [/^ZTE/i, 'ZTE'],
    [/^Infinix/i, 'Infinix'],
    [/^TECNO/i, 'TECNO'],
  ];
  for (const [re, vendor] of rules) {
    if (re.test(m)) return { vendor, model: m };
  }
  return { vendor: '', model: m };
}

function detectDeviceType(ua: string, os: string, isBot: boolean, isHeadless: boolean, browser: string, engine: string): UaDeviceType {
  if (isBot || isHeadless) return 'Bot';
  if (/PlayStation|Xbox|Nintendo Switch/i.test(ua)) return 'Console';
  if (/Smart-?TV|SMART-TV|Android TV|AppleTV|GoogleTV|HbbTV|NetCast|Tizen/i.test(ua)) return 'Smart TV';
  if (/Watch|Wearable/i.test(ua)) return 'Wearable';
  if (/\biPad\b/.test(ua) || (os === 'Android' && !/Mobile/.test(ua))) return 'Tablet';
  if (/Tablet/i.test(ua) && !/Mobile/i.test(ua)) return 'Tablet';
  if (/Mobi|iPhone|iPod|Windows Phone/.test(ua)) return 'Mobile';
  if (os !== 'Unknown' || browser !== 'Unknown' || engine) return 'Desktop';
  return 'Unknown';
}

/* ------------------------------------------------------------------ */
/* Token breakdown ("show work")                                       */
/* ------------------------------------------------------------------ */

const KIND_NOTES: Record<UaTokenKind, string> = {
  prefix: 'Legacy prefix kept for compatibility — nearly every browser starts with it.',
  platform: 'Platform comment — operating system, device and CPU hints live here.',
  engine: 'Rendering engine token.',
  browser: 'Browser product token.',
  compat: 'Compatibility token — kept so old scripts do not break, not the real browser.',
  bot: 'Identifies a crawler or HTTP client.',
  other: 'Other product token.',
};

export function tokenizeUserAgent(ua: string): UaToken[] {
  const tokens: UaToken[] = [];
  const s = (ua || '').trim();
  if (!s) return tokens;
  let i = 0;
  const push = (text: string, kind: UaTokenKind, note?: string) => {
    const t = text.trim();
    if (!t) return;
    tokens.push({ text: t, kind, note: note || KIND_NOTES[kind] });
  };

  while (i < s.length) {
    while (i < s.length && /\s/.test(s[i])) i++;
    if (i >= s.length) break;
    if (s[i] === '(') {
      let depth = 0;
      let j = i;
      for (; j < s.length; j++) {
        if (s[j] === '(') depth++;
        else if (s[j] === ')') {
          depth--;
          if (depth === 0) {
            j++;
            break;
          }
        }
      }
      const text = s.slice(i, j);
      const inner = text.slice(1, -1).trim();
      let kind: UaTokenKind = 'platform';
      let note = KIND_NOTES.platform;
      const botInComment = BOT_RULES.find((r) => r.re.test(text));
      if (botInComment) {
        kind = 'bot';
        note = `Comment that identifies a crawler or HTTP client: ${botInComment.name}.`;
      } else if (/^compatible\b/i.test(inner) && /(bot|crawler|spider|slurp)/i.test(inner)) {
        kind = 'bot';
        note = 'Compatibility comment that carries the crawler name.';
      } else if (/^compatible\b/i.test(inner)) {
        kind = 'other';
        note = 'Compatibility comment.';
      } else if (/KHTML,\s*like Gecko/i.test(inner)) {
        kind = 'compat';
        note = 'Legacy engine-claim comment — not a real engine.';
      } else if (/Windows|Macintosh|Linux|Android|iPhone|iPad|iPod|CrOS|X11|Ubuntu|Fedora/.test(inner)) {
        kind = 'platform';
        note = 'Platform and device comment.';
      } else {
        kind = 'other';
        note = 'Comment block.';
      }
      push(text, kind, note);
      i = j;
      continue;
    }
    let j = i;
    while (j < s.length && !/\s/.test(s[j]) && s[j] !== '(') j++;
    const text = s.slice(i, j);
    i = j;
    const product = /^([A-Za-z][A-Za-z0-9_.-]*)(?:\/([^\s;()]*))?$/.exec(text);
    if (!product) {
      push(text, 'other');
      continue;
    }
    const name = product[1];
    const version = product[2] || '';
    if (/^Mozilla$/i.test(name)) {
      push(text, 'prefix');
    } else if (/^(AppleWebKit|Gecko|Trident|Presto|KHTML)$/i.test(name)) {
      push(text, 'engine', `Rendering engine token: ${name}${version ? ' ' + version : ''}.`);
    } else if (/^(Safari)$/i.test(name)) {
      push(text, 'compat', 'WebKit compatibility token — most Chromium browsers and Android stock browsers send it too.');
    } else if (/^(Version)$/i.test(name)) {
      push(text, 'browser', 'Safari version token — Safari reports its real version here.');
    } else if (/^(KHTML|like|U|compatible)$/i.test(name)) {
      push(text, 'compat');
    } else if (BOT_RULES.some((r) => r.re.test(text))) {
      push(text, 'bot', `Identifies a crawler or HTTP client: ${name}${version ? ' ' + version : ''}.`);
    } else if (/^Mobile$/i.test(name)) {
      push(text, 'platform', 'Mobile token — tells sites to serve the phone layout.');
    } else if (/^(Chrome|Chromium|CriOS|Firefox|FxiOS|Edg|Edge|EdgA|EdgiOS|OPR|Opera|SamsungBrowser|Vivaldi|YaBrowser|UCBrowser|HeadlessChrome|Electron|MSIE|rv)$/i.test(name)) {
      push(text, 'browser', `Browser product token: ${name}${version ? ' ' + version : ''}.`);
    } else {
      push(text, 'other', `Product token: ${name}${version ? ' ' + version : ''}.`);
    }
  }
  return tokens;
}

/* ------------------------------------------------------------------ */
/* Main parse                                                          */
/* ------------------------------------------------------------------ */

export function parseUserAgentDetail(input: string): UaDetail {
  const raw = (input || '').trim();
  const ua = extractUserAgent(raw);
  const empty: UaDetail = {
    raw,
    ua,
    browser: 'Unknown',
    browserVersion: '',
    browserMajor: '',
    engine: '',
    engineVersion: '',
    os: 'Unknown',
    osVersion: '',
    deviceType: 'Unknown',
    deviceVendor: '',
    deviceModel: '',
    cpu: '',
    isBot: false,
    botName: '',
    botCategory: '',
    isHeadless: false,
    summary: 'Unknown User-Agent',
    tokens: [],
    reductionNotes: [],
    notes: [],
  };
  if (!ua) return empty;

  const bot = detectBot(ua);
  const br = detectBrowser(ua);
  const en = detectEngine(ua);
  const osHit = detectOs(ua);
  const cpu = detectCpu(ua);
  const isHeadless = bot.isBot && bot.botCategory === 'Headless browser';

  let browser = br.browser;
  let browserVersion = br.version;
  if (isHeadless && browser === 'Chrome') {
    // HeadlessChrome/126 token — keep Chrome visible, report in the bot fields.
    browserVersion = browserVersion || (/HeadlessChrome\/([\d.]+)/.exec(ua)?.[1] || '');
  }
  if (bot.isBot && browser === 'Unknown') {
    browser = bot.botName;
    browserVersion = browserVersion || '';
  }
  if (browser === 'Unknown' && !bot.isBot) {
    const generic = /^([A-Za-z][\w.-]*)\/([\d.]+)/.exec(ua);
    if (generic) {
      browser = generic[1];
      browserVersion = generic[2];
    }
  }

  const majorMatch = /^(\d+)/.exec(browserVersion);
  const browserMajor = majorMatch ? majorMatch[1] : '';

  const deviceType = detectDeviceType(ua, osHit.os, bot.isBot, isHeadless, browser, en.engine);
  const vm = vendorFromModel(osHit.model, osHit.os, ua);
  let deviceVendor = vm.vendor;
  let deviceModel = vm.model;
  if (osHit.os === 'iPadOS') deviceVendor = 'Apple';
  if (osHit.os === 'iOS') {
    deviceVendor = 'Apple';
    deviceModel = deviceModel || (/iPhone/.test(ua) ? 'iPhone' : '');
  }
  if (/Macintosh/.test(ua) && deviceType === 'Desktop') {
    deviceVendor = 'Apple';
    deviceModel = 'Mac';
  }

  // ---- reduction / caveats ----
  const reductionNotes: UaReductionNote[] = [];
  const notes: string[] = [];
  const isChromium = /Chrome|Chromium|Edg|OPR|SamsungBrowser|Vivaldi|YaBrowser|UCBrowser/i.test(ua) && !/CriOS|FxiOS/i.test(ua);

  if (browser === 'Chrome' || browser === 'Chromium' || browser === 'Microsoft Edge' || browser === 'Opera' || browser === 'Samsung Internet' || browser === 'Vivaldi' || browser === 'Yandex Browser') {
    if (/^\d+\.0\.0\.0$/.test(browserVersion) && Number(browserMajor) >= 107) {
      reductionNotes.push({ field: 'Browser version', text: `Reduced UA: ${browser} reports only its major version (${browserMajor}.0.0.0).` });
    }
  }
  if (/Mac OS X 10_15_7/.test(ua) && (isChromium || /Safari/.test(ua))) {
    reductionNotes.push({ field: 'macOS version', text: 'Frozen at 10.15.7 — recent Chrome, Edge and Safari all send this, so the real macOS release is hidden.' });
  }
  if (/Windows NT 10\.0/.test(ua)) {
    reductionNotes.push({ field: 'Windows version', text: 'Windows NT 10.0 covers both Windows 10 and Windows 11 — the UA cannot tell them apart.' });
  }
  if (osHit.os === 'Android' && /Android 10; K[;)]/.test(ua)) {
    reductionNotes.push({ field: 'Device model', text: "Reduced Android UA sends 'Android 10; K' — the real Android version and device model are hidden." });
  }
  if (/\bX11; Linux x86_64\b/.test(ua) && isChromium) {
    reductionNotes.push({ field: 'Linux platform', text: 'Chrome on Linux sends the fixed platform string X11; Linux x86_64.' });
  }
  if (osHit.os === 'iOS' || osHit.os === 'iPadOS') {
    if (browser !== 'Safari' && browser !== 'Unknown') {
      notes.push(`On iOS every browser uses WebKit, so ${browser} is ${engineOr(en.engine, 'WebKit')} under the hood.`);
    } else if (en.engine === 'WebKit') {
      notes.push('All iOS browsers are required to use WebKit.');
    }
  }
  if (isHeadless) notes.push('HeadlessChrome is an automated browser (Puppeteer, Playwright or similar) — treat it as a bot unless you expect automated tests.');
  if (bot.botCategory === 'HTTP library') notes.push('HTTP libraries identify themselves instead of pretending to be a browser. Many scripts set a custom UA.');
  if (bot.isBot && bot.botCategory === 'AI crawler') notes.push('AI crawlers collect content for model training or AI answers; block them in robots.txt if you do not want that.');
  if (bot.isBot && bot.botCategory === 'Search crawler') notes.push('A UA string only claims to be a crawler — verify search crawlers by IP or reverse DNS if it matters.');
  if (bot.isBot && bot.botCategory === 'Generic bot') notes.push('Matched by a bot/crawler token in the product name — a text match, not verification.');

  const summary = buildSummary({ browser, browserMajor, os: osHit.os, osVersion: osHit.version, deviceType, isBot: bot.isBot, botName: bot.botName, botCategory: bot.botCategory, isHeadless });

  return {
    raw,
    ua,
    browser,
    browserVersion,
    browserMajor: browserMajor || (browserVersion ? browserVersion.split('.')[0] : ''),
    engine: en.engine,
    engineVersion: en.version,
    os: osHit.os,
    osVersion: osHit.version,
    deviceType,
    deviceVendor,
    deviceModel,
    cpu,
    isBot: bot.isBot,
    botName: bot.botName,
    botCategory: bot.botCategory,
    isHeadless,
    summary,
    tokens: tokenizeUserAgent(ua),
    reductionNotes,
    notes,
  };
}

function engineOr(v: string, fallback: string): string {
  return v || fallback;
}

function buildSummary(p: {
  browser: string;
  browserMajor: string;
  os: string;
  osVersion: string;
  deviceType: UaDeviceType;
  isBot: boolean;
  botName: string;
  botCategory: UaBotCategory;
  isHeadless: boolean;
}): string {
  if (p.isBot) {
    const cat = p.botCategory ? ` · ${p.botCategory}` : '';
    return `${p.botName || 'Bot'}${cat} — Bot`;
  }
  const browserPart = p.browser === 'Unknown' ? 'Unknown browser' : `${p.browser}${p.browserMajor ? ' ' + p.browserMajor : ''}`;
  const osPart = p.os === 'Unknown' ? 'unknown OS' : `${p.os}${p.osVersion ? ' ' + p.osVersion : ''}`;
  return `${browserPart} on ${osPart} — ${p.deviceType}`;
}

/* ------------------------------------------------------------------ */
/* Batch parsing + exports                                             */
/* ------------------------------------------------------------------ */

export function parseUserAgentLines(text: string): UaBatchRow[] {
  const src = (text || '').replace(/\r/g, '\n');
  const lines = src.split('\n');
  const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);

  // A pasted HTTP header block (request line + "Name: value" lines with exactly one
  // User-Agent line) is one UA, not a batch of lines. Multiple "User-Agent:" lines
  // stay a batch so a log column can be pasted directly.
  if (nonEmpty.length > 1) {
    const uaHeaderLines = nonEmpty.filter((l) => /^user-agent\s*:/i.test(l));
    const allHeaderLike = nonEmpty.every(
      (l) => /^[A-Za-z0-9-]+:\s*\S/.test(l) || /^(GET|POST|PUT|DELETE|HEAD|OPTIONS|PATCH)\s+\S+/.test(l),
    );
    if (uaHeaderLines.length === 1 && allHeaderLike) {
      const ua = extractUserAgent(src);
      if (ua) return [{ line: 1, raw: src.trim(), ua, detail: parseUserAgentDetail(src) }];
    }
  }

  const rows: UaBatchRow[] = [];
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const ua = extractUserAgent(trimmed);
    rows.push({ line: idx + 1, raw: trimmed, ua, detail: parseUserAgentDetail(trimmed) });
  });
  return rows;
}

export function summarizeBatch(rows: UaBatchRow[]): UaBatchSummary {
  const summary: UaBatchSummary = { total: rows.length, bots: 0, desktop: 0, mobile: 0, tablet: 0, other: 0, browsers: [], oses: [] };
  const browsers = new Map<string, number>();
  const oses = new Map<string, number>();
  for (const r of rows) {
    const d = r.detail;
    if (d.isBot) summary.bots++;
    if (d.deviceType === 'Desktop') summary.desktop++;
    else if (d.deviceType === 'Mobile') summary.mobile++;
    else if (d.deviceType === 'Tablet') summary.tablet++;
    else if (d.deviceType !== 'Bot') summary.other++;
    const bname = d.browser || 'Unknown';
    browsers.set(bname, (browsers.get(bname) || 0) + 1);
    const oname = d.os || 'Unknown';
    oses.set(oname, (oses.get(oname) || 0) + 1);
  }
  summary.browsers = [...browsers.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  summary.oses = [...oses.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return summary;
}

export function uaSummaryText(d: UaDetail): string {
  const botText = d.isBot ? `Yes — ${d.botName}${d.botCategory ? ' (' + d.botCategory + ')' : ''}` : 'No';
  const device = [d.deviceVendor, d.deviceModel].filter(Boolean).join(' ');
  const lines = [
    `Summary: ${d.summary}`,
    `Browser: ${d.browser}${d.browserVersion ? ' ' + d.browserVersion : ''}`,
    `Engine: ${d.engine ? d.engine + (d.engineVersion ? ' ' + d.engineVersion : '') : '—'}`,
    `Operating system: ${d.os}${d.osVersion ? ' ' + d.osVersion : ''}`,
    `Device type: ${d.deviceType}`,
    `Device: ${device || '—'}`,
    `CPU: ${d.cpu || '—'}`,
    `Bot / crawler: ${botText}`,
    `User-Agent: ${d.ua}`,
  ];
  return lines.join('\n');
}

function csvCell(v: string | number): string {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const UA_EXPORT_COLUMNS = ['Line', 'Browser', 'Browser version', 'Engine', 'Operating system', 'OS version', 'Device type', 'Device vendor', 'Device model', 'CPU', 'Bot', 'Bot category', 'User-Agent'] as const;

export function uaToCsv(rows: UaBatchRow[]): string {
  const head = UA_EXPORT_COLUMNS.join(',');
  const body = rows.map((r) => {
    const d = r.detail;
    return [
      r.line,
      d.browser,
      d.browserVersion,
      d.engine,
      d.os,
      d.osVersion,
      d.deviceType,
      d.deviceVendor,
      d.deviceModel,
      d.cpu,
      d.isBot ? 'Yes' : 'No',
      d.botCategory,
      d.ua,
    ].map(csvCell).join(',');
  });
  return [head, ...body].join('\r\n') + '\r\n';
}

export function uaToTsv(rows: UaBatchRow[]): string {
  const clean = (v: string | number) => String(v ?? '').replace(/[\t\r\n]+/g, ' ');
  const head = UA_EXPORT_COLUMNS.join('\t');
  const body = rows.map((r) => {
    const d = r.detail;
    return [r.line, d.browser, d.browserVersion, d.engine, d.os, d.osVersion, d.deviceType, d.deviceVendor, d.deviceModel, d.cpu, d.isBot ? 'Yes' : 'No', d.botCategory, d.ua].map(clean).join('\t');
  });
  return [head, ...body].join('\n') + '\n';
}

export function uaToJson(rows: UaBatchRow[]): string {
  const arr = rows.map((r) => {
    const d = r.detail;
    return {
      line: r.line,
      userAgent: d.ua,
      browser: d.browser,
      browserVersion: d.browserVersion,
      engine: d.engine,
      os: d.os,
      osVersion: d.osVersion,
      deviceType: d.deviceType,
      deviceVendor: d.deviceVendor,
      deviceModel: d.deviceModel,
      cpu: d.cpu,
      isBot: d.isBot,
      botName: d.botName,
      botCategory: d.botCategory,
    };
  });
  return JSON.stringify(arr, null, 2) + '\n';
}

export function uaDownloadName(kind: 'json' | 'csv' | 'txt', bulk: boolean): string {
  return bulk ? `user-agent-batch.${kind}` : `user-agent-parsed.${kind}`;
}

export function uaTokenLegend(): Array<{ kind: UaTokenKind; label: string }> {
  return [
    { kind: 'platform', label: 'Platform' },
    { kind: 'engine', label: 'Engine' },
    { kind: 'browser', label: 'Browser' },
    { kind: 'compat', label: 'Compatibility' },
    { kind: 'bot', label: 'Bot / client' },
    { kind: 'prefix', label: 'Legacy prefix' },
    { kind: 'other', label: 'Other' },
  ];
}

// Extra web helpers: robots.txt builder, HTTP status reference, User-Agent parser. No DOM.

/* ======================= robots.txt ======================= */

export type RobotsOptions = {
  userAgent?: string;
  allowAll?: boolean;
  disallowAll?: boolean;
  disallow?: string[];
  allow?: string[];
  crawlDelay?: number | null;
  sitemaps?: string[];
};

function cleanPaths(lines: string[] | undefined): { ok: true; value: string[] } | { ok: false; message: string } {
  const out: string[] = [];
  for (const raw of lines ?? []) {
    const p = raw.trim();
    if (!p) continue;
    if (/[\r\n]/.test(p)) return { ok: false, message: 'Paths cannot contain line breaks.' };
    out.push(p.startsWith('/') ? p : '/' + p);
  }
  return { ok: true, value: out };
}

export function buildRobotsTxt(o: RobotsOptions): { ok: true; value: string } | { ok: false; message: string } {
  const ua = (o.userAgent ?? '*').trim() || '*';
  if (/[\r\n]/.test(ua)) return { ok: false, message: 'User-agent cannot contain line breaks.' };

  const dis = cleanPaths(o.disallow);
  if (!dis.ok) return dis;
  const alw = cleanPaths(o.allow);
  if (!alw.ok) return alw;

  const sitemaps: string[] = [];
  for (const raw of o.sitemaps ?? []) {
    const u = raw.trim();
    if (!u) continue;
    if (!/^https?:\/\/[^\s]+$/i.test(u) || /[\r\n]/.test(u)) {
      return { ok: false, message: `Sitemap must be a full URL starting with http:// or https:// — got "${u.slice(0, 40)}".` };
    }
    sitemaps.push(u);
  }

  const lines: string[] = ['User-agent: ' + ua];
  if (o.disallowAll) {
    lines.push('Disallow: /');
  } else {
    if (alw.value.length === 0 && dis.value.length === 0) {
      lines.push('Allow: /');
    } else {
      for (const p of alw.value) lines.push('Allow: ' + p);
      for (const p of dis.value) lines.push('Disallow: ' + p);
    }
  }
  if (typeof o.crawlDelay === 'number' && Number.isFinite(o.crawlDelay) && o.crawlDelay >= 0) {
    lines.push('Crawl-delay: ' + Math.min(86400, Math.round(o.crawlDelay)));
  }
  let out = lines.join('\n') + '\n';
  if (sitemaps.length) out += '\n' + sitemaps.map((s) => 'Sitemap: ' + s).join('\n') + '\n';
  return { ok: true, value: out };
}

/* ======================= HTTP status codes ======================= */

export type HttpStatusInfo = { code: number; name: string; cls: 1 | 2 | 3 | 4 | 5; description: string };

const rawStatus: Array<[number, string, string]> = [
  [100, 'Continue', 'The server received the request headers and the client should send the body.'],
  [101, 'Switching Protocols', 'The server is switching to a protocol requested by the client, such as WebSocket via Upgrade.'],
  [102, 'Processing', 'A WebDAV interim response meaning the server is still processing the request.'],
  [103, 'Early Hints', 'Lets the server send Link headers so the browser can start preloading resources early.'],
  [200, 'OK', 'The request succeeded and the response contains the requested content.'],
  [201, 'Created', 'The request succeeded and a new resource was created; its location is usually in the Location header.'],
  [202, 'Accepted', 'The request was accepted for processing, but processing is not finished yet.'],
  [203, 'Non-Authoritative Information', 'The response came from a transforming proxy, so the metadata may differ from the origin.'],
  [204, 'No Content', 'The request succeeded and there is nothing to return except headers.'],
  [205, 'Reset Content', 'The request succeeded and the client should reset the view or form.'],
  [206, 'Partial Content', 'The server is returning only part of the resource, usually because of a Range header.'],
  [207, 'Multi-Status', 'A WebDAV response carrying status codes for several independent operations.'],
  [208, 'Already Reported', 'Used in WebDAV to avoid repeating status for members already reported.'],
  [226, 'IM Used', 'The server applied instance manipulations and is returning a delta response.'],
  [300, 'Multiple Choices', 'There are several possible responses and the client should choose one.'],
  [301, 'Moved Permanently', 'The resource has permanently moved to the URL in the Location header; update bookmarks and links.'],
  [302, 'Found', 'The resource is temporarily at another URL given in Location.'],
  [303, 'See Other', 'The response can be found at another URL and should be fetched with GET.'],
  [304, 'Not Modified', 'The cached copy is still fresh; no body is returned.'],
  [305, 'Use Proxy', 'Deprecated: the resource must be accessed through a proxy.'],
  [307, 'Temporary Redirect', 'Like 302, but the request method and body must not change.'],
  [308, 'Permanent Redirect', 'Like 301, but the request method and body must not change.'],
  [400, 'Bad Request', 'The server cannot process the request because of malformed syntax or invalid parameters.'],
  [401, 'Unauthorized', 'Authentication is required or failed; the client should send valid credentials.'],
  [402, 'Payment Required', 'Reserved for paid content or payment gateways.'],
  [403, 'Forbidden', 'The server understood the request but refuses to authorize it.'],
  [404, 'Not Found', 'The server cannot find the requested resource; the URL may be wrong or the page removed.'],
  [405, 'Method Not Allowed', 'The HTTP method is not supported for this resource.'],
  [406, 'Not Acceptable', 'The resource cannot produce a response matching the client Accept headers.'],
  [407, 'Proxy Authentication Required', 'The client must authenticate with the proxy first.'],
  [408, 'Request Timeout', 'The server timed out waiting for the request.'],
  [409, 'Conflict', 'The request conflicts with the current state of the resource, such as a duplicate record.'],
  [410, 'Gone', 'The resource was permanently removed and is not expected to return.'],
  [411, 'Length Required', 'The server requires a Content-Length header.'],
  [412, 'Precondition Failed', 'A condition in the request headers, such as If-Match, evaluated to false.'],
  [413, 'Content Too Large', 'The request body is larger than the server is willing to process.'],
  [414, 'URI Too Long', 'The request URL is longer than the server will accept.'],
  [415, 'Unsupported Media Type', 'The request body format is not supported by the resource.'],
  [416, 'Range Not Satisfiable', 'The requested byte range cannot be served.'],
  [417, 'Expectation Failed', 'The server cannot meet the Expect header requirement.'],
  [418, "I'm a Teapot", 'An April Fools status from the HTCPCP spec; often used playfully.'],
  [421, 'Misdirected Request', 'The request was sent to a server that cannot produce a response for that authority.'],
  [422, 'Unprocessable Content', 'The request is well-formed but contains semantic errors, common in API validation.'],
  [423, 'Locked', 'The resource is locked, for example by a WebDAV lock.'],
  [424, 'Failed Dependency', 'The request failed because a previous request it depended on failed.'],
  [425, 'Too Early', 'The server will not risk processing a request that may be replayed.'],
  [426, 'Upgrade Required', 'The client must switch to a different protocol, such as TLS.'],
  [428, 'Precondition Required', 'The server requires the request to be conditional.'],
  [429, 'Too Many Requests', 'The client sent too many requests in a given time — rate limited.'],
  [431, 'Request Header Fields Too Large', 'The request headers are too large for the server to process.'],
  [451, 'Unavailable For Legal Reasons', 'The resource is unavailable because of legal or censorship demands.'],
  [500, 'Internal Server Error', 'The server hit an unexpected condition and could not complete the request.'],
  [501, 'Not Implemented', 'The server does not support the method or functionality needed.'],
  [502, 'Bad Gateway', 'A proxy or gateway got an invalid response from the upstream server.'],
  [503, 'Service Unavailable', 'The server is overloaded or under maintenance; try again later.'],
  [504, 'Gateway Timeout', 'A proxy or gateway did not get a timely response from the upstream server.'],
  [505, 'HTTP Version Not Supported', 'The HTTP version used in the request is not supported.'],
  [506, 'Variant Also Negotiates', 'Content negotiation for the resource leads to a circular reference.'],
  [507, 'Insufficient Storage', 'The server cannot store the representation needed to complete the request.'],
  [508, 'Loop Detected', 'The server detected an infinite loop while processing the request.'],
  [510, 'Not Extended', 'Further extensions to the request are required for the server to fulfil it.'],
  [511, 'Network Authentication Required', 'The client needs to authenticate to gain network access, common on Wi-Fi portals.'],
];

export const HTTP_STATUS_CODES: HttpStatusInfo[] = rawStatus.map(([code, name, description]) => ({
  code,
  name,
  description,
  cls: Math.floor(code / 100) as 1 | 2 | 3 | 4 | 5,
}));

export const HTTP_STATUS_CLASSES: Array<{ id: 'all' | '1' | '2' | '3' | '4' | '5'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: '1', label: '1xx Info' },
  { id: '2', label: '2xx Success' },
  { id: '3', label: '3xx Redirect' },
  { id: '4', label: '4xx Client' },
  { id: '5', label: '5xx Server' },
];

export function searchHttpStatus(query: string, cls: 'all' | '1' | '2' | '3' | '4' | '5' = 'all'): HttpStatusInfo[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return HTTP_STATUS_CODES.filter((s) => {
    if (cls !== 'all' && String(s.cls) !== cls) return false;
    if (!tokens.length) return true;
    const hay = `${s.code} ${s.name} ${s.description}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
}

/* ======================= User-Agent parser ======================= */

export type UaInfo = {
  browser: string;
  browserVersion: string;
  engine: string;
  os: string;
  osVersion: string;
  deviceType: 'Desktop' | 'Mobile' | 'Tablet' | 'Bot' | 'Unknown';
  isBot: boolean;
};

const BOTS: Array<[RegExp, string]> = [
  [/Googlebot\/([\d.]+)/i, 'Googlebot'],
  [/bingbot\/([\d.]+)/i, 'Bingbot'],
  [/YandexBot\/([\d.]+)/i, 'YandexBot'],
  [/DuckDuckBot\/([\d.]+)/i, 'DuckDuckBot'],
  [/Baiduspider\/([\d.]+)/i, 'Baiduspider'],
  [/Applebot\/([\d.]+)/i, 'Applebot'],
  [/facebookexternalhit\/([\d.]+)/i, 'Facebook External Hit'],
  [/Twitterbot\/([\d.]+)/i, 'Twitterbot'],
  [/Slackbot(?:-LinkExpanding)?[ /]([\d.]+)?/i, 'Slackbot'],
];

export function parseUserAgent(uaRaw: string): UaInfo {
  const ua = (uaRaw || '').trim();
  const info: UaInfo = { browser: 'Unknown', browserVersion: '', engine: '', os: 'Unknown', osVersion: '', deviceType: 'Unknown', isBot: false };
  if (!ua) return info;

  for (const [re, name] of BOTS) {
    const m = re.exec(ua);
    if (m) {
      info.browser = name;
      info.browserVersion = m[1] || '';
      info.isBot = true;
      info.deviceType = 'Bot';
      break;
    }
  }
  if (!info.isBot && /(?:bot|crawler|spider|slurp)/i.test(ua)) {
    info.browser = 'Bot / crawler';
    info.isBot = true;
    info.deviceType = 'Bot';
  }

  if (!info.isBot) {
    const edge = /Edg(?:e|A|iOS)?\/([\d.]+)/.exec(ua);
    const opera = /(?:OPR|Opera)\/([\d.]+)/.exec(ua);
    const samsung = /SamsungBrowser\/([\d.]+)/.exec(ua);
    const firefox = /(?:Firefox|FxiOS)\/([\d.]+)/.exec(ua);
    const chrome = /(?:Chrome|CriOS)\/([\d.]+)/.exec(ua);
    const safari = /Version\/([\d.]+).*Safari\//.exec(ua);
    if (edge) { info.browser = 'Microsoft Edge'; info.browserVersion = edge[1]; }
    else if (opera) { info.browser = 'Opera'; info.browserVersion = opera[1]; }
    else if (samsung) { info.browser = 'Samsung Internet'; info.browserVersion = samsung[1]; }
    else if (firefox) { info.browser = 'Firefox'; info.browserVersion = firefox[1]; }
    else if (chrome) { info.browser = 'Chrome'; info.browserVersion = chrome[1]; }
    else if (safari) { info.browser = 'Safari'; info.browserVersion = safari[1]; }
    else if (/MSIE ([\d.]+)/.test(ua)) { info.browser = 'Internet Explorer'; info.browserVersion = /MSIE ([\d.]+)/.exec(ua)![1]; }
    else if (/Trident\//.test(ua)) { info.browser = 'Internet Explorer'; info.browserVersion = '11'; }
    else if (/^curl\/([\d.]+)/.test(ua)) { info.browser = 'curl'; info.browserVersion = /^curl\/([\d.]+)/.exec(ua)![1]; }
    else if (/^Wget\/([\d.]+)/.test(ua)) { info.browser = 'Wget'; info.browserVersion = /^Wget\/([\d.]+)/.exec(ua)![1]; }
    else if (/PostmanRuntime\/([\d.]+)/.test(ua)) { info.browser = 'Postman'; info.browserVersion = /PostmanRuntime\/([\d.]+)/.exec(ua)![1]; }
    else if (/python-requests\/([\d.]+)/i.test(ua)) { info.browser = 'python-requests'; info.browserVersion = /python-requests\/([\d.]+)/i.exec(ua)![1]; }
    else if (/^Go-http-client\/([\d.]+)/.test(ua)) { info.browser = 'Go HTTP client'; info.browserVersion = /^Go-http-client\/([\d.]+)/.exec(ua)![1]; }
    else if (/^node$/i.test(ua) || /undici/i.test(ua)) { info.browser = 'Node.js fetch'; info.browserVersion = ''; }

    if (/Firefox\//.test(ua)) info.engine = 'Gecko';
    else if (/AppleWebKit\//.test(ua) && /(Chrome|Chromium|Edg|OPR|SamsungBrowser)\//.test(ua)) info.engine = 'Blink';
    else if (/AppleWebKit\//.test(ua)) info.engine = 'WebKit';
  }

  const win = /Windows NT ([\d.]+)/.exec(ua);
  const ios = /(?:iPhone|iPad|iPod).*?OS ([\d_]+)/.exec(ua);
  const mac = /Mac OS X ([\d_.]+)/.exec(ua);
  const android = /Android ([\d.]+)/.exec(ua);
  if (/Windows Phone/.test(ua)) { info.os = 'Windows Phone'; }
  else if (win) {
    info.os = 'Windows';
    const map: Record<string, string> = { '10.0': '10 / 11', '6.3': '8.1', '6.2': '8', '6.1': '7', '6.0': 'Vista', '5.1': 'XP' };
    info.osVersion = map[win[1]] || win[1];
  } else if (ios) { info.os = 'iOS'; info.osVersion = ios[1].replace(/_/g, '.'); }
  else if (/Android/.test(ua)) { info.os = 'Android'; info.osVersion = android ? android[1] : ''; }
  else if (mac) { info.os = 'macOS'; info.osVersion = mac[1].replace(/_/g, '.'); }
  else if (/CrOS/.test(ua)) { info.os = 'ChromeOS'; }
  else if (/Linux/.test(ua)) { info.os = 'Linux'; }

  if (!info.isBot) {
    if (/iPad/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))) info.deviceType = 'Tablet';
    else if (/Mobi|iPhone|iPod|Windows Phone/.test(ua)) info.deviceType = 'Mobile';
    else info.deviceType = 'Desktop';
  }
  return info;
}

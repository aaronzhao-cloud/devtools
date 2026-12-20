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

/* ======================= MIME types ======================= */

export type MimeKind = 'text' | 'image' | 'audio' | 'video' | 'font' | 'archive' | 'app' | 'data' | 'other';
export type MimeEntry = { ext: string; mime: string; kind: MimeKind };

export const MIME_TYPES: MimeEntry[] = [
  { ext: 'html', mime: 'text/html', kind: 'text' },
  { ext: 'htm', mime: 'text/html', kind: 'text' },
  { ext: 'css', mime: 'text/css', kind: 'text' },
  { ext: 'js', mime: 'text/javascript', kind: 'text' },
  { ext: 'mjs', mime: 'text/javascript', kind: 'text' },
  { ext: 'cjs', mime: 'text/javascript', kind: 'text' },
  { ext: 'jsx', mime: 'text/jsx', kind: 'text' },
  { ext: 'ts', mime: 'text/typescript', kind: 'text' },
  { ext: 'tsx', mime: 'text/tsx', kind: 'text' },
  { ext: 'json', mime: 'application/json', kind: 'data' },
  { ext: 'jsonld', mime: 'application/ld+json', kind: 'data' },
  { ext: 'map', mime: 'application/json', kind: 'data' },
  { ext: 'xml', mime: 'application/xml', kind: 'data' },
  { ext: 'xhtml', mime: 'application/xhtml+xml', kind: 'text' },
  { ext: 'txt', mime: 'text/plain', kind: 'text' },
  { ext: 'md', mime: 'text/markdown', kind: 'text' },
  { ext: 'markdown', mime: 'text/markdown', kind: 'text' },
  { ext: 'csv', mime: 'text/csv', kind: 'data' },
  { ext: 'tsv', mime: 'text/tab-separated-values', kind: 'data' },
  { ext: 'yaml', mime: 'application/yaml', kind: 'data' },
  { ext: 'yml', mime: 'application/yaml', kind: 'data' },
  { ext: 'toml', mime: 'application/toml', kind: 'data' },
  { ext: 'ini', mime: 'text/plain', kind: 'text' },
  { ext: 'log', mime: 'text/plain', kind: 'text' },
  { ext: 'rtf', mime: 'application/rtf', kind: 'text' },
  { ext: 'pdf', mime: 'application/pdf', kind: 'other' },
  { ext: 'doc', mime: 'application/msword', kind: 'other' },
  { ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', kind: 'other' },
  { ext: 'xls', mime: 'application/vnd.ms-excel', kind: 'other' },
  { ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', kind: 'other' },
  { ext: 'ppt', mime: 'application/vnd.ms-powerpoint', kind: 'other' },
  { ext: 'pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', kind: 'other' },
  { ext: 'png', mime: 'image/png', kind: 'image' },
  { ext: 'jpg', mime: 'image/jpeg', kind: 'image' },
  { ext: 'jpeg', mime: 'image/jpeg', kind: 'image' },
  { ext: 'jfif', mime: 'image/jpeg', kind: 'image' },
  { ext: 'gif', mime: 'image/gif', kind: 'image' },
  { ext: 'webp', mime: 'image/webp', kind: 'image' },
  { ext: 'avif', mime: 'image/avif', kind: 'image' },
  { ext: 'svg', mime: 'image/svg+xml', kind: 'image' },
  { ext: 'ico', mime: 'image/x-icon', kind: 'image' },
  { ext: 'bmp', mime: 'image/bmp', kind: 'image' },
  { ext: 'tif', mime: 'image/tiff', kind: 'image' },
  { ext: 'tiff', mime: 'image/tiff', kind: 'image' },
  { ext: 'heic', mime: 'image/heic', kind: 'image' },
  { ext: 'heif', mime: 'image/heif', kind: 'image' },
  { ext: 'psd', mime: 'image/vnd.adobe.photoshop', kind: 'image' },
  { ext: 'mp3', mime: 'audio/mpeg', kind: 'audio' },
  { ext: 'wav', mime: 'audio/wav', kind: 'audio' },
  { ext: 'ogg', mime: 'audio/ogg', kind: 'audio' },
  { ext: 'oga', mime: 'audio/ogg', kind: 'audio' },
  { ext: 'm4a', mime: 'audio/mp4', kind: 'audio' },
  { ext: 'aac', mime: 'audio/aac', kind: 'audio' },
  { ext: 'flac', mime: 'audio/flac', kind: 'audio' },
  { ext: 'opus', mime: 'audio/opus', kind: 'audio' },
  { ext: 'mid', mime: 'audio/midi', kind: 'audio' },
  { ext: 'midi', mime: 'audio/midi', kind: 'audio' },
  { ext: 'weba', mime: 'audio/webm', kind: 'audio' },
  { ext: 'mp4', mime: 'video/mp4', kind: 'video' },
  { ext: 'm4v', mime: 'video/mp4', kind: 'video' },
  { ext: 'webm', mime: 'video/webm', kind: 'video' },
  { ext: 'ogv', mime: 'video/ogg', kind: 'video' },
  { ext: 'mov', mime: 'video/quicktime', kind: 'video' },
  { ext: 'avi', mime: 'video/x-msvideo', kind: 'video' },
  { ext: 'mkv', mime: 'video/x-matroska', kind: 'video' },
  { ext: 'mpeg', mime: 'video/mpeg', kind: 'video' },
  { ext: 'mpg', mime: 'video/mpeg', kind: 'video' },
  { ext: '3gp', mime: 'video/3gpp', kind: 'video' },
  { ext: 'ts', mime: 'video/mp2t', kind: 'video' },
  { ext: 'm3u8', mime: 'application/vnd.apple.mpegurl', kind: 'video' },
  { ext: 'woff', mime: 'font/woff', kind: 'font' },
  { ext: 'woff2', mime: 'font/woff2', kind: 'font' },
  { ext: 'ttf', mime: 'font/ttf', kind: 'font' },
  { ext: 'otf', mime: 'font/otf', kind: 'font' },
  { ext: 'eot', mime: 'application/vnd.ms-fontobject', kind: 'font' },
  { ext: 'zip', mime: 'application/zip', kind: 'archive' },
  { ext: 'gz', mime: 'application/gzip', kind: 'archive' },
  { ext: 'tgz', mime: 'application/gzip', kind: 'archive' },
  { ext: 'tar', mime: 'application/x-tar', kind: 'archive' },
  { ext: 'bz2', mime: 'application/x-bzip2', kind: 'archive' },
  { ext: 'xz', mime: 'application/x-xz', kind: 'archive' },
  { ext: '7z', mime: 'application/x-7z-compressed', kind: 'archive' },
  { ext: 'rar', mime: 'application/vnd.rar', kind: 'archive' },
  { ext: 'zst', mime: 'application/zstd', kind: 'archive' },
  { ext: 'wasm', mime: 'application/wasm', kind: 'app' },
  { ext: 'exe', mime: 'application/vnd.microsoft.portable-executable', kind: 'app' },
  { ext: 'dmg', mime: 'application/x-apple-diskimage', kind: 'app' },
  { ext: 'apk', mime: 'application/vnd.android.package-archive', kind: 'app' },
  { ext: 'deb', mime: 'application/x-debian-package', kind: 'app' },
  { ext: 'rpm', mime: 'application/x-rpm', kind: 'app' },
  { ext: 'msi', mime: 'application/x-msdownload', kind: 'app' },
  { ext: 'iso', mime: 'application/x-iso9660-image', kind: 'other' },
  { ext: 'dll', mime: 'application/x-msdownload', kind: 'app' },
  { ext: 'jar', mime: 'application/java-archive', kind: 'app' },
  { ext: 'webmanifest', mime: 'application/manifest+json', kind: 'data' },
  { ext: 'rss', mime: 'application/rss+xml', kind: 'data' },
  { ext: 'atom', mime: 'application/atom+xml', kind: 'data' },
  { ext: 'ics', mime: 'text/calendar', kind: 'data' },
  { ext: 'vcf', mime: 'text/vcard', kind: 'data' },
  { ext: 'sql', mime: 'application/sql', kind: 'text' },
  { ext: 'sh', mime: 'application/x-sh', kind: 'text' },
  { ext: 'py', mime: 'text/x-python', kind: 'text' },
  { ext: 'java', mime: 'text/x-java-source', kind: 'text' },
  { ext: 'go', mime: 'text/x-go', kind: 'text' },
  { ext: 'rs', mime: 'text/x-rust', kind: 'text' },
  { ext: 'kt', mime: 'text/x-kotlin', kind: 'text' },
  { ext: 'rb', mime: 'text/x-ruby', kind: 'text' },
  { ext: 'php', mime: 'application/x-httpd-php', kind: 'text' },
  { ext: 'c', mime: 'text/x-c', kind: 'text' },
  { ext: 'h', mime: 'text/x-c', kind: 'text' },
  { ext: 'cpp', mime: 'text/x-c++', kind: 'text' },
  { ext: 'cs', mime: 'text/x-csharp', kind: 'text' },
  { ext: 'eml', mime: 'message/rfc822', kind: 'other' },
];

export type MimeLookupResult =
  | { ok: true; kind: 'extension'; ext: string; mime: string; category: MimeKind; matches: MimeEntry[] }
  | { ok: true; kind: 'mime'; mime: string; extensions: string[]; entries: MimeEntry[] }
  | { ok: false; message: string };

/** Look up a MIME type by file name, URL, extension (".png" / "png") or by MIME type ("image/png"). */
export function lookupMime(input: string): MimeLookupResult {
  let raw = String(input ?? '').trim();
  if (!raw) return { ok: false, message: 'Type a file extension such as png, a file name like report.pdf, or a MIME type like application/json.' };
  // MIME type itself?
  if (/^[a-z0-9.+-]+\/[a-z0-9.+-]+(?:;\s*[a-z0-9.+-]+=[^;]+)*$/i.test(raw)) {
    const base = raw.split(';')[0].trim().toLowerCase();
    const entries = MIME_TYPES.filter((e) => e.mime === base);
    if (entries.length === 0) return { ok: false, message: `Unknown MIME type "${base}". Check the spelling, e.g. application/json or image/png.` };
    return { ok: true, kind: 'mime', mime: base, extensions: [...new Set(entries.map((e) => e.ext))], entries };
  }
  // File name / URL: strip query, hash, trailing slash, then take the last dot segment.
  let name = raw.split(/[?#]/)[0];
  try {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(name)) name = new URL(name).pathname;
  } catch {}
  name = name.replace(/^.*[\\/]/, '');
  const dot = name.lastIndexOf('.');
  let ext = dot > 0 ? name.slice(dot + 1) : raw.replace(/^\./, '');
  ext = ext.toLowerCase();
  if (!/^[a-z0-9][a-z0-9.+-]*$/.test(ext) || ext.includes('.')) {
    return { ok: false, message: `"${raw}" has no recognisable file extension. Try just the extension, e.g. webp or docx.` };
  }
  const matches = MIME_TYPES.filter((e) => e.ext === ext);
  if (matches.length === 0) return { ok: false, message: `No MIME type is registered for ".${ext}" in this table. Common text files fall back to application/octet-stream when served.` };
  // "ts" is both TypeScript source and MPEG transport stream: prefer the source type first (most lookups are for code files).
  const best = matches.find((e) => e.mime === 'text/typescript') ?? matches[0];
  return { ok: true, kind: 'extension', ext, mime: best.mime, category: best.kind, matches };
}

const MIME_KIND_LABEL: Record<MimeKind, string> = {
  text: 'Text & code', image: 'Images', audio: 'Audio', video: 'Video', font: 'Fonts',
  archive: 'Archives', app: 'Applications', data: 'Data & feeds', other: 'Documents & other',
};
export const MIME_KINDS: Array<{ id: 'all' | MimeKind; label: string }> = [
  { id: 'all', label: 'All' },
  ...(Object.keys(MIME_KIND_LABEL) as MimeKind[]).map((k) => ({ id: k, label: MIME_KIND_LABEL[k] })),
];

/** Search the MIME table by extension or MIME text, optionally filtered by category. */
export function searchMime(query: string, kind: 'all' | MimeKind = 'all'): MimeEntry[] {
  const tokens = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  return MIME_TYPES.filter((e) => {
    if (kind !== 'all' && e.kind !== kind) return false;
    const hay = `${e.ext} ${e.mime} ${e.kind}`;
    return tokens.every((tk) => hay.includes(tk));
  });
}

/* ======================= Content-Security-Policy builder ======================= */

export type CspOptions = {
  defaultSrc?: string;
  scriptSrc?: string;
  styleSrc?: string;
  imgSrc?: string;
  fontSrc?: string;
  connectSrc?: string;
  mediaSrc?: string;
  objectSrc?: string;
  frameSrc?: string;
  frameAncestors?: string;
  baseUri?: string;
  formAction?: string;
  upgradeInsecure?: boolean;
  blockMixedContent?: boolean;
  reportUri?: string;
};

const CSP_FIELDS: Array<[keyof CspOptions, string]> = [
  ['defaultSrc', 'default-src'],
  ['scriptSrc', 'script-src'],
  ['styleSrc', 'style-src'],
  ['imgSrc', 'img-src'],
  ['fontSrc', 'font-src'],
  ['connectSrc', 'connect-src'],
  ['mediaSrc', 'media-src'],
  ['objectSrc', 'object-src'],
  ['frameSrc', 'frame-src'],
  ['frameAncestors', 'frame-ancestors'],
  ['baseUri', 'base-uri'],
  ['formAction', 'form-action'],
];

const CSP_SOURCE_TOKEN = /^(?:'(?:self|none|unsafe-inline|unsafe-eval|strict-dynamic|unsafe-hashes|report-sample|wasm-unsafe-eval)'|'(?:nonce|sha256|sha384|sha512)-[A-Za-z0-9+/=_-]+'|\*|(?:https?|wss?|data|blob|filesystem|mediastream):|(?:https?|wss?):\/\/[^\s;'"*]+|\*\.?[a-z0-9-]+(?:\.[a-z0-9-]+)*|\*\.?[a-z0-9-]+(?:\.[a-z0-9-]+)*:(?:\d+|\*))$/i;

/** Build a Content-Security-Policy header value from per-directive source lists. */
export function buildCsp(opts: CspOptions): { ok: true; value: string } | { ok: false; message: string } {
  const parts: string[] = [];
  for (const [key, name] of CSP_FIELDS) {
    const raw = String(opts[key] ?? '').trim();
    if (!raw) continue;
    if (/[;\r\n]/.test(raw)) return { ok: false, message: `${name} contains ";" or a line break — list sources separated by spaces only.` };
    if (name === 'frame-ancestors' && /\b(?:report-uri|sandbox|upgrade-insecure-requests)\b/.test(raw)) {
      return { ok: false, message: 'frame-ancestors only accepts sources like \'self\', \'none\' or https://example.com.' };
    }
    const tokens = raw.split(/\s+/).filter(Boolean);
    for (const tk of tokens) {
      if (!CSP_SOURCE_TOKEN.test(tk)) return { ok: false, message: `"${tk}" is not a valid source in ${name}. Use 'self', 'none', *, https://host, or a scheme like data:.` };
    }
    if (name === 'frame-ancestors' && tokens.some((tk) => tk === "'none'" ) && tokens.length > 1) {
      return { ok: false, message: "frame-ancestors: 'none' cannot be combined with other sources." };
    }
    parts.push(`${name} ${tokens.join(' ')}`);
  }
  if (opts.upgradeInsecure) parts.push('upgrade-insecure-requests');
  if (opts.blockMixedContent) parts.push('block-all-mixed-content');
  const report = String(opts.reportUri ?? '').trim();
  if (report) {
    if (!/^https?:\/\/[^\s;]+$/.test(report)) return { ok: false, message: 'Report URL must start with http:// or https:// and contain no spaces or semicolons.' };
    parts.push(`report-uri ${report}`);
  }
  if (parts.length === 0) return { ok: false, message: 'Pick at least one directive (default-src is a good start) to build a policy.' };
  return { ok: true, value: parts.join('; ') };
}

/** Quick sanity checks on an existing CSP string (e.g. pasted from another site). */
export function checkCsp(policy: string): { ok: boolean; issues: string[] } {
  const issues: string[] = [];
  const text = String(policy || '').trim();
  if (!text) return { ok: false, issues: ['The policy is empty.'] };
  const seen = new Set<string>();
  for (const part of text.split(';').map((p) => p.trim()).filter(Boolean)) {
    const [name, ...rest] = part.split(/\s+/);
    const d = name.toLowerCase();
    if (d !== name) issues.push(`Directive "${name}" should be lowercase.`);
    if (seen.has(d)) issues.push(`Directive "${d}" appears more than once.`);
    seen.add(d);
    if (d === 'script-src' && (rest.includes("'unsafe-inline'") || rest.includes("'unsafe-eval'"))) {
      issues.push(`script-src uses ${rest.includes("'unsafe-eval'") ? "'unsafe-eval'" : "'unsafe-inline'"} — that weakens XSS protection.`);
    }
    if (d === 'default-src' && rest.includes("'none'") && rest.length > 1) issues.push("default-src: 'none' cannot be combined with other sources.");
  }
  if (!seen.has('default-src') && !seen.has('script-src')) issues.push('No default-src or script-src directive — the policy will not restrict scripts.');
  return { ok: issues.length === 0, issues };
}

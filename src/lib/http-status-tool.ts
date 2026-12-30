// HTTP status code reference, lookup and batch log analysis. Pure functions, no DOM.

export type StatusClass = 1 | 2 | 3 | 4 | 5;

export type StatusEntry = {
  code: number;
  name: string;
  cls: StatusClass;
  summary: string;
  causes: string[];
  fixes: string[];
  rfc: string;
  /** Heuristically cacheable by default per RFC 9110 §15.1. */
  cacheable: boolean;
  related: number[];
  common?: boolean;
  /** Set for vendor or non-standard codes that are not in the IANA registry. */
  vendor?: string;
};

export const STATUS_CLASSES: Array<{
  cls: StatusClass;
  id: string;
  label: string;
  short: string;
  range: string;
}> = [
  { cls: 1, id: '1', label: '1xx Informational', short: 'Informational', range: '100–199' },
  { cls: 2, id: '2', label: '2xx Success', short: 'Success', range: '200–299' },
  { cls: 3, id: '3', label: '3xx Redirection', short: 'Redirection', range: '300–399' },
  { cls: 4, id: '4', label: '4xx Client error', short: 'Client error', range: '400–499' },
  { cls: 5, id: '5', label: '5xx Server error', short: 'Server error', range: '500–599' },
];

export function classMeta(cls: StatusClass) {
  return STATUS_CLASSES.find((c) => c.cls === cls) || STATUS_CLASSES[0];
}

export function classLabel(cls: StatusClass | 0): string {
  if (!cls) return 'Unknown';
  return classMeta(cls).label;
}

export const STATUS_CODES: StatusEntry[] = [
  // ---------- 1xx ----------
  {
    code: 100, name: 'Continue', cls: 1, rfc: 'RFC 9110', cacheable: false, related: [103, 200, 417], common: true,
    summary: 'The server received the request headers and the client should go ahead and send the request body.',
    causes: ['Client sent Expect: 100-continue before a large upload or request body.', 'Interim response — a final status such as 200 or 201 follows.', 'Rarely visible in browser devtools because it is not the final response.'],
    fixes: ['Wait for the final response after 100 Continue before treating the request as complete.', 'If uploads stall, check that your server or proxy handles the Expect header.'],
  },
  {
    code: 101, name: 'Switching Protocols', cls: 1, rfc: 'RFC 9110', cacheable: false, related: [200, 426], common: true,
    summary: 'The server agrees to switch to another protocol requested via the Upgrade header, typically WebSocket.',
    causes: ['Client sent Upgrade: websocket and the server accepted the handshake.', 'A WebSocket or other upgraded connection was established.'],
    fixes: ['Continue speaking the negotiated protocol — this is not an HTTP error.', 'If a WebSocket handshake fails, check proxy/load balancer support for Upgrade and Connection headers.'],
  },
  {
    code: 102, name: 'Processing', cls: 1, rfc: 'RFC 2518', cacheable: false, related: [100, 103],
    summary: 'A WebDAV interim response meaning the server is still processing the request.',
    causes: ['WebDAV client sent a long-running request such as COPY or MOVE.', 'Interim response before a final 200 or 207.'],
    fixes: ['Keep waiting for the final response.', 'If clients do not understand 102, disable it in the WebDAV server configuration.'],
  },
  {
    code: 103, name: 'Early Hints', cls: 1, rfc: 'RFC 8297', cacheable: false, related: [100, 200], common: true,
    summary: 'Lets the server send Link headers so the browser can start preloading resources before the final response.',
    causes: ['Origin or CDN sent Link: rel=preload headers early to speed up page load.', 'A reverse proxy is configured to emit 103 responses.'],
    fixes: ['No action needed — the final status follows the same request.', 'If a client fails on 103, update the client or disable it at the edge.'],
  },

  // ---------- 2xx ----------
  {
    code: 200, name: 'OK', cls: 2, rfc: 'RFC 9110', cacheable: true, related: [201, 204, 304], common: true,
    summary: 'The request succeeded and the response contains the requested content.',
    causes: ['Successful GET, POST or PUT that did not create a new resource.', 'The normal response from a healthy endpoint or page.'],
    fixes: ['No action needed.', 'If the data looks stale, check Cache-Control, ETag and Last-Modified headers.'],
  },
  {
    code: 201, name: 'Created', cls: 2, rfc: 'RFC 9110', cacheable: false, related: [200, 202], common: true,
    summary: 'The request succeeded and a new resource was created; the Location header usually points to it.',
    causes: ['POST or PUT created a new record or file.', 'A REST API create endpoint returned the new resource.'],
    fixes: ['Read the Location header for the new resource URL.', 'Return 201 with a representation or Location so clients can follow up.'],
  },
  {
    code: 202, name: 'Accepted', cls: 2, rfc: 'RFC 9110', cacheable: false, related: [200, 204, 201],
    summary: 'The request was accepted for processing, but processing is not finished yet.',
    causes: ['A job or webhook was queued for asynchronous processing.', 'A long-running task was handed to a worker.'],
    fixes: ['Poll the status endpoint given in the response or check Retry-After.', 'Do not assume the side effect is complete just because the request returned.'],
  },
  {
    code: 203, name: 'Non-Authoritative Information', cls: 2, rfc: 'RFC 9110', cacheable: true, related: [200, 502],
    summary: 'The response came from a transforming proxy, so the metadata may differ from the origin.',
    causes: ['A proxy or content filter modified the response headers or body.', 'An intermediate cache returned a transformed copy.'],
    fixes: ['Check proxy or CDN transformation settings if headers differ from the origin.', 'Compare with a direct request to the origin to confirm.'],
  },
  {
    code: 204, name: 'No Content', cls: 2, rfc: 'RFC 9110', cacheable: true, related: [200, 205], common: true,
    summary: 'The request succeeded and there is nothing to return except headers.',
    causes: ['A DELETE, PUT or form submission completed without a response body.', 'An API saved changes and intentionally returned an empty body.'],
    fixes: ['Do not try to parse a body — check headers for updated metadata.', 'Make sure clients handle an empty body without JSON parse errors.'],
  },
  {
    code: 205, name: 'Reset Content', cls: 2, rfc: 'RFC 9110', cacheable: false, related: [204, 200],
    summary: 'The request succeeded and the client should reset the view or form that sent it.',
    causes: ['A form submission was accepted and the server asks the browser to clear the form.', 'Rarely used — most APIs prefer 204.'],
    fixes: ['Reset the form or view on the client.', 'Use 204 No Content unless you specifically need this behaviour.'],
  },
  {
    code: 206, name: 'Partial Content', cls: 2, rfc: 'RFC 9110', cacheable: true, related: [200, 416],
    summary: 'The server is returning only part of the resource, usually because of a Range request.',
    causes: ['Client sent a Range header (video seek, segmented download, resumable download).', 'A download manager resumed a partial file.'],
    fixes: ['Check Content-Range to confirm which bytes were returned.', 'Request the remaining ranges or restart if the range did not match the file size.'],
  },
  {
    code: 207, name: 'Multi-Status', cls: 2, rfc: 'RFC 4918', cacheable: false, related: [200, 208],
    summary: 'A WebDAV response carrying separate status codes for several independent operations.',
    causes: ['WebDAV PROPFIND, COPY or DELETE touched several resources at once.', 'A batch API reported per-item results inside one response.'],
    fixes: ['Parse the XML multistatus body and read the status of each resource.', 'Do not treat 207 as a single success — some items may have failed.'],
  },
  {
    code: 208, name: 'Already Reported', cls: 2, rfc: 'RFC 5842', cacheable: false, related: [207],
    summary: 'Used in WebDAV to avoid repeating status for members that were already reported inside a 207 response.',
    causes: ['A WebDAV PROPFIND request using bindings reports members that already appeared inside a 207 Multi-Status response.', 'A WebDAV client repeated a request for the same collection members within one operation.'],
    fixes: ['Treat as already reported and read the earlier 207 entries.', 'If it appears unexpectedly, check the WebDAV client and server versions; it is only defined for WebDAV collections.'],
  },
  {
    code: 226, name: 'IM Used', cls: 2, rfc: 'RFC 3229', cacheable: false, related: [200, 206],
    summary: 'The server applied instance manipulations and is returning a delta response.',
    causes: ['HTTP Delta Encoding: client sent A-IM and the server sent a patch against the cached version.', 'A caching proxy asked for only the changed parts of a previously cached resource.'],
    fixes: ['Apply the delta to the cached base representation.', 'If you do not support delta encoding, omit A-IM and accept a full 200 response.'],
  },

  // ---------- 3xx ----------
  {
    code: 300, name: 'Multiple Choices', cls: 3, rfc: 'RFC 9110', cacheable: true, related: [301, 302],
    summary: 'There are several possible representations and the client should choose one.',
    causes: ['Content negotiation found more than one representation (for example multiple languages).', 'The server offers several locations for the resource.'],
    fixes: ['Follow the Location header if present for a preferred choice.', 'Use a more specific Accept or Accept-Language header.'],
  },
  {
    code: 301, name: 'Moved Permanently', cls: 3, rfc: 'RFC 9110', cacheable: true, related: [302, 308], common: true,
    summary: 'The resource has permanently moved to the URL in the Location header; update bookmarks and links.',
    causes: ['URL migration such as http→https, www→non-www, or a renamed path.', 'A redirect rule in nginx, Apache, Cloudflare or the framework.'],
    fixes: ['Update internal links and sitemaps to point to the final URL, and check the Location target returns 200.', 'Avoid redirect chains: point directly to the final destination.'],
  },
  {
    code: 302, name: 'Found', cls: 3, rfc: 'RFC 9110', cacheable: false, related: [301, 303, 307], common: true,
    summary: 'The resource is temporarily at another URL given in the Location header.',
    causes: ['Login redirect, short link or temporary route change.', 'An application redirect after a form submission (often 302 or 303).'],
    fixes: ['Follow the Location header with a GET.', 'For POST/PUT requests where the method and body must be preserved, use 307 or 308 instead.'],
  },
  {
    code: 303, name: 'See Other', cls: 3, rfc: 'RFC 9110', cacheable: false, related: [302, 307],
    summary: 'The result can be found at another URL and should be fetched with GET.',
    causes: ['A POST form submission succeeded and the server redirects to a confirmation page (Post/Redirect/Get).', 'An API returns 303 so the client fetches a status resource.'],
    fixes: ['Perform a GET on the Location header.', 'This is normal after form submissions — no fix needed.'],
  },
  {
    code: 304, name: 'Not Modified', cls: 3, rfc: 'RFC 9110', cacheable: false, related: [200, 412], common: true,
    summary: 'The cached copy is still fresh; no body is returned.',
    causes: ['Client sent If-None-Match or If-Modified-Since and the content has not changed.', 'Browser or CDN revalidated a cached asset.'],
    fixes: ['No action needed — the browser uses its cached copy.', 'If you expected fresh content, check ETag and Last-Modified headers and cache invalidation rules.'],
  },
  {
    code: 305, name: 'Use Proxy', cls: 3, rfc: 'RFC 9110', cacheable: false, related: [407],
    summary: 'Deprecated: the requested resource must be accessed through the proxy given in Location.',
    causes: ['Legacy server asked the client to use a proxy.', 'Old HTTP configurations or tests.'],
    fixes: ['Remove 305 from modern APIs — configure proxies at the client or network layer instead.', 'If a legacy client still relies on 305, move the proxy setting into system or client configuration.'],
  },
  {
    code: 307, name: 'Temporary Redirect', cls: 3, rfc: 'RFC 9110', cacheable: false, related: [301, 302, 308], common: true,
    summary: 'Like 302, but the request method and body must not change when following the redirect.',
    causes: ['A temporary redirect where a POST or PUT must be re-sent to the new URL.', 'An HTTPS upgrade or load balancer redirect that preserves the request.'],
    fixes: ['Follow Location preserving the original method and body.', 'If an API call fails after a redirect, confirm the client keeps the method and body on 307.'],
  },
  {
    code: 308, name: 'Permanent Redirect', cls: 3, rfc: 'RFC 9110', cacheable: true, related: [301, 307], common: true,
    summary: 'Like 301, but the request method and body must not change when following the redirect.',
    causes: ['Permanent move of an API endpoint that must preserve POST/PUT.', 'Permanent HTTP→HTTPS or domain-level redirect with method preservation.'],
    fixes: ['Update clients to call the final URL directly; for GET requests it behaves like 301 for search engines.', 'Check the Location target returns 200.'],
  },

  // ---------- 4xx ----------
  {
    code: 400, name: 'Bad Request', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [415, 422], common: true,
    summary: 'The server cannot process the request because of malformed syntax or invalid parameters.',
    causes: ['Malformed JSON, wrong encoding or a missing Content-Type.', 'Missing or invalid required parameters or headers.', 'Invalid characters in the URL or cookie header.'],
    fixes: ['Validate the JSON body before sending and compare with the API docs.', 'Read the error body — most APIs list the exact field or parameter that failed.', 'Check headers such as Content-Type and Content-Length.'],
  },
  {
    code: 401, name: 'Unauthorized', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [403, 407], common: true,
    summary: 'Authentication is required or failed; the client should send valid credentials.',
    causes: ['Missing, expired or invalid bearer token or API key.', 'Wrong Authorization header format or expired session cookie.', 'Credentials sent to the wrong environment.'],
    fixes: ['Send valid credentials in the Authorization header; check the WWW-Authenticate header for the expected scheme.', 'Refresh the token or session and retry.', 'Confirm you are calling the right environment and client ID.'],
  },
  {
    code: 402, name: 'Payment Required', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [403, 429],
    summary: 'Reserved for paid content or payment gateways.',
    causes: ['A payment wall or unpaid subscription blocked the request.', 'Payment providers returning a declined payment or quota used up.'],
    fixes: ['Check the API documentation and billing/quota status for your account.', 'Verify the payment method or plan before retrying.'],
  },
  {
    code: 403, name: 'Forbidden', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [401, 404, 451], common: true,
    summary: 'The server understood the request but refuses to authorize it.',
    causes: ['The authenticated user lacks the role, scope or plan for this resource.', 'IP allowlist, firewall, WAF or bot rule blocked the request.', 'Directory listing disabled or file permissions wrong on the server.'],
    fixes: ['Check roles, scopes and resource policies — sending the same credentials again will not help.', 'Review WAF/firewall logs and server file permissions.', 'When you do not want to reveal whether a resource exists, 404 is sometimes used instead.'],
  },
  {
    code: 404, name: 'Not Found', cls: 4, rfc: 'RFC 9110', cacheable: true, related: [410, 405], common: true,
    summary: 'The server cannot find the requested resource; the URL may be wrong or the page removed.',
    causes: ['Typo or wrong URL path, or the route is not registered.', 'The resource was deleted or never existed.', 'Wrong API version/base path, or a reverse-proxy rule sends the path elsewhere.'],
    fixes: ['Check the spelling and the route; inspect redirects and server access logs.', 'For deleted content, 301 to the replacement or return 410 Gone, and keep a helpful 404 page.', 'Make sure the request reaches the right backend (host header, base path, trailing slash).'],
  },
  {
    code: 405, name: 'Method Not Allowed', cls: 4, rfc: 'RFC 9110', cacheable: true, related: [404, 501], common: true,
    summary: 'The HTTP method is not supported for this resource.',
    causes: ['The endpoint exists but does not accept the method you used (GET vs POST vs PUT vs DELETE).', 'A route matches the path but has no handler for that method.', 'CORS preflight or proxy blocked the method.'],
    fixes: ['Read the Allow response header and use a supported method.', 'Add the missing method handler or fix the client request method.'],
  },
  {
    code: 406, name: 'Not Acceptable', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [415, 300],
    summary: 'The resource cannot produce a response matching the client Accept headers.',
    causes: ['Strict Accept, Accept-Language or Accept-Encoding negotiation failed.', 'Client requested a content type the server does not generate.'],
    fixes: ['Send a standard Accept header such as */* or the format the API documents.', 'Check the server supported formats and language settings.'],
  },
  {
    code: 407, name: 'Proxy Authentication Required', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [401, 511],
    summary: 'The client must authenticate with the proxy first.',
    causes: ['A corporate or network proxy requires credentials.', 'Proxy configuration is missing a username, password or Proxy-Authorization header.'],
    fixes: ['Configure proxy credentials in your HTTP client or environment settings.', 'Exempt this host from the proxy if it is internal.'],
  },
  {
    code: 408, name: 'Request Timeout', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [504, 429], common: true,
    summary: 'The server timed out waiting for the complete request.',
    causes: ['Slow client or network while sending headers or body.', 'A large upload without Expect: 100-continue.', 'An idle keep-alive connection was closed by timeout.'],
    fixes: ['Retry the request.', 'Increase client or server timeout settings if requests are legitimately slow.', 'Send Expect: 100-continue for large uploads and check the network path.'],
  },
  {
    code: 409, name: 'Conflict', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [412, 422], common: true,
    summary: 'The request conflicts with the current state of the resource, such as a duplicate record.',
    causes: ['Duplicate unique key or record already exists.', 'Version conflict: the resource changed since it was read (ETag or If-Match mismatch).', 'The workflow or action was already processed.'],
    fixes: ['Fetch the latest state, resolve the conflict and retry, using If-Match for optimistic locking.', 'Use idempotency keys or check for existing records before creating.', 'Read the error body for the conflicting field.'],
  },
  {
    code: 410, name: 'Gone', cls: 4, rfc: 'RFC 9110', cacheable: true, related: [404], common: true,
    summary: 'The resource was permanently removed and is not expected to return.',
    causes: ['Content or an endpoint was intentionally retired.', 'An expired listing, deleted account or discontinued API version.'],
    fixes: ['Remove internal links and entries from the sitemap.', 'If a replacement exists, use 301 to it; otherwise keep 410 so crawlers drop the URL.'],
  },
  {
    code: 411, name: 'Length Required', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [400, 413],
    summary: 'The server requires a Content-Length header.',
    causes: ['Request body sent without Content-Length (for example a chunked request to a server that does not accept it).', 'A client library or proxy stripped Content-Length when streaming an upload.'],
    fixes: ['Send a Content-Length header, or use chunked transfer only where supported.', 'Check the HTTP client or proxy that removed the header before it reached the server.'],
  },
  {
    code: 412, name: 'Precondition Failed', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [409, 304], common: true,
    summary: 'A condition in the request headers, such as If-Match, evaluated to false.',
    causes: ['Optimistic locking: If-Match ETag no longer matches the current resource.', 'If-Unmodified-Since or If-None-Match condition failed.'],
    fixes: ['Re-read the resource to get the latest ETag, resolve the change and retry.', 'If you did not intend a conditional request, remove the If-* headers.'],
  },
  {
    code: 413, name: 'Content Too Large', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [411, 431], common: true,
    summary: 'The request body is larger than the server is willing to process.',
    causes: ['Upload or JSON body exceeds the server limit (for example nginx client_max_body_size, or a framework body limit).', 'A bulk API request sent too many records in one call.'],
    fixes: ['Reduce the file or body size, or split the request into batches.', 'Raise the limit in the server or proxy config if the large upload is legitimate.'],
  },
  {
    code: 414, name: 'URI Too Long', cls: 4, rfc: 'RFC 9110', cacheable: true, related: [431, 404],
    summary: 'The request URL is longer than the server will accept.',
    causes: ['Long query string, repeated parameters or a redirect loop that keeps appending to the URL.', 'Sensitive data or a large payload sent in the URL instead of the body.'],
    fixes: ['Shorten the URL or move data into a POST body or headers.', 'Check for redirect loops (cookies, trailing slash, www rules) that grow the URL.'],
  },
  {
    code: 415, name: 'Unsupported Media Type', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [400, 406], common: true,
    summary: 'The request body format is not supported by the resource.',
    causes: ['Missing or wrong Content-Type header (for example form data sent where JSON is required).', 'Uploading a file type the endpoint does not accept.'],
    fixes: ['Set the Content-Type the API expects (usually application/json) and check the body matches it.', 'Check the API docs for accepted media types.'],
  },
  {
    code: 416, name: 'Range Not Satisfiable', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [206, 200],
    summary: 'The requested byte range cannot be served.',
    causes: ['Range header starts beyond the end of the file or is syntactically invalid.', 'The file changed size since the previous request.'],
    fixes: ['Read the Content-Range header in the response to get the current length.', 'Request a valid range or re-download the file from the start.'],
  },
  {
    code: 417, name: 'Expectation Failed', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [100, 408],
    summary: 'The server cannot meet the requirement given in the Expect header.',
    causes: ['Client sent Expect: 100-continue but the server or a proxy does not support it.', 'An unknown Expect value was sent.'],
    fixes: ['Remove the Expect header, or fix/upgrade the proxy or server that rejects it.', 'Read the response body to see which Expect value the server refused.'],
  },
  {
    code: 418, name: "I'm a Teapot", cls: 4, rfc: 'RFC 2324', cacheable: false, related: [400, 501], common: true,
    summary: 'An April Fools status from the HTCPCP spec; often used playfully.',
    causes: ['A developer added it as an easter egg or health-check response.', 'Some services return it for blocked or automated requests.'],
    fixes: ['Treat it as a developer-defined client error and check the endpoint documentation or response body.', 'In your own API, use a standard 4xx code so clients handle it correctly.'],
  },
  {
    code: 421, name: 'Misdirected Request', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [400, 500],
    summary: 'The request was sent to a server that cannot produce a response for that authority.',
    causes: ['HTTP/2 connection coalescing reused a connection for a host the server does not serve.', 'TLS SNI or Host header mismatch with the certificate/virtual host.'],
    fixes: ['Retry on a fresh connection.', 'Check the TLS certificate SANs and virtual host configuration for that hostname.'],
  },
  {
    code: 422, name: 'Unprocessable Content', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [400, 409], common: true,
    summary: 'The request is well-formed but contains semantic errors, common in API validation.',
    causes: ['JSON is valid but a field is missing, has the wrong type or an invalid value.', 'A business rule failed — for example an invalid date range or a disallowed state transition.'],
    fixes: ['Read the validation error body and fix the fields it names.', 'When building an API, return 422 with field-level errors and keep 400 for malformed syntax.'],
  },
  {
    code: 423, name: 'Locked', cls: 4, rfc: 'RFC 4918', cacheable: false, related: [409, 424],
    summary: 'The resource is locked, for example by a WebDAV lock.',
    causes: ['Another user or process holds a WebDAV LOCK on the resource.', 'An application-level lock or check-out is active.'],
    fixes: ['Wait for the lock to be released or send the Lock-Token if you own it.', 'Release locks in your client when finished.'],
  },
  {
    code: 424, name: 'Failed Dependency', cls: 4, rfc: 'RFC 4918', cacheable: false, related: [423, 207],
    summary: 'The request failed because a previous request it depended on failed.',
    causes: ['WebDAV transaction where an earlier action (for example PROPPATCH) failed.', 'A batched WebDAV request aborted later operations after one item returned an error.'],
    fixes: ['Fix the failed dependency action first, then retry the whole request.', 'Inspect the 207 Multi-Status body for the item that failed first.'],
  },
  {
    code: 425, name: 'Too Early', cls: 4, rfc: 'RFC 8470', cacheable: false, related: [408, 429],
    summary: 'The server will not risk processing a request that may be replayed.',
    causes: ['TLS 1.3 0-RTT early data replayed a request the server does not consider safe.', 'Client sent application data in the TLS early-data phase that the server may not replay safely.'],
    fixes: ['Retry after the TLS handshake completes (disable 0-RTT for non-idempotent requests).', 'Configure the client to wait for the handshake before sending non-idempotent requests.'],
  },
  {
    code: 426, name: 'Upgrade Required', cls: 4, rfc: 'RFC 9110', cacheable: false, related: [101, 505],
    summary: 'The client must switch to a different protocol, such as TLS.',
    causes: ['Server requires HTTPS or a newer protocol and sent an Upgrade header.', 'Old client connected with a protocol the server no longer accepts.'],
    fixes: ['Follow the Upgrade header, usually by using HTTPS.', 'Update the client or its protocol configuration.'],
  },
  {
    code: 428, name: 'Precondition Required', cls: 4, rfc: 'RFC 6585', cacheable: false, related: [412, 409],
    summary: 'The server requires the request to be conditional.',
    causes: ['API requires If-Match or If-Unmodified-Since to prevent lost updates.', 'Request tried to modify a resource without the required precondition headers.'],
    fixes: ['Read the resource, take its ETag, and send If-Match with the update.', 'If the API requires conditional writes, document it and reject unconditional updates with 428.'],
  },
  {
    code: 429, name: 'Too Many Requests', cls: 4, rfc: 'RFC 6585', cacheable: false, related: [503, 408], common: true,
    summary: 'The client sent too many requests in a given time — rate limited.',
    causes: ['Exceeded an API rate limit, quota or burst limit.', 'Many requests came from the same IP, API key or user in a short window.', 'Retry loop without backoff.'],
    fixes: ['Read Retry-After and rate-limit headers, then back off exponentially.', 'Reduce concurrency, batch requests and cache responses.', 'Request a higher quota or use multiple keys if the limit is too low for your workload.'],
  },
  {
    code: 431, name: 'Request Header Fields Too Large', cls: 4, rfc: 'RFC 6585', cacheable: false, related: [413, 414], common: true,
    summary: 'The request headers are too large for the server to process.',
    causes: ['Cookies or a single header exceed server buffer limits (for example nginx large_client_header_buffers).', 'A JWT or custom header is very large.'],
    fixes: ['Trim cookies and unused headers, or store large data server-side.', 'Raise header buffer limits in the server or proxy configuration.'],
  },
  {
    code: 451, name: 'Unavailable For Legal Reasons', cls: 4, rfc: 'RFC 7725', cacheable: false, related: [403, 404], common: true,
    summary: 'The resource is unavailable because of legal or censorship demands.',
    causes: ['Content blocked in a region due to a court order, legal request or government block.', 'Operator blocked the resource for compliance reasons.'],
    fixes: ['Check the response body or the service status page for a legal notice or contact.', 'For your own service, include a Link to the block notice so users understand the reason.'],
  },

  // ---------- 5xx ----------
  {
    code: 500, name: 'Internal Server Error', cls: 5, rfc: 'RFC 9110', cacheable: false, related: [502, 503], common: true,
    summary: 'The server hit an unexpected condition and could not complete the request.',
    causes: ['Unhandled exception or bug in application code.', 'Database error, misconfiguration or a failed dependency that was not caught.'],
    fixes: ['Check server error logs and the stack trace at the request timestamp.', 'Add error handling or a guard for the failing input.', 'If it started after a deploy or config change, compare and roll back if needed.'],
  },
  {
    code: 501, name: 'Not Implemented', cls: 5, rfc: 'RFC 9110', cacheable: true, related: [405, 505], common: true,
    summary: 'The server does not support the method or functionality needed to fulfil the request.',
    causes: ['The server does not implement the HTTP method at all.', 'An optional feature required by the request is not supported.'],
    fixes: ['Check the Allow header and use a supported method or endpoint.', 'Update the server if the method should be supported.'],
  },
  {
    code: 502, name: 'Bad Gateway', cls: 5, rfc: 'RFC 9110', cacheable: false, related: [503, 504, 500], common: true,
    summary: 'A proxy or gateway got an invalid response from the upstream server.',
    causes: ['The upstream app crashed, is restarting or is not listening on the expected port.', 'Reverse proxy points to the wrong upstream or speaks a mismatched protocol.', 'Upstream returned a malformed or empty response.'],
    fixes: ['Check that the upstream service is running and reachable from the proxy; read the proxy error log.', 'Fix upstream address, port or protocol settings.', 'Retry idempotent requests with backoff while the upstream recovers.'],
  },
  {
    code: 503, name: 'Service Unavailable', cls: 5, rfc: 'RFC 9110', cacheable: false, related: [502, 504, 429], common: true,
    summary: 'The server is overloaded or under maintenance; try again later.',
    causes: ['Traffic spike or resource exhaustion (workers, connections, database pool).', 'Planned maintenance or health check failing so the load balancer removed the instance.', 'An upstream dependency is down.'],
    fixes: ['Respect Retry-After and retry with exponential backoff.', 'Check capacity, scaling and health checks; fail over if possible.', 'For maintenance pages, return 503 with Retry-After instead of a 200 page.'],
  },
  {
    code: 504, name: 'Gateway Timeout', cls: 5, rfc: 'RFC 9110', cacheable: false, related: [502, 408], common: true,
    summary: 'A proxy or gateway did not get a timely response from the upstream server.',
    causes: ['The upstream request took longer than the proxy timeout.', 'Slow database query or a third-party API call inside the request.', 'Too many long-running requests saturating the upstream.'],
    fixes: ['Check upstream latency and the proxy timeout settings; find the slow query or external call.', 'Move long work to a background job and retry idempotent requests with backoff.'],
  },
  {
    code: 505, name: 'HTTP Version Not Supported', cls: 5, rfc: 'RFC 9110', cacheable: false, related: [426, 501],
    summary: 'The HTTP version used in the request is not supported.',
    causes: ['Client used an HTTP version the server or proxy does not accept.', 'An intermediate proxy forwarded a request version the origin does not implement.'],
    fixes: ['Use HTTP/1.1 or HTTP/2 as supported by the server and proxy.', 'Check the proxy protocol setting and retry over HTTP/1.1.'],
  },
  {
    code: 506, name: 'Variant Also Negotiates', cls: 5, rfc: 'RFC 9110', cacheable: false, related: [300],
    summary: 'Content negotiation for the resource leads to a circular reference.',
    causes: ['Misconfigured transparent content negotiation on the server.', 'The server negotiator picked a representation that itself triggers negotiation.'],
    fixes: ['Check the server content negotiation and Variant header configuration.', 'Disable transparent negotiation for this resource or return a normal 300 with explicit choices.'],
  },
  {
    code: 507, name: 'Insufficient Storage', cls: 5, rfc: 'RFC 4918', cacheable: false, related: [413, 508],
    summary: 'The server cannot store the representation needed to complete the request.',
    causes: ['Disk, quota or storage limit reached on the server or WebDAV share.', 'An upload or WebDAV write needs more space than the server has left.'],
    fixes: ['Free space or raise the storage quota, then retry.', 'Check inode and per-user quota limits, not only free bytes.'],
  },
  {
    code: 508, name: 'Loop Detected', cls: 5, rfc: 'RFC 5842', cacheable: false, related: [507],
    summary: 'The server detected an infinite loop while processing the request.',
    causes: ['WebDAV collection hierarchy or bindings create a cycle.', 'A binding points back to an ancestor collection, creating infinite traversal.'],
    fixes: ['Inspect the WebDAV collection structure and remove the cyclic binding.', 'Fix the WebDAV client or script that created the cyclic binding.'],
  },
  {
    code: 510, name: 'Not Extended', cls: 5, rfc: 'RFC 2774', cacheable: false, related: [511],
    summary: 'Further extensions to the request are required for the server to fulfil it.',
    causes: ['Server policy requires an HTTP extension the client did not send.', 'The resource requires an extension declared in a mandatory extension header.'],
    fixes: ['Check the server policy and send the required extension, or update the client.', 'Read the server documentation for the required extension name.'],
  },
  {
    code: 511, name: 'Network Authentication Required', cls: 5, rfc: 'RFC 6585', cacheable: false, related: [401, 407], common: true,
    summary: 'The client needs to authenticate to gain network access, common on Wi-Fi portals.',
    causes: ['Hotel, airport or cafe captive portal requires a login before internet access.', 'A network proxy requires web-form authentication.'],
    fixes: ['Open the captive portal page in a browser and sign in.', 'For apps, detect captive portals and prompt the user to authenticate.'],
  },

  // ---------- Vendor / non-standard ----------
  {
    code: 520, name: 'Web Server Returned an Unknown Error', cls: 5, rfc: 'Cloudflare', cacheable: false, related: [500, 502], vendor: 'Cloudflare',
    summary: 'Cloudflare received an empty or unexpected response from the origin server.',
    causes: ['Origin closed the connection or returned an invalid HTTP response.', 'Origin web server crashed or misconfigured while Cloudflare was proxying.'],
    fixes: ['Check that the origin server is running and returns a valid HTTP response directly.', 'Review origin error logs and Cloudflare status.'],
  },
  {
    code: 521, name: 'Web Server Is Down', cls: 5, rfc: 'Cloudflare', cacheable: false, related: [520, 522], vendor: 'Cloudflare',
    summary: 'Cloudflare could not connect to the origin web server.',
    causes: ['Origin server is offline or not accepting connections.', 'Origin firewall blocks Cloudflare IP addresses.'],
    fixes: ['Check the origin is up and allow Cloudflare IP ranges on the firewall.', 'Verify the DNS record points to a reachable origin.'],
  },
  {
    code: 522, name: 'Connection Timed Out', cls: 5, rfc: 'Cloudflare', cacheable: false, related: [521, 524], vendor: 'Cloudflare',
    summary: 'Cloudflare timed out while connecting to the origin server.',
    causes: ['Origin firewall drops packets from Cloudflare.', 'Network routing problem or origin overloaded at the TCP level.'],
    fixes: ['Allow Cloudflare IP ranges and check origin network/firewall logs.', 'Verify the origin host is healthy.'],
  },
  {
    code: 523, name: 'Origin Is Unreachable', cls: 5, rfc: 'Cloudflare', cacheable: false, related: [521, 522], vendor: 'Cloudflare',
    summary: 'Cloudflare cannot reach the origin IP address.',
    causes: ['DNS record points to an IP that does not exist or is not routable.', 'Origin IP changed without updating DNS.'],
    fixes: ['Verify the DNS A/AAAA record points to the correct origin IP.', 'Confirm the origin is not on a private network unreachable from Cloudflare.'],
  },
  {
    code: 524, name: 'A Timeout Occurred', cls: 5, rfc: 'Cloudflare', cacheable: false, related: [504, 522], vendor: 'Cloudflare',
    summary: 'Cloudflare connected to the origin but the origin took longer than 100 seconds to respond.',
    causes: ['Long-running server process, slow database query or large uncached response.', 'Origin worker or server hangs on a slow downstream dependency.'],
    fixes: ['Move long tasks to background jobs, add caching, or optimize the slow endpoint.', 'Check origin logs for requests that run close to the 100-second limit.'],
  },
  {
    code: 599, name: 'Network Connect Timeout Error', cls: 5, rfc: 'Non-standard', cacheable: false, related: [504, 522], vendor: 'Non-standard',
    summary: 'A non-standard code used by some proxies and HTTP clients when the connection times out before any HTTP response.',
    causes: ['Proxy could not connect to the target host within its timeout.', 'Upstream host unreachable or firewall dropping packets.'],
    fixes: ['Check network connectivity and proxy settings for the target host.', 'Confirm the target port is open and allowed by the firewall.'],
  },
];

const BY_CODE = new Map<number, StatusEntry>(STATUS_CODES.map((e) => [e.code, e]));

export function statusByCode(code: number): StatusEntry | undefined {
  return BY_CODE.get(code);
}

export function relatedEntries(entry: StatusEntry): StatusEntry[] {
  return entry.related.map((c) => BY_CODE.get(c)).filter((e): e is StatusEntry => Boolean(e));
}

export type ClassFilter = 'all' | 'common' | 'vendor' | '1' | '2' | '3' | '4' | '5';

export function countByClass(list: StatusEntry[]): Record<string, number> {
  const out: Record<string, number> = { all: list.length, '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, vendor: 0 };
  for (const e of list) {
    out[String(e.cls)] = (out[String(e.cls)] || 0) + 1;
    if (e.vendor) out.vendor += 1;
  }
  return out;
}

export const COMMON_COUNT = STATUS_CODES.filter((e) => e.common).length;
export const VENDOR_COUNT = STATUS_CODES.filter((e) => e.vendor).length;

/** Filter by class chip and free-text query. Matches code, name, summary, causes, fixes, RFC and vendor. */
export function searchStatuses(query: string, filter: ClassFilter = 'all'): StatusEntry[] {
  const tokens = (query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = STATUS_CODES.filter((e) => {
    if (filter === 'common') return Boolean(e.common);
    if (filter === 'vendor') return Boolean(e.vendor);
    if (filter === 'all') return true;
    return String(e.cls) === filter;
  });
  if (!tokens.length) return list.slice();
  const scored: Array<{ e: StatusEntry; score: number }> = [];
  for (const e of list) {
    const code = String(e.code);
    const name = e.name.toLowerCase();
    const hay = [code, name, e.summary, e.rfc, e.vendor || '', ...e.causes, ...e.fixes, classMeta(e.cls).label].join(' ').toLowerCase();
    if (!tokens.every((t) => hay.includes(t))) continue;
    let score = 0;
    const q = tokens.join(' ');
    if (code === q) score += 100;
    if (name === q) score += 80;
    if (name.startsWith(q)) score += 40;
    if (name.includes(q)) score += 20;
    if (code.startsWith(q)) score += 10;
    scored.push({ e, score });
  }
  scored.sort((a, b) => b.score - a.score || a.e.code - b.e.code);
  return scored.map((x) => x.e);
}

/** Pull the first HTTP status code (100–599) out of a line of text. */
export function extractStatusCode(line: string): number | null {
  const s = (line || '').trim();
  if (!s) return null;
  const patterns: RegExp[] = [
    /\bHTTP\/[\d.]+\s+([1-5]\d{2})\b/i,
    /\bstatus(?:\s*code)?\s*[:=]?\s*([1-5]\d{2})\b/i,
    /(?:->|=>|→)\s*([1-5]\d{2})\b/,
    /^([1-5]\d{2})(?:\s|$)/,
    /(?:^|[\s("'=:>])([1-5]\d{2})\s*$/,
    /(?:^|[\s("'=:>])([1-5]\d{2})(?=$|[\s)"',.;:])/,
  ];
  for (const re of patterns) {
    const m = re.exec(s);
    if (m) return Number(m[1]);
  }
  return null;
}

export type LookupResult =
  | { kind: 'empty' }
  | { kind: 'code'; entry: StatusEntry }
  | { kind: 'unknown'; code: number }
  | { kind: 'search'; query: string };

/** Interpret the single-line lookup box: a code/status line selects a detail page, anything else is a search. */
export function lookupInput(raw: string): LookupResult {
  const s = (raw || '').trim();
  if (!s) return { kind: 'empty' };
  if (/\n/.test(s)) {
    const code = extractStatusCode(s.split(/\r?\n/)[0] || '');
    if (code) {
      const entry = BY_CODE.get(code);
      return entry ? { kind: 'code', entry } : { kind: 'unknown', code };
    }
    return { kind: 'search', query: s.replace(/\s+/g, ' ') };
  }
  const code = extractStatusCode(s);
  if (code) {
    const entry = BY_CODE.get(code);
    return entry ? { kind: 'code', entry } : { kind: 'unknown', code };
  }
  return { kind: 'search', query: s };
}

export function statusLine(entry: StatusEntry): string {
  return `HTTP/1.1 ${entry.code} ${entry.name}`;
}

export function statusDetailText(entry: StatusEntry): string {
  const meta = classMeta(entry.cls);
  const lines: string[] = [
    `${entry.code} ${entry.name} — ${meta.label}`,
    entry.summary,
    `Source: ${entry.vendor ? entry.rfc : entry.rfc} | Heuristically cacheable: ${entry.cacheable ? 'yes' : 'no'}`,
    '',
    'Common causes:',
    ...entry.causes.map((c) => `- ${c}`),
    '',
    'First checks / fixes:',
    ...entry.fixes.map((f) => `- ${f}`),
  ];
  const rel = relatedEntries(entry);
  if (rel.length) lines.push('', 'Related: ' + rel.map((r) => `${r.code} ${r.name}`).join(', '));
  return lines.join('\n');
}

export function statusSummaryLine(entry: StatusEntry): string {
  return `${entry.code} ${entry.name}: ${entry.summary}`;
}

export type BatchRow = {
  line: number;
  raw: string;
  code: number | null;
  entry?: StatusEntry;
  cls: StatusClass | 0;
  name: string;
  message: string;
  ok: boolean;
};

export type BatchResult = {
  rows: BatchRow[];
  counts: { lines: number; matched: number; unknown: number; unmatched: number; byClass: Record<string, number> };
};

export const BATCH_SAMPLES: Array<{ id: string; label: string; text: string }> = [
  {
    id: 'mixed', label: 'Mixed log lines',
    text: 'HTTP/2 200\nHTTP/1.1 301 Moved Permanently\nHTTP/2 404\nHTTP/1.1 429 Too Many Requests\nHTTP/2 503',
  },
  {
    id: 'redirects', label: 'Redirect chain',
    text: 'HTTP/1.1 301 Moved Permanently\nHTTP/1.1 302 Found\nHTTP/2 200 OK',
  },
  {
    id: 'api', label: 'API responses',
    text: 'POST /api/orders -> 201\nPOST /api/orders -> 422\nGET /api/orders/42 -> 404\nPOST /api/login -> 401\nPOST /api/login -> 429',
  },
];

export const BATCH_SAMPLE_TEXT = BATCH_SAMPLES[0].text;

/** Analyze pasted status lines or log lines. One status per line; lines without a code are reported, not dropped. */
export function analyzeBatch(text: string): BatchResult {
  const lines = (text || '').split(/\r?\n/);
  const rows: BatchRow[] = [];
  const counts = { lines: 0, matched: 0, unknown: 0, unmatched: 0, byClass: {} as Record<string, number> };
  lines.forEach((raw, i) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    counts.lines += 1;
    const code = extractStatusCode(trimmed);
    if (!code) {
      counts.unmatched += 1;
      rows.push({ line: i + 1, raw: trimmed, code: null, cls: 0, name: 'No status code', message: 'No 3-digit HTTP status code (100–599) found on this line.', ok: false });
      return;
    }
    const entry = BY_CODE.get(code);
    if (!entry) {
      counts.unknown += 1;
      const cls = Math.floor(code / 100) as StatusClass;
      counts.byClass[String(cls)] = (counts.byClass[String(cls)] || 0) + 1;
      rows.push({ line: i + 1, raw: trimmed, code, cls, name: 'Unknown status code', message: `${code} is not in this reference (not an IANA-registered or common vendor code).`, ok: false });
      return;
    }
    counts.matched += 1;
    counts.byClass[String(entry.cls)] = (counts.byClass[String(entry.cls)] || 0) + 1;
    rows.push({ line: i + 1, raw: trimmed, code, entry, cls: entry.cls, name: entry.name, message: entry.summary, ok: true });
  });
  return { rows, counts };
}

export function batchToTsv(result: BatchResult): string {
  const head = ['Line', 'Code', 'Class', 'Name', 'Meaning', 'Raw'];
  const out = result.rows.map((r) => [
    String(r.line),
    r.code === null ? '' : String(r.code),
    r.cls ? classMeta(r.cls).short : 'Unknown',
    r.name,
    r.ok ? r.message : `[${r.name}] ${r.message}`,
    r.raw,
  ].map(tsvCell).join('\t'));
  return [head.join('\t'), ...out].join('\n');
}

function csvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return '"' + value.replace(/"/g, '""') + '"';
  return value;
}

function tsvCell(value: string): string {
  return value.replace(/[\t\r\n]+/g, ' ');
}

export function statusesToCsv(list: StatusEntry[]): string {
  const head = ['Code', 'Class', 'Name', 'Summary', 'RFC', 'Heuristically cacheable', 'Common', 'Standard', 'Vendor'];
  const rows = list.map((e) => [
    String(e.code),
    classMeta(e.cls).label,
    e.name,
    e.summary,
    e.rfc,
    e.cacheable ? 'yes' : 'no',
    e.common ? 'yes' : 'no',
    e.vendor ? 'no' : 'yes',
    e.vendor || '',
  ].map(csvCell).join(','));
  return [head.join(','), ...rows].join('\r\n');
}

export function statusesToTsv(list: StatusEntry[]): string {
  const head = ['Code', 'Class', 'Name', 'Summary', 'RFC'];
  const rows = list.map((e) => [String(e.code), classMeta(e.cls).label, e.name, e.summary, e.rfc].map(tsvCell).join('\t'));
  return [head.join('\t'), ...rows].join('\n');
}

export function statusEntryJson(e: StatusEntry) {
  return {
    code: e.code,
    name: e.name,
    class: classMeta(e.cls).label,
    summary: e.summary,
    causes: e.causes,
    fixes: e.fixes,
    rfc: e.rfc,
    heuristicallyCacheable: e.cacheable,
    related: e.related,
    vendor: e.vendor || null,
  };
}

export function statusesToJson(list: StatusEntry[]): string {
  return JSON.stringify(list.map(statusEntryJson), null, 2);
}

export function batchToJson(result: BatchResult): string {
  return JSON.stringify(
    {
      counts: result.counts,
      rows: result.rows.map((r) => ({
        line: r.line,
        code: r.code,
        class: r.cls ? classMeta(r.cls).label : 'Unknown',
        name: r.name,
        ok: r.ok,
        message: r.message,
        raw: r.raw,
      })),
    },
    null,
    2,
  );
}

export function batchSummaryLine(res: BatchResult): string {
  const c = res.counts;
  return `${c.lines} line${c.lines === 1 ? '' : 's'} analyzed: ${c.matched} recognized, ${c.unknown} unknown code, ${c.unmatched} without a code.`;
}

/** Exact text the lookup box produces for a given input — used for docs examples and tests. */
export function lookupExampleText(raw: string): string {
  const r = lookupInput(raw);
  if (r.kind === 'code') return statusDetailText(r.entry);
  if (r.kind === 'unknown') return `${r.code} is not in this reference.`;
  if (r.kind === 'search') {
    const list = searchStatuses(r.query, 'all');
    return list.length
      ? `${list.length} code${list.length === 1 ? '' : 's'} found for “${r.query}”:\n` + list.map((e) => `${e.code} ${e.name}`).join('\n')
      : `No status codes match “${r.query}”.`;
  }
  return 'Showing all codes.';
}

export function downloadName(kind: 'csv' | 'json' | 'tsv' | 'txt'): string {
  return `http-status-codes.${kind}`;
}

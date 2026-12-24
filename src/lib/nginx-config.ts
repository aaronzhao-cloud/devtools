// Nginx server block generator — reverse proxy, static site and SPA hosting with HTTPS, gzip, WebSocket and SPA fallback.
// Pure functions, no DOM.

export type NginxMode = 'proxy' | 'static' | 'spa';

export type NginxOptions = {
  mode: NginxMode;
  /** Domain name(s), space separated. Use "_" for a catch-all default server. */
  serverName: string;
  /** Listen port for HTTP. Default 80. When ssl is on the HTTPS block listens on 443. */
  httpPort?: string;
  /** Reverse proxy target, e.g. http://127.0.0.1:3000 or https://api.example.com */
  upstream?: string;
  /** Document root for static / spa modes. */
  root?: string;
  /** Directory index for static mode. Default "index.html index.htm". */
  index?: string;
  ssl?: boolean;
  sslCert?: string;
  sslKey?: string;
  /** Modern nginx style: separate `http2 on;` instead of `listen 443 ssl http2;`. Default true. */
  modernHttp2?: boolean;
  /** Redirect all HTTP traffic to HTTPS (needs ssl). Default true when ssl is on. */
  forceHttps?: boolean;
  gzip?: boolean;
  /** Add Upgrade / Connection headers and the $connection_upgrade map for WebSocket apps. */
  websocket?: boolean;
  /** Proxy headers: Host, X-Real-IP, X-Forwarded-For, X-Forwarded-Proto. Default true. */
  proxyHeaders?: boolean;
  /** Long cache headers for hashed static assets (css/js/images/fonts). */
  cacheStatic?: boolean;
  /** Security response headers. Default true. */
  securityHeaders?: boolean;
  /** client_max_body_size value, e.g. "10m" or "0" for unlimited. Empty = omit. */
  clientMaxBodySize?: string;
  /** Optional proxy_read_timeout, e.g. "60s". Empty = omit. */
  proxyTimeout?: string;
};

export type NginxResult = { ok: true; config: string; filename: string; notes: string[]; warnings: string[] } | { ok: false; error: string };

const GZIP_TYPES = 'text/plain text/css text/xml text/javascript application/javascript application/json application/xml application/rss+xml image/svg+xml font/woff2';

export function validateUpstream(raw: string): { ok: true; scheme: 'http' | 'https'; hostPort: string; host: string; port: string; path: string; url: string } | { ok: false; error: string } {
  let s = String(raw ?? '').trim();
  if (!s) return { ok: false, error: 'Enter the backend address your app listens on, for example http://127.0.0.1:3000.' };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'http://' + s;
  let u: URL;
  try { u = new URL(s); } catch { return { ok: false, error: 'That backend address is not a valid URL. Use something like http://127.0.0.1:3000.' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, error: 'Nginx can only proxy to http:// or https:// backends.' };
  if (!u.hostname) return { ok: false, error: 'The backend address is missing a host name.' };
  const scheme = u.protocol === 'https:' ? 'https' : 'http';
  const port = u.port || (scheme === 'https' ? '443' : '80');
  const hostPort = `${u.hostname}:${port}`;
  const path = u.pathname && u.pathname !== '/' ? u.pathname.replace(/\/+$/, '') : '';
  return { ok: true, scheme, hostPort, host: u.hostname, port, path, url: `${scheme}://${hostPort}${path}` };
}

function normalizePath(raw: string): string {
  let s = String(raw ?? '').trim();
  if (!s) return '';
  if (!s.startsWith('/')) s = '/' + s;
  return s.replace(/\/+$/, '') || '/';
}

export function generateNginxConfig(input: NginxOptions): NginxResult {
  const warnings: string[] = [];
  const notes: string[] = [];
  const mode = input.mode;
  if (mode !== 'proxy' && mode !== 'static' && mode !== 'spa') return { ok: false, error: 'Pick a server type: reverse proxy, static site or single-page app.' };

  let serverName = String(input.serverName ?? '').trim().replace(/\s+/g, ' ');
  if (!serverName) return { ok: false, error: 'Enter at least one domain name (server_name), for example example.com or www.example.com.' };
  if (/^https?:\/\//i.test(serverName)) return { ok: false, error: 'server_name must be a bare domain name — remove http:// or https://.' };
  for (const name of serverName.split(' ')) {
    if  (!/^(\*\.)?([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/.test(name) && name !== '_' && name !== 'localhost' && !/^\d{1,3}(\.\d{1,3}){3}$/.test(name)) {
      return { ok: false, error: `“${name}” is not a valid domain name for server_name.` };
    }
    if (name.includes('_') && name !== '_') return { ok: false, error: `“${name}” contains an underscore — domain names use hyphens, not underscores.` };
  }

  const ssl = Boolean(input.ssl);
  const httpPortRaw = String(input.httpPort ?? '').trim() || (ssl ? '443' : '80');
  if (!/^\d{1,5}$/.test(httpPortRaw) || Number(httpPortRaw) < 1 || Number(httpPortRaw) > 65535) return { ok: false, error: 'The listen port must be a number between 1 and 65535.' };
  const mainPort = ssl ? '443' : (httpPortRaw === '443' ? '80' : httpPortRaw);
  if (ssl && mainPort !== '443') warnings.push('With HTTPS enabled Nginx listens on 443 by default; the port field is ignored for the main server block.');
  const forceHttps = ssl && input.forceHttps !== false;
  const redirectPort = httpPortRaw && !['443', '80'].includes(httpPortRaw) ? (httpPortRaw === '443' ? '80' : httpPortRaw) : '80';

  let sslCert = String(input.sslCert ?? '').trim();
  let sslKey = String(input.sslKey ?? '').trim();
  if (ssl) {
    if (!sslCert) return { ok: false, error: 'Enter the path to your SSL certificate, for example /etc/letsencrypt/live/example.com/fullchain.pem.' };
    if (!sslKey) return { ok: false, error: 'Enter the path to your SSL private key, for example /etc/letsencrypt/live/example.com/privkey.pem.' };
    if (!sslCert.startsWith('/')) return { ok: false, error: 'The SSL certificate path must be an absolute path starting with / (for example /etc/letsencrypt/live/example.com/fullchain.pem).' };
    if (!sslKey.startsWith('/')) return { ok: false, error: 'The SSL private key path must be an absolute path starting with / (for example /etc/letsencrypt/live/example.com/privkey.pem).' };
    if (sslCert === sslKey) return { ok: false, error: 'The certificate and private key paths are the same file — they must be two different files.' };
    if (!/\.(pem|crt|cer|chain)$/i.test(sslCert) && !/fullchain/i.test(sslCert)) warnings.push('The certificate path does not end in .pem/.crt — make sure it points at your certificate (or fullchain) file.');
    if (!/\.(pem|key)$/i.test(sslKey) && !/privkey/i.test(sslKey)) warnings.push('The key path does not end in .key/.pem — make sure it points at your private key file.');
  }

  let upstream = '';
  let upstreamHost = '';
  let upstreamPort = '';
  let upstreamPath = '';
  let upstreamScheme: 'http' | 'https' = 'http';
  let root = '';
  let index = String(input.index ?? '').trim() || 'index.html index.htm';
  if (mode === 'proxy') {
    const u = validateUpstream(input.upstream ?? '');
    if (!u.ok) return u;
    upstream = u.url;
    upstreamScheme = u.scheme;
    upstreamHost = u.host;
    upstreamPort = u.port;
    upstreamPath = u.path;
    if (u.host === 'localhost' || u.host === '127.0.0.1' || u.host === '::1') notes.push('The backend is on the same machine. Make sure the app is listening on that port and only bound to localhost.');
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.host)) notes.push('The backend is a private IP address — Nginx can only reach it if both servers are on the same private network or VPN.');
  } else {
    root = normalizePath(input.root ?? '');
    if (!String(input.root ?? '').trim()) return { ok: false, error: mode === 'spa' ? 'Enter the folder that contains your built app, for example /var/www/app/dist.' : 'Enter the document root folder, for example /var/www/html.' };
    if (!String(input.root ?? '').trim().startsWith('/')) return { ok: false, error: 'The document root must be an absolute path starting with / (for example /var/www/html).' };
    if (root === '/') return { ok: false, error: 'Using / as the document root would expose your whole filesystem — pick a folder like /var/www/html.' };
  }

  const gzip = input.gzip !== false;
  const cacheStatic = input.cacheStatic !== false;
  const security = input.securityHeaders !== false;
  const websocket = mode === 'proxy' && Boolean(input.websocket);
  const proxyHeaders = input.proxyHeaders !== false;
  const modernHttp2 = input.modernHttp2 !== false;
  let bodySize = String(input.clientMaxBodySize ?? '').trim();
  if (bodySize && !/^(\d+[kKmMgG]?|0)$/.test(bodySize)) return { ok: false, error: 'client_max_body_size must look like 10m, 512k, 1048576 or 0 for unlimited.' };
  if (bodySize) bodySize = bodySize.toLowerCase();
  const proxyTimeout = String(input.proxyTimeout ?? '').trim();
  if (proxyTimeout && !/^\d+(ms|s|m|h)?$/.test(proxyTimeout)) return { ok: false, error: 'Proxy timeout must look like 60s, 300s or 500ms.' };

  const L: string[] = [];
  const push = (s = '') => L.push(s);
  const names = serverName;

  // Stream map for WebSocket upgrade, only when needed.
  if (websocket) {
    push('# Maps the WebSocket upgrade header to the right Connection value.');
    push('map $http_upgrade $connection_upgrade {');
    push('    default upgrade;');
    push("    ''      close;");
    push('}');
    push();
  }

  if (forceHttps) {
    push('# Redirect all plain HTTP requests to HTTPS.');
    push('server {');
    push(`    listen ${redirectPort};`);
    if (redirectPort === '80') push('    listen [::]:80;');
    push(`    server_name ${names};`);
    push();
    push('    return 301 https://$host$request_uri;');
    push('}');
    push();
  }

  // If not forcing HTTPS but ssl is on, still provide the HTTP redirect only when forceHttps enabled;
  // when ssl is off and listen 80, this is the one real server block.
  push(`server {`);
  if (ssl) {
    push(`    listen 443 ssl${modernHttp2 ? '' : ' http2'};`);
    if (!modernHttp2) warnings.push('Older http2 syntax in `listen` is deprecated in nginx 1.25.1+. Keep it only if your nginx is older than 1.25.1.');
    push('    listen [::]:443 ssl' + (modernHttp2 ? '' : ' http2') + ';');
    if (modernHttp2) push('    http2 on;');
  } else {
    push(`    listen ${mainPort};`);
    if (mainPort === '80') push('    listen [::]:80;');
  }
  push(`    server_name ${names};`);
  push();
  if (ssl) {
    push(`    ssl_certificate     ${sslCert};`);
    push(`    ssl_certificate_key ${sslKey};`);
    push('    ssl_session_cache   shared:SSL:10m;');
    push('    ssl_session_timeout 1d;');
    push('    ssl_session_tickets off;');
    push();
    push('    # Modern TLS only (TLS 1.2 + 1.3).');
    push('    ssl_protocols TLSv1.2 TLSv1.3;');
    push('    ssl_prefer_server_ciphers off;');
    push();
  }
  if (bodySize) { push(`    client_max_body_size ${bodySize};`); push(); }

  if (security) {
    push('    # Security headers.');
    push('    add_header X-Content-Type-Options "nosniff" always;');
    push('    add_header X-Frame-Options "SAMEORIGIN" always;');
    push('    add_header Referrer-Policy "strict-origin-when-cross-origin" always;');
    push('    add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;');
    if (ssl) push('    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;');
    push();
  }

  if (gzip) {
    push('    # Gzip compression.');
    push('    gzip on;');
    push('    gzip_vary on;');
    push('    gzip_proxied any;');
    push('    gzip_comp_level 6;');
    push('    gzip_min_length 1024;');
    push(`    gzip_types ${GZIP_TYPES};`);
    push();
  }

  if (mode === 'proxy') {
    push('    # Do not log the health check noise if you add one later; access log stays on.');
    push('    location / {');
    push(`        proxy_pass ${upstream};`);
    push('        proxy_http_version 1.1;');
    if (proxyHeaders) {
      push('        proxy_set_header Host $host;');
      push('        proxy_set_header X-Real-IP $remote_addr;');
      push('        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;');
      push('        proxy_set_header X-Forwarded-Proto $scheme;');
      push('        proxy_set_header X-Forwarded-Host $host;');
    }
    if (websocket) {
      push('        proxy_set_header Upgrade $http_upgrade;');
      push('        proxy_set_header Connection $connection_upgrade;');
    } else {
      push('        proxy_set_header Connection "";');
    }
    push('        proxy_read_timeout ' + (proxyTimeout || '60s') + ';');
    push('        proxy_send_timeout ' + (proxyTimeout || '60s') + ';');
    if (upstreamScheme === 'https') {
      push('        proxy_ssl_server_name on;');
    }
    push('    }');
    if (cacheStatic) {
      push();
      push('    # Cache hashed static assets aggressively when the app serves them.');
      push('    location ~* \\.(?:css|js|mjs|woff2?|ttf|otf|eot|png|jpe?g|gif|webp|avif|svg|ico)$ {');
      push(`        proxy_pass ${upstream};`);
      push('        proxy_http_version 1.1;');
      if (proxyHeaders) {
        push('        proxy_set_header Host $host;');
        push('        proxy_set_header X-Real-IP $remote_addr;');
        push('        proxy_set_header X-Forwarded-Proto $scheme;');
      }
      if (websocket) {
        push('        proxy_set_header Upgrade $http_upgrade;');
        push('        proxy_set_header Connection $connection_upgrade;');
      } else {
        push('        proxy_set_header Connection "";');
      }
      push('        proxy_read_timeout ' + (proxyTimeout || '60s') + ';');
      push('        expires 30d;');
      push('        add_header Cache-Control "public, max-age=2592000, immutable";');
      push('        access_log off;');
      push('    }');
    }
    if (upstreamPath) {
      notes.push(`The backend address includes the path ${upstreamPath}. The proxy_pass value has no trailing slash, so the original request URI is passed through as-is — adjust if your app expects the prefix stripped.`);
    }
    if (input.proxyTimeout === undefined || !String(input.proxyTimeout).trim()) notes.push('proxy_read_timeout is set to 60s. Raise it (or pass a value above) for slow uploads, AI streaming responses or long polling.');
  } else if (mode === 'static') {
    push(`    root ${root};`);
    push(`    index ${index};`);
    push();
    push('    location / {');
    push('        try_files $uri $uri/ =404;');
    push('    }');
    if (cacheStatic) {
      push();
      push('    location ~* \\.(?:css|js|mjs|woff2?|ttf|otf|eot|png|jpe?g|gif|webp|avif|svg|ico)$ {');
      push('        expires 30d;');
      push('        add_header Cache-Control "public, max-age=2592000";');
      push('        access_log off;');
      push('    }');
    }
    push();
    push('    location ~ /\\.(?!well-known) {');
    push('        deny all;');
    push('    }');
  } else {
    push(`    root ${root};`);
    push(`    index ${index};`);
    push();
    push('    # Single-page app: serve real files, fall back to index.html for client-side routes.');
    push('    location / {');
    push('        try_files $uri $uri/ /index.html;');
    push('    }');
    push();
    push('    # Never cache index.html so new deploys show up immediately.');
    push('    location = /index.html {');
    push('        add_header Cache-Control "no-cache, no-store, must-revalidate";');
    push('    }');
    if (cacheStatic) {
      push();
      push('    location ~* \\.(?:css|js|mjs|woff2?|ttf|otf|eot|png|jpe?g|gif|webp|avif|svg|ico)$ {');
      push('        expires 30d;');
      push('        add_header Cache-Control "public, max-age=2592000, immutable";');
      push('        access_log off;');
      push('    }');
    }
    push();
    push('    location ~ /\\.(?!well-known) {');
    push('        deny all;');
    push('    }');
  }
  push('}');

  const config = L.join('\n') + '\n';
  notes.push('Test the file before reloading: sudo nginx -t, then sudo systemctl reload nginx.');
  if (ssl) notes.push('Certificate paths above assume Let\'s Encrypt / certbot layout. Issue a certificate first (sudo certbot --nginx -d ' + names.split(' ')[0] + ') or point the paths at your own files.');
  else warnings.push('HTTPS is off — this config only listens on HTTP. Turn HTTPS on before sending real traffic; browsers mark plain HTTP pages as “Not secure”.');
  if (mode === 'proxy' && !websocket) notes.push('WebSocket is off. If your app uses sockets or server-sent events with Upgrade, tick WebSocket so the Upgrade/Connection headers are added.');
  if (mode !== 'proxy' && input.upstream && input.upstream.trim()) notes.push('The backend address was ignored because the server type is not “Reverse proxy”.');
  if (mode === 'proxy' && root) notes.push('The document root was ignored because the server type is reverse proxy.');
  if (serverName === '_') notes.push('server_name _ is a catch-all: this block answers for any host name that no other server block matches.');

  const safe = names.split(' ')[0].replace(/^\*\./, 'wildcard.').replace(/[^a-zA-Z0-9.-]/g, '') || 'site';
  return { ok: true, config, filename: `${safe}.conf`, notes, warnings };
}
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateNginxConfig, validateUpstream } from '../src/lib/nginx-config.ts';

test('nginx: reverse proxy with HTTPS, redirect, gzip and websocket', () => {
  const r = generateNginxConfig({ mode: 'proxy', serverName: 'app.example.com', upstream: 'http://127.0.0.1:3000', ssl: true, sslCert: '/etc/ssl/cert.pem', sslKey: '/etc/ssl/key.pem', forceHttps: true, gzip: true, websocket: true });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.config.includes('listen 443 ssl;'));
  assert.ok(r.config.includes('http2 on;'));
  assert.ok(r.config.includes('ssl_certificate     /etc/ssl/cert.pem;'));
  assert.ok(r.config.includes('ssl_certificate_key /etc/ssl/key.pem;'));
  assert.ok(r.config.includes('return 301 https://$host$request_uri;'));
  assert.ok(r.config.includes('proxy_pass http://127.0.0.1:3000;'));
  assert.ok(r.config.includes('gzip on;'));
  assert.ok(r.config.includes('map $http_upgrade $connection_upgrade'));
  assert.ok(r.config.includes('proxy_set_header Upgrade $http_upgrade;'));
  assert.equal(r.filename, 'app.example.com.conf');
  // balanced braces
  assert.equal((r.config.match(/\{/g) || []).length, (r.config.match(/\}/g) || []).length);
});

test('nginx: legacy http2 syntax option and no SSL when off', () => {
  const legacy = generateNginxConfig({ mode: 'proxy', serverName: 'a.com', upstream: 'http://127.0.0.1:8080', modernHttp2: false });
  assert.equal(legacy.ok, true);
  if (legacy.ok) {
    assert.ok(legacy.config.includes('listen 80;'));
    assert.ok(!legacy.config.includes('ssl_certificate'));
    assert.ok(!legacy.config.includes('listen 443'));
  }
  const mod = generateNginxConfig({ mode: 'proxy', serverName: 'a.com', upstream: 'http://127.0.0.1:8080', ssl: true, sslCert: '/c.pem', sslKey: '/k.pem', modernHttp2: false });
  assert.equal(mod.ok, true);
  if (mod.ok) {
    assert.ok(mod.config.includes('listen 443 ssl http2;'));
    assert.ok(!mod.config.includes('http2 on;'));
  }
});

test('nginx: static mode serves files from root and caches assets', () => {
  const r = generateNginxConfig({ mode: 'static', serverName: 'site.example.com', root: '/var/www/site', index: 'index.html', cacheStatic: true });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.config.includes('root /var/www/site;'));
  assert.ok(r.config.includes('index index.html;'));
  assert.ok(r.config.includes('try_files $uri $uri/ =404;'));
  assert.ok(r.config.includes('expires 30d;'));
  assert.ok(r.config.includes('location ~* \\.(?:css|js'));
});

test('nginx: SPA mode falls back to index.html and keeps it uncached', () => {
  const r = generateNginxConfig({ mode: 'spa', serverName: 'app.example.com', root: '/var/www/app' });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.config.includes('try_files $uri $uri/ /index.html;'));
  assert.ok(/location = \/index\.html[\s\S]*no-cache/.test(r.config));
});

test('nginx: optional body size, timeout and security headers', () => {
  const r = generateNginxConfig({ mode: 'proxy', serverName: 'api.example.com', upstream: 'https://backend.internal:8443', clientMaxBodySize: '50m', proxyTimeout: '120s', securityHeaders: false });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.config.includes('client_max_body_size 50m;'));
  assert.ok(r.config.includes('proxy_read_timeout 120s;'));
  assert.ok(r.config.includes('proxy_pass https://backend.internal:8443;'));
  assert.ok(!r.config.includes('X-Frame-Options'));
});

test('nginx: server_name catch-all, multiple names and invalid values', () => {
  const multi = generateNginxConfig({ mode: 'static', serverName: 'example.com www.example.com', root: '/srv/www' });
  assert.equal(multi.ok, true);
  if (multi.ok) assert.ok(multi.config.includes('server_name example.com www.example.com;'));
  assert.equal(generateNginxConfig({ mode: 'static', serverName: '', root: '/srv/www' }).ok, false);
  assert.equal(generateNginxConfig({ mode: 'static', serverName: 'bad domain!', root: '/srv/www' }).ok, false);
  assert.equal(generateNginxConfig({ mode: 'static', serverName: 'a.com', root: '' }).ok, false);
  assert.equal(generateNginxConfig({ mode: 'proxy', serverName: 'a.com', upstream: '' }).ok, false);
  assert.equal(generateNginxConfig({ mode: 'proxy', serverName: 'a.com', upstream: 'ftp://x' }).ok, false);
  assert.equal(generateNginxConfig({ mode: 'proxy', serverName: 'a.com', upstream: 'http://127.0.0.1:99999' }).ok, false);
  assert.equal(generateNginxConfig({ mode: 'proxy', serverName: 'a.com', upstream: 'http://127.0.0.1:3000', ssl: true }).ok, false);
  assert.equal(generateNginxConfig({ mode: 'proxy', serverName: 'a.com', upstream: 'http://127.0.0.1:3000', clientMaxBodySize: 'lots' }).ok, false);
});

test('nginx: validateUpstream parses scheme, host, port and path', () => {
  const ok = validateUpstream('http://127.0.0.1:3000/api');
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.scheme, 'http');
    assert.equal(ok.host, '127.0.0.1');
    assert.equal(ok.port, '3000');
    assert.equal(ok.path, '/api');
  }
  const implicit = validateUpstream('localhost:8080');
  assert.equal(implicit.ok, true);
  if (implicit.ok) assert.equal(implicit.url, 'http://localhost:8080');
  assert.equal(validateUpstream('').ok, false);
  assert.equal(validateUpstream('http://').ok, false);
});
import test from 'node:test';
import assert from 'node:assert/strict';
import { postmanToCurl, rawHttpToCurl, buildCurl, shellQuote } from '../src/lib/postman-curl.ts';

test('postman-to-curl: single request with bearer auth, JSON body and headers', () => {
  const req = {
    name: 'Create user',
    request: {
      method: 'POST',
      header: [{ key: 'Content-Type', value: 'application/json' }, { key: 'X-Skip', value: '1', disabled: true }],
      auth: { type: 'bearer', bearer: [{ key: 'token', value: 'tok_123' }] },
      body: { mode: 'raw', raw: '{"name":"Ada","role":"admin"}', options: { raw: { language: 'json' } } },
      url: { raw: 'https://api.example.com/v1/users?dry=1' },
    },
  };
  const r = postmanToCurl(JSON.stringify(req), { multiline: false });
  assert.equal(r.ok, true);
  assert.equal(r.count, 1);
  assert.match(r.curl, /^curl -X POST /);
  assert.ok(r.curl.includes("-H 'Content-Type: application/json'"));
  assert.ok(r.curl.includes("-H 'Authorization: Bearer tok_123'"));
  assert.ok(!r.curl.includes('X-Skip'));
  assert.ok(r.curl.includes(`--data-raw '{"name":"Ada","role":"admin"}'`));
  assert.ok(r.curl.endsWith("'https://api.example.com/v1/users?dry=1'"));
  assert.equal(r.warnings.length, 0);
});

test('postman-to-curl: collection with folders, variables and inherited auth', () => {
  const col = {
    info: { name: 'Demo', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
    auth: { type: 'bearer', bearer: [{ key: 'token', value: '{{token}}' }] },
    variable: [{ key: 'baseUrl', value: 'https://api.example.com' }, { key: 'token', value: 'abc' }],
    item: [
      {
        name: 'Users',
        item: [
          {
            name: 'List users',
            request: { method: 'GET', header: [], url: { raw: '{{baseUrl}}/users?limit={{limit}}' } },
          },
          {
            name: 'Delete user',
            request: { method: 'DELETE', header: [], url: '{{baseUrl}}/users/{{missing}}' },
          },
        ],
      },
      {
        name: 'Health',
        request: { method: 'GET', url: '{{baseUrl}}/health', header: [{ key: 'X-Key', value: 'k' }], auth: { type: 'noauth' } },
      },
    ],
  };
  const r = postmanToCurl(JSON.stringify(col), { multiline: false });
  assert.equal(r.ok, true);
  assert.equal(r.count, 3);
  assert.equal(r.commands[0].name, 'Users / List users');

  assert.ok(r.commands[0].curl.includes("'https://api.example.com/users?limit={{limit}}'"));
  assert.ok(r.commands[1].curl.includes('-X DELETE'));
  assert.ok(r.warnings.some((w) => /Unresolved variables: \{\{limit\}\}, \{\{missing\}\}|Unresolved variables: \{\{missing\}\}, \{\{limit\}\}/.test(w)));
  // noauth on Health overrides collection bearer
  assert.ok(r.commands[2].curl.includes("-H 'X-Key: k'"));
  assert.ok(!r.commands[2].curl.includes('Authorization'));
  // multiline output by default
  const multi = postmanToCurl(JSON.stringify(col));
  assert.ok(multi.curl.includes(' \\\n  '));
});

test('postman-to-curl: urlencoded, formdata and GraphQL bodies', () => {
  const urlencoded = {
    request: {
      method: 'POST', header: [], url: 'https://api.example.com/login',
      body: { mode: 'urlencoded', urlencoded: [{ key: 'user', value: 'ada' }, { key: 'pass', value: 'p w' }, { key: 'off', value: '1', disabled: true }] },
    },
  };
  const r1 = postmanToCurl(JSON.stringify(urlencoded), { multiline: false });
  assert.equal(r1.ok, true);
  assert.ok(r1.curl.includes("-H 'Content-Type: application/x-www-form-urlencoded'"));
  assert.ok(r1.curl.includes("--data-urlencode 'user=ada'"));
  assert.ok(r1.curl.includes("--data-urlencode 'pass=p w'"));
  assert.ok(!r1.curl.includes('off=1'));

  const formdata = {
    request: {
      method: 'POST', header: [], url: 'https://api.example.com/upload',
      body: { mode: 'formdata', formdata: [{ key: 'file', type: 'file', src: '/tmp/a.png' }, { key: 'note', value: 'hi', type: 'text' }] },
    },
  };
  const r2 = postmanToCurl(JSON.stringify(formdata), { multiline: false });
  assert.equal(r2.ok, true);
  assert.ok(r2.curl.includes("-F 'file=@/tmp/a.png'"));
  assert.ok(r2.curl.includes("-F 'note=hi'"));

  const gql = {
    request: {
      method: 'POST', header: [], url: 'https://api.example.com/graphql', auth: { type: 'apikey', apikey: [{ key: 'key', value: 'X-Api-Key' }, { key: 'value', value: 'secret' }, { key: 'in', value: 'header' }] },
      body: { mode: 'graphql', graphql: { query: 'query { me { id } }', variables: '{"a":1}' } },
    },
  };
  const r3 = postmanToCurl(JSON.stringify(gql), { multiline: false });
  assert.equal(r3.ok, true);
  assert.ok(r3.curl.includes("-H 'Content-Type: application/json'"));
  assert.ok(r3.curl.includes("-H 'X-Api-Key: secret'"));
  assert.ok(r3.curl.includes(`--data-raw '{"query":"query { me { id } }","variables":{"a":1}}'`));
});

test('postman-to-curl: basic auth and query API key', () => {
  const basic = { request: { method: 'GET', header: [], url: 'https://api.example.com/me', auth: { type: 'basic', basic: [{ key: 'username', value: 'ada' }, { key: 'password', value: 's3cret' }] } } };
  const rb = postmanToCurl(JSON.stringify(basic), { multiline: false });
  assert.equal(rb.ok, true);
  assert.ok(rb.curl.includes("-u 'ada:s3cret'"));
  assert.ok(!rb.curl.includes('-X GET'));
  assert.ok(!rb.curl.includes('Content-Type'));

  const qk = { request: { method: 'GET', header: [], url: 'https://api.example.com/me?x=1', auth: { type: 'apikey', apikey: [{ key: 'key', value: 'api_key' }, { key: 'value', value: 'k1' }, { key: 'in', value: 'query' }] } } };
  const rq = postmanToCurl(JSON.stringify(qk), { multiline: false });
  assert.equal(rq.ok, true);
  assert.ok(rq.curl.includes("'https://api.example.com/me?x=1&api_key=k1'"));
});

test('postman-to-curl: URL object without raw is rebuilt from host/path/query', () => {
  const req = { request: { method: 'GET', header: [], url: { protocol: 'https', host: ['api', 'example', 'com'], path: ['v1', 'items'], query: [{ key: 'page', value: '2' }, { key: 'skip', value: 'x', disabled: true }] } } };
  const r = postmanToCurl(JSON.stringify(req), { multiline: false });
  assert.equal(r.ok, true);
  assert.ok(r.curl.includes("'https://api.example.com/v1/items?page=2'"));
});

test('postman-to-curl: raw HTTP request parsing', () => {
  const raw = `POST /api/login HTTP/1.1
Host: api.example.com
Content-Type: application/json
X-Trace: abc

{"user":"ada"}`;
  const r = rawHttpToCurl(raw, { multiline: false });
  assert.equal(r.ok, true);
  assert.equal(r.count, 1);
  assert.equal(r.curl, `curl -X POST -H 'Content-Type: application/json' -H 'X-Trace: abc' --data-raw '{"user":"ada"}' 'https://api.example.com/api/login'`);

  const form = `POST /token HTTP/1.1
Host: auth.example.com:8080
Content-Type: application/x-www-form-urlencoded

grant_type=client_credentials&scope=a%20b`;
  const r2 = rawHttpToCurl(form, { multiline: false });
  assert.equal(r2.ok, true);
  assert.ok(r2.curl.startsWith("curl -X POST -H 'Content-Type: application/x-www-form-urlencoded'"));
  assert.ok(r2.curl.includes("--data-urlencode 'grant_type=client_credentials'"));
  assert.ok(r2.curl.includes("'http://auth.example.com:8080/token'"));

  assert.equal(rawHttpToCurl('').ok, false);
  assert.equal(rawHttpToCurl('Host: a.com\n\nbody').ok, false);
  assert.equal(rawHttpToCurl('GET / HTTP/1.1\nX-A: 1').ok, false);
});

test('postman-to-curl: shell quoting for bash and cmd, and error handling', () => {
  assert.equal(shellQuote("it's ok", 'bash'), `'it'\\''s ok'`);
  assert.equal(shellQuote('a\nb', 'bash'), `$'a\\nb'`);
  assert.equal(shellQuote('a "b" c', 'cmd'), `"a \\"b\\" c"`);

  const cmdReq = { request: { method: 'POST', header: [{ key: 'A', value: 'b' }], url: 'https://a.com/x', body: { mode: 'raw', raw: '{"a":1}' } } };
  const rc = postmanToCurl(JSON.stringify(cmdReq), { shell: 'cmd', multiline: true });
  assert.equal(rc.ok, true);
  assert.ok(rc.curl.includes(' ^\n  '));
  assert.ok(rc.curl.includes('--data-raw "{\\"a\\":1}"'));

  assert.equal(postmanToCurl('').ok, false);
  assert.equal(postmanToCurl('{bad json').ok, false);
  assert.equal(postmanToCurl('{"foo":1}').ok, false);
  assert.equal(postmanToCurl('{"item":[]}').ok, false);
});

test('postman-to-curl: buildCurl skips -X for GET and keeps single quotes in JSON', () => {
  const curl = buildCurl({ method: 'GET', url: 'https://a.com/', headers: [], body: { kind: 'none' }, auth: { type: 'none' } }, { multiline: false });
  assert.equal(curl, "curl 'https://a.com/'");
});
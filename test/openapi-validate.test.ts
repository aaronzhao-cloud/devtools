import test from 'node:test';
import assert from 'node:assert/strict';
import { validateOpenApi } from '../src/lib/openapi-validate.ts';

const GOOD_YAML = `openapi: 3.0.3
info:
  title: Demo API
  version: 1.0.0
servers:
  - url: https://api.example.com/v1
tags:
  - name: users
paths:
  /users/{id}:
    get:
      tags: [users]
      operationId: getUser
      summary: Get a user
      parameters:
        - name: id
          in: path
          required: true
          schema: { type: string }
      responses:
        '200':
          description: OK
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/User'
        '404':
          description: Not found
components:
  schemas:
    User:
      type: object
      required: [id, name]
      properties:
        id: { type: string }
        name: { type: string }
`;

test('openapi-validate: accepts a clean OpenAPI 3.0 document and lists operations', () => {
  const r = validateOpenApi(GOOD_YAML);
  assert.equal(r.ok, true, r.errors.map((e) => e.message).join('; '));
  assert.equal(r.spec, 'openapi-3.0');
  assert.equal(r.title, 'Demo API');
  assert.equal(r.stats.paths, 1);
  assert.equal(r.stats.operations, 1);
  assert.equal(r.stats.schemas, 1);
  assert.equal(r.stats.refs, 1);
  assert.deepEqual(r.operations.map((o) => [o.method, o.path, o.operationId]), [['GET', '/users/{id}', 'getUser']]);
  assert.equal(r.warnings.length, 0);
});

test('openapi-validate: catches structural errors with JSON-pointer paths', () => {
  const bad = `openapi: 3.0.3
info:
  title: Bad API
paths:
  users/{id}:
    get:
      operationId: dup
      parameters:
        - name: id
          in: path
      responses:
        '200':
          content: {}
        'abc':
          description: x
    post:
      operationId: dup
      responses: {}
components:
  schemas:
    User:
      type: object
      required: [id, name]
      properties:
        id: { type: strin }
        tags: { type: array }
        ref: { $ref: '#/components/schemas/Missing' }
`;
  const r = validateOpenApi(bad);
  assert.equal(r.ok, false);
  const msgs = r.errors.map((e) => `${e.path} :: ${e.message}`).join('\n');
  assert.match(msgs, /info\.version is required/);
  assert.match(msgs, /Path "users\/\{id\}" must start with a slash/);
  assert.match(msgs, /Path parameter "id" must set required: true/);
  assert.match(msgs, /Response 200 is missing the required description/);
  assert.match(msgs, /Invalid response key "abc"/);
  assert.match(msgs, /Duplicate operationId "dup"/);
  assert.match(msgs, /responses is empty/);
  assert.match(msgs, /Invalid schema type "strin"/);
  assert.match(msgs, /Broken reference "#\/components\/schemas\/Missing"/);
  const warns = r.warnings.map((w) => w.message).join('\n');
  assert.match(warns, /Array schema has no items/);
  assert.match(warns, /Required property "name" is not listed in properties/);
});

test('openapi-validate: validates Swagger 2.0 documents and JSON input', () => {
  const doc = {
    swagger: '2.0',
    info: { title: 'Legacy', version: '1.0' },
    host: 'api.example.com',
    basePath: '/v1',
    schemes: ['https'],
    paths: {
      '/pets': {
        get: {
          parameters: [{ name: 'limit', in: 'query', type: 'integer' }],
          responses: { '200': { description: 'ok', schema: { $ref: '#/definitions/Pet' } } },
        },
      },
    },
    definitions: { Pet: { type: 'object', properties: { id: { type: 'integer' } } } },
  };
  const r = validateOpenApi(JSON.stringify(doc));
  assert.equal(r.ok, true, r.errors.map((e) => e.message).join('; '));
  assert.equal(r.spec, 'swagger-2.0');
  assert.equal(r.format, 'json');
});

test('openapi-validate: security schemes and requirements are cross-checked', () => {
  const doc = `openapi: 3.0.3
info: { title: Secured, version: 1.0.0 }
servers: [{ url: https://api.example.com }]
security:
  - bearerAuth: []
paths:
  /me:
    get:
      security:
        - missingScheme: []
      responses:
        '200': { description: OK }
components:
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
    brokenKey:
      type: apiKey
`;
  const r = validateOpenApi(doc);
  assert.equal(r.ok, false);
  const msgs = r.errors.map((e) => e.message).join('\n');
  assert.match(msgs, /references "missingScheme", which is not defined/);
  assert.match(msgs, /apiKey scheme needs name/);
});

test('openapi-validate: reports YAML and JSON syntax errors with positions', () => {
  const yamlErr = validateOpenApi('openapi: 3.0.0\ninfo: [unclosed');
  assert.equal(yamlErr.ok, false);
  assert.equal(yamlErr.parsed, false);
  assert.match(yamlErr.errors[0].message, /YAML syntax error/);
  const jsonErr = validateOpenApi('{\n  "openapi": "3.0.0",\n  "info": {\n}');
  assert.equal(jsonErr.ok, false);
  assert.match(jsonErr.errors[0].message, /JSON syntax error/);
  assert.match(jsonErr.errors[0].message, /line 4/);
});

test('openapi-validate: OpenAPI 3.1 nullable types and missing paths are accepted with notes', () => {
  const doc = `openapi: 3.1.0
info: { title: Hook API, version: 1.0.0 }
webhooks:
  newPet:
    post:
      responses:
        '200': { description: OK }
components:
  schemas:
    Pet:
      type: object
      properties:
        name: { type: [string, 'null'] }
`;
  const r = validateOpenApi(doc);
  assert.equal(r.ok, true, r.errors.map((e) => e.message).join('; '));
  assert.equal(r.spec, 'openapi-3.1');
  assert.match(r.warnings.map((w) => w.message).join(' '), /No paths object/);
  // 3.0 rejects type: null
  const v30 = validateOpenApi(`openapi: 3.0.3
info: { title: X, version: 1.0.0 }
paths:
  /x:
    get:
      responses:
        '200':
          description: ok
          content:
            application/json:
              schema: { type: 'null' }
`);
  assert.equal(v30.ok, false);
  assert.match(v30.errors.map((e) => e.message).join(' '), /only valid in OpenAPI 3.1/);
});

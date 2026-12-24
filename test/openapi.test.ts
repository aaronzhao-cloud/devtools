import test from 'node:test';
import assert from 'node:assert/strict';
import { parse as parseYaml } from 'yaml';
import { convertJsonToOpenApi, inferSchema, validateOpenApiDoc } from '../src/lib/openapi.ts';

const SAMPLE = JSON.stringify({
  id: 42,
  name: 'Alice',
  email: 'alice@example.com',
  score: 9.5,
  active: true,
  createdAt: '2025-01-02T10:30:00Z',
  birthday: '1990-05-01',
  website: 'https://example.com',
  address: { city: 'Shenzhen', zip: null },
  tags: ['vip', 'beta'],
  orders: [{ orderId: 'A1', total: 12.5 }, { orderId: 'A2', total: 3 }],
  meta: null,
});

test('inferSchema: object fields, formats, nested objects, arrays and nullability', () => {
  const s = inferSchema(JSON.parse(SAMPLE));
  assert.equal(s.type, 'object');
  const p = s.properties!;
  assert.equal(p.id.type, 'integer');
  assert.equal(p.id.format, 'int32');
  assert.equal(p.email.format, 'email');
  assert.equal(p.score.type, 'number');
  assert.equal(p.active.type, 'boolean');
  assert.equal(p.createdAt.format, 'date-time');
  assert.equal(p.birthday.format, 'date');
  assert.equal(p.website.format, 'uri');
  assert.equal(p.address.type, 'object');
  assert.equal(p.address.properties!.zip.type, 'null');
  assert.equal(p.tags.type, 'array');
  assert.equal(p.tags.items!.type, 'string');
  assert.equal(p.orders.items!.type, 'object');
  assert.equal(p.meta.type, 'null');
  assert.ok(s.required!.includes('id'));
  assert.ok(!s.required!.includes('meta'), 'null fields should not be required');
});

test('inferSchema: merges arrays of objects (optional keys nullable, int+float→number)', () => {
  const s = inferSchema([{ a: 1, b: 'x' }, { a: 2.5, c: true }]);
  assert.equal(s.type, 'array');
  const item = s.items!;
  assert.equal(item.properties!.a.type, 'number');
  assert.equal(item.properties!.b.nullable, true);
  assert.equal(item.properties!.c.nullable, true);
  assert.deepEqual(item.required, ['a']);
});

test('inferSchema: conflicting primitive types become oneOf', () => {
  const s = inferSchema([{ v: 1 }, { v: 'one' }]);
  const v = s.items!.properties!.v;
  assert.ok(v.oneOf && v.oneOf.length === 2);
});

test('OpenAPI 3.0 YAML: valid YAML, refs, path, method and operationId', () => {
  const r = convertJsonToOpenApi(SAMPLE, { title: 'Users API', version: '2.1.0', path: 'users', method: 'POST', operationId: 'createUser', modelName: 'user profile', format: 'yaml', specVersion: '3.0' });
  assert.equal(r.ok, true);
  const doc: any = parseYaml(r.output);
  assert.equal(doc.openapi, '3.0.3');
  assert.equal(doc.info.title, 'Users API');
  assert.equal(doc.info.version, '2.1.0');
  const op = doc.paths['/users'].post;
  assert.equal(op.operationId, 'createUser');
  assert.equal(op.responses['200'].content['application/json'].schema.$ref, '#/components/schemas/UserProfile');
  assert.equal(op.requestBody.content['application/json'].schema.$ref, '#/components/schemas/UserProfile');
  assert.equal(doc.components.schemas.UserProfile.type, 'object');
  assert.equal(doc.components.schemas.UserProfile.properties.email.format, 'email');
  assert.deepEqual(validateOpenApiDoc(doc), []);
  assert.match(r.output, /^openapi: 3\.0\.3/m);
  assert.match(r.output, /operationId: createUser/);
});

test('OpenAPI 3.0 JSON: GET has no requestBody and output parses as JSON', () => {
  const r = convertJsonToOpenApi('[{"id":1,"title":"a"}]', { format: 'json', modelName: 'posts', path: '/posts' });
  assert.equal(r.ok, true);
  const doc: any = JSON.parse(r.output);
  assert.equal(doc.openapi, '3.0.3');
  assert.equal(doc.paths['/posts'].get.responses['200'].content['application/json'].schema.$ref, '#/components/schemas/Posts');
  assert.equal(doc.paths['/posts'].get.requestBody, undefined);
  const root = doc.components.schemas.Posts;
  assert.equal(root.type, 'array');
  assert.equal(root.items.type, 'object');
  assert.deepEqual(root.items.required, ['id', 'title']);
});

test('Swagger 2.0: definitions, body parameter, nullable removed, still valid YAML', () => {
  const r = convertJsonToOpenApi(SAMPLE, { specVersion: '2.0', method: 'put', path: '/users/{id}', modelName: 'User', format: 'yaml' });
  assert.equal(r.ok, true);
  const doc: any = parseYaml(r.output);
  assert.equal(doc.swagger, '2.0');
  const op = doc.paths['/users/{id}'].put;
  assert.equal(op.responses['200'].schema.$ref, '#/definitions/User');
  assert.equal(op.parameters[0].in, 'body');
  assert.equal(op.parameters[0].schema.$ref, '#/definitions/User');
  const def = doc.definitions.User;
  assert.equal(def.properties.name.type, 'string');
  assert.deepEqual(def.properties.address.properties.zip, {});
  assert.deepEqual(def.properties.meta, {});
  assert.deepEqual(validateOpenApiDoc(doc), []);
  assert.doesNotMatch(r.output, /nullable/);
});

test('errors: empty, invalid JSON, scalar root, bad method and path with spaces', () => {
  assert.match(convertJsonToOpenApi('').error!, /Paste a JSON/);
  assert.match(convertJsonToOpenApi('{oops').error!, /Invalid JSON/);
  assert.match(convertJsonToOpenApi('42').error!, /object or an array/);
  assert.match(convertJsonToOpenApi('[]', { method: 'fetch' }).error!, /not supported/);
  assert.ok(convertJsonToOpenApi('[]', { method: 'fetch' }).error!.includes('get'));
  assert.match(convertJsonToOpenApi('{"a":1}', { path: '/a b' }).error!, /spaces/);
});

test('empty array and empty object still produce a schema', () => {
  const a = convertJsonToOpenApi('[]', { format: 'json' });
  assert.equal(a.ok, true);
  const doc: any = JSON.parse(a.output);
  assert.equal(doc.components.schemas.Item.type, 'array');
  assert.deepEqual(doc.components.schemas.Item.items, {});
  const b = convertJsonToOpenApi('{}', { format: 'json' });
  assert.equal(b.ok, true);
  const doc2: any = JSON.parse(b.output);
  assert.equal(doc2.components.schemas.Item.type, 'object');
  assert.deepEqual(doc2.components.schemas.Item.properties, {});
});

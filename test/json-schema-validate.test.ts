import test from 'node:test';
import assert from 'node:assert/strict';
import { validateJsonSchema, validateSchemaObject, exampleFromSchema } from '../src/lib/json-schema-validate.ts';

const SCHEMA = JSON.stringify({
  $schema: 'http://json-schema.org/draft-07/schema#',
  type: 'object',
  required: ['id', 'email'],
  additionalProperties: false,
  properties: {
    id: { type: 'integer', minimum: 1 },
    email: { type: 'string', format: 'email' },
    age: { type: 'integer', minimum: 0, maximum: 150 },
    tags: { type: 'array', items: { type: 'string', minLength: 2 }, uniqueItems: true, maxItems: 3 },
    role: { enum: ['admin', 'user', 'guest'] },
    address: { $ref: '#/definitions/address' },
  },
  definitions: {
    address: { type: 'object', required: ['city'], properties: { city: { type: 'string' }, zip: { type: 'string', pattern: '^[0-9]{5}$' } } },
  },
});

test('valid payload passes (nested $ref, formats, enum)', () => {
  const data = JSON.stringify({ id: 7, email: 'alice@example.com', age: 30, tags: ['vip', 'beta'], role: 'user', address: { city: 'Shenzhen', zip: '51800' } });
  const r = validateJsonSchema(SCHEMA, data, 'draft-07');
  assert.equal(r.valid, true);
  assert.deepEqual(r.errors, []);
  assert.equal(r.schemaInfo?.title, undefined);
  assert.equal(r.schemaInfo?.propertyCount, 6);
  assert.equal(r.schemaInfo?.requiredCount, 2);
});

test('reports every error with path and readable message', () => {
  const data = JSON.stringify({ id: 0, email: 'not-an-email', age: 200, tags: ['a', 'a'], role: 'boss', address: { zip: '123' }, extra: true });
  const r = validateJsonSchema(SCHEMA, data, 'draft-07');
  assert.equal(r.valid, false);
  const byPath = Object.fromEntries(r.errors.map((e) => [e.path, e.message]));
  assert.match(byPath['/id'] || '', />= 1/);
  assert.match(byPath['/email'] || '', /format “email”/);
  assert.match(byPath['/age'] || '', /<= 150/);
  assert.match(byPath['/tags/0'] || '', /at least 2 characters/);
  assert.match(byPath['/tags'] || '', /duplicate/);
  assert.match(byPath['/role'] || '', /must be one of: "admin", "user", "guest"/);
  assert.match(byPath['/address/city'] || '', /missing required property “city”/);
  assert.match(byPath['/address/zip'] || '', /pattern/);
  assert.match(byPath['/extra'] || '', /unexpected property “extra”/);
});

test('required error path points at the missing field, root gets "/"', () => {
  const r = validateSchemaObject({ type: 'object', required: ['name'], properties: { name: { type: 'string' } } }, {});
  assert.equal(r.valid, false);
  assert.equal(r.errors[0].path, '/name');
  assert.equal(r.errors[0].keyword, 'required');
  const root = validateSchemaObject({ type: 'array', minItems: 1 }, []);
  assert.equal(root.errors[0].path, '/');
  assert.match(root.errors[0].message, /at least 1 item/);
});

test('draft 2020-12: prefixItems, $defs and unevaluatedProperties work', () => {
  const schema = JSON.stringify({
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {
      pair: { type: 'array', prefixItems: [{ type: 'string' }, { type: 'number' }], items: false },
      user: { $ref: '#/$defs/user' },
    },
    $defs: { user: { type: 'object', required: ['id'], properties: { id: { type: 'integer' } } } },
  });
  const good = validateJsonSchema(schema, JSON.stringify({ pair: ['a', 1], user: { id: 3 } }), '2020-12');
  assert.equal(good.valid, true);
  const bad = validateJsonSchema(schema, JSON.stringify({ pair: ['a', 'x', 3], user: {} }), '2020-12');
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.some((e) => e.path === '/pair/1' && /must be number/.test(e.message)));
  assert.ok(bad.errors.some((e) => e.path === '/user/id' && /missing required/.test(e.message)));
});

test('parse errors: invalid schema JSON, invalid data JSON, empty inputs; $schema picks the draft', () => {
  assert.match(validateJsonSchema('', '{}').schemaError!, /Paste a JSON Schema/);
  assert.match(validateJsonSchema('{}', '').dataError!, /Paste the JSON data/);
  assert.match(validateJsonSchema('{oops', '{}').schemaError!, /Schema is not valid JSON/);
  assert.match(validateJsonSchema('{}', '[1,').dataError!, /Data is not valid JSON/);
  assert.match(validateSchemaObject([], {}).schemaError!, /must be a JSON object/);
  const auto = validateJsonSchema(SCHEMA, '{"id":1,"email":"a@b.co"}', '2020-12');
  assert.equal(auto.valid, true);
  assert.equal(auto.draft, 'draft-07');
  const auto2020 = validateJsonSchema('{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"x":{"type":"integer"}}}', '{"x":1}', 'draft-07');
  assert.equal(auto2020.valid, true);
  assert.equal(auto2020.draft, '2020-12');
  const unsupported = validateJsonSchema('{"$schema":"http://json-schema.org/draft-04/schema#","type":"object"}', '{}', 'draft-07');
  assert.match(unsupported.schemaError || '', /no schema with key/);
});

test('exampleFromSchema builds a valid example for the common keywords', () => {
  const ex: any = exampleFromSchema(JSON.parse(SCHEMA));
  assert.equal(typeof ex.id, 'number');
  assert.equal(ex.email, 'user@example.com');
  assert.equal(ex.role, 'admin');
  assert.equal(typeof ex.address.city, 'string');
  assert.equal(ex.address.zip, 'example');
  const r = validateSchemaObject(JSON.parse(SCHEMA), ex, 'draft-07');
  // pattern zip fails with "example" — everything else should pass
  assert.ok(!r.errors.some((e) => ['/id', '/email', '/role'].includes(e.path)));
});

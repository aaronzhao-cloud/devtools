import test from 'node:test';
import assert from 'node:assert/strict';
import { bcryptHash, bcryptVerify, bcryptLooksValid } from '../src/lib/security-tools.ts';

test('bcrypt: hashes with a $2b$ prefix, cost and 60 chars, and verifies', async () => {
  const r = await bcryptHash('correct horse', 4);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.match(r.value, /^\$2[aby]\$04\$[./A-Za-z0-9]{53}$/);
  assert.equal(r.value.length, 60);
  assert.equal(bcryptLooksValid(r.value), true);
  assert.equal(await bcryptVerify('correct horse', r.value), true);
  assert.equal(await bcryptVerify('wrong horse', r.value), false);
});

test('bcrypt: same password hashes differently (random salt)', async () => {
  const a = await bcryptHash('pw', 4);
  const b = await bcryptHash('pw', 4);
  assert.equal(a.ok && b.ok, true);
  if (a.ok && b.ok) {
    assert.notEqual(a.value, b.value);
    assert.equal(await bcryptVerify('pw', a.value), true);
    assert.equal(await bcryptVerify('pw', b.value), true);
  }
});

test('bcrypt: matches the standard OpenBSD bcrypt test vector (via bcryptjs)', async () => {
  const bcrypt = (await import('bcryptjs')).default;
  const out = await bcrypt.hash('', '$2a$06$DCq7YPn5Rq63x1Lad4cll.');
  assert.equal(out, '$2a$06$DCq7YPn5Rq63x1Lad4cll.TV4S6ytwfsfvkgY8jIucDrjc8deX1s.');
  assert.equal(await bcrypt.compare('', out), true);
});

test('bcrypt: an explicit salt makes hashing deterministic and verifiable', async () => {
  const salt = '$2a$04$abcdefghijklmnopqrstuu';
  const a = await bcryptHash('password', 4, salt);
  const b = await bcryptHash('password', 4, salt);
  assert.equal(a.ok && b.ok, true);
  if (a.ok && b.ok) {
    assert.equal(a.value, b.value);
    assert.match(a.value, /^\$2a\$04\$/);
    assert.equal(await bcryptVerify('password', a.value), true);
  }
});

test('bcrypt: validates password length, empty password and cost range', async () => {
  assert.equal((await bcryptHash('', 4)).ok, false);
  assert.equal((await bcryptHash('secret', 3)).ok, false);
  assert.equal((await bcryptHash('secret', 16)).ok, false);
  assert.equal((await bcryptHash('secret', 4.5)).ok, false);
  const long = await bcryptHash('a'.repeat(73), 4);
  assert.equal(long.ok, false);
  if (!long.ok) assert.match(long.message, /72 bytes/);
  assert.equal((await bcryptHash('你好世界', 4)).ok, true); // 12 bytes, under the limit
});

test('bcrypt: verify returns false for malformed hashes and empty password', async () => {
  assert.equal(await bcryptVerify('x', 'not-a-hash'), false);
  assert.equal(await bcryptVerify('x', ''), false);
  assert.equal(await bcryptVerify('', '$2b$04$FnHuRISCvgBYcp7aI2DiJeeH/u87fA08ipqe2jKFVPG7JmSMisb2S'), false);
  assert.equal(bcryptLooksValid('$2b$04$short'), false);
});

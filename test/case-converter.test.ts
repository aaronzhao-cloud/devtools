import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertCase, convertCaseLines, CASE_STYLES } from '../src/lib/converters.ts';

test('new case styles work', () => {
  assert.equal(convertCase('hello world', 'train'), 'Hello-World');
  assert.equal(convertCase('hello world', 'alternating'), 'HeLlO WoRlD');
  assert.equal(convertCase('Hello World', 'inverse'), 'hELLO wORLD');
});

test('convertCaseLines preserves line breaks', () => {
  assert.equal(convertCaseLines('user profile\n\norder id', 'snake'), 'user_profile\n\norder_id');
  assert.equal(convertCaseLines('userID-number\nHTTPServerConfig', 'kebab'), 'user-id-number\nhttp-server-config');
});

test('CASE_STYLES now has 14 styles and all return strings', () => {
  assert.equal(CASE_STYLES.length, 14);
  for (const s of CASE_STYLES) assert.equal(typeof convertCase('userID-number', s.id), 'string');
});

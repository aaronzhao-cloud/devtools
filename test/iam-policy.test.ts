import test from 'node:test';
import assert from 'node:assert/strict';
import { generateIamPolicy, validateStatements, buildIamPolicy, IAM_SERVICES, IAM_PRESETS, IAM_SERVICE_MAP, groupActionsByService } from '../src/lib/iam-policy.ts';

test('iam-policy: generates a valid single-action policy (string action/resource)', () => {
  const r = generateIamPolicy([{ effect: 'Allow', actions: ['s3:GetObject'], resources: ['arn:aws:s3:::my-bucket/*'] }]);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.policy, {
    Version: '2012-10-17',
    Statement: [{ Effect: 'Allow', Action: 's3:GetObject', Resource: 'arn:aws:s3:::my-bucket/*' }],
  });
  assert.equal(r.warnings.length, 0);
  assert.equal(r.statementCount, 1);
});

test('iam-policy: multiple actions and resources become arrays, duplicates removed', () => {
  const r = generateIamPolicy([{
    effect: 'Allow',
    actions: ['s3:GetObject', 's3:PutObject', 's3:GetObject'],
    resources: ['arn:aws:s3:::my-bucket', 'arn:aws:s3:::my-bucket/*', 'arn:aws:s3:::my-bucket'],
  }]);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const st = (r.policy!.Statement as any[])[0];
  assert.deepEqual(st.Action, ['s3:GetObject', 's3:PutObject']);
  assert.deepEqual(st.Resource, ['arn:aws:s3:::my-bucket', 'arn:aws:s3:::my-bucket/*']);
});

test('iam-policy: condition block is emitted with the right operator/key nesting', () => {
  const r = generateIamPolicy([{
    effect: 'Deny',
    actions: ['s3:GetObject'],
    resources: ['arn:aws:s3:::my-bucket/*'],
    condition: { operator: 'Bool', key: 'aws:SecureTransport', values: ['FALSE'] },
  }]);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const st = (r.policy!.Statement as any[])[0];
  assert.equal(st.Effect, 'Deny');
  assert.deepEqual(st.Condition, { Bool: { 'aws:SecureTransport': ['false'] } });
});

test('iam-policy: validates bad action, bad ARN, wildcard warnings and placeholders', () => {
  const bad = generateIamPolicy([{ effect: 'Allow', actions: ['not-an-action'], resources: ['nope'] }]);
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /not a valid action/.test(e)));
  assert.ok(bad.errors.some((e) => /not a valid ARN/.test(e)));

  const empty = generateIamPolicy([{ effect: 'Allow', actions: [], resources: [] }]);
  assert.equal(empty.ok, false);
  assert.ok(empty.errors.some((e) => /at least one action/.test(e)));
  assert.ok(empty.errors.some((e) => /at least one resource/.test(e)));

  const broad = generateIamPolicy([{ effect: 'Allow', actions: ['s3:*'], resources: ['*'] }]);
  assert.equal(broad.ok, true);
  if (broad.ok) {
    assert.ok(broad.warnings.some((w) => /wildcard action/.test(w)));
    assert.ok(broad.warnings.some((w) => /resource \*/.test(w)));
  }

  const placeholder = generateIamPolicy([{ effect: 'Allow', actions: ['dynamodb:GetItem'], resources: ['arn:aws:dynamodb:us-east-1:123456789012:table/t'] }]);
  assert.equal(placeholder.ok, true);
  if (placeholder.ok) assert.ok(placeholder.warnings.some((w) => /placeholder account/.test(w)));
});

test('iam-policy: unknown action in a known service warns but stays valid; Bool condition validation', () => {
  const r = generateIamPolicy([{ effect: 'Allow', actions: ['s3:GetObject', 's3:TotallyMadeUp'], resources: ['arn:aws:s3:::b/*'] }]);
  assert.equal(r.ok, true);
  if (r.ok) assert.ok(r.warnings.some((w) => /not in the local action list/.test(w)));

  const badCond = generateIamPolicy([{ effect: 'Allow', actions: ['s3:GetObject'], resources: ['arn:aws:s3:::b/*'], condition: { operator: 'Bool', key: 'aws:SecureTransport', values: ['yes'] } }]);
  assert.equal(badCond.ok, false);
  if (!badCond.ok) assert.ok(badCond.errors.some((e) => /Bool condition values/.test(e)));

  const dup = validateStatements([
    { effect: 'Allow', actions: ['s3:GetObject'], resources: ['arn:aws:s3:::b/*'] },
    { effect: 'Allow', actions: ['s3:GetObject'], resources: ['arn:aws:s3:::b/*'] },
  ]);
  assert.equal(dup.errors.length, 0);
  assert.ok(dup.warnings.some((w) => /duplicates statement 1/.test(w)));
});

test('iam-policy: presets all generate valid policies and the catalog is consistent', () => {
  assert.ok(IAM_SERVICES.length >= 15);
  for (const p of IAM_PRESETS) {
    const r = generateIamPolicy(p.statements);
    assert.equal(r.ok, true, `preset ${p.id} should be valid`);
  }
  const ret = generateIamPolicy([{ effect: 'Allow', actions: ['logs:CreateLogStream'], resources: ['*'] }]);
  assert.equal(ret.ok, true);
  for (const svc of IAM_SERVICES) {
    assert.ok(IAM_SERVICE_MAP[svc.prefix], `service map has ${svc.prefix}`);
    assert.ok(svc.actions.length >= 3);
    assert.ok(svc.resourceTemplate.startsWith('arn:aws:'));
  }
  assert.deepEqual(groupActionsByService(['s3:GetObject', 's3:PutObject', 'logs:PutLogEvents']), { s3: ['GetObject', 'PutObject'], logs: ['PutLogEvents'] });
});

function OFFER_PRESET() {
  return { effect: 'Allow' as const, actions: ['logs:CreateLogStream'], resources: ['*'] };
}

test('iam-policy: buildIamPolicy always returns Version 2012-10-17', () => {
  const pol = buildIamPolicy([{ effect: 'Allow', actions: ['ec2:DescribeInstances'], resources: ['*'] }]);
  assert.equal(pol.Version, '2012-10-17');
  assert.equal((pol.Statement as any[]).length, 1);
});
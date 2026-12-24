// AWS IAM policy generator: curated action catalog + least-privilege validation + JSON policy output.

export type IamService = {
  prefix: string; // e.g. "s3"
  name: string;  // e.g. "S3"
  resourceHint: string;
  resourceTemplate: string;
  actions: Array<{ action: string; label: string }>;
};

export type IamCondition = { operator: string; key: string; values: string[] };

export type IamStatementInput = {
  effect?: 'Allow' | 'Deny';
  actions: string[]; // e.g. ["s3:GetObject"] or ["s3:Get*"] / ["s3:*"]
  resources: string[];
  condition?: IamCondition | null;
};

export type IamPolicyResult = {
  ok: boolean;
  policy: Record<string, unknown> | null;
  json: string;
  errors: string[];
  warnings: string[];
  statementCount: number;
};

export const IAM_CONDITION_OPERATORS = [
  'StringEquals', 'StringNotEquals', 'StringLike', 'StringNotLike',
  'ArnEquals', 'ArnLike', 'ArnNotLike',
  'IpAddress', 'NotIpAddress',
  'Bool', 'DateLessThan', 'DateGreaterThan',
  'NumericLessThan', 'NumericLessThanEquals',
] as const;

export const IAM_CONDITION_KEYS = [
  'aws:SecureTransport',
  'aws:SourceIp',
  'aws:SourceVpc',
  'aws:SourceVpce',
  'aws:RequestedRegion',
  'aws:PrincipalArn',
  'aws:PrincipalOrgID',
  'aws:PrincipalTag/team',
  'aws:ResourceTag/environment',
  'aws:MultiFactorAuthPresent',
  'aws:SourceArn',
  'aws:UserAgent',
  's3:prefix',
  's3:x-amz-acl',
] as const;

export const IAM_SERVICES: IamService[] = [
  {
    prefix: 's3', name: 'S3', resourceHint: 'Bucket objects: arn:aws:s3:::bucket/*  •  Bucket: arn:aws:s3:::bucket',
    resourceTemplate: 'arn:aws:s3:::my-bucket/*',
    actions: [
      { action: 'GetObject', label: 'Read an object' },
      { action: 'PutObject', label: 'Upload / overwrite an object' },
      { action: 'DeleteObject', label: 'Delete an object' },
      { action: 'ListBucket', label: 'List objects in a bucket' },
      { action: 'GetBucketLocation', label: 'Get bucket region' },
      { action: 'ListAllMyBuckets', label: 'List all buckets' },
      { action: 'PutObjectAcl', label: 'Change object permissions' },
      { action: 'GetObjectAttributes', label: 'Read object metadata' },
      { action: 'RestoreObject', label: 'Restore archived object' },
    ],
  },
  {
    prefix: 'dynamodb', name: 'DynamoDB', resourceHint: 'Table: arn:aws:dynamodb:REGION:ACCOUNT:table/NAME  •  Index: …/index/NAME',
    resourceTemplate: 'arn:aws:dynamodb:us-east-1:123456789012:table/my-table',
    actions: [
      { action: 'GetItem', label: 'Read one item' },
      { action: 'PutItem', label: 'Write one item' },
      { action: 'UpdateItem', label: 'Update one item' },
      { action: 'DeleteItem', label: 'Delete one item' },
      { action: 'Query', label: 'Query by partition key' },
      { action: 'Scan', label: 'Scan the table' },
      { action: 'BatchGetItem', label: 'Batch read' },
      { action: 'BatchWriteItem', label: 'Batch write' },
      { action: 'DescribeTable', label: 'Describe table' },
      { action: 'ConditionCheckItem', label: 'Conditional check' },
    ],
  },
  {
    prefix: 'lambda', name: 'Lambda', resourceHint: 'Function: arn:aws:lambda:REGION:ACCOUNT:function:NAME',
    resourceTemplate: 'arn:aws:lambda:us-east-1:123456789012:function:my-function',
    actions: [
      { action: 'InvokeFunction', label: 'Invoke function' },
      { action: 'GetFunction', label: 'Read function config' },
      { action: 'ListFunctions', label: 'List functions' },
      { action: 'UpdateFunctionCode', label: 'Deploy new code' },
      { action: 'UpdateFunctionConfiguration', label: 'Change settings' },
      { action: 'CreateFunction', label: 'Create function' },
      { action: 'DeleteFunction', label: 'Delete function' },
      { action: 'GetFunctionConfiguration', label: 'Read function settings' },
    ],
  },
  {
    prefix: 'logs', name: 'CloudWatch Logs', resourceHint: 'Log group: arn:aws:logs:REGION:ACCOUNT:log-group:NAME:*',
    resourceTemplate: 'arn:aws:logs:us-east-1:123456789012:log-group:/aws/lambda/my-function:*',
    actions: [
      { action: 'CreateLogGroup', label: 'Create log group' },
      { action: 'CreateLogStream', label: 'Create log stream' },
      { action: 'PutLogEvents', label: 'Write log events' },
      { action: 'GetLogEvents', label: 'Read log events' },
      { action: 'FilterLogEvents', label: 'Search log events' },
      { action: 'DescribeLogGroups', label: 'List log groups' },
      { action: 'DescribeLogStreams', label: 'List log streams' },
    ],
  },
  {
    prefix: 'ec2', name: 'EC2', resourceHint: 'Instance: arn:aws:ec2:REGION:ACCOUNT:instance/i-xxx  •  Many EC2 read actions use "*".',
    resourceTemplate: 'arn:aws:ec2:us-east-1:123456789012:instance/i-0123456789abcdef0',
    actions: [
      { action: 'DescribeInstances', label: 'Describe instances' },
      { action: 'RunInstances', label: 'Launch instances' },
      { action: 'StartInstances', label: 'Start instances' },
      { action: 'StopInstances', label: 'Stop instances' },
      { action: 'TerminateInstances', label: 'Terminate instances' },
      { action: 'DescribeImages', label: 'Describe AMIs' },
      { action: 'CreateTags', label: 'Tag resources' },
      { action: 'DescribeSecurityGroups', label: 'Describe security groups' },
      { action: 'DescribeVolumes', label: 'Describe volumes' },
    ],
  },
  {
    prefix: 'sqs', name: 'SQS', resourceHint: 'Queue: arn:aws:sqs:REGION:ACCOUNT:QUEUE',
    resourceTemplate: 'arn:aws:sqs:us-east-1:123456789012:my-queue',
    actions: [
      { action: 'SendMessage', label: 'Send message' },
      { action: 'ReceiveMessage', label: 'Receive message' },
      { action: 'DeleteMessage', label: 'Delete message' },
      { action: 'GetQueueAttributes', label: 'Read queue attributes' },
      { action: 'GetQueueUrl', label: 'Resolve queue URL' },
      { action: 'PurgeQueue', label: 'Purge queue' },
    ],
  },
  {
    prefix: 'sns', name: 'SNS', resourceHint: 'Topic: arn:aws:sns:REGION:ACCOUNT:TOPIC',
    resourceTemplate: 'arn:aws:sns:us-east-1:123456789012:my-topic',
    actions: [
      { action: 'Publish', label: 'Publish message' },
      { action: 'Subscribe', label: 'Subscribe endpoint' },
      { action: 'ListTopics', label: 'List topics' },
      { action: 'CreateTopic', label: 'Create topic' },
      { action: 'GetTopicAttributes', label: 'Read topic attributes' },
    ],
  },
  {
    prefix: 'secretsmanager', name: 'Secrets Manager', resourceHint: 'Secret: arn:aws:secretsmanager:REGION:ACCOUNT:secret:NAME-*',
    resourceTemplate: 'arn:aws:secretsmanager:us-east-1:123456789012:secret:prod/db-*',
    actions: [
      { action: 'GetSecretValue', label: 'Read secret value' },
      { action: 'DescribeSecret', label: 'Read secret metadata' },
      { action: 'PutSecretValue', label: 'Update secret value' },
      { action: 'CreateSecret', label: 'Create secret' },
      { action: 'ListSecrets', label: 'List secrets' },
    ],
  },
  {
    prefix: 'ssm', name: 'SSM Parameter Store', resourceHint: 'Parameter: arn:aws:ssm:REGION:ACCOUNT:parameter/PATH',
    resourceTemplate: 'arn:aws:ssm:us-east-1:123456789012:parameter/app/config/*',
    actions: [
      { action: 'GetParameter', label: 'Read one parameter' },
      { action: 'GetParameters', label: 'Read several parameters' },
      { action: 'GetParametersByPath', label: 'Read a parameter path' },
      { action: 'PutParameter', label: 'Write parameter' },
      { action: 'DescribeParameters', label: 'List parameters' },
    ],
  },
  {
    prefix: 'kms', name: 'KMS', resourceHint: 'Key: arn:aws:kms:REGION:ACCOUNT:key/KEY-ID',
    resourceTemplate: 'arn:aws:kms:us-east-1:123456789012:key/1234abcd-12ab-34cd-56ef-1234567890ab',
    actions: [
      { action: 'Decrypt', label: 'Decrypt data' },
      { action: 'Encrypt', label: 'Encrypt data' },
      { action: 'GenerateDataKey', label: 'Generate data key' },
      { action: 'DescribeKey', label: 'Describe key' },
      { action: 'CreateGrant', label: 'Create grant' },
    ],
  },
  {
    prefix: 'iam', name: 'IAM', resourceHint: 'Role: arn:aws:iam::ACCOUNT:role/NAME  •  Policy actions on users/roles are often scoped to account.',
    resourceTemplate: 'arn:aws:iam::123456789012:role/my-role',
    actions: [
      { action: 'PassRole', label: 'Pass role to a service' },
      { action: 'GetRole', label: 'Read role' },
      { action: 'AssumeRole', label: 'Assume role' },
      { action: 'ListRoles', label: 'List roles' },
      { action: 'GetUser', label: 'Read user' },
      { action: 'ListAttachedRolePolicies', label: 'List role policies' },
    ],
  },
  {
    prefix: 'sts', name: 'STS', resourceHint: 'AssumeRole needs the target role ARN; GetCallerIdentity uses "*".',
    resourceTemplate: 'arn:aws:iam::123456789012:role/target-role',
    actions: [
      { action: 'AssumeRole', label: 'Assume a role' },
      { action: 'GetCallerIdentity', label: 'Identify caller' },
      { action: 'AssumeRoleWithWebIdentity', label: 'Assume role with OIDC' },
    ],
  },
  {
    prefix: 'rds', name: 'RDS', resourceHint: 'DB instance: arn:aws:rds:REGION:ACCOUNT:db:NAME  •  Describe actions use "*".',
    resourceTemplate: 'arn:aws:rds:us-east-1:123456789012:db:my-db',
    actions: [
      { action: 'DescribeDBInstances', label: 'Describe instances' },
      { action: 'StartDBInstance', label: 'Start instance' },
      { action: 'StopDBInstance', label: 'Stop instance' },
      { action: 'RebootDBInstance', label: 'Reboot instance' },
      { action: 'CreateDBSnapshot', label: 'Create snapshot' },
      { action: 'DeleteDBSnapshot', label: 'Delete snapshot' },
    ],
  },
  {
    prefix: 'ecr', name: 'ECR', resourceHint: 'Repo: arn:aws:ecr:REGION:ACCOUNT:repository/NAME',
    resourceTemplate: 'arn:aws:ecr:us-east-1:123456789012:repository/my-app',
    actions: [
      { action: 'GetAuthorizationToken', label: 'Get login token' },
      { action: 'BatchGetImage', label: 'Pull image' },
      { action: 'PutImage', label: 'Push image' },
      { action: 'DescribeRepositories', label: 'Describe repositories' },
      { action: 'ListImages', label: 'List images' },
    ],
  },
  {
    prefix: 'ecs', name: 'ECS', resourceHint: 'Task definition / service: arn:aws:ecs:REGION:ACCOUNT:service/CLUSTER/NAME',
    resourceTemplate: 'arn:aws:ecs:us-east-1:123456789012:service/my-cluster/my-service',
    actions: [
      { action: 'DescribeServices', label: 'Describe services' },
      { action: 'DescribeTasks', label: 'Describe tasks' },
      { action: 'ListTasks', label: 'List tasks' },
      { action: 'RunTask', label: 'Run task' },
      { action: 'UpdateService', label: 'Update service' },
      { action: 'StopTask', label: 'Stop task' },
    ],
  },
  {
    prefix: 'cloudfront', name: 'CloudFront', resourceHint: 'Distribution: arn:aws:cloudfront::ACCOUNT:distribution/ID',
    resourceTemplate: 'arn:aws:cloudfront::123456789012:distribution/EDFDVBD6EXAMPLE',
    actions: [
      { action: 'CreateInvalidation', label: 'Create invalidation' },
      { action: 'GetDistribution', label: 'Get distribution' },
      { action: 'ListDistributions', label: 'List distributions' },
      { action: 'UpdateDistribution', label: 'Update distribution' },
    ],
  },
  {
    prefix: 'route53', name: 'Route 53', resourceHint: 'Hosted zone: arn:aws:route53:::hostedzone/ZONEID',
    resourceTemplate: 'arn:aws:route53:::hostedzone/Z1234567890ABC',
    actions: [
      { action: 'ChangeResourceRecordSets', label: 'Change DNS records' },
      { action: 'ListHostedZones', label: 'List hosted zones' },
      { action: 'GetChange', label: 'Check change status' },
      { action: 'ListResourceRecordSets', label: 'List records' },
    ],
  },
  {
    prefix: 'events', name: 'EventBridge', resourceHint: 'Rule: arn:aws:events:REGION:ACCOUNT:rule/NAME',
    resourceTemplate: 'arn:aws:events:us-east-1:123456789012:rule/my-rule',
    actions: [
      { action: 'PutEvents', label: 'Put events' },
      { action: 'PutRule', label: 'Create / update rule' },
      { action: 'PutTargets', label: 'Add rule targets' },
      { action: 'DescribeRule', label: 'Describe rule' },
      { action: 'ListRules', label: 'List rules' },
    ],
  },
  {
    prefix: 'kinesis', name: 'Kinesis', resourceHint: 'Stream: arn:aws:kinesis:REGION:ACCOUNT:stream/NAME',
    resourceTemplate: 'arn:aws:kinesis:us-east-1:123456789012:stream/my-stream',
    actions: [
      { action: 'PutRecord', label: 'Write one record' },
      { action: 'PutRecords', label: 'Write records' },
      { action: 'GetRecords', label: 'Read records' },
      { action: 'DescribeStream', label: 'Describe stream' },
      { action: 'ListShards', label: 'List shards' },
    ],
  },
];

export const IAM_SERVICE_MAP: Record<string, IamService> = Object.fromEntries(IAM_SERVICES.map((s) => [s.prefix, s]));

export const IAM_PRESETS: Array<{ id: string; name: string; statements: IamStatementInput[] }> = [
  {
    id: 's3-read',
    name: 'Read-only S3 bucket',
    statements: [{ effect: 'Allow', actions: ['s3:GetObject', 's3:ListBucket'], resources: ['arn:aws:s3:::my-bucket', 'arn:aws:s3:::my-bucket/*'] }],
  },
  {
    id: 'lambda-logs',
    name: 'Lambda write logs',
    statements: [{ effect: 'Allow', actions: ['logs:CreateLogGroup', 'logs:CreateLogStream', 'logs:PutLogEvents'], resources: ['arn:aws:logs:us-east-1:123456789012:log-group:/aws/lambda/my-function:*'] }],
  },
  {
    id: 'ddb-crud',
    name: 'DynamoDB table read/write',
    statements: [{ effect: 'Allow', actions: ['dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:Query'], resources: ['arn:aws:dynamodb:us-east-1:123456789012:table/my-table'] }],
  },
  {
    id: 'ec2-describe',
    name: 'EC2 read-only inventory',
    statements: [{ effect: 'Allow', actions: ['ec2:DescribeInstances', 'ec2:DescribeImages', 'ec2:DescribeSecurityGroups', 'ec2:DescribeVolumes'], resources: ['*'] }],
  },
  {
    id: 's3-https-only',
    name: 'S3 write with deny-insecure (2 statements)',
    statements: [
      { effect: 'Allow', actions: ['s3:GetObject', 's3:PutObject'], resources: ['arn:aws:s3:::my-bucket/*'] },
      { effect: 'Deny', actions: ['s3:GetObject', 's3:PutObject'], resources: ['arn:aws:s3:::my-bucket/*'], condition: { operator: 'Bool', key: 'aws:SecureTransport', values: ['false'] } },
    ],
  },
];

const ACTION_RE = /^[a-z0-9-]+:[A-Za-z0-9*]+$/;
const RESOURCE_RE = /^(?:\*|arn:aws(?:-[a-z-]+)?:[a-z0-9-]+:[a-z0-9-]*:[a-z0-9-]*:.+)$/;

function collectCatalogActions(): Set<string> {
  const set = new Set<string>();
  for (const s of IAM_SERVICES) for (const a of s.actions) set.add(`${s.prefix}:${a.action}`);
  return set;
}
const CATALOG = collectCatalogActions();

export function validateStatements(statements: IamStatementInput[]): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!Array.isArray(statements) || !statements.length) {
    errors.push('Add at least one statement.');
    return { errors, warnings };
  }
  const seen = new Map<string, number>();
  statements.forEach((st, idx) => {
    const n = idx + 1;
    const effect = st.effect || 'Allow';
    if (effect !== 'Allow' && effect !== 'Deny') errors.push(`Statement ${n}: Effect must be Allow or Deny.`);
    const actions = (st.actions || []).map((a) => a.trim()).filter(Boolean);
    if (!actions.length) errors.push(`Statement ${n}: pick at least one action.`);
    for (const a of actions) {
      if (!ACTION_RE.test(a)) { errors.push(`Statement ${n}: “${a}” is not a valid action — use service:Action, e.g. s3:GetObject.`); continue; }
      const prefix = a.split(':')[0];
      if (!IAM_SERVICE_MAP[prefix]) warnings.push(`Statement ${n}: service “${prefix}” is not in the local catalog — double-check the action name.`);
      else if (!a.includes('*') && !CATALOG.has(a)) warnings.push(`Statement ${n}: ${a} is not in the local action list — verify it exists in AWS docs.`);
      if (a.endsWith(':*') || a.endsWith(':Get*') || a.endsWith('*')) warnings.push(`Statement ${n}: wildcard action ${a} grants more than least privilege — prefer listing exact actions.`);
    }
    const resources = (st.resources || []).map((r) => r.trim()).filter(Boolean);
    if (!resources.length) errors.push(`Statement ${n}: add at least one resource ARN (or *).`);
    for (const r of resources) {
      if (r === '*') warnings.push(`Statement ${n}: resource * applies to every ${actions[0]?.split(':')[0] || 'matching'} resource — scope it to an ARN if you can.`);
      else if (!RESOURCE_RE.test(r)) errors.push(`Statement ${n}: “${r}” is not a valid ARN or * (expected something like arn:aws:s3:::my-bucket/*).`);
      else if (/(?:123456789012|REGION|ACCOUNT|YOUR_|xxx)/i.test(r) && !/i-0123456789abcdef0|1234abcd-12ab-34cd/.test(r)) warnings.push(`Statement ${n}: resource ${r} still contains a placeholder account/region — replace it with your real account ID and region.`);
    }
    if (st.condition) {
      const { operator, key, values } = st.condition;
      const vals = (values || []).map((v) => String(v).trim()).filter(Boolean);
      if (!IAM_CONDITION_OPERATORS.includes(operator as (typeof IAM_CONDITION_OPERATORS)[number])) errors.push(`Statement ${n}: unknown condition operator “${operator}”.`);
      if (!key || !key.trim()) errors.push(`Statement ${n}: condition key is empty.`);
      if (!vals.length) errors.push(`Statement ${n}: condition needs at least one value.`);
      if (operator === 'Bool' && vals.some((v) => !/^(true|false)$/i.test(v))) errors.push(`Statement ${n}: Bool condition values must be true or false.`);
    }
    const sig = `${effect}|${[...new Set(actions)].sort().join(',')}|${[...new Set(resources)].sort().join(',')}`;
    if (seen.has(sig)) warnings.push(`Statement ${n} duplicates statement ${seen.get(sig)}.`);
    else seen.set(sig, n);
  });
  if (!statements.some((s) => (s.effect || 'Allow') === 'Allow')) warnings.push('No Allow statement found — an explicit Deny alone does not grant access.');
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] };
}

export function buildIamPolicy(statements: IamStatementInput[]): Record<string, unknown> {
  return {
    Version: '2012-10-17',
    Statement: statements.map((st) => {
      const actions = [...new Set((st.actions || []).map((a) => a.trim()).filter(Boolean))];
      const resources = [...new Set((st.resources || []).map((r) => r.trim()).filter(Boolean))];
      const out: Record<string, unknown> = {
        Effect: st.effect || 'Allow',
        Action: actions.length === 1 ? actions[0] : actions,
        Resource: resources.length === 1 ? resources[0] : resources,
      };
      if (st.condition && st.condition.key && st.condition.values?.filter((v) => String(v).trim()).length) {
        out.Condition = { [st.condition.operator]: { [st.condition.key.trim()]: st.condition.values.map((v) => String(v).trim()).filter(Boolean).map((v) => { const t = v.trim(); return /^(true|false)$/i.test(t) && st.condition!.operator === 'Bool' ? t.toLowerCase() : t; }) } };
      }
      return out;
    }),
  };
}

export function generateIamPolicy(statements: IamStatementInput[]): IamPolicyResult {
  const { errors, warnings } = validateStatements(statements);
  if (errors.length) {
    return { ok: false, policy: null, json: '', errors, warnings, statementCount: Array.isArray(statements) ? statements.length : 0 };
  }
  const policy = buildIamPolicy(statements);
  return { ok: true, policy, json: JSON.stringify(policy, null, 2), errors: [], warnings, statementCount: (policy.Statement as unknown[]).length };
}

/** Merge actions by service prefix, used by the UI to show selected actions per service. */
export function groupActionsByService(actions: string[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const a of actions) {
    const [svc, ...rest] = a.split(':');
    if (!svc || !rest.length) continue;
    (out[svc] ||= []).push(rest.join(':'));
  }
  return out;
}
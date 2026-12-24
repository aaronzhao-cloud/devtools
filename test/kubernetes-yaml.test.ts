import test from 'node:test';
import assert from 'node:assert/strict';
import { validateKubernetesYaml } from '../src/lib/kubernetes-yaml.ts';

const deployment = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
  labels:
    app: web
spec:
  replicas: 2
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
        - name: web
          image: nginx:1.27
          ports:
            - containerPort: 80
              name: http
          resources:
            requests:
              cpu: 100m
              memory: 128Mi
            limits:
              cpu: 500m
              memory: 256Mi
---
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector:
    app: web
  ports:
    - name: http
      port: 80
      targetPort: 80
`;

const ingress = `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: web
spec:
  rules:
    - host: example.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: web
                port:
                  number: 80
`;

const configMap = `apiVersion: v1
kind: ConfigMap
metadata:
  name: app-config
data:
  APP_ENV: production
  PORT: "8080"
`;

const pod = `apiVersion: v1
kind: Pod
metadata:
  name: worker
spec:
  restartPolicy: Never
  containers:
    - name: worker
      image: busybox:1.36
      command: ["sh", "-c", "echo hi"]
`;

const secret = `apiVersion: v1
kind: Secret
metadata:
  name: tls
type: kubernetes.io/tls
stringData:
  tls.crt: CERT
  tls.key: KEY
`;

const validDocs: [string, string][] = [
  ['Deployment + Service', deployment],
  ['Ingress', ingress + '---\n' + deployment],
  ['ConfigMap', configMap],
  ['Pod', pod],
  ['Secret', secret],
  ['Job', `apiVersion: batch/v1\nkind: Job\nmetadata:\n  name: migrate\nspec:\n  template:\n    spec:\n      restartPolicy: Never\n      containers:\n        - name: migrate\n          image: migrate:1.2.0\n`],
  ['CronJob', `apiVersion: batch/v1\nkind: CronJob\nmetadata:\n  name: nightly\nspec:\n  schedule: "0 2 * * *"\n  jobTemplate:\n    spec:\n      template:\n        spec:\n          restartPolicy: OnFailure\n          containers:\n            - name: nightly\n              image: nightly:1.0.0\n`],
  ['StatefulSet', `apiVersion: apps/v1\nkind: StatefulSet\nmetadata:\n  name: db\nspec:\n  serviceName: db\n  replicas: 1\n  selector:\n    matchLabels:\n      app: db\n  template:\n    metadata:\n      labels:\n        app: db\n    spec:\n      containers:\n        - name: db\n          image: postgres:16\n          ports:\n            - containerPort: 5432\n`],
];

test('official-style valid manifests pass with no errors', () => {
  for (const [label, yaml] of validDocs) {
    const r = validateKubernetesYaml(yaml);
    assert.equal(r.ok, true, label);
    assert.deepEqual(r.errors, [], label + ': ' + JSON.stringify(r.errors));
    assert.equal(r.valid, true, label);
    assert.ok(r.resources.length >= 1);
  }
});

test('validators catch typical mistakes with line numbers', () => {
  const cases: { name: string; yaml: string; expect: RegExp; line?: number }[] = [
    { name: 'selector does not match template labels', yaml: deployment.replace('app: web\n    spec:', 'app: api\n    spec:'), expect: /Selector app=web does not match/, line: 11 },
    { name: 'missing container image', yaml: deployment.replace('          image: nginx:1.27\n', ''), expect: /image is required/ },
    { name: 'bad container port', yaml: deployment.replace('containerPort: 80', 'containerPort: 99999'), expect: /between 1 and 65535/ },
    { name: 'deployment selector missing', yaml: deployment.replace(/  selector:\n    matchLabels:\n      app: web\n/, ''), expect: /spec\.selector/, line: 7 },
    { name: 'apiVersion old', yaml: deployment.replace('apps/v1', 'extensions/v1beta1'), expect: /removed in Kubernetes 1\.22/, line: 1 },
    { name: 'service port missing', yaml: deployment.replace(/  ports:\n    - name: http\n      port: 80\n      targetPort: 80\n/, ''), expect: /at least one entry in spec\.ports/, line: 35 },
    { name: 'service multi-port without name', yaml: deployment + '    - port: 443\n      targetPort: 443\n', expect: /needs a name/ },
    { name: 'nodePort out of range', yaml: `apiVersion: v1\nkind: Service\nmetadata:\n  name: s\nspec:\n  type: NodePort\n  selector:\n    app: s\n  ports:\n    - port: 80\n      targetPort: 80\n      nodePort: 80\n`, expect: /between 30000 and 32767/, line: 12 },
    { name: 'ingress missing pathType + old serviceName', yaml: `apiVersion: networking.k8s.io/v1\nkind: Ingress\nmetadata:\n  name: i\nspec:\n  rules:\n    - http:\n        paths:\n          - path: /api\n            backend:\n              serviceName: web\n              servicePort: 80\n`, expect: /serviceName\/servicePort/, line: 11 },
    { name: 'ingress wrong apiVersion', yaml: ingress.replace('networking.k8s.io/v1', 'extensions/v1beta1'), expect: /networking\.k8s\.io\/v1/ },
    { name: 'deployment restartPolicy OnFailure', yaml: deployment.replace('      containers:', '      restartPolicy: OnFailure\n      containers:'), expect: /require restartPolicy Always/ },
    { name: 'configmap numeric value', yaml: configMap.replace('PORT: "8080"', 'PORT: 8080'), expect: /must be a string/, line: 7 },
    { name: 'secret invalid base64', yaml: `apiVersion: v1\nkind: Secret\nmetadata:\n  name: s\ndata:\n  token: "not base64!!"\n`, expect: /base64/, line: 6 },
    { name: 'tls secret missing tls.key', yaml: secret.replace('  tls.key: KEY\n', ''), expect: /tls\.key/ },
    { name: 'duplicate resource', yaml: deployment + '---\n' + deployment, expect: /Duplicate resource Deployment\/default\/web/ },
    { name: 'statefulset missing serviceName', yaml: `apiVersion: apps/v1\nkind: StatefulSet\nmetadata:\n  name: db\nspec:\n  selector:\n    matchLabels:\n      app: db\n  template:\n    metadata:\n      labels:\n        app: db\n    spec:\n      containers:\n        - name: db\n          image: postgres:16\n`, expect: /serviceName/ },
    { name: 'pvc bad access mode + no storage', yaml: `apiVersion: v1\nkind: PersistentVolumeClaim\nmetadata:\n  name: data\nspec:\n  accessModes: [ReadWriteAll]\n`, expect: /accessMode must be one of/ },
    { name: 'job restartPolicy Always', yaml: `apiVersion: batch/v1\nkind: Job\nmetadata:\n  name: j\nspec:\n  template:\n    spec:\n      restartPolicy: Always\n      containers:\n        - name: j\n          image: j:1\n`, expect: /Jobs require restartPolicy Never or OnFailure/ },
    { name: 'volumeMount references missing volume', yaml: `apiVersion: v1\nkind: Pod\nmetadata:\n  name: p\nspec:\n  containers:\n    - name: p\n      image: p:1\n      volumeMounts:\n        - name: data\n          mountPath: /data\n`, expect: /does not match any volume/ },
    { name: 'bad metadata name', yaml: `apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: Bad_Name\ndata:\n  A: "b"\n`, expect: /lowercase DNS name/ },
    { name: 'cpu request > limit warning only', yaml: deployment.replace('cpu: 100m', 'cpu: 900m'), expect: /larger than the limit/ },
  ];
  for (const c of cases) {
    const r = validateKubernetesYaml(c.yaml);
    const all = [...r.errors, ...r.warnings];
    const hit = all.find((i) => c.expect.test(i.message));
    assert.ok(hit, c.name + ' — got: ' + JSON.stringify(all.map((i) => i.message)));
    if (c.line !== undefined) assert.equal(hit!.line, c.line, c.name + ' line');
    if (/warning only/.test(c.name)) assert.equal(r.valid, true, c.name);
  }
});

test('YAML syntax errors are reported first with line numbers', () => {
  const r = validateKubernetesYaml('apiVersion: apps/v1\nkind: Deployment\nmetadata: [broken\n');
  assert.equal(r.ok, true);
  assert.equal(r.valid, false);
  assert.match(r.errors[0].message, /^YAML syntax error:/);
  assert.ok((r.errors[0].line || 0) >= 1);
  assert.equal(r.resources.length, 0);
});

test('warnings: latest tag, service targetPort mismatch, ingress missing service, unknown kind', () => {
  const yaml = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
spec:
  selector:
    matchLabels:
      app: api
  template:
    metadata:
      labels:
        app: api
    spec:
      containers:
        - name: api
          image: myapi
          ports:
            - containerPort: 8080
---
apiVersion: v1
kind: Service
metadata:
  name: api
spec:
  selector:
    app: api
  ports:
    - port: 80
      targetPort: 3000
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: api
spec:
  rules:
    - http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: missing-svc
                port:
                  number: 80
---
apiVersion: example.com/v1
kind: Widget
metadata:
  name: my-widget
spec:
  size: 3
---
apiVersion: v1
kind: Service
metadata:
  name: orphan
spec:
  selector:
    app: nobody
  ports:
    - port: 80
`;
  const r = validateKubernetesYaml(yaml);
  assert.equal(r.valid, true);
  const msgs = r.warnings.map((w) => w.message).join('\n');
  assert.match(msgs, /:latest tag/);
  assert.match(msgs, /targetPort 3000 is not declared as a containerPort/);
  assert.match(msgs, /Service "missing-svc", which is not defined in this file/);
  assert.match(msgs, /kind "Widget" is not one of the built-in types/);
  assert.match(msgs, /matches no Deployment\/Pod in this file/);
  assert.equal(r.resources.find((x) => x.kind === 'Widget')!.status, 'unsupported');
  assert.equal(r.resources.find((x) => x.kind === 'Deployment')!.status, 'warnings');
});

test('empty / non-mapping / multiple docs handled; note present', () => {
  assert.match(validateKubernetesYaml('  ').error!, /Paste some Kubernetes YAML/);
  const list = validateKubernetesYaml('- a\n- b\n');
  assert.equal(list.ok, true);
  assert.equal(list.valid, false);
  assert.match(list.errors[0].message, /Each YAML document must be a mapping/);
  const multi = validateKubernetesYaml(configMap + '\n---\n# just a comment\n---\n' + ingress);
  assert.equal(multi.valid, true);
  assert.equal(multi.resources.length, 2);
  assert.match(multi.note, /not a kubectl dry-run/);
});

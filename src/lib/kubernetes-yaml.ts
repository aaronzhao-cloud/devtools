// Kubernetes YAML validator: YAML syntax check first, then structural checks for common resources
// (Deployment, StatefulSet, DaemonSet, Pod, Job, CronJob, Service, Ingress, ConfigMap, Secret, …).
// Heuristic validation — NOT a replacement for `kubectl apply --dry-run=server` or kubeconform.
import { parseAllDocuments, LineCounter, isMap, isSeq, isScalar } from 'yaml';

export type K8sSeverity = 'error' | 'warning';
export type K8sIssue = { severity: K8sSeverity; resource: number; kind?: string; name?: string; path?: string; line?: number; message: string };
export type K8sResourceSummary = { index: number; kind: string; name: string; apiVersion: string; line: number; status: 'valid' | 'warnings' | 'invalid' | 'unsupported'; errors: number; warnings: number };

export type K8sValidationResult = {
  ok: boolean;
  valid: boolean;
  error?: string;
  resources: K8sResourceSummary[];
  errors: K8sIssue[];
  warnings: K8sIssue[];
  note: string;
};

type Path = (string | number)[];
type Ctx = {
  index: number;
  kind: string;
  name: string;
  doc: any;
  lc: LineCounter;
  rootLine: number;
  errors: K8sIssue[];
  warnings: K8sIssue[];
};

const KNOWN_KINDS = new Set(['Deployment', 'StatefulSet', 'DaemonSet', 'ReplicaSet', 'Pod', 'Job', 'CronJob', 'Service', 'Ingress', 'ConfigMap', 'Secret', 'Namespace', 'ServiceAccount', 'PersistentVolumeClaim']);
const API_VERSION: Record<string, string> = {
  Deployment: 'apps/v1', StatefulSet: 'apps/v1', DaemonSet: 'apps/v1', ReplicaSet: 'apps/v1',
  Pod: 'v1', Service: 'v1', ConfigMap: 'v1', Secret: 'v1', Namespace: 'v1', ServiceAccount: 'v1', PersistentVolumeClaim: 'v1',
  Ingress: 'networking.k8s.io/v1', Job: 'batch/v1', CronJob: 'batch/v1',
};
const DNS_SUBDOMAIN = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$/;
const DNS_LABEL = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/;
const PORT_NAME = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/;
const LABEL_VALUE = /^(([A-Za-z0-9][-A-Za-z0-9_.]*)?[A-Za-z0-9])?$/;
const RESOURCE_QTY = /^(\d+(\.\d+)?|\.\d+)(m|Ki|Mi|Gi|Ti|Pi|Ei|k|K|M|G|T|P|E)?$/;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
const ACCESS_MODES = ['ReadWriteOnce', 'ReadOnlyMany', 'ReadWriteMany', 'ReadWriteOncePod'];
const SERVICE_TYPES = ['ClusterIP', 'NodePort', 'LoadBalancer', 'ExternalName'];
const PATH_TYPES = ['Prefix', 'Exact', 'ImplementationSpecific'];
const PROTOCOLS = ['TCP', 'UDP', 'SCTP'];
const RESTART_POLICIES = ['Always', 'OnFailure', 'Never'];

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isBase64 = (v: unknown): boolean => typeof v === 'string' && BASE64.test(v.replace(/\s+/g, '')) && v.replace(/\s+/g, '').length % 4 === 0;
const joinPath = (p: Path): string => p.map((x, i) => (typeof x === 'number' ? `[${x}]` : i === 0 ? x : '.' + x)).join('');

function findLine(node: any, lc: LineCounter, path: Path): number | undefined {
  let cur = node;
  let last: number | undefined;
  for (const seg of path) {
    if (isMap(cur)) {
      const item = (cur as any).items.find((it: any) => {
        const k = it.key;
        const kv = isScalar(k) ? k.value : k;
        return String(kv) === String(seg);
      });
      if (!item) return last;
      if (item.key?.range) last = lc.linePos(item.key.range[0]).line;
      cur = item.value;
    } else if (isSeq(cur)) {
      const idx = Number(seg);
      if (!Number.isInteger(idx) || idx < 0 || idx >= (cur as any).items.length) return last;
      const item = (cur as any).items[idx];
      if (item?.range) last = lc.linePos(item.range[0]).line;
      cur = item;
    } else {
      return last;
    }
  }
  if (cur?.range) { const ln = lc.linePos(cur.range[0]).line; if (ln) last = ln; }
  return last;
}

function makeCtx(index: number, data: Record<string, any>, doc: any, lc: LineCounter, rootLine: number): Ctx {
  return {
    index,
    kind: str(data.kind) || '(missing kind)',
    name: str(data?.metadata?.name) || '(unnamed)',
    doc, lc, rootLine, errors: [], warnings: [],
  };
}
function err(c: Ctx, path: Path, message: string): void {
  const line = findLine(c.doc.contents, c.lc, path) ?? c.rootLine;
  c.errors.push({ severity: 'error', resource: c.index, kind: c.kind, name: c.name, path: joinPath(path), line, message });
}
function warn(c: Ctx, path: Path, message: string): void {
  const line = findLine(c.doc.contents, c.lc, path) ?? c.rootLine;
  c.warnings.push({ severity: 'warning', resource: c.index, kind: c.kind, name: c.name, path: joinPath(path), line, message });
}

function cpuMillicores(v: string): number | null {
  const m = /^(\d+(?:\.\d+)?|\.\d+)(m)?$/.exec(v);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return m[2] === 'm' ? n : n * 1000;
}

type PodInfo = { containerNames: string[]; containerPorts: number[]; portNames: string[]; labels: Record<string, string>; };

function validateContainer(c: Ctx, path: Path, container: any, podPortNames: Set<string>): { name: string; ports: number[] } {
  const out = { name: '', ports: [] as number[] };
  if (!isObj(container)) { err(c, path, 'Container must be a mapping.'); return out; }
  const name = str(container.name);
  out.name = name;
  if (!name) err(c, [...path, 'name'], 'Container name is required.');
  else if (!DNS_LABEL.test(name) || name.length > 63) err(c, [...path, 'name'], `Container name "${name}" must be lowercase letters, digits or "-" (max 63 characters).`);
  const image = str(container.image);
  if (!image) err(c, [...path, 'image'], 'Container image is required (e.g. nginx:1.27).');
  else if (!image.includes('@') && (/:latest$/.test(image) || !/:([\w.-]+)$/.test(image.split('/').pop() || ''))) warn(c, [...path, 'image'], `Image "${image}" uses the :latest tag (or no tag) — pin a version like nginx:1.27 for repeatable rollouts.`);
  const ports = container.ports;
  if (ports !== undefined) {
    if (!Array.isArray(ports)) err(c, [...path, 'ports'], 'ports must be a list.');
    else ports.forEach((p: any, i: number) => {
      const pp = [...path, 'ports', i];
      if (!isObj(p)) { err(c, pp, 'Port entry must be a mapping.'); return; }
      if (!isInt(p.containerPort) || p.containerPort < 1 || p.containerPort > 65535) err(c, [...pp, 'containerPort'], 'containerPort is required and must be an integer between 1 and 65535.');
      else out.ports.push(p.containerPort);
      if (p.protocol !== undefined && !PROTOCOLS.includes(p.protocol)) err(c, [...pp, 'protocol'], `protocol must be one of ${PROTOCOLS.join(', ')}.`);
      if (p.name !== undefined) {
        const pn = str(p.name);
        if (!pn || pn.length > 15 || !PORT_NAME.test(pn) || !/[a-z]/.test(pn)) err(c, [...pp, 'name'], 'Port name must be lowercase letters/digits/"-" (max 15 characters, at least one letter).');
        else if (podPortNames.has(pn)) err(c, [...pp, 'name'], `Port name "${pn}" is used more than once in this pod.`);
        else podPortNames.add(pn);
      }
    });
  }
  const res = container.resources;
  if (res !== undefined) {
    if (!isObj(res)) err(c, [...path, 'resources'], 'resources must be a mapping with requests/limits.');
    else {
      const parseQty = (section: 'requests' | 'limits') => {
        const o = res[section];
        const outQ: Record<string, string> = {};
        if (o === undefined) return outQ;
        if (!isObj(o)) { err(c, [...path, 'resources', section], `${section} must be a mapping like { cpu: "100m", memory: "128Mi" }.`); return outQ; }
        for (const [k, v] of Object.entries(o)) {
          const sv = typeof v === 'number' ? String(v) : str(v);
          if (!RESOURCE_QTY.test(sv)) err(c, [...path, 'resources', section, k], `Invalid resource quantity "${v}" for ${section}.${k}.`);
          else outQ[k] = sv;
        }
        return outQ;
      };
      const req = parseQty('requests');
      const lim = parseQty('limits');
      if (req.cpu && lim.cpu) {
        const r = cpuMillicores(req.cpu), l = cpuMillicores(lim.cpu);
        if (r !== null && l !== null && r > l) warn(c, [...path, 'resources'], `CPU request (${req.cpu}) is larger than the limit (${lim.cpu}).`);
      }
    }
  }
  if (container.volumeMounts !== undefined) {
    if (!Array.isArray(container.volumeMounts)) err(c, [...path, 'volumeMounts'], 'volumeMounts must be a list.');
    else container.volumeMounts.forEach((m: any, i: number) => {
      const mp = [...path, 'volumeMounts', i];
      if (!isObj(m)) { err(c, mp, 'volumeMount must be a mapping.'); return; }
      if (!str(m.name)) err(c, [...mp, 'name'], 'volumeMount name is required.');
      if (!str(m.mountPath)) err(c, [...mp, 'mountPath'], 'mountPath is required and must start with "/".');
    });
  }
  return out;
}

function validatePodSpec(c: Ctx, path: Path, spec: any, opts: { restartPolicy?: 'always' | 'never-or-onfailure' } = {}): PodInfo {
  const info: PodInfo = { containerNames: [], containerPorts: [], portNames: [], labels: {} };
  if (!isObj(spec)) { err(c, path, 'Pod spec must be a mapping.'); return info; }
  // volumes
  const volumeNames = new Set<string>();
  if (spec.volumes !== undefined) {
    if (!Array.isArray(spec.volumes)) err(c, [...path, 'volumes'], 'volumes must be a list.');
    else spec.volumes.forEach((v: any, i: number) => {
      const vp = [...path, 'volumes', i];
      if (!isObj(v)) { err(c, vp, 'Volume must be a mapping.'); return; }
      const n = str(v.name);
      if (!n) err(c, [...vp, 'name'], 'Volume name is required.');
      else if (volumeNames.has(n)) err(c, [...vp, 'name'], `Duplicate volume name "${n}".`);
      else volumeNames.add(n);
      const sources = ['configMap', 'secret', 'emptyDir', 'persistentVolumeClaim', 'hostPath', 'projected', 'downwardAPI', 'nfs', 'csi'].filter((k) => v[k] !== undefined);
      if (v.volumeSourceNote === undefined && sources.length === 0) warn(c, vp, `Volume "${n || i}" has no recognised source (configMap, secret, emptyDir, persistentVolumeClaim, …).`);
    });
  }
  const checkMounts = (cpath: Path, cont: any) => {
    if (!isObj(cont) || !Array.isArray(cont.volumeMounts)) return;
    cont.volumeMounts.forEach((m: any, i: number) => {
      const n = str(m?.name);
      if (n && !volumeNames.has(n)) err(c, [...cpath, 'volumeMounts', i, 'name'], `volumeMount "${n}" does not match any volume in spec.volumes.`);
    });
  };
  const podPortNames = new Set<string>();
  const names = new Set<string>();
  if (spec.containers === undefined) err(c, [...path, 'containers'], 'containers is required and must list at least one container.');
  else if (!Array.isArray(spec.containers) || spec.containers.length === 0) err(c, [...path, 'containers'], 'containers must be a non-empty list.');
  else spec.containers.forEach((cont: any, i: number) => {
    const cp = [...path, 'containers', i];
    const r = validateContainer(c, cp, cont, podPortNames);
    if (r.name) { if (names.has(r.name)) err(c, [...cp, 'name'], `Duplicate container name "${r.name}".`); names.add(r.name); info.containerNames.push(r.name); }
    info.containerPorts.push(...r.ports);
    checkMounts(cp, cont);
  });
  if (spec.initContainers !== undefined) {
    if (!Array.isArray(spec.initContainers)) err(c, [...path, 'initContainers'], 'initContainers must be a list.');
    else spec.initContainers.forEach((cont: any, i: number) => {
      const cp = [...path, 'initContainers', i];
      const r = validateContainer(c, cp, cont, podPortNames);
      if (r.name) { if (names.has(r.name)) err(c, [...cp, 'name'], `Container name "${r.name}" is already used in containers/initContainers.`); names.add(r.name); info.containerNames.push(r.name); }
      checkMounts(cp, cont);
    });
  }
  if (spec.restartPolicy !== undefined) {
    const rp = str(spec.restartPolicy);
    if (!RESTART_POLICIES.includes(rp)) err(c, [...path, 'restartPolicy'], 'restartPolicy must be Always, OnFailure or Never.');
    else if (opts.restartPolicy === 'never-or-onfailure' && rp === 'Always') err(c, [...path, 'restartPolicy'], 'Jobs require restartPolicy Never or OnFailure (not Always).');
    else if (opts.restartPolicy === 'always' && rp !== 'Always') err(c, [...path, 'restartPolicy'], 'Deployments/StatefulSets/DaemonSets require restartPolicy Always.');
  } else if (opts.restartPolicy === 'never-or-onfailure') {
    err(c, [...path, 'restartPolicy'], 'restartPolicy is required for Jobs (Never or OnFailure).');
  }
  return info;
}

function validateWorkload(c: Ctx, data: Record<string, any>, kind: string): { labels: Record<string, string>; pods: PodInfo } {
  const spec = data.spec;
  const empty = { labels: {} as Record<string, string>, pods: { containerNames: [], containerPorts: [], portNames: [], labels: {} } as PodInfo };
  if (!isObj(spec)) { err(c, ['spec'], `${kind} requires a spec mapping.`); return empty; }
  if (kind !== 'DaemonSet' && spec.replicas !== undefined) {
    if (!isInt(spec.replicas) || spec.replicas < 0) err(c, ['spec', 'replicas'], 'replicas must be a whole number (0 or more).');
  }
  if (kind === 'StatefulSet' && !str(spec.serviceName)) err(c, ['spec', 'serviceName'], 'StatefulSet requires spec.serviceName (the headless Service that governs its pods).');
  const selector = spec.selector;
  let matchLabels: Record<string, string> = {};
  if (!isObj(selector)) err(c, ['spec', 'selector'], `${kind} requires spec.selector with matchLabels.`);
  else {
    if (!isObj(selector.matchLabels) || Object.keys(selector.matchLabels).length === 0) err(c, ['spec', 'selector', 'matchLabels'], 'spec.selector.matchLabels is required and cannot be empty.');
    else matchLabels = Object.fromEntries(Object.entries(selector.matchLabels).map(([k, v]) => [k, String(v)]));
    if (selector.matchExpressions !== undefined && !Array.isArray(selector.matchExpressions)) err(c, ['spec', 'selector', 'matchExpressions'], 'matchExpressions must be a list.');
  }
  const tpl = spec.template;
  if (!isObj(tpl)) { err(c, ['spec', 'template'], `${kind} requires spec.template (pod template).`); return { ...empty }; }
  const tplLabelsRaw = tpl.metadata?.labels;
  let tplLabels: Record<string, string> = {};
  if (!isObj(tplLabelsRaw) || Object.keys(tplLabelsRaw).length === 0) err(c, ['spec', 'template', 'metadata', 'labels'], 'spec.template.metadata.labels is required — the selector matches these labels.');
  else {
    tplLabels = Object.fromEntries(Object.entries(tplLabelsRaw).map(([k, v]) => [k, String(v)]));
    for (const [k, v] of Object.entries(matchLabels)) {
      if (tplLabels[k] !== v) {
        err(c, ['spec', 'selector', 'matchLabels', k], `Selector ${k}=${v} does not match spec.template.metadata.labels (${k}=${tplLabels[k] ?? 'missing'}) — the controller would reject or match 0 pods.`);
      }
    }
  }
  const pods = validatePodSpec(c, ['spec', 'template', 'spec'], tpl.spec, { restartPolicy: 'always' });
  pods.labels = tplLabels;
  return { labels: tplLabels, pods };
}

function validateService(c: Ctx, data: Record<string, any>): any {
  const spec = data.spec;
  if (!isObj(spec)) { err(c, ['spec'], 'Service requires a spec mapping.'); return null; }
  const type = spec.type === undefined ? 'ClusterIP' : str(spec.type);
  if (!SERVICE_TYPES.includes(type)) err(c, ['spec', 'type'], `type must be one of ${SERVICE_TYPES.join(', ')}.`);
  if (type === 'ExternalName') {
    if (!str(spec.externalName)) err(c, ['spec', 'externalName'], 'ExternalName Services require spec.externalName.');
    if (spec.selector !== undefined) warn(c, ['spec', 'selector'], 'ExternalName Services ignore selector.');
    return null;
  }
  const selector = isObj(spec.selector) ? Object.fromEntries(Object.entries(spec.selector).map(([k, v]) => [k, String(v)])) : {};
  if (!Object.keys(selector).length && spec.clusterIP !== 'None') warn(c, ['spec', 'selector'], 'Service has no selector — it only routes traffic if you manage Endpoints/EndpointSlices yourself. Headless services should set clusterIP: None.');
  const ports = spec.ports;
  const names = new Set<string>();
  if (!Array.isArray(ports) || ports.length === 0) {
    err(c, ['spec', 'ports'], 'Service requires at least one entry in spec.ports (port + targetPort).');
  } else {
    ports.forEach((p: any, i: number) => {
      const pp = ['spec', 'ports', i];
      if (!isObj(p)) { err(c, pp, 'Port entry must be a mapping.'); return; }
      if (!isInt(p.port) || p.port < 1 || p.port > 65535) err(c, [...pp, 'port'], 'port is required and must be an integer between 1 and 65535.');
      if (p.targetPort !== undefined) {
        const okInt = isInt(p.targetPort) && p.targetPort >= 1 && p.targetPort <= 65535;
        const okName = typeof p.targetPort === 'string' && p.targetPort.length <= 15 && PORT_NAME.test(p.targetPort) && /[a-z]/.test(p.targetPort);
        if (!okInt && !okName) err(c, [...pp, 'targetPort'], 'targetPort must be a port number (1–65535) or a named container port (max 15 chars).');
      }
      if (p.protocol !== undefined && !PROTOCOLS.includes(p.protocol)) err(c, [...pp, 'protocol'], `protocol must be one of ${PROTOCOLS.join(', ')}.`);
      if (p.nodePort !== undefined) {
        if (type !== 'NodePort' && type !== 'LoadBalancer') err(c, [...pp, 'nodePort'], 'nodePort is only allowed when type is NodePort or LoadBalancer.');
        if (!isInt(p.nodePort) || p.nodePort < 30000 || p.nodePort > 32767) err(c, [...pp, 'nodePort'], 'nodePort must be between 30000 and 32767.');
      }
      if (p.name !== undefined) {
        const pn = str(p.name);
        if (!pn || pn.length > 15 || !PORT_NAME.test(pn) || !/[a-z]/.test(pn)) err(c, [...pp, 'name'], 'Port name must be lowercase letters/digits/"-" (max 15 characters, at least one letter).');
        else if (names.has(pn)) err(c, [...pp, 'name'], `Duplicate Service port name "${pn}".`);
        else names.add(pn);
      } else if (ports.length > 1) {
        err(c, [...pp, 'name'], 'Each Service port needs a name when more than one port is defined.');
      }
    });
  }
  return { name: c.name, ns: str(data.metadata?.namespace) || 'default', selector, ports: Array.isArray(ports) ? ports : [], type };
}

function validateIngressBackend(c: Ctx, path: Path, backend: any, serviceNames: string[]): void {
  if (!isObj(backend)) { err(c, path, 'Ingress backend must be a mapping.'); return; }
  if (backend.serviceName !== undefined || backend.servicePort !== undefined) {
    err(c, path, 'Ingress in networking.k8s.io/v1 uses backend.service.name and backend.service.port — serviceName/servicePort from the old API are not supported.');
    return;
  }
  const svc = backend.service;
  if (!isObj(svc)) { err(c, [...path, 'service'], 'backend.service is required (name + port.number or port.name).'); return; }
  const name = str(svc.name);
  if (!name) err(c, [...path, 'service', 'name'], 'backend.service.name is required.');
  else serviceNames.push(name);
  const port = svc.port;
  if (!isObj(port)) err(c, [...path, 'service', 'port'], 'backend.service.port is required (number or name).');
  else {
    const hasNum = port.number !== undefined, hasName = port.name !== undefined;
    if (hasNum && hasName) err(c, [...path, 'service', 'port'], 'Set either port.number or port.name, not both.');
    else if (!hasNum && !hasName) err(c, [...path, 'service', 'port'], 'Set port.number (1–65535) or port.name.');
    else if (hasNum && (!isInt(port.number) || port.number < 1 || port.number > 65535)) err(c, [...path, 'service', 'port', 'number'], 'port.number must be an integer between 1 and 65535.');
    else if (hasName && (!str(port.name) || str(port.name).length > 15 || !PORT_NAME.test(str(port.name)))) err(c, [...path, 'service', 'port', 'name'], 'port.name must be a valid Service port name (max 15 chars, lowercase).');
  }
}

function validateIngress(c: Ctx, data: Record<string, any>, serviceNames: string[]): void {
  const spec = data.spec;
  if (!isObj(spec)) { err(c, ['spec'], 'Ingress requires a spec mapping.'); return; }
  const rules = spec.rules;
  if (spec.defaultBackend !== undefined) validateIngressBackend(c, ['spec', 'defaultBackend'], spec.defaultBackend, serviceNames);
  if ((!Array.isArray(rules) || rules.length === 0) && spec.defaultBackend === undefined) {
    err(c, ['spec', 'rules'], 'Ingress needs spec.rules (host + http.paths) or spec.defaultBackend.');
    return;
  }
  if (rules !== undefined) {
    if (!Array.isArray(rules)) { err(c, ['spec', 'rules'], 'spec.rules must be a list.'); return; }
    rules.forEach((rule: any, i: number) => {
      const rp = ['spec', 'rules', i];
      if (!isObj(rule)) { err(c, rp, 'Ingress rule must be a mapping.'); return; }
      if (rule.host !== undefined && typeof rule.host !== 'string') err(c, [...rp, 'host'], 'host must be a string (e.g. example.com).');
      if (!isObj(rule.http) || !Array.isArray(rule.http.paths) || rule.http.paths.length === 0) {
        err(c, [...rp, 'http', 'paths'], 'Ingress rule needs http.paths with at least one path.');
        return;
      }
      rule.http.paths.forEach((p: any, j: number) => {
        const pp = [...rp, 'http', 'paths', j];
        if (!isObj(p)) { err(c, pp, 'Path entry must be a mapping.'); return; }
        if (p.path !== undefined && (!str(p.path) || !str(p.path).startsWith('/'))) err(c, [...pp, 'path'], 'path must start with "/" (e.g. /api or /).');
        if (!PATH_TYPES.includes(str(p.pathType))) err(c, [...pp, 'pathType'], `pathType is required: ${PATH_TYPES.join(', ')}.`);
        validateIngressBackend(c, [...pp, 'backend'], p.backend, serviceNames);
      });
    });
  }
}

function validateConfigMap(c: Ctx, data: Record<string, any>): void {
  if (data.immutable !== undefined && typeof data.immutable !== 'boolean') err(c, ['immutable'], 'immutable must be true or false.');
  for (const section of ['data', 'binaryData'] as const) {
    const v = data[section];
    if (v === undefined) continue;
    if (!isObj(v)) { err(c, [section], `${section} must be a key/value mapping of strings.`); continue; }
    for (const [k, val] of Object.entries(v)) {
      if (typeof val !== 'string') err(c, [section, k], `${section}.${k} must be a string — wrap values in quotes (ConfigMaps cannot store numbers/booleans).`);
      else if (section === 'binaryData' && !isBase64(val)) err(c, [section, k], `binaryData.${k} must be valid base64.`);
    }
  }
  if (data.data === undefined && data.binaryData === undefined) warn(c, ['metadata'], 'ConfigMap has neither data nor binaryData.');
}

function validateSecret(c: Ctx, data: Record<string, any>): void {
  const type = str(data.type) || 'Opaque';
  if (data.data !== undefined) {
    if (!isObj(data.data)) err(c, ['data'], 'data must be a mapping of base64 strings.');
    else for (const [k, v] of Object.entries(data.data)) {
      if (typeof v !== 'string' || !isBase64(v)) err(c, ['data', k], `data.${k} must be a base64-encoded string (use stringData for plain text).`);
    }
  }
  if (data.stringData !== undefined) {
    if (!isObj(data.stringData)) err(c, ['stringData'], 'stringData must be a mapping of strings.');
    else for (const [k, v] of Object.entries(data.stringData)) if (typeof v !== 'string') err(c, ['stringData', k], `stringData.${k} must be a string.`);
  }
  const hasData = (isObj(data.data) && Object.keys(data.data).length > 0) || (isObj(data.stringData) && Object.keys(data.stringData).length > 0);
  if (!hasData) warn(c, ['metadata'], 'Secret has no data or stringData.');
  if (type === 'kubernetes.io/tls') {
    const keys = new Set([...(isObj(data.data) ? Object.keys(data.data) : []), ...(isObj(data.stringData) ? Object.keys(data.stringData) : [])]);
    if (!keys.has('tls.crt')) err(c, ['metadata'], 'kubernetes.io/tls Secrets require a tls.crt key.');
    if (!keys.has('tls.key')) err(c, ['metadata'], 'kubernetes.io/tls Secrets require a tls.key key.');
  }
}

function validatePvc(c: Ctx, data: Record<string, any>): void {
  const spec = data.spec;
  if (!isObj(spec)) { err(c, ['spec'], 'PersistentVolumeClaim requires a spec mapping.'); return; }
  if (!Array.isArray(spec.accessModes) || spec.accessModes.length === 0) err(c, ['spec', 'accessModes'], 'accessModes is required (e.g. [ReadWriteOnce]).');
  else spec.accessModes.forEach((m: any, i: number) => { if (!ACCESS_MODES.includes(m)) err(c, ['spec', 'accessModes', i], `accessMode must be one of ${ACCESS_MODES.join(', ')}.`); });
  const storage = spec.resources?.requests?.storage;
  if (storage === undefined) err(c, ['spec', 'resources', 'requests', 'storage'], 'spec.resources.requests.storage is required (e.g. 10Gi).');
  else if (!RESOURCE_QTY.test(str(storage))) err(c, ['spec', 'resources', 'requests', 'storage'], `Invalid storage quantity "${storage}" (use e.g. 10Gi).`);
}

/** Validate a (multi-document) Kubernetes YAML manifest. */
export function validateKubernetesYaml(text: string): K8sValidationResult {
  const note = 'Heuristic checks only — this is not a kubectl dry-run or a full API server schema. Run `kubectl apply --dry-run=server -f file.yaml` before shipping to production.';
  const src = String(text ?? '');
  const base = (error: string): K8sValidationResult => ({ ok: false, valid: false, error, resources: [], errors: [], warnings: [], note });
  if (!src.trim()) return base('Paste some Kubernetes YAML first.');
  if (src.length > 2_000_000) return base('This YAML is larger than 2 MB — split it into smaller files.');
  const lc = new LineCounter();
  let docs: any[];
  try {
    docs = parseAllDocuments(src, { lineCounter: lc, prettyErrors: true });
  } catch (e: any) {
    return base('Could not parse YAML: ' + String(e?.message || e));
  }
  if (!docs.length) return base('No YAML documents found.');

  const errors: K8sIssue[] = [];
  const warnings: K8sIssue[] = [];
  // 1) YAML syntax errors first
  for (const doc of docs) {
    for (const e of doc.errors || []) {
      const line = e.linePos?.[0]?.line ?? e.line ?? 1;
      const col = e.linePos?.[0]?.col ?? e.col;
      const msg = String(e.message || 'YAML syntax error').split('\n')[0].replace(/^YAMLParseError:\s*/, '').replace(/\s+at line \d+, column \d+:?\s*$/, '').replace(/:\s*$/, '');
      errors.push({ severity: 'error', resource: 0, kind: '(YAML)', line, message: `YAML syntax error: ${msg}${col ? ` (column ${col})` : ''}` });
    }
  }
  if (errors.length) return { ok: true, valid: false, resources: [], errors, warnings, note };

  type Res = { ctx: Ctx; data: Record<string, any>; labels: Record<string, string>; pods?: PodInfo; service?: any; };
  const resList: Res[] = [];
  const serviceNames: string[] = [];
  const ingressRefs: { ctx: Ctx; service: string; path: Path }[] = [];

  docs.forEach((doc) => {
    if (!doc.contents) return; // empty document
    let js: any;
    try { js = doc.toJS(); } catch (e: any) {
      errors.push({ severity: 'error', resource: 0, kind: '(YAML)', line: 1, message: 'YAML could not be converted: ' + String(e?.message || e) });
      return;
    }
    if (js === null || js === undefined) return; // comment-only document
    const rootLine = lc.linePos(doc.contents.range?.[0] ?? 0).line || 1;
    if (!isObj(js)) {
      errors.push({ severity: 'error', resource: 0, kind: '(YAML)', line: rootLine, message: 'Each YAML document must be a mapping with apiVersion and kind (found a list or scalar).' });
      return;
    }
    const index = resList.length + 1;
    const ctx = makeCtx(index, js, doc, lc, rootLine);
    const kind = str(js.kind);
    const apiVersion = str(js.apiVersion);
    // Generic required fields
    if (!apiVersion) err(ctx, ['apiVersion'], 'apiVersion is required (e.g. apps/v1 or v1).');
    if (!kind) err(ctx, ['kind'], 'kind is required (e.g. Deployment, Service, ConfigMap).');
    else if (!KNOWN_KINDS.has(kind)) warn(ctx, ['kind'], `kind "${kind}" is not one of the built-in types this checker knows — only apiVersion/metadata were checked (custom resources may still be valid).`);
    if (!isObj(js.metadata)) err(ctx, ['metadata'], 'metadata is required and must be a mapping with a name.');
    else {
      const n = str(js.metadata.name);
      if (!n) err(ctx, ['metadata', 'name'], 'metadata.name is required.');
      else if (n.length > 253 || !DNS_SUBDOMAIN.test(n)) err(ctx, ['metadata', 'name'], `metadata.name "${n}" must be a lowercase DNS name (letters, digits, "-" or ".", max 253, starting/ending with a letter or digit).`);
      if (js.metadata.namespace !== undefined && (!str(js.metadata.namespace) || !DNS_LABEL.test(str(js.metadata.namespace)) || str(js.metadata.namespace).length > 63)) err(ctx, ['metadata', 'namespace'], 'metadata.namespace must be a lowercase DNS label (max 63 characters).');
      if (isObj(js.metadata.labels)) {
        for (const [k, v] of Object.entries(js.metadata.labels)) {
          const sv = String(v);
          if (sv.length > 63 || !LABEL_VALUE.test(sv)) warn(ctx, ['metadata', 'labels', k], `Label "${k}" value "${sv}" may be rejected: values must be alphanumeric with "-", "_" or "." and at most 63 characters.`);
        }
      } else if (js.metadata.labels !== undefined) err(ctx, ['metadata', 'labels'], 'metadata.labels must be a mapping.');
    }
    const expected = API_VERSION[kind];
    if (expected && apiVersion && apiVersion !== expected) {
      err(ctx, ['apiVersion'], `${kind} uses apiVersion "${expected}", not "${apiVersion}"${/v1beta1|extensions\//.test(apiVersion) ? ' — the old API version was removed in Kubernetes 1.22+' : ''}.`);
    }
    const res: Res = { ctx, data: js, labels: {} };
    if (kind === 'Deployment' || kind === 'StatefulSet' || kind === 'DaemonSet' || kind === 'ReplicaSet') {
      const w = validateWorkload(ctx, js, kind);
      res.labels = w.labels; res.pods = w.pods;
    } else if (kind === 'Pod') {
      const labels = isObj(js.metadata?.labels) ? Object.fromEntries(Object.entries(js.metadata.labels).map(([k, v]) => [k, String(v)])) : {};
      const pods = validatePodSpec(ctx, ['spec'], js.spec, {});
      pods.labels = labels; res.labels = labels; res.pods = pods;
    } else if (kind === 'Job') {
      const tmpl = js.spec?.template;
      if (!isObj(js.spec)) err(ctx, ['spec'], 'Job requires a spec mapping.');
      else {
        if (!isObj(tmpl)) err(ctx, ['spec', 'template'], 'Job requires spec.template (pod template).');
        else {
          const pods = validatePodSpec(ctx, ['spec', 'template', 'spec'], tmpl.spec, { restartPolicy: 'never-or-onfailure' });
          res.pods = pods;
          res.labels = isObj(tmpl.metadata?.labels) ? Object.fromEntries(Object.entries(tmpl.metadata.labels).map(([k, v]) => [k, String(v)])) : {};
        }
        if (js.spec.backoffLimit !== undefined && (!isInt(js.spec.backoffLimit) || js.spec.backoffLimit < 0)) err(ctx, ['spec', 'backoffLimit'], 'backoffLimit must be a whole number (0 or more).');
      }
    } else if (kind === 'CronJob') {
      const spec = js.spec;
      if (!isObj(spec)) err(ctx, ['spec'], 'CronJob requires a spec mapping.');
      else {
        const sched = str(spec.schedule);
        if (!sched) err(ctx, ['spec', 'schedule'], 'CronJob requires spec.schedule (e.g. "0 * * * *" or "@hourly").');
        else if (!sched.startsWith('@') && !/^\S+(\s+\S+){4}$/.test(sched)) err(ctx, ['spec', 'schedule'], 'spec.schedule should be a 5-field cron expression ("*/5 * * * *") or a macro like "@hourly".');
        const tpl = spec.jobTemplate?.spec?.template;
        if (!isObj(tpl)) err(ctx, ['spec', 'jobTemplate', 'spec', 'template'], 'CronJob requires spec.jobTemplate.spec.template (pod template).');
        else validatePodSpec(ctx, ['spec', 'jobTemplate', 'spec', 'template', 'spec'], tpl.spec, { restartPolicy: 'never-or-onfailure' });
      }
    } else if (kind === 'Service') {
      res.service = validateService(ctx, js);
      if (res.service) res.service.ctx = ctx;
    } else if (kind === 'Ingress') {
      validateIngress(ctx, js, []); // refs checked below via explicit scan
      const rules = Array.isArray(js.spec?.rules) ? js.spec.rules : [];
      const collect = (backend: any, path: Path) => {
        const n = str(backend?.service?.name);
        if (n) ingressRefs.push({ ctx, service: n, path: [...path, 'service', 'name'] });
      };
      if (js.spec?.defaultBackend) collect(js.spec.defaultBackend, ['spec', 'defaultBackend']);
      rules.forEach((r: any, i: number) => {
        (Array.isArray(r?.http?.paths) ? r.http.paths : []).forEach((p: any, j: number) => collect(p?.backend, ['spec', 'rules', i, 'http', 'paths', j, 'backend']));
      });
    } else if (kind === 'ConfigMap') validateConfigMap(ctx, js);
    else if (kind === 'Secret') validateSecret(ctx, js);
    else if (kind === 'PersistentVolumeClaim') validatePvc(ctx, js);
    resList.push(res);
    serviceNames.push(...[]);
  });

  // Cross-resource checks
  const seen = new Map<string, number>();
  for (const r of resList) {
    if (r.ctx.kind === '(missing kind)') continue;
    const ns = str(r.data.metadata?.namespace) || 'default';
    const key = `${r.ctx.kind}/${ns}/${r.ctx.name}`;
    if (seen.has(key)) err(r.ctx, ['metadata', 'name'], `Duplicate resource ${r.ctx.kind}/${ns}/${r.ctx.name} — already defined in document ${seen.get(key)}. Re-applying the file will merge them unexpectedly.`);
    else seen.set(key, r.ctx.index);
  }
  const services = resList.filter((r) => r.service);
  const workloads = resList.filter((r) => r.pods && (r.ctx.kind === 'Deployment' || r.ctx.kind === 'StatefulSet' || r.ctx.kind === 'DaemonSet' || r.ctx.kind === 'ReplicaSet' || r.ctx.kind === 'Pod'));
  for (const svc of services) {
    const s = svc.service;
    const selKeys = Object.keys(s.selector || {});
    if (!selKeys.length) continue;
    const matched = workloads.filter((w) => selKeys.every((k) => w.labels[k] === s.selector[k]));
    if (!matched.length) {
      warn(svc.ctx, ['spec', 'selector'], `Service selector ${JSON.stringify(s.selector)} matches no Deployment/Pod in this file — double-check label typos (it may also target pods created elsewhere).`);
      continue;
    }
    const allPorts = new Set<number>();
    for (const w of matched) for (const p of (w.pods?.containerPorts || [])) allPorts.add(p);
    for (let i = 0; i < s.ports.length; i++) {
      const tp = s.ports[i]?.targetPort;
      if (isInt(tp) && allPorts.size && !allPorts.has(tp)) {
        warn(svc.ctx, ['spec', 'ports', i, 'targetPort'], `targetPort ${tp} is not declared as a containerPort on the pods matched by this Service (container ports: ${[...allPorts].join(', ')}).`);
      }
    }
  }
  for (const ref of ingressRefs) {
    if (!services.some((s) => s.ctx.name === ref.service)) {
      warn(ref.ctx, ref.path, `Ingress routes to Service "${ref.service}", which is not defined in this file — make sure it exists in the cluster (other document or namespace).`);
    }
  }

  for (const r of resList) {
    errors.push(...r.ctx.errors);
    warnings.push(...r.ctx.warnings);
  }
  const resources: K8sResourceSummary[] = resList.map((r) => {
    const e = r.ctx.errors.length, w = r.ctx.warnings.length;
    const status: K8sResourceSummary['status'] = e > 0 ? 'invalid' : r.ctx.kind === '(missing kind)' || !KNOWN_KINDS.has(r.ctx.kind) ? 'unsupported' : w > 0 ? 'warnings' : 'valid';
    return { index: r.ctx.index, kind: r.ctx.kind, name: r.ctx.name, apiVersion: str(r.data.apiVersion), line: r.ctx.rootLine, status, errors: e, warnings: w };
  });
  return { ok: true, valid: errors.length === 0, resources, errors, warnings, note };
}

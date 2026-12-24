// docker run → docker-compose.yml
// Pure text parsing + YAML generation (no DOM, no YAML library needed).

export type ComposeServiceSummary = {
  name: string;
  image: string;
  command: string[];
  ports: string[];
  volumes: string[];
  env: string[];
  networks: string[];
  flagsUsed: string[];
};

export type DockerComposeSuccess = {
  ok: true;
  serviceName: string;
  image: string;
  yaml: string;
  notes: string[];
  services: ComposeServiceSummary[];
};

export type DockerComposeFailure = { ok: false; error: string };

export type DockerComposeResult = DockerComposeSuccess | DockerComposeFailure;

const BOOL_FLAGS: Record<string, string> = {
  '-d': 'detach', '--detach': 'detach',
  '-i': 'interactive', '--interactive': 'interactive',
  '-t': 'tty', '--tty': 'tty',
  '--rm': 'rm',
  '--privileged': 'privileged',
  '--read-only': 'read-only',
  '--init': 'init',
  '-P': 'publish-all', '--publish-all': 'publish-all',
  '--oom-kill-disable': 'oom-kill-disable',
  '--disable-content-trust': 'disable-content-trust',
  '--sig-proxy': 'sig-proxy',
};

const VALUE_FLAGS: Record<string, string> = {
  '--name': 'name',
  '-p': 'publish', '--publish': 'publish',
  '-e': 'env', '--env': 'env',
  '--env-file': 'env-file',
  '-v': 'volume', '--volume': 'volume',
  '--mount': 'mount',
  '--network': 'network', '--net': 'network',
  '--restart': 'restart',
  '-h': 'hostname', '--hostname': 'hostname',
  '-u': 'user', '--user': 'user',
  '-w': 'workdir', '--workdir': 'workdir',
  '-m': 'memory', '--memory': 'memory',
  '--cpus': 'cpus',
  '--cpu-shares': 'cpu-shares',
  '-l': 'label', '--label': 'label',
  '--cap-add': 'cap-add',
  '--cap-drop': 'cap-drop',
  '--device': 'device',
  '--dns': 'dns',
  '--dns-search': 'dns-search',
  '--add-host': 'add-host',
  '--tmpfs': 'tmpfs',
  '--entrypoint': 'entrypoint',
  '--log-driver': 'log-driver',
  '--log-opt': 'log-opt',
  '--ulimit': 'ulimit',
  '--shm-size': 'shm-size',
  '--pid': 'pid',
  '--ipc': 'ipc',
  '--platform': 'platform',
  '--pull': 'pull',
  '--health-cmd': 'health-cmd',
  '--stop-signal': 'stop-signal',
  '--stop-timeout': 'stop-timeout',
  '--expose': 'expose',
  '-a': 'attach', '--attach': 'attach',
  '--link': 'link',
  '--volumes-from': 'volumes-from',
  '--security-opt': 'security-opt',
  '--sysctl': 'sysctl',
  '--group-add': 'group-add',
  '--memory-swap': 'memory-swap',
  '--memory-reservation': 'memory-reservation',
  '--cgroupns': 'cgroupns',
  '--runtime': 'runtime',
  '--gpus': 'gpus',
  '--pids-limit': 'pids-limit',
};

const SHORT_VALUE = new Set(['p', 'e', 'v', 'h', 'u', 'w', 'm', 'l', 'a']);

type Token = { value: string; quoted: boolean };

/** Shell-like word splitting, after joining backslash continuations and stripping $ prompts. */
export function tokenizeDockerCommand(input: string): Token[] {
  const cleaned = input
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((line) => !/^\s*#/.test(line))
    .map((line) => line.replace(/^\s*(\$\s+|>\s+)/, ''))
    .join('\n')
    .replace(/\\[ \t]*\n/g, ' ')
    .replace(/^\s*sudo\s+/, '');
  const tokens: Token[] = [];
  let cur = '';
  let quoted = false;
  let inToken = false;
  let quote: '"' | "'" | '' = '';
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (quote === "'") {
      if (ch === "'") quote = '';
      else cur += ch;
      continue;
    }
    if (quote === '"') {
      if (ch === '"') { quote = ''; continue; }
      if (ch === '\\' && i + 1 < cleaned.length) {
        const next = cleaned[i + 1];
        if (next === '"' || next === '\\' || next === '$' || next === '`' || next === '\n') {
          if (next !== '\n') cur += next;
          i++;
          continue;
        }
      }
      cur += ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (inToken) { tokens.push({ value: cur, quoted }); cur = ''; inToken = false; quoted = false; }
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      inToken = true;
      quoted = true;
      continue;
    }
    if (ch === '\\' && i + 1 < cleaned.length) {
      cur += cleaned[i + 1];
      inToken = true;
      i++;
      continue;
    }
    cur += ch;
    inToken = true;
  }
  if (inToken) tokens.push({ value: cur, quoted });
  return tokens;
}

/** Split one or more `docker run …` commands into argument lists. */
function splitCommands(tokens: Token[]): { commands: Token[][]; leading: Token[] } {
  const starts: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].value === 'docker' && !tokens[i].quoted) {
      let j = i + 1;
      if (tokens[j]?.value === 'container') j++;
      if (tokens[j]?.value === 'run') starts.push(i);
    }
  }
  const commands: Token[][] = [];
  for (let k = 0; k < starts.length; k++) {
    const from = starts[k];
    // skip docker [container] run
    let argStart = from + 1;
    if (tokens[argStart]?.value === 'container') argStart++;
    argStart++; // 'run'
    const to = k + 1 < starts.length ? starts[k + 1] : tokens.length;
    // stop at shell separators like && ; | if present
    let end = to;
    for (let t = argStart; t < to; t++) {
      if (['&&', ';', '||', '|'].includes(tokens[t].value)) { end = t; break; }
    }
    commands.push(tokens.slice(argStart, end));
  }
  return { commands, leading: starts.length ? tokens.slice(0, starts[0]) : tokens };
}

const q = (s: string): string => JSON.stringify(String(s));

function safeServiceName(raw: string): string {
  let s = raw.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[^a-z0-9]+/, '').replace(/[-._]+$/, '');
  if (!s) s = 'app';
  if (/^\d/.test(s)) s = 'app-' + s;
  return s.slice(0, 48);
}

function imageBase(image: string): string {
  let img = image.split('@')[0];
  const lastColon = img.lastIndexOf(':');
  if (lastColon > img.lastIndexOf('/')) img = img.slice(0, lastColon);
  const parts = img.split('/');
  return parts[parts.length - 1] || 'app';
}

type ParsedService = {
  name: string;
  image: string;
  command: string[];
  flags: Record<string, string[]>;
  bools: Set<string>;
  notes: string[];
};

function parseArgs(args: Token[]): { ok: true; service: ParsedService } | { ok: false; error: string } {
  const flags: Record<string, string[]> = {};
  const bools = new Set<string>();
  const notes: string[] = [];
  const positional: Token[] = [];
  const addFlag = (k: string, v: string) => { (flags[k] ??= []).push(v); };

  let i = 0;
  while (i < args.length) {
    const tok = args[i].value;
    if (positional.length > 0 || !tok.startsWith('-') || tok === '-' || tok === '--' || args[i].quoted) {
      positional.push(args[i]);
      i++;
      continue;
    }
    if (tok === '--') { i++; while (i < args.length) { positional.push(args[i]); i++; } break; }

    // --flag=value
    if (tok.startsWith('--') && tok.includes('=')) {
      const eq = tok.indexOf('=');
      const flag = tok.slice(0, eq);
      const val = tok.slice(eq + 1);
      if (flag in BOOL_FLAGS) {
        bools.add(BOOL_FLAGS[flag]);
        if (val) notes.push(`${flag}=${val} has an unexpected value and was treated as a boolean flag.`);
      } else if (flag in VALUE_FLAGS) {
        addFlag(VALUE_FLAGS[flag], val);
      } else {
        notes.push(`Ignored unsupported flag ${flag}.`);
      }
      i++;
      continue;
    }
    if (tok in BOOL_FLAGS) {
      bools.add(BOOL_FLAGS[tok]);
      i++;
      continue;
    }
    if (tok in VALUE_FLAGS) {
      const key = VALUE_FLAGS[tok];
      const next = args[i + 1];
      if (!next) return { ok: false, error: `Flag ${tok} needs a value but the command ends right after it.` };
      addFlag(key, next.value);
      i += 2;
      continue;
    }
    if (tok.startsWith('-') && !tok.startsWith('--') && tok.length > 2) {
      const first = tok[1];
      if (SHORT_VALUE.has(first)) {
        addFlag(VALUE_FLAGS['-' + first], tok.slice(2));
        i++;
        continue;
      }
      // cluster of boolean short flags, e.g. -dit / -it
      let ok = true;
      for (const ch of tok.slice(1)) {
        if ('-' + ch in BOOL_FLAGS) bools.add(BOOL_FLAGS['-' + ch]);
        else { ok = false; notes.push(`Ignored unsupported flag -${ch} in ${tok}.`); }
      }
      void ok;
      i++;
      continue;
    }
    if (tok.startsWith('--')) {
      notes.push(`Ignored unsupported flag ${tok}.`);
      i++;
      continue;
    }
    if (tok.startsWith('-')) {
      notes.push(`Ignored unsupported flag ${tok}.`);
      i++;
      continue;
    }
    positional.push(args[i]);
    i++;
  }

  if (positional.length === 0) return { ok: false, error: 'No image name found — the command needs an image, for example: docker run -d -p 8080:80 nginx' };
  const image = positional[0].value;
  const command = positional.slice(1).map((t) => t.value);
  const rawName = flags.name?.[0] || imageBase(image);
  return {
    ok: true,
    service: { name: safeServiceName(rawName), image, command, flags, bools, notes },
  };
}

function parseMount(spec: string): { type?: string; source?: string; target?: string; readonly?: boolean; raw: string } | null {
  const parts: Record<string, string> = {};
  for (const piece of spec.split(',')) {
    const eq = piece.indexOf('=');
    if (eq > 0) parts[piece.slice(0, eq).trim()] = piece.slice(eq + 1).trim();
    else if (piece.trim()) parts[piece.trim()] = 'true';
  }
  if (!parts.target && !parts.destination && !parts.dst) return null;
  return {
    type: parts.type || 'volume',
    source: parts.source || parts.src,
    target: parts.target || parts.destination || parts.dst,
    readonly: parts.readonly === 'true' || parts.ro === 'true',
    raw: spec,
  };
}

function renderYaml(services: ParsedService[]): { yaml: string; notes: string[]; summaries: ComposeServiceSummary[] } {
  const notes: string[] = [];
  const serviceBlocks: string[] = [];
  const customNetworks = new Set<string>();
  const summaries: ComposeServiceSummary[] = [];

  for (const svc of services) {
    const f = svc.flags;
    const b = svc.bools;
    const L: string[] = [];
    const add = (line: string) => L.push('    ' + line);

    add(`image: ${q(svc.image)}`);
    if (f.name?.[0]) add(`container_name: ${q(f.name[0])}`);
    if (f.platform?.[0]) add(`platform: ${q(f.platform[0])}`);
    if (f.pull?.[0]) {
      const p = f.pull[0];
      const mapped = p === 'always' || p === 'missing' || p === 'never' ? p : p === 'true' ? 'always' : '';
      if (mapped) add(`pull_policy: ${mapped}`);
      else notes.push(`--pull=${p} was not mapped; Compose accepts always, missing or never.`);
    }
    if (f.restart?.[0]) add(`restart: ${q(f.restart[0])}`);
    if (f.hostname?.[0]) add(`hostname: ${q(f.hostname[0])}`);
    if (f.user?.[0]) add(`user: ${q(f.user[0])}`);
    if (f.workdir?.[0]) add(`working_dir: ${q(f.workdir[0])}`);

    if (f.entrypoint?.length) {
      const ep = f.entrypoint[f.entrypoint.length - 1];
      add(`entrypoint: ${JSON.stringify(ep === '' ? [] : ['/bin/sh', '-c', ep])}`);
      notes.push(`--entrypoint ${q(ep)} was written as ["\/bin\/sh", "-c", …] so shell syntax still works; remove the wrapper if your entrypoint is a binary.`);
    }
    if (svc.command.length) add(`command: ${JSON.stringify(svc.command)}`);

    const ports = f.publish ?? [];
    if (ports.length) {
      add('ports:');
      for (const p of ports) L.push(`      - ${q(p)}`);
    }
    if (b.has('publish-all')) notes.push('-P / --publish-all was ignored — list the ports you need with -p so the mapping is explicit.');
    if (f.expose?.length) {
      add('expose:');
      for (const e of f.expose) L.push(`      - ${q(e)}`);
    }

    const env = f.env ?? [];
    if (env.length) {
      add('environment:');
      for (const e of env) L.push(`      - ${q(e)}`);
    }
    if (f['env-file']?.length) {
      add('env_file:');
      for (const e of f['env-file']) L.push(`      - ${q(e)}`);
    }

    const vols = f.volume ?? [];
    const mounts = (f.mount ?? []).map(parseMount);
    if (vols.length || mounts.length) {
      add('volumes:');
      for (const v of vols) L.push(`      - ${q(v)}`);
      for (const m of mounts) {
        if (!m) { notes.push(`Could not parse --mount value; copy it to long syntax manually.`); continue; }
        L.push(`      - type: ${m.type}`);
        if (m.source) L.push(`        source: ${q(m.source)}`);
        if (m.target) L.push(`        target: ${q(m.target)}`);
        if (m.readonly) L.push('        read_only: true');
      }
    }
    if (f.tmpfs?.length) {
      add('tmpfs:');
      for (const t of f.tmpfs) L.push(`      - ${q(t)}`);
    }

    const net = f.network?.[0];
    if (net) {
      if (net === 'host' || net === 'none') {
        add(`network_mode: ${net}`);
      } else if (net === 'bridge' || net === 'default') {
        // default bridge: Compose already provides a private bridge network
      } else {
        customNetworks.add(net);
        add('networks:');
        L.push(`      - ${q(net)}`);
      }
    }
    if (f.dns?.length) {
      add('dns:');
      for (const d of f.dns) L.push(`      - ${q(d)}`);
    }
    if (f['dns-search']?.length) {
      add('dns_search:');
      for (const d of f['dns-search']) L.push(`      - ${q(d)}`);
    }
    if (f['add-host']?.length) {
      add('extra_hosts:');
      for (const h of f['add-host']) L.push(`      - ${q(h)}`);
    }
    if (f.label?.length) {
      add('labels:');
      for (const l of f.label) L.push(`      - ${q(l)}`);
    }
    if (f.link?.length) {
      add('links:');
      for (const l of f.link) L.push(`      - ${q(l)}`);
      notes.push('--link is legacy; on a user-defined network containers can reach each other by service name without it.');
    }
    if (f['volumes-from']?.length) {
      add('volumes_from:');
      for (const v of f['volumes-from']) L.push(`      - ${q(v)}`);
    }
    if (f['cap-add']?.length) {
      add('cap_add:');
      for (const v of f['cap-add']) L.push(`      - ${q(v)}`);
    }
    if (f['cap-drop']?.length) {
      add('cap_drop:');
      for (const v of f['cap-drop']) L.push(`      - ${q(v)}`);
    }
    if (f.device?.length) {
      add('devices:');
      for (const v of f.device) L.push(`      - ${q(v)}`);
    }
    if (f['security-opt']?.length) {
      add('security_opt:');
      for (const v of f['security-opt']) L.push(`      - ${q(v)}`);
    }
    if (f.sysctl?.length) {
      add('sysctls:');
      for (const s of f.sysctl) {
        const eq = s.indexOf('=');
        if (eq > 0) L.push(`      ${q(s.slice(0, eq))}: ${q(s.slice(eq + 1))}`);
        else L.push(`      - ${q(s)}`);
      }
    }
    if (f.ulimit?.length) {
      let first = true;
      add('ulimits:');
      for (const u of f.ulimit) {
        const eq = u.indexOf('=');
        if (eq < 0) continue;
        const name = u.slice(0, eq);
        const val = u.slice(eq + 1);
        const [soft, hard] = val.split(':');
        if (first) { L.push(`      ${name}:`); first = false; } else L.push(`      ${name}:`);
        if (hard !== undefined) {
          L.push(`        soft: ${/^\d+$/.test(soft) ? soft : q(soft)}`);
          L.push(`        hard: ${/^\d+$/.test(hard) ? hard : q(hard)}`);
        } else {
          L.push(`        soft: ${/^\d+$/.test(soft) ? soft : q(soft)}`);
          L.push(`        hard: ${/^\d+$/.test(soft) ? soft : q(soft)}`);
        }
      }
    }
    if (f.memory?.[0]) add(`mem_limit: ${q(f.memory[0])}`);
    if (f['memory-reservation']?.[0]) add(`mem_reservation: ${q(f['memory-reservation'][0])}`);
    if (f['memory-swap']?.[0]) notes.push('--memory-swap has no direct Compose field and was skipped.');
    if (f.cpus?.[0]) add(`cpus: ${f.cpus[0]}`);
    if (f['cpu-shares']?.[0]) add(`cpu_shares: ${f['cpu-shares'][0]}`);
    if (b.has('privileged')) add('privileged: true');
    if (b.has('read-only')) add('read_only: true');
    if (b.has('tty')) add('tty: true');
    if (b.has('interactive')) add('stdin_open: true');
    if (b.has('init')) add('init: true');
    if (b.has('rm')) notes.push('--rm has no Compose field: containers stay after exit. Use `docker compose run --rm <service>` for one-off runs or `docker compose down` to clean up.');
    if (b.has('detach')) notes.push('-d / --detach is the default for `docker compose up -d`, so no field was added.');
    if (b.has('oom-kill-disable')) notes.push('--oom-kill-disable cannot be expressed cleanly in Compose and was skipped.');
    if (b.has('disable-content-trust')) notes.push('--disable-content-trust was skipped.');
    if (b.has('sig-proxy')) notes.push('--sig-proxy is only relevant with -t in docker run and was skipped.');
    if (f['health-cmd']?.[0]) {
      add('healthcheck:');
      L.push(`      test: ["CMD-SHELL", ${q(f['health-cmd'][0])}]`);
    }
    if (f['stop-signal']?.[0]) add(`stop_signal: ${q(f['stop-signal'][0])}`);
    if (f['stop-timeout']?.[0]) add(`stop_grace_period: ${q(String(f['stop-timeout'][0]).replace(/^\d+$/, '$&s'))}`);
    if (f['log-driver']?.[0] || f['log-opt']?.length) {
      add('logging:');
      if (f['log-driver']?.[0]) L.push(`      driver: ${q(f['log-driver'][0])}`);
      if (f['log-opt']?.length) {
        L.push('      options:');
        for (const o of f['log-opt']) {
          const eq = o.indexOf('=');
          if (eq > 0) L.push(`        ${q(o.slice(0, eq))}: ${q(o.slice(eq + 1))}`);
        }
      }
    }
    if (f.pid?.[0]) add(`pid: ${q(f.pid[0])}`);
    if (f.ipc?.[0]) add(`ipc: ${q(f.ipc[0])}`);
    if (f['shm-size']?.[0]) add(`shm_size: ${q(f['shm-size'][0])}`);
    if (f['pids-limit']?.[0]) add(`pids_limit: ${f['pids-limit'][0]}`);
    if (f.gpus?.[0]) {
      const g = f.gpus[0];
      add('deploy:');
      L.push('      resources:');
      L.push('        reservations:');
      L.push('          devices:');
      L.push('            - driver: nvidia');
      L.push('              count: ' + (/^\d+$/.test(g) ? g : q(g === 'all' ? 'all' : g)));
      L.push('              capabilities: [gpu]');
    }
    for (const n of svc.notes) notes.push(n);
    if (f.attach?.length) notes.push('--attach was skipped — Compose attaches to logs with `docker compose logs -f`.');
    if (f['group-add']?.length) notes.push('--group-add has no stable Compose field and was skipped.');
    if (f.runtime?.[0] || f.cgroupns?.[0]) notes.push('--runtime / --cgroupns were skipped — set them per host or in the engine config if needed.');

    const block = [`  ${svc.name}:`, ...L].join('\n');
    serviceBlocks.push(block);
    summaries.push({
      name: svc.name,
      image: svc.image,
      command: svc.command,
      ports: ports.slice(),
      volumes: vols.slice(),
      env: env.slice(),
      networks: net && !['host', 'none', 'bridge', 'default'].includes(net) ? [net] : [],
      flagsUsed: [...Object.keys(f), ...b],
    });
  }

  const out: string[] = ['# Generated by codetiny.org — docker run → docker-compose.yml', 'services:', ...serviceBlocks];
  if (customNetworks.size) {
    out.push('networks:');
    for (const net of customNetworks) {
      out.push(`  ${/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(net) ? net : q(net)}:`);
      out.push('    external: true');
      notes.push(`Network "${net}" is marked external: true because docker run expects it to exist — create it with \`docker network create ${net}\` first, or delete those two lines and let Compose create it.`);
    }
  }
  return { yaml: out.join('\n') + '\n', notes: [...new Set(notes)], summaries };
}

/**
 * Convert one or more `docker run …` commands into a docker-compose.yml.
 * Extra text before the first command (like `$ ` prompts) is ignored.
 */
export function dockerRunToCompose(input: string, opts: { serviceName?: string } = {}): DockerComposeResult {
  if (!input || !input.trim()) return { ok: false, error: 'Paste a docker run command first.' };
  const tokens = tokenizeDockerCommand(input);
  if (!tokens.length) return { ok: false, error: 'Paste a docker run command first.' };
  const { commands, leading } = splitCommands(tokens);
  if (!commands.length || !leading.every((t) => /^(sudo|docker|container|run)$/.test(t.value))) {
    return { ok: false, error: 'No `docker run` command found. The command should start with: docker run [OPTIONS] IMAGE [COMMAND]' };
  }
  const services: ParsedService[] = [];
  const usedNames = new Map<string, number>();
  for (let idx = 0; idx < commands.length; idx++) {
    const parsed = parseArgs(commands[idx]);
    if (!parsed.ok) return parsed;
    const svc = parsed.service;
    if (idx === 0 && opts.serviceName) svc.name = safeServiceName(opts.serviceName);
    const base = svc.name;
    const seen = usedNames.get(base) ?? 0;
    usedNames.set(base, seen + 1);
    if (seen > 0) svc.name = `${base}-${seen + 1}`;
    services.push(svc);
  }
  const { yaml, notes, summaries } = renderYaml(services);
  return {
    ok: true,
    serviceName: services[0].name,
    image: services[0].image,
    yaml,
    notes,
    services: summaries,
  };
}
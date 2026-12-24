import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { dockerRunToCompose, tokenizeDockerCommand } from '../src/lib/docker-compose.ts';

test('docker-compose: tokenizer joins backslash continuations and respects quotes', () => {
  const toks = tokenizeDockerCommand('$ docker run -d \\\n  --name web \\\n  -e "A=hello world" \\\n  -e \'B=x y\' nginx');
  assert.deepEqual(toks.map((t) => t.value), ['docker', 'run', '-d', '--name', 'web', '-e', 'A=hello world', '-e', 'B=x y', 'nginx']);
});

test('docker-compose: nginx sample produces valid Compose YAML', () => {
  const r = dockerRunToCompose('docker run -d --name web -p 8080:80 -p 443:443 -v ./html:/usr/share/nginx/html:ro -v certs:/etc/nginx/certs -e NGINX_HOST=example.com -e TZ --restart unless-stopped nginx:1.27-alpine');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const doc = parse(r.yaml);
  const svc = doc.services.web;
  assert.equal(svc.image, 'nginx:1.27-alpine');
  assert.equal(svc.container_name, 'web');
  assert.equal(svc.restart, 'unless-stopped');
  assert.deepEqual(svc.ports, ['8080:80', '443:443']);
  assert.deepEqual(svc.environment, ['NGINX_HOST=example.com', 'TZ']);
  assert.deepEqual(svc.volumes, ['./html:/usr/share/nginx/html:ro', 'certs:/etc/nginx/certs']);
  assert.equal(svc.privileged, undefined);
});

test('docker-compose: complex service maps flags, mount, ulimits, healthcheck and logging', () => {
  const cmd = `docker run -dit --rm --name api \\
    --network appnet -p 127.0.0.1:3000:3000 \\
    -e NODE_ENV=production --env-file .env \\
    --mount type=bind,source=./src,target=/app/src,readonly \\
    -m 512m --cpus 1.5 --ulimit nofile=1024:2048 \\
    --health-cmd 'curl -f http://localhost:3000/health || exit 1' \\
    --log-driver json-file --log-opt max-size=10m \\
    --label traefik.enable=true --cap-drop ALL --security-opt no-new-privileges \\
    node:20-alpine npm start`;
  const r = dockerRunToCompose(cmd);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const doc = parse(r.yaml);
  const svc = doc.services.api;
  assert.deepEqual(svc.command, ['npm', 'start']);
  assert.equal(svc.tty, true);
  assert.equal(svc.stdin_open, true);
  assert.equal(svc.mem_limit, '512m');
  assert.equal(svc.cpus, 1.5);
  assert.deepEqual(svc.env_file, ['.env']);
  assert.deepEqual(svc.volumes, [{ type: 'bind', source: './src', target: '/app/src', read_only: true }]);
  assert.deepEqual(svc.networks, ['appnet']);
  assert.deepEqual(doc.networks, { appnet: { external: true } });
  assert.deepEqual(svc.cap_drop, ['ALL']);
  assert.deepEqual(svc.security_opt, ['no-new-privileges']);
  assert.deepEqual(svc.ulimits, { nofile: { soft: 1024, hard: 2048 } });
  assert.deepEqual(svc.healthcheck, { test: ['CMD-SHELL', 'curl -f http://localhost:3000/health || exit 1'] });
  assert.deepEqual(svc.logging, { driver: 'json-file', options: { 'max-size': '10m' } });
  assert.deepEqual(svc.labels, ['traefik.enable=true']);
  assert.ok(r.notes.some((n) => n.includes('--rm')));
  assert.ok(r.notes.some((n) => n.includes('appnet')));
});

test('docker-compose: converts several docker run commands into several services', () => {
  const r = dockerRunToCompose('docker run -d --name redis -p 6379:6379 redis:7\ndocker run -d --name db -e POSTGRES_PASSWORD=secret -v pgdata:/var/lib/postgresql/data postgres:16');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.services.length, 2);
  const doc = parse(r.yaml);
  assert.deepEqual(Object.keys(doc.services), ['redis', 'db']);
  assert.equal(doc.services.db.image, 'postgres:16');
});

test('docker-compose: network host, short flags and = syntax', () => {
  const host = dockerRunToCompose('docker run --network host -p8080:80 myimg:latest');
  assert.equal(host.ok, true);
  if (host.ok) {
    const svc = parse(host.yaml).services.myimg;
    assert.equal(svc.network_mode, 'host');
    assert.deepEqual(svc.ports, ['8080:80']);
  }
  const short = dockerRunToCompose('docker run -it --rm -u 1000:1000 -w /app -h myhost -l app=demo --name=shell alpine sh');
  assert.equal(short.ok, true);
  if (short.ok) {
    const svc = parse(short.yaml).services.shell;
    assert.equal(svc.user, '1000:1000');
    assert.equal(svc.working_dir, '/app');
    assert.equal(svc.hostname, 'myhost');
    assert.deepEqual(svc.command, ['sh']);
    assert.deepEqual(svc.labels, ['app=demo']);
  }
});

test('docker-compose: rejects non-docker-run input and missing image, notes unknown flags', () => {
  assert.equal(dockerRunToCompose('kubectl run nginx --image=nginx').ok, false);
  assert.equal(dockerRunToCompose('docker run -d --name x').ok, false);
  assert.equal(dockerRunToCompose('').ok, false);
  const unk = dockerRunToCompose('docker run --mystery alpine');
  assert.equal(unk.ok, true);
  if (unk.ok) assert.ok(unk.notes.some((n) => n.includes('--mystery')));
});

test('docker-compose: derives service name from image and de-duplicates', () => {
  const r = dockerRunToCompose('docker run nginx:latest\ndocker run nginx:alpine');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.services[0].name, 'nginx');
  assert.equal(r.services[1].name, 'nginx-2');
});

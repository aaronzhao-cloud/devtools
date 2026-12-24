import test from 'node:test';
import assert from 'node:assert/strict';
import { GITIGNORE_TEMPLATES, GITIGNORE_GROUPS, generateGitignore, DOCKER_STACKS, generateDockerfile, generateDockerignore } from '../src/lib/project-templates.ts';

test('gitignore: merges templates with headers and dedupes repeated patterns', () => {
  const r = generateGitignore(['node', 'python', 'vscode']);
  assert.equal(r.ok, true);
  assert.ok(r.text.includes('# Node.js'));
  assert.ok(r.text.includes('node_modules/'));
  assert.ok(r.text.includes('# Python'));
  assert.ok(r.text.includes('__pycache__/'));
  assert.ok(r.text.includes('# VS Code'));
  assert.ok(r.text.includes('.vscode/*'));
  assert.ok(r.text.includes('!.vscode/extensions.json'));
  assert.ok(r.text.endsWith('\n'));
  assert.equal(r.sections.length, 3);
  assert.equal(r.patternCount, r.sections.reduce((n, s) => n + s.patterns.length, 0));
  // `dist/` appears in both node and python templates → emitted once
  assert.equal(r.text.split('\n').filter((l) => l === 'dist/').length, 1);
});

test('gitignore: keeps the order of templates, ignores duplicates/unknowns and requires a choice', () => {
  const r = generateGitignore(['vscode', 'node', 'node', 'nope']);
  assert.equal(r.ok, true);
  assert.ok(r.warnings.some((w) => /Unknown template “nope”/.test(w)));
  assert.ok(r.text.indexOf('# Node.js') < r.text.indexOf('# VS Code'));
  assert.equal(r.sections.length, 2);

  const empty = generateGitignore([]);
  assert.equal(empty.ok, false);
  assert.ok(empty.warnings.length > 0);
});

test('gitignore: env template un-ignores the example file and covers secrets', () => {
  const r = generateGitignore(['env']);
  assert.equal(r.ok, true);
  assert.ok(r.sections[0].patterns.includes('.env'));
  assert.ok(r.sections[0].patterns.includes('!.env.example'));
  assert.ok(r.sections[0].patterns.includes('*.pem'));
});

test('gitignore: every template in the catalog has unique id, group and usable patterns', () => {
  const ids = new Set<string>();
  assert.ok(GITIGNORE_TEMPLATES.length >= 25);
  assert.ok(GITIGNORE_GROUPS.length >= 3);
  for (const t of GITIGNORE_TEMPLATES) {
    assert.ok(!ids.has(t.id), `duplicate id ${t.id}`);
    ids.add(t.id);
    assert.ok(t.name.length > 0);
    assert.ok(GITIGNORE_GROUPS.includes(t.group));
    assert.ok(t.patterns.length >= 1);
    for (const p of t.patterns) {
      assert.ok(p.trim().length > 0 && p === p.trim());
      assert.ok(!p.startsWith('# '));
    }
  }
  for (const g of GITIGNORE_GROUPS) assert.ok(GITIGNORE_TEMPLATES.some((t) => t.group === g));
});

test('dockerfile: Node.js stack with package manager variants', () => {
  const r = generateDockerfile('node', { port: 4000 });
  assert.equal(r.ok, true);
  assert.ok(r.text.includes('FROM node:22-alpine AS deps'));
  assert.ok(r.text.includes('COPY package*.json ./'));
  assert.ok(r.text.includes('RUN npm ci --omit=dev'));
  assert.ok(r.text.includes('EXPOSE 4000'));
  assert.ok(r.text.includes('CMD ["node", "server.js"]'));
  assert.ok(r.warnings.some((w) => /server\.js/.test(w)));

  const pnpm = generateDockerfile('node', { packageManager: 'pnpm', nodeVersion: '20-alpine' });
  assert.equal(pnpm.ok, true);
  assert.ok(pnpm.text.includes('FROM node:20-alpine AS deps'));
  assert.ok(pnpm.text.includes('RUN corepack enable'));
  assert.ok(pnpm.text.includes('COPY package.json pnpm-lock.yaml* ./'));
  assert.ok(pnpm.text.includes('RUN pnpm install --frozen-lockfile'));

  const yarn = generateDockerfile('node', { packageManager: 'yarn' });
  assert.ok(yarn.text.includes('RUN yarn install --frozen-lockfile'));
  assert.ok(yarn.text.includes('EXPOSE 3000'));
});

test('dockerfile: Next.js standalone, Astro nginx, Python, Go, Java, Rust, PHP stacks', () => {
  const next = generateDockerfile('nextjs', { port: 8080 });
  assert.equal(next.ok, true);
  assert.ok(next.text.includes('AS runner'));
  assert.ok(next.text.includes('.next/standalone'));
  assert.ok(next.text.includes('ENV PORT=8080'));
  assert.ok(next.warnings.some((w) => /standalone/.test(w)));

  const astro = generateDockerfile('astro');
  assert.ok(astro.text.includes('FROM nginx:alpine'));
  assert.ok(astro.text.includes('COPY --from=build /app/dist /usr/share/nginx/html'));

  const py = generateDockerfile('python', { port: 5000 });
  assert.ok(py.text.includes('FROM python:3.12-slim'));
  assert.ok(py.text.includes('RUN pip install --no-cache-dir -r requirements.txt'));
  assert.ok(py.text.includes('EXPOSE 5000'));
  assert.ok(py.warnings.some((w) => /gunicorn/.test(w)));

  const go = generateDockerfile('go');
  assert.ok(go.text.includes('CGO_ENABLED=0 go build'));
  assert.ok(go.text.includes('gcr.io/distroless/static-debian12:nonroot'));
  assert.ok(go.text.includes('EXPOSE 8080'));

  const java = generateDockerfile('java');
  assert.ok(java.text.includes('maven:3.9-eclipse-temurin-21'));
  assert.ok(java.text.includes('eclipse-temurin:21-jre-alpine'));

  const rust = generateDockerfile('rust', { appName: 'my-server' });
  assert.ok(rust.text.includes('COPY --from=build /src/target/release/my-server'));
  assert.ok(rust.text.includes('run: 1') === false);
  assert.ok(rust.warnings.some((w) => /my-server/.test(w)));

  const php = generateDockerfile('php');
  assert.ok(php.text.includes('FROM php:8.3-apache'));
  assert.ok(php.text.includes('a2enmod rewrite'));
});

test('dockerfile: every stack produces a FROM…CMD/ENTRYPOINT and unique stack ids', () => {
  const ids = new Set(DOCKER_STACKS.map((s) => s.id));
  assert.equal(ids.size, DOCKER_STACKS.length);
  assert.ok(DOCKER_STACKS.length >= 7);
  for (const s of DOCKER_STACKS) {
    const r = generateDockerfile(s.id);
    assert.equal(r.ok, true, s.id);
    assert.ok(r.text.includes('FROM '), s.id);
    assert.ok(/(?:CMD|ENTRYPOINT) /.test(r.text), s.id);
    assert.ok(r.text.includes('EXPOSE '), s.id);
  }
  assert.equal(generateDockerfile('nope' as any).ok, false);
});

test('dockerignore: includes base ignores plus stack-specific directories', () => {
  const node = generateDockerignore('node');
  assert.ok(node.includes('.git'));
  assert.ok(node.includes('node_modules'));
  assert.ok(node.includes('.env.*'));
  assert.ok(node.includes('Dockerfile'));
  const py = generateDockerignore('python');
  assert.ok(py.includes('__pycache__'));
  assert.ok(py.includes('.venv'));
});
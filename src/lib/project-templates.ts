// .gitignore, Dockerfile and .dockerignore template generator for common stacks.

export type GitignoreTemplate = {
  id: string;
  name: string;
  group: string;
  patterns: string[];
};

export const GITIGNORE_TEMPLATES: GitignoreTemplate[] = [
  // ---- languages & runtimes ----
  { id: 'node', name: 'Node.js', group: 'Languages & runtimes', patterns: [
    'node_modules/', '.npm/', '.pnpm-store/', '.pnp.*', '.yarn/*', '!.yarn/patches', '!.yarn/releases', '!.yarn/plugins', '!.yarn/sdks', '!.yarn/versions',
    'npm-debug.log*', 'yarn-debug.log*', 'yarn-error.log*', 'pnpm-debug.log*', 'coverage/', '.nyc_output/', '.eslintcache', '.cache/', '.turbo/',
    'dist/', 'build/', '*.tsbuildinfo', '.DS_Store',
  ] },
  { id: 'nextjs', name: 'Next.js', group: 'Languages & runtimes', patterns: ['.next/', 'out/', '.vercel/', 'next-env.d.ts.timestamp-*'] },
  { id: 'astro', name: 'Astro', group: 'Languages & runtimes', patterns: ['.astro/', '.output/', '.vercel/'] },
  { id: 'vite', name: 'Vite', group: 'Languages & runtimes', patterns: ['dist/', 'dist-ssr/', '*.local', '.vite/'] },
  { id: 'python', name: 'Python', group: 'Languages & runtimes', patterns: ['__pycache__/', '*.py[cod]', '*$py.class', '*.so', '.venv/', 'venv/', 'env/', '.env/', 'ENV/', 'build/', 'develop-eggs/', 'dist/', 'downloads/', 'eggs/', '.eggs/', 'lib/', 'lib64/', 'parts/', 'sdist/', 'var/', 'wheels/', '*.egg-info/', '.installed.cfg', '*.egg', '.pytest_cache/', '.mypy_cache/', '.ruff_cache/', '.coverage', 'htmlcov/', '.tox/', '.hypothesis/'] },
  { id: 'django', name: 'Django', group: 'Languages & runtimes', patterns: ['*.log', 'local_settings.py', 'db.sqlite3', 'db.sqlite3-journal', 'media/', 'staticfiles/', 'static_root/'] },
  { id: 'go', name: 'Go', group: 'Languages & runtimes', patterns: ['*.exe', '*.exe~', '*.dll', '*.so', '*.dylib', '*.test', '*.out', 'vendor/', 'go.work', 'go.work.sum'] },
  { id: 'rust', name: 'Rust', group: 'Languages & runtimes', patterns: ['/target/', '**/*.rs.bk', '*.pdb'] },
  { id: 'java', name: 'Java', group: 'Languages & runtimes', patterns: ['*.class', '*.jar', '*.war', '*.ear', '*.nar', 'hs_err_pid*', 'replay_pid*', 'target/', 'build/', 'out/'] },
  { id: 'gradle', name: 'Gradle', group: 'Languages & runtimes', patterns: ['.gradle/', 'build/', '!gradle/wrapper/gradle-wrapper.jar', '!**/src/main/**/build/', '!**/src/test/**/build/'] },
  { id: 'kotlin', name: 'Kotlin', group: 'Languages & runtimes', patterns: ['*.kotlin_module', '.kotlin/', '*.iml'] },
  { id: 'ruby', name: 'Ruby', group: 'Languages & runtimes', patterns: ['*.gem', '*.rbc', '/.config', '/coverage/', '/InstalledFiles', '/pkg/', '/spec/reports/', '/test/tmp/', '/test/version_tmp/', '/tmp/', '.bundle/', 'vendor/bundle/', '*.log'] },
  { id: 'rails', name: 'Rails', group: 'Languages & runtimes', patterns: ['/.bundle', '/db/*.sqlite3', '/db/*.sqlite3-*', '/log/*', '/public/uploads/*', '/storage/*', '/tmp/*', '!.keep'] },
  { id: 'php', name: 'PHP', group: 'Languages & runtimes', patterns: ['vendor/', 'composer.phar', '*.cache', '.phpunit.result.cache', '.php-cs-fixer.cache'] },
  { id: 'laravel', name: 'Laravel', group: 'Languages & runtimes', patterns: ['/public/build/', '/public/hot', '/storage/*.key', '/storage/pail', '.env.backup', '.env.production', 'Homestead.json', 'Homestead.yaml', 'auth.json', '.fleet/'] },
  { id: 'dotnet', name: '.NET / C#', group: 'Languages & runtimes', patterns: ['bin/', 'obj/', '*.suo', '*.user', '*.userosscache', '*.sln.docstates', '*.userprefs', 'packages/', '*.nupkg', 'TestResults/', 'artifacts/', '.vs/'] },
  { id: 'cpp', name: 'C / C++', group: 'Languages & runtimes', patterns: ['*.o', '*.obj', '*.a', '*.lib', '*.dll', '*.so', '*.dylib', '*.exe', '*.out', 'cmake-build-*/', 'build/'] },
  { id: 'dart', name: 'Dart / Flutter', group: 'Languages & runtimes', patterns: ['.dart_tool/', '.packages', '.pub-cache/', '.pub/', 'build/', '.flutter-plugins', '.flutter-plugins-dependencies', '*.g.dart', '*.freezed.dart'] },
  { id: 'swift', name: 'Swift / Xcode', group: 'Languages & runtimes', patterns: ['*.xcuserstate', 'xcuserdata/', 'DerivedData/', 'build/', '*.hmap', '*.ipa', '*.dSYM.zip', '*.dSYM', 'Pods/', 'Carthage/Build/', '.swiftpm/'] },
  { id: 'unity', name: 'Unity', group: 'Languages & runtimes', patterns: ['/[Ll]ibrary/', '/[Tt]emp/', '/[Oo]bj/', '/[Bb]uild/', '/[Bb]uilds/', '/[Ll]ogs/', '/[Uu]ser[Ss]ettings/', '*.csproj', '*.unityproj', '*.sln', '*.pidb', '*.booproj', '*.svd', '*.pdb', '*.mdb', '*.opendb', '*.VC.db', 'sysinfo.txt', '*.apk', '*.aab', '*.unitypackage', '*.app'] },

  // ---- tools & infra ----
  { id: 'terraform', name: 'Terraform', group: 'Tools & infra', patterns: ['**/.terraform/*', '*.tfstate', '*.tfstate.*', 'crash.log', 'crash.*.log', '*.tfvars', '*.tfvars.json', 'override.tf', 'override.tf.json', '*_override.tf', '*_override.tf.json', '.terraformrc', 'terraform.rc'] },
  { id: 'env', name: 'Environment & secrets', group: 'Tools & infra', patterns: ['.env', '.env.*', '!.env.example', '!.env.sample', '*.pem', '*.key', '*.p12', '*.pfx', '.secrets/', 'secrets.json'] },
  { id: 'logs', name: 'Logs & temp files', group: 'Tools & infra', patterns: ['*.log', 'logs/', 'tmp/', 'temp/', '*.tmp', '*.bak'] },
  { id: 'docker', name: 'Docker overrides', group: 'Tools & infra', patterns: ['docker-compose.override.yml', '.docker/'] },

  // ---- editors ----
  { id: 'vscode', name: 'VS Code', group: 'Editors & OS', patterns: ['.vscode/*', '!.vscode/extensions.json', '!.vscode/settings.json', '*.code-workspace'] },
  { id: 'jetbrains', name: 'JetBrains (IntelliJ / WebStorm)', group: 'Editors & OS', patterns: ['.idea/', '*.iml', '*.ipr', '*.iws', 'out/'] },
  { id: 'vim', name: 'Vim / Neovim', group: 'Editors & OS', patterns: ['*.swp', '*.swo', '*~', '.history/'] },
  { id: 'sublime', name: 'Sublime Text', group: 'Editors & OS', patterns: ['*.sublime-workspace', '*.sublime-project'] },

  // ---- operating systems ----
  { id: 'macos', name: 'macOS', group: 'Editors & OS', patterns: ['.DS_Store', '.AppleDouble', '.LSOverride', '._*', '.DocumentRevisions-V100', '.fseventsd', '.Spotlight-V100', '.TemporaryItems', '.Trashes', '.VolumeIcon.icns', '.com.apple.timemachine.donotpresent'] },
  { id: 'windows', name: 'Windows', group: 'Editors & OS', patterns: ['Thumbs.db', 'Thumbs.db:encryptable', 'ehthumbs.db', 'Desktop.ini', '$RECYCLE.BIN/', '*.stackdump'] },
  { id: 'linux', name: 'Linux', group: 'Editors & OS', patterns: ['*~', '.directory', '.Trash-*', '.nfs*'] },
];

export const GITIGNORE_GROUPS = [...new Set(GITIGNORE_TEMPLATES.map((t) => t.group))];
export const GITIGNORE_MAP: Record<string, GitignoreTemplate> = Object.fromEntries(GITIGNORE_TEMPLATES.map((t) => [t.id, t]));

export type GitignoreResult = {
  ok: boolean;
  text: string;
  sections: Array<{ name: string; patterns: string[] }>;
  patternCount: number;
  warnings: string[];
};

export function generateGitignore(ids: string[]): GitignoreResult {
  const warnings: string[] = [];
  const chosen: GitignoreTemplate[] = [];
  const seenIds = new Set<string>();
  for (const raw of ids || []) {
    const id = String(raw || '').trim().toLowerCase();
    if (!id || seenIds.has(id)) continue;
    seenIds.add(id);
    const tpl = GITIGNORE_MAP[id];
    if (!tpl) { warnings.push(`Unknown template “${id}” — skipped.`); continue; }
    chosen.push(tpl);
  }
  if (!chosen.length) return { ok: false, text: '', sections: [], patternCount: 0, warnings: ['Pick at least one stack or tool to build a .gitignore.'] };
  const order = new Map(GITIGNORE_TEMPLATES.map((t, i) => [t.id, i]));
  chosen.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  const taken = new Set<string>();
  const sections: Array<{ name: string; patterns: string[] }> = [];
  for (const tpl of chosen) {
    const patterns: string[] = [];
    for (const p of tpl.patterns) {
      if (taken.has(p)) continue;
      taken.add(p);
      patterns.push(p);
    }
    if (patterns.length) sections.push({ name: tpl.name, patterns });
  }
  const lines: string[] = ['# Generated by codetiny.org — .gitignore generator', ''];
  for (const sec of sections) {
    lines.push(`# ${sec.name}`);
    for (const p of sec.patterns) lines.push(p);
    lines.push('');
  }
  const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
  const patternCount = sections.reduce((n, s) => n + s.patterns.length, 0);
  return { ok: true, text, sections, patternCount, warnings };
}

// ---------- Dockerfile ----------

export type DockerStack = 'node' | 'nextjs' | 'astro' | 'python' | 'go' | 'java' | 'rust' | 'php';

export const DOCKER_STACKS: Array<{ id: DockerStack; name: string; note: string }> = [
  { id: 'node', name: 'Node.js app (Express / Fastify / plain)', note: 'Multi-stage with production node_modules; expects server.js or a start script.' },
  { id: 'nextjs', name: 'Next.js (standalone output)', note: 'Requires output: "standalone" in next.config.js.' },
  { id: 'astro', name: 'Astro / static site (nginx)', note: 'Builds dist/ and serves it with nginx:alpine.' },
  { id: 'python', name: 'Python app (pip + requirements.txt)', note: 'Gunicorn-ready slim image; expects app.py.' },
  { id: 'go', name: 'Go binary (distroless)', note: 'Static binary, nonroot distroless runtime.' },
  { id: 'java', name: 'Java (Maven + Spring Boot jar)', note: 'Maven build stage, JRE alpine runtime.' },
  { id: 'rust', name: 'Rust binary (cargo release)', note: 'Layer-cached dependency build, slim runtime.' },
  { id: 'php', name: 'PHP 8.3 + Apache', note: 'mod_rewrite enabled; copy your app to /var/www/html.' },
];

export type DockerfileOptions = {
  port?: number;
  packageManager?: 'npm' | 'pnpm' | 'yarn';
  nodeVersion?: string; // e.g. "22-alpine"
  pythonVersion?: string; // e.g. "3.12-slim"
  goVersion?: string; // e.g. "1.23-alpine"
  javaVersion?: string; // e.g. "21"
  appName?: string; // binary / entry name
};

export type DockerfileResult = { ok: boolean; stack: DockerStack; text: string; warnings: string[] };

function pmCommands(pm: 'npm' | 'pnpm' | 'yarn', dev: boolean): { lockCopy: string; install: string; enable: string; build: string } {
  const omit = dev ? '' : ' --omit=dev';
  if (pm === 'pnpm') {
    return { enable: 'RUN corepack enable', lockCopy: 'COPY package.json pnpm-lock.yaml* ./', install: `RUN pnpm install --frozen-lockfile${omit ? '' : ''}${dev ? '' : ''}`, build: 'RUN pnpm build' };
  }
  if (pm === 'yarn') {
    return { enable: 'RUN corepack enable', lockCopy: 'COPY package.json yarn.lock* ./', install: 'RUN yarn install --frozen-lockfile', build: 'RUN yarn build' };
  }
  return { enable: '', lockCopy: 'COPY package*.json ./', install: `RUN npm ci${omit}`, build: 'RUN npm run build' };
}

export function generateDockerfile(stack: DockerStack, options: DockerfileOptions = {}): DockerfileResult {
  const warnings: string[] = [];
  const port = Number(options.port) > 0 ? Math.floor(Number(options.port)) : 0;
  const pm: 'npm' | 'pnpm' | 'yarn' = options.packageManager === 'pnpm' || options.packageManager === 'yarn' ? options.packageManager : 'npm';
  const nodeV = options.nodeVersion?.trim() || '22-alpine';
  const pyV = options.pythonVersion?.trim() || '3.12-slim';
  const goV = options.goVersion?.trim() || '1.23-alpine';
  const javaV = options.javaVersion?.trim() || '21';
  const appName = (options.appName || 'app').replace(/[^a-zA-Z0-9._-]/g, '') || 'app';

  const header = (s: string) => `# ${s}\n# Generated by codetiny.org — Dockerfile generator\n`;
  let text = '';
  let finalPort = port;

  switch (stack) {
    case 'node': {
      const c = pmCommands(pm, false);
      finalPort = port || 3000;
      const installDev = pm === 'npm' ? 'RUN npm ci --omit=dev' : c.install;
      text = `${header('Node.js')}
FROM node:${nodeV} AS deps
WORKDIR /app
${c.enable ? c.enable + '\n' : ''}${c.lockCopy}
${installDev}

FROM node:${nodeV}
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY . .
USER node
EXPOSE ${finalPort}
CMD ["node", "server.js"]
`;
      warnings.push('Adjust CMD ["node", "server.js"] if your entry file or start script is different (e.g. pnpm start).');
      break;
    }
    case 'nextjs': {
      const c = pmCommands(pm, true);
      finalPort = port || 3000;
      text = `${header('Next.js (standalone) — add output: "standalone" to next.config.js')}
FROM node:${nodeV} AS deps
WORKDIR /app
${c.enable ? c.enable + '\n' : ''}${c.lockCopy}
${c.install}

FROM node:${nodeV} AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
${c.build}

FROM node:${nodeV} AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup -S nodejs && adduser -S nextjs -G nodejs
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE ${finalPort}
ENV PORT=${finalPort}
ENV HOSTNAME=0.0.0.0
CMD ["node", "server.js"]
`;
      warnings.push('Next.js standalone output must be enabled: set output: "standalone" in next.config.js (or .mjs).');
      break;
    }
    case 'astro': {
      const c = pmCommands(pm, true);
      finalPort = port || 80;
      text = `${header('Astro / static site → nginx')}
FROM node:${nodeV} AS build
WORKDIR /app
${c.enable ? c.enable + '\n' : ''}${c.lockCopy}
${c.install}
COPY . .
${c.build}

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE ${finalPort}
CMD ["nginx", "-g", "daemon off;"]
`;
      warnings.push('The build stage expects the static output in /app/dist — change it if your output directory differs.');
      break;
    }
    case 'python': {
      finalPort = port || 8000;
      text = `${header('Python')}
FROM python:${pyV}
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 \\
    PYTHONUNBUFFERED=1
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN useradd --create-home appuser
USER appuser
EXPOSE ${finalPort}
CMD ["python", "app.py"]
`;
      warnings.push('Add gunicorn / uvicorn to requirements.txt and change CMD for production (e.g. CMD ["gunicorn", "app:app", "-b", "0.0.0.0:' + finalPort + '"]).');
      break;
    }
    case 'go': {
      finalPort = port || 8080;
      text = `${header('Go (distroless, nonroot)')}
FROM golang:${goV} AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/server .

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/server /server
EXPOSE ${finalPort}
ENTRYPOINT ["/server"]
`;
      warnings.push('Make sure go.sum exists and your main package is in the build context root (or add ./cmd/... to the go build command).');
      break;
    }
    case 'java': {
      finalPort = port || 8080;
      text = `${header('Java (Maven + JRE)')}
FROM maven:3.9-eclipse-temurin-${javaV} AS build
WORKDIR /src
COPY pom.xml .
RUN mvn -B dependency:go-offline
COPY src ./src
RUN mvn -B -DskipTests package

FROM eclipse-temurin:${javaV}-jre-alpine
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app
COPY --from=build /src/target/*.jar app.jar
USER app
EXPOSE ${finalPort}
ENTRYPOINT ["java", "-jar", "app.jar"]
`;
      warnings.push('If your build produces multiple jars, replace target/*.jar with the exact artifact name.');
      break;
    }
    case 'rust': {
      finalPort = port || 8080;
      text = `${header('Rust (cargo release)')}
FROM rust:1-slim AS build
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
RUN mkdir src && echo "fn main() {}" > src/main.rs && cargo build --release && rm -rf src
COPY . .
RUN touch src/main.rs && cargo build --release

FROM debian:bookworm-slim
RUN useradd --create-home app
COPY --from=build /src/target/release/${appName} /usr/local/bin/app
USER app
EXPOSE ${finalPort}
CMD ["app"]
`;
      warnings.push(`The compiled binary must be named “${appName}” — set the app name field to match [package] name in Cargo.toml.`);
      break;
    }
    case 'php': {
      finalPort = port || 80;
      text = `${header('PHP + Apache')}
FROM php:8.3-apache
RUN a2enmod rewrite
WORKDIR /var/www/html
COPY . .
EXPOSE ${finalPort}
CMD ["apache2-foreground"]
`;
      warnings.push('Add extensions with docker-php-ext-install in the builder if your app needs them (e.g. pdo_mysql).');
      break;
    }
    default: {
      return { ok: false, stack, text: '', warnings: ['Choose a stack to generate a Dockerfile.'] };
    }
  }
  return { ok: true, stack, text, warnings: [...new Set(warnings)] };
}

export function generateDockerignore(stack: DockerStack = 'node'): string {
  const base = ['# Generated by codetiny.org', '.git', '.gitignore', '.DS_Store', '*.log', '.env', '.env.*', '!.env.example'];
  const extra: Record<DockerStack, string[]> = {
    node: ['node_modules', 'dist', 'build', 'coverage', '.next', '.astro', '.turbo'],
    nextjs: ['node_modules', '.next', 'out', 'coverage'],
    astro: ['node_modules', 'dist', '.astro', '.vercel'],
    python: ['__pycache__', '*.pyc', '.venv', 'venv', '.pytest_cache', '.mypy_cache', 'htmlcov'],
    go: ['bin', 'vendor'],
    java: ['target', '.mvn', '*.iml'],
    rust: ['target'],
    php: ['vendor', '.phpunit.result.cache'],
  };
  return [...base, ...extra[stack], 'Dockerfile', '.dockerignore', ''].join('\n');
}
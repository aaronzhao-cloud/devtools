// 首页/分类页排序 —— 按"老外搜得最多的刚需工具"排，不按注册顺序。
// 改顺序只改这个数组：越靠前越热（1 = 最热）。没列到的工具排在后面、按名字 A–Z。
export const POPULAR_ORDER: string[] = [
  'json-formatter',
  'base64-encode-decode',
  'url-encode-decode',
  'unix-timestamp-converter',
  'regex-tester',
  'uuid-generator',
  'jwt-decoder',
  'hash-generator',
  'password-generator',
  'qr-code-generator',
  'json-viewer',
  'word-counter',
  'text-diff',
  'cron-expression-generator',
  'color-converter',
  'image-compressor',
  'image-converter',
  'case-converter',
  'sql-formatter',
  'json-to-typescript-interface',
  'json-diff',
  'json-to-excel',
  'json-to-go',
  'json-to-yaml',
  'yaml-to-json',
  'csv-to-json',
  'xml-to-json',
  'json-to-xml',
  'json-escape-unescape',
  'json-editor',
  'large-json-formatter',
  'json-schema-generator',
  'json-to-python',
  'json-to-csharp',
  'json-to-java-record',
  'json-to-kotlin',
  'json-to-dart',
  'json-to-swift',
  'json-to-zod',
  'xml-formatter',
  'css-formatter',
  'html-escape-unescape',
  'hex-converter',
  'unicode-converter',
  'number-base-converter',
  'unit-converter',
  'roman-numeral-converter',
  'age-calculator',
  'date-calculator',
  'timezone-converter',
  'stopwatch',
  'number-to-words',
  'slug-generator',
  'remove-duplicate-lines',
  'markdown-editor',
  'bcrypt-generator',
  'jwt-encoder',
  'aes-encrypt-decrypt',
  'htpasswd-generator',
  'chmod-calculator',
  'dns-lookup',
  'whois-lookup',
  'ssl-certificate-checker',
  'http-headers-checker',
  'http-status-codes',
  'subnet-calculator',
  'user-agent-parser',
  'mime-type-lookup',
  'curl-to-code',
  'xpath-tester',
  'robots-txt-generator',
  'csp-generator',
  'dkim-record-generator',
  'spf-record-generator',
  'dmarc-record-generator',
  'email-header-analyzer',
  'csr-generator',
  'x509-certificate-decoder',
  'self-signed-certificate-generator',
  'qr-code-decoder',
  'ulid-generator',
  'random-number-generator',
  'barcode-generator',
  'favicon-generator',
  'image-to-base64',
  'keyboard-tester',
  'mock-data-generator',
  'lorem-ipsum-generator',
  'morse-code-translator',
  'plantuml-editor',
  'mysql-to-postgresql',
  'excel-to-json',
  'json-to-sql',
  'json-to-openapi',
  'llms-txt-generator',
  'json-schema-validator',
  'yaml-validator',
  'csv-to-sql',
  'jwt-secret-generator',
  'env-to-json',
  'meta-tag-generator',
  'html-to-markdown',
  'markdown-to-html',
  'toml-to-json',
  'schema-markup-generator',
  'ai-robots-txt-generator',
  'kubernetes-yaml-validator',
  'open-graph-generator',
  'cors-checker',
  'sql-to-er-diagram',
  'pfx-p12-to-pem',
  'json-repair',
  'xml-validator',
  'docker-run-to-compose',
  'url-parser',
  'hmac-generator',
  'openapi-validator',
];

const RANK = new Map<string, number>(POPULAR_ORDER.map((slug, i) => [slug, i]));

export const rankOf = (slug: string): number => (RANK.has(slug) ? (RANK.get(slug) as number) : 1000);

/** 稳定排序：按热度（POPULAR_ORDER），没列到的排后面按名字 A–Z */
export function sortByPopular<T extends { slug: string; name: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const ra = rankOf(a.slug);
    const rb = rankOf(b.slug);
    if (ra !== rb) return ra - rb;
    return a.name.localeCompare(b.name);
  });
}

/** 最近一批新上的工具：首页/卡片上挂 "New" 标（只标真正新加的工具，不是"最近改过"） */
export const NEW_SLUGS = ['json-to-dart', 'json-to-swift', 'json-to-zod', 'yaml-to-json', 'curl-to-code'];
export const isNewTool = (slug: string): boolean => NEW_SLUGS.includes(slug);

/** 卡片/列表用的一句话简介：取 description 第一句 */
export function oneLine(description: string, max = 96): string {
  const first = String(description || '').split(/(?<=[.!?])\s/)[0].trim();
  if (first.length <= max) return first;
  return first.slice(0, max - 1).trimEnd() + '…';
}
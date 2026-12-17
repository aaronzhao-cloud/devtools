// 工具注册表 —— 加新工具只在这里加一条，路由 / 首页 / sitemap 自动生成
// 一个 slug 对应一个长尾词，一个页面只服务这一个词
export type ToolCategory = 'json' | 'diagram' | 'text';

export type Tool = {
  slug: string;
  category: ToolCategory;
  emoji: string;
  name: string;
  brand: string;
  brandHtml: string;
  title: string; // 55–60 字符
  description: string; // 140–160 字符
  h1: string;
  intro: string;
  steps: string[];
  faq: { q: string; a: string }[];
  updated: string;
};

export const tools: Tool[] = [
  {
    slug: 'json-to-typescript-interface',
    category: 'json',
    emoji: '🧩',
    name: 'JSON to TypeScript',
    brand: 'JSON to TS',
    brandHtml: 'JSON<span>→TS</span>',
    title: 'JSON to TypeScript Interface Generator — Free, Instant',
    description:
      'Paste JSON and get TypeScript interfaces in one click. Nested objects become their own interfaces, arrays of objects merge into one type, nothing is uploaded.',
    h1: 'JSON to TypeScript interface, in one paste',
    intro:
      'Drop in a response body or a config file and get interfaces you can paste straight into your editor. Nested objects get their own names, keys that only show up in some array items are marked optional, and numbers, booleans and null are typed properly instead of everything turning into `any`.',
    steps: [
      'Paste the JSON — an object, or an array of objects.',
      'Rename the root interface if you want something other than Root.',
      'Hit Convert, then Copy. ⌘/Ctrl + Enter also runs it.',
    ],
    faq: [
      {
        q: 'Does it upload my JSON?',
        a: 'No. Parsing and code generation run in this tab. There is no server endpoint, so you can use it on internal API responses without thinking twice.',
      },
      {
        q: 'How does it handle arrays of objects with different keys?',
        a: 'All items are merged into a single interface. A key that is missing from at least one item is marked optional with `?`, which is what you want for loosely typed API payloads.',
      },
      {
        q: 'What happens with null values?',
        a: 'By default null becomes `unknown`. Tick "mark nullable fields optional" if you would rather have `key?:` on the fields that can be missing.',
      },
      {
        q: 'Can it do type aliases instead of interfaces?',
        a: 'Objects always come out as `interface`, because that is what most people paste next. If the root is an array you get a `type` alias plus the item interface.',
      },
    ],
    updated: '2026-12-18',
  },
  {
    slug: 'json-to-java-record',
    category: 'json',
    emoji: '☕',
    name: 'JSON to Java Record',
    brand: 'JSON to Java',
    brandHtml: 'JSON<span>→Java</span>',
    title: 'JSON to Java Record Generator — Nested Records, Free',
    description:
      'Turn a JSON sample into Java records: nested objects become nested records, arrays become List<T>, and integer and decimal numbers get Long or Double.',
    h1: 'JSON to Java record, without hand-writing the DTO',
    intro:
      'Useful when you are wiring Jackson or Gson to an API and do not feel like writing five nested DTO classes by hand. Paste the payload, get one file with the outer record and its nested records, ready to drop into src/main/java.',
    steps: [
      'Paste a JSON sample — the more fields it has, the better the types.',
      'Set the record name (defaults to Root, use your class name).',
      'Convert, then Copy into your project.',
    ],
    faq: [
      {
        q: 'Which Java version do I need?',
        a: 'Records need Java 16 or newer. The output uses List for arrays, Long and Double for numbers, and Boolean for booleans.',
      },
      {
        q: 'Do nested objects get their own files?',
        a: 'No — they are emitted as nested records inside the outer record, which compiles as a single file and keeps related types together.',
      },
      {
        q: 'Why Long instead of int?',
        a: 'Because JSON numbers can exceed int range and Jackson will happily hand you a long. Boxed types also allow null, which real APIs send more often than the spec suggests.',
      },
      {
        q: 'Will it add Jackson annotations?',
        a: 'Not yet. Field names are converted to camelCase, so most payloads map without annotations; add @JsonProperty yourself for the odd snake_case key.',
      },
    ],
    updated: '2026-12-18',
  },
  {
    slug: 'json-schema-generator',
    category: 'json',
    emoji: '📐',
    name: 'JSON Schema Generator',
    brand: 'JSON Schema',
    brandHtml: 'JSON<span>Schema</span>',
    title: 'JSON Schema Generator from JSON — Draft 2020-12, Free',
    description:
      'Generate a JSON Schema from any JSON sample. Objects, arrays, required fields and integer versus number are inferred, output is draft 2020-12 and ready to validate.',
    h1: 'JSON Schema from a JSON sample',
    intro:
      'Paste a sample payload and get a schema you can hand to Ajv, OpenAPI tooling or a form builder. Required fields come from keys that appear in every array item; anything that only shows up sometimes is left out of required, so valid payloads do not get rejected.',
    steps: [
      'Paste a representative sample — include the optional fields you care about.',
      'Set the schema title.',
      'Convert, copy, and validate with Ajv or your tool of choice.',
    ],
    faq: [
      {
        q: 'Which draft does it output?',
        a: 'Draft 2020-12, which is what Ajv 8 and current OpenAPI tooling expect. Delete the $schema line if your validator wants draft-07 defaults.',
      },
      {
        q: 'How are required fields decided?',
        a: 'A key is required when it appears in every object of an array. Keys missing from at least one item are omitted from required, so the schema accepts both shapes.',
      },
      {
        q: 'Does it guess formats like email or date-time?',
        a: 'No. Guessing formats produces schemas that reject real data, so the output stays structural. Add "format": "email" and friends by hand where you actually want them enforced.',
      },
      {
        q: 'Is the schema strict enough for production?',
        a: 'It is a starting point, not a contract. It has no min/max, pattern or enum constraints — add those from your real requirements.',
      },
    ],
    updated: '2026-12-18',
  },
];

export const toolBySlug = (slug: string) => tools.find((t) => t.slug === slug);
export const categories = [...new Set(tools.map((t) => t.category))];

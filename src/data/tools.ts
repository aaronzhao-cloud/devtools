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
  {
    slug: 'json-formatter',
    category: 'json',
    emoji: '🪄',
    name: 'JSON Formatter',
    brand: 'JSON Format',
    brandHtml: 'JSON<span>Format</span>',
    title: 'JSON Formatter & Validator — Free Online Tool, No Upload',
    description:
      'Format, validate and minify JSON in your browser. Pick 2-space, 4-space or tab indent, sort keys alphabetically, and see the exact line of any syntax error.',
    h1: 'JSON formatter, validator and minifier',
    intro:
      'Paste JSON and get clean, indented output — or minify it in one click. Invalid input is rejected with the line and column of the problem, and everything runs in this tab, so API responses with real data never leave your machine.',
    steps: [
      'Paste your JSON into the box — an object, an array, or any valid JSON value.',
      'Choose the indentation (2 spaces, 4 spaces or tab) and optionally sort keys A → Z.',
      'Press Format or Minify, then Copy or Download. Ctrl/⌘ + Enter formats too.',
    ],
    faq: [
      {
        q: 'Is my JSON uploaded anywhere?',
        a: 'No. Parsing, formatting and minifying run as JavaScript in your browser tab. There is no server endpoint, so it is safe to paste internal API responses, configs and logs.',
      },
      {
        q: 'What does "Sort keys A → Z" do?',
        a: 'It rebuilds every object with its keys in alphabetical order, recursively. Arrays keep their original order. Useful when you want stable output to compare two files.',
      },
      {
        q: 'Does it fix invalid JSON?',
        a: 'It tells you where the problem is (line and column) instead of guessing. Common culprits are trailing commas, single quotes and unquoted keys; fix those and format again.',
      },
      {
        q: 'Does it work offline?',
        a: 'After the page has loaded, formatting and minifying make no network requests at all, so it keeps working if you go offline.',
      },
    ],
    updated: '2026-12-19',
  },
  {
    slug: 'json-diff',
    category: 'json',
    emoji: '🔍',
    name: 'JSON Diff',
    brand: 'JSON Diff',
    brandHtml: 'JSON<span>Diff</span>',
    title: 'JSON Diff — Compare Two JSON Files Online, Free & Private',
    description:
      'Compare two JSON documents and see every added, removed or changed value with its path. Copy the result as a readable list or RFC 6902 JSON Patch.',
    h1: 'JSON diff: compare two JSON documents',
    intro:
      'Paste the original and modified JSON side by side to see exactly what changed — added keys, removed items, new array elements and changed values, each with a path like $.orders[1].total. Copy the result as a list or as a standard RFC 6902 JSON Patch.',
    steps: [
      'Paste the original JSON on the left and the modified JSON on the right.',
      'Press Compare — added, removed and changed values are listed with their paths.',
      'Switch the output to JSON Patch (RFC 6902) if you need a machine-readable patch, then Copy.',
    ],
    faq: [
      {
        q: 'Does key order matter when comparing?',
        a: 'No. Objects are compared by key and value, so reordering keys alone is not reported as a difference. Array order does matter, because arrays are compared by index.',
      },
      {
        q: 'How are arrays compared?',
        a: 'Items at the same index are compared recursively. Extra items at the end of the modified array are reported as added, missing items as removed.',
      },
      {
        q: 'What is JSON Patch (RFC 6902)?',
        a: 'A standard list of add / remove / replace operations with JSON Pointer paths that tools like fast-json-patch can apply to the original document to produce the modified one.',
      },
      {
        q: 'Is my data sent anywhere?',
        a: 'No. Both documents are parsed and compared in your browser tab; nothing is uploaded and there is no server call.',
      },
    ],
    updated: '2026-12-19',
  },
  {
    slug: 'plantuml-editor',
    category: 'diagram',
    emoji: '📐',
    name: 'PlantUML Editor',
    brand: 'PlantUML Editor',
    brandHtml: 'PlantUML<span>Editor</span>',
    title: 'Online PlantUML Editor — Render Diagrams in Your Browser',
    description:
      'Write PlantUML and see the diagram rendered instantly, fully in your browser. No server, no login, and your diagram text never leaves the page.',
    h1: 'PlantUML editor with instant browser preview',
    intro:
      'Type PlantUML on the left and get the rendered diagram on the right — sequence, class, component, state, activity, use case, mindmap and more. The official PlantUML engine is compiled to JavaScript and runs inside your browser, so no server ever sees your diagram.',
    steps: [
      'Write or paste PlantUML source. If @startuml / @enduml are missing they are added for you.',
      'Press Render or Ctrl/⌘ + Enter. The first render loads the engine (about 5 MB, one time only).',
      'Copy the SVG or download it as diagram.svg to embed in docs or a slide.',
    ],
    faq: [
      {
        q: 'Does my diagram get sent to a PlantUML server?',
        a: 'No. The page runs the official PlantUML engine compiled to JavaScript (@plantuml/core, TeaVM build) inside your browser tab. There is no PlantUML server and no upload.',
      },
      {
        q: 'Which diagram types are supported?',
        a: 'Everything the official PlantUML engine supports: sequence, class, object, component, deployment, state, activity, use case, timing, mindmap, WBS, JSON, YAML and more.',
      },
      {
        q: 'Why does the first render take a few seconds?',
        a: 'The full PlantUML engine is about 5 MB and is downloaded only when you press Render the first time. After that it stays in memory and later renders are fast.',
      },
      {
        q: 'Can I use !include or external sprite libraries?',
        a: 'Core PlantUML features and built-in themes render offline. External sprite libraries or local files referenced with !include are not bundled here and need network access or a file loader.',
      },
    ],
    updated: '2026-12-19',
  },
];

export const toolBySlug = (slug: string) => tools.find((t) => t.slug === slug);
export const categories = [...new Set(tools.map((t) => t.category))];

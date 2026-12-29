// 工具注册表 —— 加新工具只在这里加一条，路由 / 首页 / sitemap 自动生成
// 一个 slug 对应一个长尾词，一个页面只服务这一个词
export type ToolCategory = 'json' | 'diagram' | 'text' | 'network' | 'convert' | 'image' | 'dev' | 'time';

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
  /** 故障排查表：症状 → 可能原因 → 怎么办（可选，长尾排错词用） */
  troubleshoot?: { symptom: string; cause: string; fix: string }[];
  /** 指南内页的真实输入 → 输出样例（主页面只留工具本身） */
  examples?: { title: string; input: string; output: string; note?: string }[];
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
      'Format, validate and minify JSON in your browser. Highlighted output, a collapsible tree view, 2/3/4-space or tab indent, and exact error line and column.',
    h1: 'JSON formatter, validator and tree viewer',
    intro:
      'Paste or drop JSON to format, validate or minify it instantly. Switch to Tree to explore every key, and if the JSON is broken you get the exact line, column and a caret — all in your browser.',
    steps: [
      'Paste JSON into the box, drop a .json file on it, or click Upload .json — the sample is already loaded so you can try it right away.',
      'Choose 2, 3 or 4 spaces or tab indent, and tick Sort keys A → Z if you want every object ordered recursively.',
      'Press Format or Minify (or Ctrl/⌘ + Enter to format, Ctrl/⌘ + Shift + M to minify) — invalid JSON shows the exact line, column and a caret.',
      'Switch between Code and Tree to read the result, then Copy or Download. In Tree, click a folder to fold it and ⧉ to copy the path.',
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
      { q: 'Why do I get a syntax error on JSON that looks valid?', a: 'JSON is stricter than JavaScript: trailing commas, single quotes, comments and unquoted key names are all invalid, and the error message shows the line and column where parsing stopped. Replace single quotes with double quotes, remove the trailing comma before a closing brace or bracket, and delete comments — the formatter does not silently auto-fix these.' },
      { q: 'Can it handle very large JSON files?', a: 'For big payloads use the Large JSON Formatter, which is built to stay responsive on multi-megabyte documents. For everyday snippets this formatter gives you 2/3/4-space or tab indentation, key sorting, a tree view and one-click minifying.' },
      { q: 'How does the Tree view work?', a: 'Tree turns the parsed JSON into collapsible nodes with key and item counts. Root and top-level objects open by default, deeper levels stay folded until you click the caret. Type in the filter box to find a key or value, or click the ⧉ icon to copy that node’s path such as $.orders[0].total.' },
      { q: 'Does it keep big numbers exact?', a: 'It uses the browser’s native JSON parser, the same as most online formatters, so numbers follow JavaScript semantics. If you need digit-for-digit preservation above 2^53 for IDs or financial values, keep those fields as JSON strings before pasting.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'json-diff',
    category: 'json',
    emoji: '🔍',
    name: 'JSON Diff',
    brand: 'JSON Diff',
    brandHtml: 'JSON<span>Diff</span>',
    title: 'JSON Diff — Compare Two JSON Files Side by Side, Free',
    description:
      'Compare two JSON files side by side with syntax highlighting, word-level changes, a collapsible tree, ignore-keys and array matching, plus RFC 6902 JSON Patch.',
    h1: 'JSON diff: compare two JSON documents side by side',
    intro:
      'Paste or drop two JSON documents to see exactly what changed: a color-coded side-by-side view with word-level highlights, a collapsible tree of every path, and a standards-compliant RFC 6902 JSON Patch. Ignore noisy keys like updatedAt, match arrays by id, and compare entirely in your browser.',
    steps: [
      'Paste the original JSON on the left and the modified JSON on the right — or drop .json files into either pane.',
      'The diff updates as you type: green marks added lines, red marks removed lines, and amber marks modified pairs with the exact changed words highlighted.',
      'Use Tree for a collapsible path view, filter by key or value, or switch to JSON Patch when you need a machine-readable result.',
      'Optional controls: Sort keys, Ignore keys (e.g. updatedAt), and Array match by id / orderId keep real changes from getting lost in noise.',
    ],
    faq: [
      {
        q: 'Does key order or formatting matter when comparing JSON?',
        a: 'No. Both documents are parsed and compared as data, so whitespace, indentation and object key order never count as differences. Turn on Sort keys if the two documents list their object keys in a different order and you want the side-by-side lines aligned.',
      },
      {
        q: 'How are arrays compared?',
        a: 'By default arrays are compared by position. With Array match set to Auto, arrays of objects that share a unique id, orderId, key, uuid, sku or name are matched by that value instead — reordering items no longer shows false changes. Choose Custom key to use another field.',
      },
      {
        q: 'Can I ignore timestamp or other noisy fields?',
        a: 'Yes. Enter one or more key names in Ignore keys, separated by commas, such as updatedAt, timestamp. Those keys are skipped everywhere in both documents, including inside array items.',
      },
      {
        q: 'What is JSON Patch (RFC 6902)?',
        a: 'A standard list of add / remove / replace operations with RFC 6901 JSON Pointer paths that tools like fast-json-patch can apply to the original document to produce the modified one.',
      },
      {
        q: 'Is my JSON uploaded anywhere?',
        a: 'No. Both documents are validated, diffed and rendered inside your browser tab. Nothing is uploaded, and there is no server-side comparison call.',
      },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'plantuml-editor',
    category: 'diagram',
    emoji: '📐',
    name: 'PlantUML Editor',
    brand: 'PlantUML Editor',
    brandHtml: 'PlantUML<span>Editor</span>',
    title: 'PlantUML Online Editor — Render Diagrams in Your Browser',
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
  {
    slug: 'json-to-csharp',
    category: 'json',
    emoji: '💠',
    name: 'JSON to C#',
    brand: 'JSON to C#',
    brandHtml: 'JSON<span>→C#</span>',
    title: 'JSON to C# Class Generator — Free, Private, Instant',
    description:
      'Turn any JSON sample into C# classes with PascalCase properties and List<T> for arrays. Nested objects get their own classes and nothing is uploaded.',
    h1: 'JSON to C# classes, generated in your browser',
    intro:
      'Paste an API response and get C# classes you can drop into a .NET project. Property names are converted to PascalCase, integers become long, decimals become double, arrays become List<T> and nested objects become their own classes. Everything runs in the tab, so tokens and customer data stay on your machine.',
    steps: [
      'Paste a JSON object or an array of objects.',
      'Optionally rename the root class (defaults to Root).',
      'Press Convert, copy the classes, and add using System.Collections.Generic; if your file does not have it yet.',
    ],
    faq: [
      {
        q: 'Which JSON library do these classes work with?',
        a: 'They are plain POCO classes with public get/set properties, so they work with System.Text.Json, Newtonsoft.Json and most source generators. Match the casing with JsonSerializerOptions.PropertyNameCaseInsensitive or JsonPropertyName if your keys are unusual.',
      },
      {
        q: 'How are property names converted?',
        a: 'Keys are split on underscores, dashes and spaces and joined in PascalCase, so user_name becomes UserName. Invalid identifier characters are stripped.',
      },
      {
        q: 'Are the generated classes nullable-aware?',
        a: 'Fields marked optional or typed as null/any get a ? suffix. Reference types may show nullable warnings depending on your project settings; remove the ? or set Nullable to disable in the .csproj.',
      },
      {
        q: 'Is my JSON sent to a server?',
        a: 'No. Parsing and code generation run as JavaScript in this tab. Nothing is uploaded and there is no API call.',
      },
    ],
    updated: '2026-12-19',
  },
  {
    slug: 'xml-to-json',
    category: 'json',
    emoji: '🔄',
    name: 'XML to JSON',
    brand: 'XML to JSON',
    brandHtml: 'XML<span>→JSON</span>',
    title: 'XML to JSON Converter — Free, In-Browser, No Upload',
    description:
      'Convert XML to JSON instantly in your browser. Attributes become @attr keys, repeated child elements become arrays, and invalid XML shows a clear error.',
    h1: 'XML to JSON converter that never uploads your data',
    intro:
      'Paste an XML document — SOAP responses, RSS feeds, sitemaps, config files — and get clean JSON. Attributes are kept as @name keys, repeated siblings are grouped into arrays, and text-only elements become plain strings. Parsing uses your browser’s built-in XML parser, so nothing leaves the tab.',
    steps: [
      'Paste XML into the left box (it does not need the <?xml?> declaration).',
      'Press Convert to JSON, or load the sample first to see how attributes are mapped.',
      'Copy or download the JSON.',
    ],
    faq: [
      {
        q: 'How are XML attributes represented in the JSON?',
        a: 'Every attribute becomes a key prefixed with @, for example <book id="1"> becomes { "@id": "1", ... }. Keys that need escaping are kept as-is.',
      },
      {
        q: 'What happens to repeated elements?',
        a: 'Sibling elements with the same tag name are collected into an array, in document order. A single element stays a plain object or string, not a one-item array.',
      },
      {
        q: 'Are numbers and booleans converted to JSON types?',
        a: 'No. XML has no type information, so text stays as strings to avoid corrupting values like ZIP codes or IDs with leading zeros. Convert types yourself after parsing.',
      },
      {
        q: 'Does it support namespaces and CDATA?',
        a: 'Elements with namespace prefixes keep their full tag name (for example soap:Body), and CDATA text is treated as regular text content. Comments and processing instructions are ignored.',
      },
    ],
    updated: '2026-12-19',
  },
  {
    slug: 'json-to-xml',
    category: 'json',
    emoji: '📄',
    name: 'JSON to XML',
    brand: 'JSON to XML',
    brandHtml: 'JSON<span>→XML</span>',
    title: 'JSON to XML Converter — Free, In-Browser, No Upload',
    description:
      'Convert JSON to well-formed XML in your browser. Pick the root element name, arrays repeat the tag, nested objects nest, and special characters are escaped.',
    h1: 'JSON to XML with a root name you control',
    intro:
      'Paste a JSON object and get clean, indented XML ready for configs, feeds or legacy APIs. Each object key becomes an element, arrays repeat the key as sibling elements, nulls become empty self-closing tags and characters like &, < and > are escaped properly. Nothing is uploaded.',
    steps: [
      'Paste a JSON object or array into the box.',
      'Set the root element name (defaults to root).',
      'Press Convert to XML, then copy or download.',
    ],
    faq: [
      {
        q: 'How are arrays represented in XML?',
        a: 'The array key is used as the tag name and repeated once per item. For example { "tag": ["a", "b"] } becomes <tag>a</tag> followed by <tag>b</tag> inside the parent element.',
      },
      {
        q: 'How are attributes handled?',
        a: 'This converter focuses on element structure and does not emit XML attributes. If you need attributes, convert from JSON with keys starting with @ via a custom step or keep those values as child elements.',
      },
      {
        q: 'What if my JSON keys are not valid XML names?',
        a: 'Characters outside letters, digits, underscore, dash and dot are replaced with an underscore, and keys starting with a digit get a leading underscore so the output stays well-formed.',
      },
      {
        q: 'Is my data uploaded anywhere?',
        a: 'No. The conversion runs locally in your browser tab with no server request.',
      },
    ],
    updated: '2026-12-19',
  },
  {
    slug: 'base64-encode-decode',
    category: 'text',
    emoji: '🔐',
    name: 'Base64 Encode / Decode',
    brand: 'Base64',
    brandHtml: 'Base<span>64</span>',
    title: 'Base64 Encode & Decode Online — UTF-8, URL-Safe, Private',
    description:
      'Encode text to Base64 or decode Base64 back to text in your browser. Full Unicode and emoji support, optional URL-safe alphabet, and nothing is uploaded.',
    h1: 'Base64 encoder and decoder that handles Unicode',
    intro:
      'Convert any text — including Chinese characters, accented letters and emoji — to Base64 and back. Standard and URL-safe alphabets are both supported, decoding also accepts a missing = padding, and everything runs in your tab so tokens, credentials and payloads never touch a server.',
    steps: [
      'Type or paste text — the Base64 output appears instantly as you type, or upload a file to encode its bytes.',
      'Switch to Decode (or hit Swap ⇄) and paste Base64, a data: URI or wrapped lines — URL-safe, missing padding and stray whitespace are accepted.',
      'Tick URL-safe, Wrap 76 or data: URI when you need a specific format, then Copy or download the result as a .txt file.',
    ],
    faq: [
      {
        q: 'Does it encode Unicode correctly?',
        a: 'Yes. Text is converted to UTF-8 bytes before Base64 encoding, so Chinese characters and emoji survive the round trip instead of being garbled.',
      },
      {
        q: 'What is URL-safe Base64?',
        a: 'It replaces + with - and / with _, and optionally drops the = padding, so the value can be placed in a query string or filename without percent-encoding.',
      },
      {
        q: 'Is decoding safe for malformed input?',
        a: 'Invalid Base64 shows an error instead of silently producing garbage. Whitespace and missing padding are tolerated, and both standard and URL-safe input are accepted.',
      },
      {
        q: 'Is Base64 encryption?',
        a: 'No. Base64 is an encoding, not security — anyone can decode it. Do not use it to protect passwords or secrets.',
      },
    ],
    updated: '2026-12-26',
  },
  {
    slug: 'html-escape-unescape',
    category: 'text',
    emoji: '🏷️',
    name: 'HTML Escape / Unescape',
    brand: 'HTML Escape',
    brandHtml: 'HTML<span>Escape</span>',
    title: 'HTML Escape & Unescape Online — Free, Private, Instant',
    description:
      'Escape HTML special characters to entities or turn entities back into text. Handles named and numeric entities in your browser with no upload.',
    h1: 'HTML escape and unescape without sending data anywhere',
    intro:
      'HTML Escape / Unescape runs entirely in your browser — paste text or HTML to turn &, <, >, quotes and apostrophes into entities, or decode entities like &amp;, &lt; and &#39; back to plain text, with no sign-up and no upload. Useful when debugging templating output, displaying code snippets or building snippets by hand.',
    steps: [
      'Paste text or HTML into the input box.',
      'Press Escape HTML to convert characters to entities, or Unescape entities to decode them.',
      'Copy the result.',
    ],
    faq: [
      {
        q: 'Which characters are escaped?',
        a: 'The five that matter inside HTML content and attributes: & becomes &amp;, < becomes &lt;, > becomes &gt;, double quote becomes &quot; and apostrophe becomes &#39;.',
      },
      {
        q: 'Which entities can it decode?',
        a: 'Common named entities (amp, lt, gt, quot, apos, nbsp) plus decimal entities like &#39; and hexadecimal ones like &#x27;. Unknown entities are left untouched so nothing is lost.',
      },
      {
        q: 'Does escaping make my page safe from XSS?',
        a: 'Escaping is the right way to show untrusted text as text, but this tool is for offline conversion. In your own app, always use your framework’s built-in escaping or sanitizer rather than manual replacement.',
      },
      {
        q: 'Is my input sent to a server?',
        a: 'No. Conversion runs entirely in your browser tab, so pasted HTML and text stay on your device and are never uploaded.',
      },
      { q: 'Can I use the result commercially?', a: 'Yes. Escaped or unescaped output is yours to use in any project, including commercial work; no attribution is required.' },
    ],
    troubleshoot: [
      { symptom: 'Double escaping: & becomes &amp;amp;', cause: 'You escaped text that was already escaped.', fix: 'Run Unescape first or escape only the raw text once, right before displaying it in HTML.' },
      { symptom: 'Unknown entity stays exactly as typed', cause: 'Only amp, lt, gt, quot, apos, nbsp and numeric entities are decoded.', fix: 'Unknown entities are kept as-is on purpose; convert them to a numeric entity or decode them in your app first.' },
      { symptom: 'Escaped output still renders as HTML', cause: 'Escaping is for displaying text, not for sanitizing untrusted HTML assigned with innerHTML.', fix: 'Insert the escaped result with textContent; if you truly need HTML, sanitize it with a library rather than manual replacement.' },
    ],
    examples: [
      { title: 'Escape a raw HTML snippet', input: '<button class="btn">Save & continue</button>', output: '&lt;button class=&quot;btn&quot;&gt;Save &amp; continue&lt;/button&gt;', note: 'The five characters that matter in HTML content and attributes are &, <, >, " and \'.' },
      { title: 'Unescape entities back to text', input: 'Tom &amp; Jerry&#39;s &lt;b&gt;quotes&lt;/b&gt;', output: 'Tom & Jerry\'s <b>quotes</b>', note: 'Named and numeric entities decode back to plain text; nothing is executed or rendered as HTML.' },
    ],
    updated: '2026-12-29',
  },
  {
    slug: 'unix-timestamp-converter',
    category: 'time',
    emoji: '🕒',
    name: 'Unix Timestamp Converter',
    brand: 'Timestamp',
    brandHtml: 'Time<span>stamp</span>',
    title: 'Unix Timestamp Converter — Epoch to Date & Date to Epoch, Free',
    description:
      'Convert Unix timestamps in seconds or milliseconds to dates and dates to epoch time. See ISO 8601, UTC, any time zone, RFC 2822 and relative time.',
    h1: 'Unix timestamp to date, and date to timestamp',
    intro:
      'Paste a Unix timestamp in seconds or milliseconds — or a date like 2026-12-26T12:00:00Z — and get every representation at once: epoch in seconds, milliseconds, microseconds and nanoseconds, ISO 8601, UTC, a time zone you pick, RFC 2822, weekday, day of year and how long ago that was. Ten-digit numbers are read as seconds and 13-digit as milliseconds automatically, and nothing leaves your browser.',
    steps: [
      'Paste a Unix timestamp (10 digits = seconds, 13 = milliseconds, 16 = µs, 19 = ns) or a date string like 2026-12-26T12:00:00Z.',
      'Pick the time zone for dates without an offset — the result updates live, and every row has its own Copy button.',
      'Use the live strip at the top to copy the current timestamp, or Use current time to convert now.',
    ],
    faq: [
      {
        q: 'How does it tell seconds from milliseconds?',
        a: 'By digit count: up to 11 digits are read as seconds, 12–14 as milliseconds, 15–17 as microseconds and 18+ as nanoseconds. If your number is unusual, set the Number unit dropdown to seconds, milliseconds, microseconds or nanoseconds to force it.',
      },
      {
        q: 'Which time zones can I convert to?',
        a: 'The default is your browser’s local time zone; the dropdown also lists UTC and about 40 common IANA zones such as America/New_York, Europe/London, Asia/Shanghai and Asia/Tokyo. Each output shows its UTC offset. A date pasted without an offset (like 2026-12-26 20:00) is read in the selected zone.',
      },
      {
        q: 'What date formats can I paste?',
        a: 'ISO 8601 (2026-12-26, 2026-12-26T12:00:00Z, 2026-12-26T20:00:00+08:00), space-separated dates (2026-12-26 20:00), slash dates (2026/12/26 20:00) and RFC 2822 / HTTP dates (Sat, 26 Dec 2026 12:00:00 GMT). Impossible dates like 2026-02-30 are rejected with a clear reason instead of silently rolling over.',
      },
      {
        q: 'What does it output?',
        a: 'Unix time in seconds, milliseconds, microseconds and nanoseconds; ISO 8601 in UTC and in the chosen zone; RFC 2822 / HTTP date; weekday, day of year and ISO week; and a relative time such as “3 hours ago” or “in 2 days”. Copy any row, Copy all, or download everything as a .txt file.',
      },
      {
        q: 'Does it work offline and keep my data private?',
        a: 'Yes. All parsing and time zone maths run in your browser tab using the built-in Intl data, so log timestamps you paste are never uploaded.',
      },
    ],
    updated: '2026-12-26',
  },
  {
    slug: 'regex-tester',
    category: 'text',
    emoji: '🧪',
    name: 'Regex Tester',
    brand: 'Regex',
    brandHtml: 'Re<span>gex</span>',
    title: 'Regex Tester Online — Live Highlight, Groups & Explain, Free',
    description:
      'Test regular expressions live with highlighted matches, capture groups, token-by-token explanation, replace preview and code snippets — in your browser.',
    h1: 'Regex tester with live highlighting, groups and explanation',
    intro:
      'Type a pattern, toggle flags and paste your test string: every match is highlighted as you type. The match list shows each match index, numbered and named capture groups with exact positions; Explain breaks the pattern down token by token; Replace previews substitutions with $1 and $<name>; Code generates JavaScript, Python, PHP, Java, Go and grep snippets. Everything runs in your browser.',
    steps: [
      'Type a pattern (or load an example), toggle flags like g, i, m or s, and paste your test string.',
      'Matches highlight live — click a match or a highlight to pin it and see its groups and positions.',
      'Open Explain, Replace, Code or Cheat sheet to understand the pattern, preview a replacement or copy a snippet.',
    ],
    faq: [
      {
        q: 'Which regex flavour is used?',
        a: 'JavaScript regular expressions, run natively by your browser engine — the same syntax used in Node.js and browser front-ends, including lookbehind, named groups (?<name>…) and Unicode property escapes \p{…} (with the u flag) in modern browsers.',
      },
      {
        q: 'Why are all matches listed when the g flag is off?',
        a: 'To list and highlight every match, the tester adds the g flag internally while it searches. The flag buttons and the exported code snippets use exactly the flags you ticked; Replace always replaces every occurrence.',
      },
      {
        q: 'What does the Explain tab show?',
        a: 'A token-by-token breakdown of the pattern: each escape, character class, group, anchor and quantifier with a plain-English description, indented for nesting. It also warns when a repeated group is itself repeated — patterns like (a+)+ can backtrack exponentially and freeze the tab on long inputs.',
      },
      {
        q: 'How does Replace work?',
        a: 'Enter replacement text with $1, $2 for numbered groups, $<name> for named groups, $& for the whole match and $$ for a literal dollar sign. The result updates live, showing how many replacements were made, and can be copied or downloaded as a .txt file. Leave the box empty to delete every match.',
      },
      {
        q: 'Can I share a test or keep my data private?',
        a: 'Both. Copy link puts the pattern, flags and test string into the URL hash (after #), which is never sent to a server, so a shared link restores the exact test. All matching, explaining and replacing happens in your tab and works offline after the page loads.',
      },
    ],
    updated: '2026-12-26',
  },
  {
    slug: 'dns-lookup',
    category: 'network',
    emoji: '🌐',
    name: 'DNS Lookup',
    brand: 'DNS Lookup',
    brandHtml: 'DNS<span>Lookup</span>',
    title: 'DNS Lookup — Check A, AAAA, MX, TXT, NS Records Online',
    description:
      'Look up DNS records for any domain: A, AAAA, CNAME, MX, TXT, NS, CAA, SOA and SRV. Fresh results from multiple resolvers, free and no signup.',
    h1: 'DNS lookup: check any domain’s records',
    intro:
      'Enter a domain and pick a record type to see what DNS actually returns right now — IP addresses, mail servers, TXT verification records, nameservers and more. Queries run on our server-side helper against public DNS-over-HTTPS resolvers, so you get a real answer even if your local network or browser caches old entries.',
    steps: [
      'Type a domain like example.com and choose a record type (A by default).',
      'Press Lookup — records appear with name, type, TTL and value.',
      'Change the record type to inspect MX, TXT, NS or CAA without retyping the domain.',
    ],
    faq: [
      {
        q: 'Which record types can I look up?',
        a: 'A, AAAA, CNAME, MX, TXT, NS, CAA, SOA and SRV. PTR lookups work for reverse names when you enter the full in-addr.arpa name.',
      },
      {
        q: 'Where do the results come from?',
        a: 'A server-side DNS-over-HTTPS request to public resolvers, sent fresh for each lookup. Results are not stored and no account is needed.',
      },
      {
        q: 'Why do I see different IPs than on my machine?',
        a: 'DNS is cached at every level. Your device may hold an older TTL, while this lookup asks the upstream resolver directly — useful when you have just changed a record and are waiting for propagation.',
      },
      {
        q: 'Why does a domain show NXDOMAIN?',
        a: 'NXDOMAIN means the domain does not exist in DNS. NOERROR with no records means the domain exists but has no record of the type you selected.',
      },
    ],
    updated: '2026-12-19',
  },
  {
    slug: 'whois-lookup',
    category: 'network',
    emoji: '📇',
    name: 'WHOIS Lookup',
    brand: 'WHOIS',
    brandHtml: 'WHO<span>IS</span>',
    title: 'WHOIS Lookup — Domain Registrar, Status & Expiry Date',
    description:
      'Look up WHOIS data for any domain: registrar, creation and expiry dates, domain status, nameservers and DNSSEC. Structured RDAP results, free.',
    h1: 'WHOIS lookup for any domain name',
    intro:
      'Find out who registered a domain, when it was created, when it expires and which nameservers it uses. The lookup queries the authoritative registry through RDAP — the structured, machine-readable successor to classic WHOIS — and shows dates, status flags and DNSSEC state in one card.',
    steps: [
      'Enter a domain name such as example.com.',
      'Press Look up WHOIS.',
      'Read registrar, dates, status flags and nameservers — all fetched from the registry.',
    ],
    faq: [
      {
        q: 'Is this classic WHOIS or RDAP?',
        a: 'It uses RDAP, the standardised protocol that ICANN requires registries and registrars to provide. You get the same registration facts — registrar, dates, status and nameservers — in a clean structured form.',
      },
      {
        q: 'Why is the registrant name often empty?',
        a: 'Most registries and registrars redact personal registrant details for privacy (GDPR and similar rules). Registrar, dates, status and nameservers remain public.',
      },
      {
        q: 'Which TLDs are supported?',
        a: 'Any TLD whose registry publishes an RDAP service — that includes .com, .net, .org, .io, .dev, .app, .ai and most country-code TLDs. A few legacy TLDs have no RDAP yet and will return a “not found” message.',
      },
      {
        q: 'Do you store the domains I look up?',
        a: 'No. Each request is forwarded to the registry and the result is returned to your browser without being saved.',
      },
    ],
    updated: '2026-12-19',
  },
  {
    slug: 'ssl-certificate-checker',
    category: 'network',
    emoji: '🔒',
    name: 'SSL Certificate Checker',
    brand: 'SSL Checker',
    brandHtml: 'SSL<span>Check</span>',
    title: 'SSL Certificate Checker — Issuer, Expiry & Validity Dates',
    description:
      'Check a domain’s SSL/TLS certificates: issuer, valid-from and expiry dates, days remaining and covered hostnames from public Certificate Transparency logs.',
    h1: 'SSL certificate checker with expiry countdown',
    intro:
      'See who issued the latest certificate for a domain, when it became valid, when it expires and how many days are left. Data comes from public Certificate Transparency logs, so you can check a site without connecting to it — handy for watching renewals and spotting whether a wildcard or multi-domain certificate was issued.',
    steps: [
      'Type the domain, for example example.com (no https:// needed).',
      'Press Check certificate.',
      'Review the latest certificate, its days left, covered hostnames and recent certificates issued for the domain.',
    ],
    faq: [
      {
        q: 'Is this checking the live certificate on my server?',
        a: 'It reads the newest certificates from public Certificate Transparency logs rather than opening a TLS connection to your server. If you renewed today, the new certificate may take a few hours to appear in the logs.',
      },
      {
        q: 'Which data source is used?',
        a: 'CertSpotter’s public API first, with crt.sh as a fallback. Both are Certificate Transparency log aggregators.',
      },
      {
        q: 'What does “days left” mean?',
        a: 'It is the number of days until the certificate’s not-after date, counted from today in UTC. Certificates are shown in date order, with the newest expiry first.',
      },
      {
        q: 'Why do some results include *.example.com?',
        a: 'The asterisk means the certificate is a wildcard and covers every subdomain of example.com. The Covers field lists all DNS names present on the certificate.',
      },
    ],
    updated: '2026-12-19',
  },
  {
    slug: 'http-headers-checker',
    category: 'network',
    emoji: '🧾',
    name: 'HTTP Headers Checker',
    brand: 'HTTP Headers',
    brandHtml: 'HTTP<span>Headers</span>',
    title: 'HTTP Headers Checker — Response Headers & Security Audit',
    description:
      'Check HTTP response headers for any URL. See status code, redirect chain, response time, every header, and which security headers like HSTS or CSP are missing.',
    h1: 'HTTP response headers and security header checker',
    intro:
      'Fetch any URL from the server side and inspect what the response really returns: status code, redirect chain, timing, every response header, and a quick audit of six recommended security headers (HSTS, CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy and Permissions-Policy).',
    steps: [
      'Enter a URL such as https://example.com.',
      'Press Check headers — redirects are followed up to 5 hops.',
      'Review the status, redirect chain, security header audit and the full list of response headers.',
    ],
    faq: [
      {
        q: 'Which security headers are checked?',
        a: 'Strict-Transport-Security, Content-Security-Policy, X-Content-Type-Options, X-Frame-Options, Referrer-Policy and Permissions-Policy. Missing headers are listed as a reminder, not a guarantee of a vulnerability.',
      },
      {
        q: 'Why is the server-side view different from my browser?',
        a: 'Our checker sends its own request with a simple User-Agent and no cookies. Servers and CDNs may return different headers, caching behaviour or status codes depending on the requester.',
      },
      {
        q: 'Are redirects followed?',
        a: 'Yes, up to five redirects. The redirect chain lists each hop and status code, and the headers shown are from the final response.',
      },
      {
        q: 'Can I check any URL, including internal ones?',
        a: 'Only public http and https URLs are allowed. Localhost and private network addresses are blocked on purpose, so the checker cannot be abused to probe internal services.',
      },
    ],
    updated: '2026-12-19',
  },
  {
    slug: 'qr-code-decoder',
    category: 'network',
    emoji: '🔳',
    name: 'QR Code Decoder',
    brand: 'QR Decoder',
    brandHtml: 'QR<span>Decoder</span>',
    title: 'QR Code Decoder — Read QR Code from Image Online, Free',
    description:
      'Decode a QR code from an image or screenshot. Drop a PNG or JPG, get the text, URL or Wi-Fi data instantly. Runs in your browser, the image is never uploaded.',
    h1: 'QR code decoder for images and screenshots',
    intro:
      'Drop a QR code image (PNG, JPG or WebP), paste a screenshot from your clipboard, and get the decoded text, URL, Wi-Fi or contact payload right away. Decoding runs in this tab with the jsQR library, so the image never leaves your device and works offline after the page has loaded.',
    steps: [
      'Drop a QR code image onto the box, click to choose a file, or paste a screenshot.',
      'The decoded content appears in the right-hand box with a copy button.',
      'If nothing is found, try a sharper or less-cropped image.',
    ],
    faq: [
      {
        q: 'Is my image uploaded to decode it?',
        a: 'No. The image is drawn onto a canvas in your browser and decoded locally by jsQR. There is no upload and no server-side processing.',
      },
      {
        q: 'What contents can it decode?',
        a: 'Anything a standard QR code can hold: plain text, URLs, Wi-Fi credentials, vCard contacts, payment strings and calendar events. It shows the raw payload that was encoded.',
      },
      {
        q: 'Why does it fail on a photo of a QR code?',
        a: 'Most failures are low contrast, glare, motion blur or the code taking too small a part of the image. Crop closer, use a screenshot of the code itself, or scan it with your phone and paste the link here.',
      },
      {
        q: 'Does it support barcodes or multiple QR codes?',
        a: 'It reads one QR code per image and does not decode linear barcodes like EAN-13 or Code 128. For an image with several QR codes, crop out the one you need.',
      },
    ],
    updated: '2026-12-19',
  },

  {
    slug: 'json-viewer',
    category: 'json',
    emoji: '🌲',
    name: 'JSON Viewer',
    brand: 'JSON Viewer',
    brandHtml: 'JSON<span>Viewer</span>',
    title: 'JSON Viewer — Collapsible Tree, Search, Path & Table View',
    description:
      'Explore JSON as a collapsible tree: search keys and values, jump to any $.path, view highlighted raw JSON, and turn arrays into tables you can export as CSV.',
    h1: 'JSON viewer with tree, search, path lookup and table view',
    intro:
      'Paste, type or drop JSON and explore it three ways: a collapsible tree with instant search, a color-coded raw view, and tables built from arrays of objects. Click any node for its type, preview and $.path, copy a value or JSON with one click, and watch the document overview count nodes, keys, depth and type mix as you go. Invalid JSON is caught at the exact line and column, and everything runs in your browser tab.',
    steps: [
      'Paste, type, drop a .json file or press Load sample — validation and the tree update as you type.',
      'Search keys and values, click a row for the inspector, or enter a path like $.orders[0].total and press Enter.',
      'Switch to Raw for highlighted JSON, or Table to browse arrays of objects and copy or download CSV.',
    ],
    faq: [
      {
        q: 'How do I jump straight to a value?',
        a: 'Use the path box in the Selected node panel. Plain dot paths like $.orders[0].total, bare paths like orders[0].total and bracket keys like $["first-name"] all work. Press Enter or click Go; if an index is out of range or a key is missing, the viewer tells you exactly which segment failed instead of silently doing nothing.',
      },
      {
        q: 'What does Table view do?',
        a: 'It scans the document for arrays of objects (for example $.orders) and turns each one into a grid with sticky headers, row numbers and type-aware cell colors. Up to 20 candidate arrays are listed in the Table source menu, each capped at 500 rows and 60 columns so the page stays responsive. Copy CSV and Download .csv use RFC 4180 quoting and include exactly the rows shown.',
      },
      {
        q: 'How does the search filter work?',
        a: 'Search matches both key names and primitive values anywhere in the document. Matching branches expand automatically, everything else is hidden, matches are highlighted, and the counter shows 1 of N. Use the ↑ ↓ buttons or Enter / Shift+Enter to cycle through hits, and Esc to clear the filter.',
      },
      {
        q: 'Is there a size limit?',
        a: 'Uploads up to 10 MB are accepted. The interactive tree renders the first 6,000 nodes while node counts, keys, depth and Table view still cover the full document. Very large Raw views (over 250,000 characters or 4,000 lines) turn off syntax coloring, and Raw previews past 600 KB show only the start — Copy raw and Download .json always contain the complete formatted JSON.',
      },
      {
        q: 'Can I edit or reformat JSON here?',
        a: 'The tree and table views are read-only, but the source box is editable and the Format and Minify buttons reformat it in place with 2-space indentation or a single line. For structural editing with a live tree, use the Online JSON Editor.',
      },
      {
        q: 'Does my JSON leave my computer?',
        a: 'No. Parsing, searching, table building, CSV export and downloads are plain JavaScript in your browser tab. Files you upload or drop are read locally with FileReader, with no upload, no account and no copy kept on a server.',
      },
    ],
    updated: '2026-12-28',
  },
  {
    slug: 'json-editor',
    category: 'json',
    emoji: '✏️',
    name: 'Online JSON Editor',
    brand: 'JSON Editor',
    brandHtml: 'JSON<span>Editor</span>',
    title: 'Online JSON Editor — Live Tree Preview, Validate, Format',
    description:
      'Edit JSON online with live validation, error line and column, a live collapsible tree preview, format, minify, sort keys, copy and download. Runs in your browser.',
    h1: 'Online JSON editor with live tree preview',
    intro:
      'A clean two-pane JSON editor: type or paste on the left, and watch the right side turn into a collapsible tree as soon as the document is valid. Mistakes are pointed out with the exact line and column, while Format, Minify, Sort keys, Copy and Download sit one click away. Nothing is uploaded or autosaved to a server.',
    steps: [
      'Type or paste JSON in the Source panel — the tree preview updates automatically.',
      'Fix any red validation message; the line and column are shown.',
      'Use Format, Minify or Sort keys, then Copy or Download data.json.',
    ],
    faq: [
      {
        q: 'Does the editor validate as I type?',
        a: 'Yes. Input is checked after a short pause; valid JSON refreshes the tree preview, invalid JSON shows the parser message with line and column so you can fix it quickly.',
      },
      {
        q: 'Why is there no syntax highlighting in the text box?',
        a: 'A plain textarea keeps the page light, fast and accessible, and avoids loading a heavy code-editor bundle. The tree preview provides the colour and structure as you work.',
      },
      {
        q: 'Where is my draft stored?',
        a: 'Nowhere — drafts are not saved to localStorage or a server. Reloading the page clears your edits, so use Download before closing the tab.',
      },
      {
        q: 'Is my data sent anywhere?',
        a: 'No. Validation, formatting and tree rendering all run locally in your browser.',
      },
    ],
    updated: '2026-12-19',
  },
  {
    slug: 'json-escape-unescape',
    category: 'json',
    emoji: '🔁',
    name: 'JSON Escape / Unescape',
    brand: 'JSON Escape',
    brandHtml: 'JSON<span>Escape</span>',
    title: 'JSON Escape & Unescape Online — Compress & Minify JSON',
    description:
      'Escape text into a JSON string literal, unescape an escaped JSON string back to readable JSON, or minify JSON to one line. Runs in your browser, free.',
    h1: 'JSON escape, unescape and minify',
    intro:
      'Turn any text or JSON document into an escaped JSON string literal for embedding in logs, code or config values — or reverse the process and unescape a string like {\\"a\\":1} back into valid JSON. A one-click Minify JSON button also compresses valid JSON onto a single line.',
    steps: [
      'Paste text or JSON into Input.',
      'Press Escape to JSON string, Unescape, or Minify JSON.',
      'Copy the result. Tick the checkbox if you want surrounding double quotes.',
    ],
    faq: [
      {
        q: 'What is the difference between escaping and minifying?',
        a: 'Escaping turns a whole document into a single string literal (quotes became \\", newlines became \\n). Minifying keeps it as JSON but removes all insignificant whitespace so it fits on one line.',
      },
      {
        q: 'How do I unescape a string that starts with a quote?',
        a: 'Paste it with or without the outer quotes. The tool first tries to parse the input as JSON; if that fails it wraps the text in quotes and tries again.',
      },
      {
        q: 'Will escape/unescape handle Unicode and emoji?',
        a: 'Yes. Non-ASCII characters are preserved as-is in the output, which is valid JSON and keeps Chinese text and emoji readable.',
      },
      {
        q: 'Is anything uploaded?',
        a: 'No. All conversions run in your browser tab.',
      },
    ],
    updated: '2026-12-19',
  },
  {
    slug: 'json-to-excel',
    category: 'json',
    emoji: '📊',
    name: 'JSON to Excel',
    brand: 'JSON to Excel',
    brandHtml: 'JSON<span>→Excel</span>',
    title: 'JSON to Excel Converter — Download .xlsx and .csv, Free',
    description:
      'Convert JSON to Excel (.xlsx) or CSV in your browser. Nested objects flatten into dot-separated columns, see a table preview first, then download the file.',
    h1: 'JSON to Excel (.xlsx) and CSV converter',
    intro:
      'Paste a JSON array of objects and get a spreadsheet-ready table. Nested objects become dot-separated columns like customer.name, arrays of simple values are joined into one cell, and you can preview the table before downloading a real .xlsx file or a UTF-8 CSV that opens cleanly in Excel and Google Sheets. Conversion runs in your tab — data never leaves it.',
    steps: [
      'Paste a JSON array of objects (an object wrapping one array also works).',
      'Check the table preview; toggle flattening if you prefer nested objects as JSON strings.',
      'Press Download .xlsx or Download .csv.',
    ],
    faq: [
      {
        q: 'Is the .xlsx file a real Excel workbook?',
        a: 'Yes. It is generated in your browser as a standard Office Open XML workbook with one worksheet, a header row and your data as text cells — no library, no upload, no server.',
      },
      {
        q: 'How are nested objects and arrays handled?',
        a: 'With flattening on, nested objects become columns joined by dots (address.city) and arrays of objects become indexed columns (items.0.sku). Arrays of simple values are joined with commas into a single cell. Turn flattening off to keep them as JSON strings.',
      },
      {
        q: 'Is there a row limit?',
        a: 'The preview shows the first 100 rows and downloads include up to 5,000 rows to stay within browser memory limits.',
      },
      {
        q: 'Why does CSV look right in Excel with Chinese text?',
        a: 'The CSV export starts with a UTF-8 BOM, which tells Excel to read Chinese and other non-ASCII characters correctly instead of showing garbled text.',
      },
    ],
    updated: '2026-12-19',
  },
  {
    slug: 'large-json-formatter',
    category: 'json',
    emoji: '🗃️',
    name: 'Large JSON Formatter',
    brand: 'Large JSON',
    brandHtml: 'Large<span>JSON</span>',
    title: 'Large JSON Formatter — Format Big JSON Files (10MB+) Free',
    description:
      'Format or minify large JSON files in your browser using a background Web Worker. Load a .json file or paste, preview the output, then copy or download the full result.',
    h1: 'Formatter for large JSON files, without freezing the tab',
    intro:
      'Big JSON is where ordinary formatters lock up the page. This tool parses and formats in a Web Worker, so scrolling and buttons stay responsive while a multi-megabyte file is processed. Load a .json file or paste text, choose the indent, then copy or download the full formatted result — the preview only shows the first 150,000 characters to keep rendering fast.',
    steps: [
      'Load a .json file or paste JSON into the input box.',
      'Pick an indent and press Format (or Minify). Processing runs in a background worker.',
      'Copy all or Download .json to save the complete result.',
    ],
    faq: [
      {
        q: 'How large a file can it handle?',
        a: 'It depends on your device memory, since JSON.parse builds the whole object in memory. Files of tens of megabytes usually work on a laptop; very large files may still fail with an out-of-memory error.',
      },
      {
        q: 'Why does the output box stop after a certain point?',
        a: 'Only the first 150,000 characters are placed in the preview box to keep the page responsive. Copy all and Download use the full output stored in memory.',
      },
      {
        q: 'Is my file uploaded to a server?',
        a: 'No. The file is read locally with the File API, and parsing/formatting runs in a Web Worker inside your browser.',
      },
      {
        q: 'What is different from the regular JSON Formatter?',
        a: 'The regular formatter handles everyday payloads with sorting and extra options. This page adds file loading, worker-based processing and full-file download for large inputs.',
      },
    ],
    updated: '2026-12-19',
  },

  {
    slug: 'json-to-go',
    category: 'json',
    emoji: '🐹',
    name: 'JSON to Go',
    brand: 'JSON to Go',
    brandHtml: 'JSON<span>→Go</span>',
    title: 'JSON to Go Struct — Generate Go Types Online, Free',
    description:
      'Turn any JSON sample into Go struct types with json tags, nested structs and slices. Optional fields get omitempty. Runs in your browser, free.',
    h1: 'JSON to Go struct generator',
    intro:
      'Paste a JSON sample and get ready-to-paste Go struct definitions. Nested objects become their own named structs, arrays become typed slices, integer and decimal numbers map to int64 and float64, and every field gets the correct json tag. Fields that do not appear in every array element are marked omitempty. Nothing is uploaded.',
    steps: [
      'Paste a JSON object or array into the left box.',
      'Optionally change the struct name and tick “Mark nullable fields optional”.',
      'Press Convert, then use Copy to paste the Go types into your project.',
    ],
    faq: [
      {
        q: 'How are numbers mapped to Go types?',
        a: 'Whole numbers become int64 and decimals become float64. Mixed integers and decimals in an array widen to float64.',
      },
      {
        q: 'What do the json tags look like?',
        a: 'Each field keeps the original JSON key, like `json:"user_name"`. Fields that only exist on some array items get `omitempty`.',
      },
      {
        q: 'My keys are snake_case or contain dashes — what happens?',
        a: 'Field names are converted to exported PascalCase so Go can serialise them. The original key is preserved in the json tag, including dashes and spaces.',
      },
      {
        q: 'Is my JSON sent to a server?',
        a: 'No. Type inference and code generation run entirely in your browser tab.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'url-encode-decode',
    category: 'text',
    emoji: '🔗',
    name: 'URL Encoder / Decoder',
    brand: 'URL Encoder',
    brandHtml: 'URL<span>Encode</span>',
    title: 'URL Encoder & Decoder Online — Percent Encoding, Free',
    description:
      'Encode or decode URLs and query parameters online. Choose encodeURIComponent for values or encodeURI for full URLs, with Chinese and emoji support.',
    h1: 'URL encoder and decoder with percent-encoding',
    intro:
      'Convert text to percent-encoded form and back. Use encodeURIComponent to safely escape query values, path segments and form data (spaces become %20 and &, =, ? are encoded), or encodeURI when you want to keep a whole URL structure intact. Both directions handle UTF-8, so Chinese characters and emoji work correctly. Everything runs in your browser.',
    steps: [
      'Paste a URL or some text — the encoded result appears instantly as you type, with a chip for every escaped character.',
      'Pick the scope: encodeURIComponent for values, encodeURI for a whole URL, or Form encoding for + spaces.',
      'Hit Swap ⇄ to decode the result back, or switch to Decode and paste percent-encoded text; then Copy or download.',
    ],
    faq: [
      {
        q: 'Should I use encodeURI or encodeURIComponent?',
        a: 'Use encodeURIComponent for individual values such as a search term or redirect target, because it escapes &, =, ? and /. Use encodeURI only when escaping an already complete URL and you want its separators kept.',
      },
      {
        q: 'Does it handle spaces as +?',
        a: 'Yes — pick Form encoding to get application/x-www-form-urlencoded output where spaces become +. The default encodeURIComponent mode uses %20, which works everywhere. When decoding form data, tick “Treat + as space”.',
      },
      {
        q: 'Why did decoding fail on my text?',
        a: 'decodeURIComponent throws on malformed sequences such as a lone % or %ZZ. The tool shows that message instead of guessing, so you can fix the input.',
      },
      {
        q: 'Is anything sent to a server?',
        a: 'No. Encoding and decoding use built-in browser functions only.',
      },
    ],
    updated: '2026-12-26',
  },
  {
    slug: 'jwt-decoder',
    category: 'text',
    emoji: '🪪',
    name: 'JWT Decoder',
    brand: 'JWT Decoder',
    brandHtml: 'JWT<span>Decoder</span>',
    title: 'JWT Decoder — Decode Claims & Verify HS256 / RS256 Online',
    description:
      'Decode any JWT to read its header, payload and claims with readable expiry times, then verify the signature locally with a secret or public key. No upload.',
    h1: 'JWT decoder — decode header, claims and verify the signature',
    intro:
      'Paste a JSON Web Token to see exactly what is inside: the header, the payload as formatted JSON, and every claim explained with exp, iat and nbf converted to UTC and relative time. Then check whether the signature is genuine — HS256/384/512 with a shared secret, or RS256, PS256, ES256 and EdDSA with a PEM public key, X.509 certificate, JWK or JWKS. Decoding and verification both run in your browser with the Web Crypto API, so the token and key never leave the page.',
    steps: [
      'Paste a JWT (a leading “Bearer ” and line breaks are fine) — the header, payload and claims decode as you type.',
      'Read the validity banner and the claims table: exp, iat and nbf are shown in UTC and relative time, with warnings for alg none, a missing exp or unsafe headers.',
      'To verify authenticity, paste the shared secret (HS algorithms) or public key (RS, PS, ES, EdDSA) in the verify panel — signature result and expiry are reported separately.',
    ],
    faq: [
      {
        q: 'Does decoding a JWT prove it is valid?',
        a: 'No. Anyone can read and edit the Base64URL header and payload. Decoding shows what a token claims; only checking the signature with the right secret or public key proves it was issued by someone who holds the key and has not been changed since.',
      },
      {
        q: 'Which algorithms can this tool verify?',
        a: 'HMAC HS256, HS384 and HS512 with a shared secret (plain text or Base64-encoded). RSA RS256/384/512, RSA-PSS PS256/384/512, ECDSA ES256/384/512 and EdDSA (Ed25519) with a public key given as PEM, PKCS#1 RSA public key, X.509 certificate, JWK or JWKS — for a JWKS the key with the matching kid is picked automatically. Unsigned alg none tokens are flagged instead of verified.',
      },
      {
        q: 'Can I decode a JWT without the secret key?',
        a: 'Yes. The header and payload are only Base64URL-encoded, not encrypted, so anyone holding the token can read them without the secret. That is why you should never put passwords or secrets inside a JWT payload — verifying the signature is a separate step that needs the key.',
      },
      {
        q: 'Is my token, secret or public key uploaded anywhere?',
        a: 'No. Decoding, claim parsing and signature checks all run locally in the tab using the browser’s Web Crypto API, and nothing is written to the URL or local storage. Even so, avoid pasting live production secrets on a shared computer.',
      },
      {
        q: 'Why does verification say invalid signature?',
        a: 'The most common causes are a wrong secret or key, the token being modified after signing, or a secret stored in Base64 while the “Secret is Base64-encoded” box is unticked. For JWKS keys, also check that the token’s kid matches a key in the set.',
      },
      {
        q: 'Can it decode an encrypted JWE token?',
        a: 'No. A JWE has five dot-separated parts and its payload is encrypted, so it cannot be read without the decryption key. This page recognises a JWE, shows its header algorithm and reports that it is encrypted rather than pretending to decode it.',
      },
      {
        q: 'What do exp, iat and nbf mean in the claims table?',
        a: 'exp is the expiration time after which the token must not be accepted, nbf is the earliest time it may be used, and iat is when it was issued — each is a Unix timestamp in seconds, converted to UTC and to a relative phrase such as “in 3 years”. Expiry is checked separately from the signature, because a correctly signed token can still be expired.',
      },
    ],
    updated: '2026-12-27',
  },
  {
    slug: 'hash-generator',
    category: 'text',
    emoji: '🔐',
    name: 'Hash Generator',
    brand: 'Hash Generator',
    brandHtml: 'Hash<span>Generator</span>',
    title: 'Hash Generator — MD5, SHA-1, SHA-256, SHA-512, SHA3 & CRC32',
    description:
      'Generate MD5, SHA-1, SHA-256, SHA-384, SHA-512, SHA3-256, SHA3-512 and CRC32 hashes for text or files, verify checksums and copy terminal commands.',
    h1: 'Hash generator for text and files — MD5, SHA-1, SHA-256, SHA-512, SHA3 and CRC32',
    intro:
      'Type text or drop files to get eight digests at once: MD5, SHA-1, SHA-256, SHA-384, SHA-512, SHA3-256, SHA3-512 and CRC32. Results update live in lowercase hex, UPPERCASE hex, Base64 or Base64URL, with a copy button per row and TXT / JSON export. A Verify box accepts a pasted hash or a full sha256sum / BSD checksum line, detects the algorithm by length and highlights which row matches. Line-ending and trailing-newline options let the text hash match what printf or echo produces, and a terminal card shows the equivalent OpenSSL, shasum, sha256sum, PowerShell, certutil or Node command. Everything runs in your browser — text and files never leave the tab.',
    steps: [
      'Text tab: type or paste text (or pick a sample). Digests update live for all 8 algorithms; pick a format and optional LF / CRLF and trailing-newline rules.',
      'File tab: drop one or more files (up to 20, 512 MB each) to hash them locally byte-for-byte, then copy the sha256sum checksum list or download TXT / JSON.',
      'Verify: paste an expected hash, Base64 digest, or a checksum line such as “<hash>  photo.png” — the matching row is highlighted; or click Use current SHA-256 to test it.',
      'Copy a single digest with Copy, all with Copy all or Ctrl / ⌘ + Enter, and grab an equivalent command from the terminal card.',
    ],
    faq: [
      {
        q: 'Is MD5 or SHA-1 still safe for passwords or signatures?',
        a: 'No. Both are marked “legacy” here because collisions are practical to construct — MD5 since 2004 and SHA-1 chosen-prefix collisions since 2017. Use them only for checksums, cache keys or legacy compatibility, and pick SHA-256, SHA-384, SHA-512, SHA3-256 or SHA3-512 for anything security-related.',
      },
      {
        q: 'Why does my hash differ from another tool or from my terminal?',
        a: 'Almost always the bytes, not the algorithm: a trailing newline (echo adds one, printf does not), CRLF vs LF line endings, pasted spaces, or a UTF-8 BOM. This page hashes exactly what is typed as UTF-8; use the Line endings and Trailing newline options to reproduce Windows tools, Unix tools, or a string with no trailing newline, or check the terminal card for a matching printf command.',
      },
      {
        q: 'How are Chinese characters, accents and emoji hashed?',
        a: 'Text is encoded as UTF-8 before hashing, so multi-byte characters produce the same digest as Node.js crypto, OpenSSL and Python hashlib. The character / byte counter under the input shows how many bytes will actually be hashed.',
      },
      {
        q: 'Can I hash a file, and is it uploaded?',
        a: 'Yes, and no — files are read and hashed entirely in your browser, nothing is uploaded. Drop up to 20 files (512 MB each); reading happens in 1 MB slices with a progress bar. Files over 5 MB skip SHA3-256 and SHA3-512 to keep the page responsive (the other six digests are still computed).',
      },
      {
        q: 'What is the difference between SHA-256 and SHA3-256?',
        a: 'Both produce 64 hex characters (32 bytes) but come from different designs: SHA-256 is the SHA-2 family built on a Merkle–Damgård construction, while SHA3-256 is the FIPS 202 Keccak sponge. Because the output length is identical, the Verify box reports a match for “SHA-256 / SHA3-256” when a 64-digit hash is pasted — the computed rows show which one actually equals it.',
      },
      {
        q: 'How do I verify a sha256sum or checksum file?',
        a: 'Paste one line such as “e3b0c442…  photo.png” into Verify: the filename is parsed, the algorithm is detected by digest length, and in File mode the digest is compared against the uploaded file with that name (highlighting the matching row). BSD lines like “SHA256 (photo.png) = e3b0c442…” work too, as do Base64 digests and colon-separated hex.',
      },
      {
        q: 'What is CRC32, and why is it listed as a checksum?',
        a: 'CRC32 is a fast 32-bit error-detection checksum used in ZIP, PNG and Ethernet frames — not a cryptographic hash, so it detects accidental corruption but anyone can forge it. It is shown as 8 hex characters, included in the digest list and supported in Verify.',
      },
      {
        q: 'Can I get the same digest from a command line?',
        a: 'Yes — the terminal card lists equivalent commands for the selected algorithm: OpenSSL, Linux coreutils (sha256sum / sha512sum…), macOS shasum, PowerShell Get-FileHash, Windows certutil and Node.js crypto, with a Copy button next to each. CRC32 uses a short Python zlib.crc32 snippet because OpenSSL and shasum do not ship CRC32.',
      },
    ],
    updated: '2026-12-28',
  },
  {
    slug: 'uuid-generator',
    category: 'text',
    emoji: '🆔',
    name: 'UUID Generator',
    brand: 'UUID Generator',
    brandHtml: 'UUID<span>Generator</span>',
    title: 'UUID Generator — v4, v7, v1, v5 & v3 UUIDs, Free Online',
    description:
      'Generate UUID v4, v7, v1, v6, v5 or v3 in bulk, export as TXT, JSON, CSV or SQL, and inspect any UUID for version, variant and timestamp. Runs in your browser.',
    h1: 'UUID generator — v4, v7, v1, v5 and v3 with bulk export and inspection',
    intro:
      'Generate up to 1,000 UUIDs at a time: random v4, time-ordered v7, legacy v1, time-sorted v6, and name-based v5 (SHA-1) or v3 (MD5). Format them with hyphens, without hyphens, in braces or as a URN, then copy or download as TXT, JSON, CSV or SQL. The inspector reads any UUID — version, variant, and the embedded creation time for v1, v6 and v7 — and reformats it. Everything runs in your browser with crypto.getRandomValues.',
    steps: [
      'Pick a version (v4 is the default, v7 sorts by creation time, v5 and v3 hash a name), set how many and choose a format.',
      'Press Generate, or copy one value, Copy all, or Download as TXT, JSON, CSV or SQL.',
      'Paste any UUID into the inspector to check its version, variant and embedded timestamp.',
    ],
    faq: [
      {
        q: 'Which UUID version should I use?',
        a: 'Use v4 when you just need a unique random ID. Use v7 for database primary keys and log IDs because it starts with a millisecond timestamp, so new rows sort and index in insert order. v1 is for legacy systems that expect a time-plus-node UUID, v6 is v1 reordered to sort by time, and v5 / v3 are deterministic hashes of a namespace and a name.',
      },
      {
        q: 'Are these UUIDs random and unique?',
        a: 'Random versions use crypto.getRandomValues, the browser secure random source: v4 has 122 random bits, v7 has 74 random bits plus a timestamp and sequence counter, and v1 / v6 use a random 48-bit node and 14-bit clock sequence (the node has its multicast bit set so it cannot be mistaken for a real MAC address). No UUID in a batch repeats, and collisions across batches are astronomically unlikely.',
      },
      {
        q: 'What makes a UUID v7 sortable?',
        a: 'RFC 9562 puts a 48-bit Unix millisecond timestamp at the front, then a 12-bit sequence and random bits. Within one millisecond the sequence counter is incremented, so a batch of v7 UUIDs generated together stays strictly increasing when sorted as text. Anyone who has the UUID can read its creation time — do not use v7 where the timestamp should stay private.',
      },
      {
        q: 'How do v3 and v5 name-based UUIDs work?',
        a: 'They hash a namespace UUID together with a name: v3 uses MD5 and v5 uses SHA-1. The same namespace and name always produce the same UUID, so they are ideal for stable IDs derived from an email, domain or slug. Pick a built-in namespace (DNS, URL, OID, X.500) or paste a custom namespace UUID, then type one name per line to get one UUID per line.',
      },
      {
        q: 'What does the Validate and inspect box show?',
        a: 'Paste any UUID — with braces, without hyphens, in upper case or as urn:uuid: — and it reports the version, the variant layout, and for v1, v6 and v7 the exact creation timestamp in UTC with a relative time. For v1 and v6 it also decodes the node and clock sequence. Malformed values get a specific reason (wrong hyphen layout, invalid character with position, wrong length) instead of a generic error.',
      },
      {
        q: 'Is anything uploaded or stored?',
        a: 'No. Generation, formatting, validation and export all happen in your browser tab; values are never sent to a server and are not written into the URL. Copy all and Download are the only ways the IDs leave the page.',
      },
    ],
    updated: '2026-12-27',
  },
  {
    slug: 'number-base-converter',
    category: 'convert',
    emoji: '🔢',
    name: 'Number Base Converter',
    brand: 'Base Converter',
    brandHtml: 'Base<span>Converter</span>',
    title: 'Number Base Converter — Binary, Octal, Decimal, Hex Online',
    description:
      'Convert numbers between binary, octal, decimal, hexadecimal and base 36 at once. Handles very large numbers with arbitrary precision, right in your browser.',
    h1: 'Binary, octal, decimal and hex converter',
    intro:
      'Type a number in binary, octal, decimal or hexadecimal and see it simultaneously in every common base: binary, octal, decimal, hexadecimal and base 36. Parsing uses BigInt, so numbers larger than JavaScript’s 2^53 safe integer limit still convert exactly instead of losing digits. Supports negatives, 0x / 0b / 0o prefixes and underscores as separators.',
    steps: [
      'Choose the base of your input number (2, 8, 10, 16 or 36).',
      'Type or paste the number — results update as you type.',
      'Copy any base with its Copy button.',
    ],
    faq: [
      {
        q: 'How large can the numbers be?',
        a: 'Arbitrarily large. Conversion uses BigInt arithmetic rather than floating-point numbers, so a 100-digit hex value converts exactly. Only your browser memory limits the size.',
      },
      {
        q: 'Does it support prefixes like 0xFF or 0b1010?',
        a: 'Yes. When the input base is 16, 2 or 8, a matching 0x, 0b or 0o prefix is accepted and ignored during conversion.',
      },
      {
        q: 'Why does it say a digit is not valid for the base?',
        a: 'Each base allows only certain digits: binary uses 0–1, octal 0–7, decimal 0–9, hex 0–9 and a–f. Any other character triggers an error naming the bad digit.',
      },
      {
        q: 'Is this useful for bitmasks and colour codes?',
        a: 'Yes. Convert hex like ff8800 to binary to inspect bitfields, permissions, masks or colour channels quickly.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'subnet-calculator',
    category: 'network',
    emoji: '🌐',
    name: 'Subnet Calculator',
    brand: 'Subnet Calculator',
    brandHtml: 'Subnet<span>Calculator</span>',
    title: 'Subnet Calculator — IPv4 CIDR, Netmask & Host Range, Free',
    description:
      'Calculate IPv4 subnet details from an IP and CIDR prefix: network and broadcast address, netmask, wildcard, usable host range, total hosts and binary view.',
    h1: 'IPv4 subnet calculator — CIDR, netmask and host range',
    intro:
      'Enter an IPv4 address and pick a CIDR prefix to see everything about that subnet at once: network and broadcast addresses, dotted netmask and wildcard mask, usable host range, total addresses and usable host count, IP class, whether the address is in a private RFC 1918 range, and the 32-bit binary form. Handles edge cases such as /31 point-to-point links and /32 host routes. Runs in your browser.',
    steps: [
      'Type an IPv4 address such as 192.168.1.10.',
      'Pick the CIDR prefix, from /0 to /32.',
      'Read the results; use Copy on any row you need.',
    ],
    faq: [
      {
        q: 'How do I know what prefix to use?',
        a: 'A /24 is the classic 256-address network (254 usable hosts), a /16 holds 65,536 addresses and a /28 is a small 16-address block. Pick the smallest block that fits your hosts.',
      },
      {
        q: 'How many usable hosts does a subnet have?',
        a: 'For /0 to /30, usable hosts are total addresses minus two (network and broadcast). A /31 point-to-point link has 2 usable addresses and a /32 has 1.',
      },
      {
        q: 'What is the difference between netmask and wildcard mask?',
        a: 'The netmask marks network bits with 1s (255.255.255.0). The wildcard mask is its inverse (0.0.0.255) and is commonly used in ACLs and OSPF statements.',
      },
      {
        q: 'Does it work offline?',
        a: 'Yes. The calculation is pure IPv4 math in your browser and makes no network request.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'qr-code-generator',
    category: 'network',
    emoji: '📱',
    name: 'QR Code Generator',
    brand: 'QR Code',
    brandHtml: 'QR<span>Generator</span>',
    title: 'QR Code Generator — Custom Colors, Logo, Wi-Fi & vCard',
    description:
      'Make a custom QR code with colors, shapes and a center logo. Encode URLs, Wi-Fi, vCard, email, SMS, phone, location or events — download PNG or SVG free.',
    h1: 'QR code generator with colors, logo, Wi-Fi & vCard',
    intro:
      'Turn a link, Wi-Fi network, contact card or calendar event into a polished QR code right in your browser. Pick a content type, style the colors and module shapes, drop a logo in the center and watch the contrast, capacity and error-correction checks update live. Download a crisp PNG up to 2048 px, an infinitely scalable SVG, or copy the image straight to your clipboard — no signup, no watermark, nothing uploaded.',
    steps: [
      'Pick a content type — URL, Text, Wi-Fi, vCard, Email, SMS, Phone, Location or Event — and fill in the fields.',
      'Style the code with color presets, module and eye shapes, a transparent background or a center logo.',
      'Check the contrast and recovery badges, then download PNG or SVG or copy the image.',
    ],
    faq: [
      {
        q: 'What content types can the QR code hold?',
        a: 'Nine built-in types: URL (https:// is added when missing), plain UTF-8 text with emoji, Wi-Fi credentials (WPA/WPA2/WPA3, WEP or open, optional hidden network), vCard 3.0 contacts, pre-filled email (mailto with subject and body), SMS, phone numbers, map coordinates (geo:) and calendar events (VCALENDAR/VEVENT with start and end times). You can inspect and copy the exact encoded payload in the Encoded content box.',
      },
      {
        q: 'Is a custom logo safe for scanning?',
        a: 'Yes when you follow two rules: keep the logo centered at 25% of the code width or less and keep error correction at level H (30% recovery). Uploading a logo raises error correction to H automatically, and the Logo & recovery card warns you if you lower it or push the logo past 25%. Always scan one test print before a large run.',
      },
      {
        q: 'Which colors scan reliably?',
        a: 'Dark modules on a light background scan best. The live Contrast card measures your foreground and background with the WCAG ratio: 4.5:1 or higher is strong, 3:1 to 4.5:1 is a warning, and below 3:1 is likely to fail. Light-on-dark (inverted) codes work on most modern phones but some older scanners struggle. A transparent background is checked against white, so place the code on a plain light surface.',
      },
      {
        q: 'What is the difference between the downloaded PNG and SVG?',
        a: 'Both are generated locally with the same design. PNG is a ready-to-use raster image in 256, 512, 1024 or 2048 px targets (actual pixels are rounded up to whole modules so edges stay razor sharp) and supports a transparent background. SVG is a true vector file with no size limit — recommended for printing, packaging and large signs.',
      },
      {
        q: 'Why did my text fail to generate a QR code?',
        a: 'QR codes have a hard capacity limit: up to 2,953 bytes at error correction L, 2,331 at M, 1,663 at Q and 1,273 at H (UTF-8 bytes; CJK characters take 3 bytes and emoji 4). If the content is too long the generator tells you the exact byte count and which lighter error correction level would fit — shorten the text or switch level.',
      },
      {
        q: 'Do these QR codes expire or use a redirect?',
        a: 'No. Every code is a static QR code generated in your browser, with no short-link service, no redirect, no tracking and no expiry. It stays valid as long as the encoded URL, Wi-Fi password or contact details are valid, and may be used commercially without watermarks or attribution.',
      },
      {
        q: 'How small can I print the QR code?',
        a: 'As a rule keep a code at least 2 cm (0.8 in) wide for close phone scanning, and larger for posters read from farther away. The generator always adds a 4-module quiet zone (the minimum required by the QR spec), so leave that clear area empty on your design. Denser patterns from long content or level H need more physical space — keep the pattern as low-version as possible for small print.',
      },
      {
        q: 'Is my data sent to a server?',
        a: 'No. Encoding, styling, the logo embedding, SVG and PNG rendering all run in this tab with plain JavaScript and canvas. Your text, Wi-Fi password and logo image never leaves the browser — you can even load the page once and switch off the network.',
      },
    ],
    updated: '2026-12-28',
  },

  {
    slug: 'color-converter',
    category: 'convert',
    emoji: '🎨',
    name: 'Color Converter',
    brand: 'Color',
    brandHtml: 'Color<span>Converter</span>',
    title: "Color Converter — HEX, RGB, HSL, HSV, CMYK & HWB Online",
    description:
      "Convert any color between HEX, RGB, HSL, HSV, HWB and CMYK. Paste a code or pick a shade, check WCAG contrast, tints and harmonies, then copy.",
    h1: 'Color converter — HEX, RGB, HSL, HSV, HWB and CMYK in one place',
    intro:
      "Type or paste any color — HEX, RGB(A), HSL(A), HSV/HSB, HWB, CMYK or a CSS color name — and get every format at once, with transparency, a live preview over a checkerboard, WCAG contrast grades on white and black, tints, shades and color harmonies. Adjust channels with the sliders, pick from the screen with the eyedropper, then copy one value, all formats, JSON or CSS. Everything runs in your browser.",
    steps: [
      "Type or paste a color such as #336699, rgba(255, 99, 71, 0.6), hsl(210 50% 40%) or tomato — or pick one with the color picker or eyedropper.",
      "Fine-tune opacity and RGB sliders, check the WCAG contrast cards, and click any tint, shade or harmony swatch to load it.",
      "Copy a single format or all formats, download JSON/CSS, or copy a share link that reopens with the exact color.",
    ],
    faq: [
      {
        q: "Which color formats does it convert between?",
        a: "HEX (3, 4, 6 and 8 digits), RGB, RGBA, HSL, HSLA, HSV/HSB, HWB, CMYK and all 148 CSS named colors such as tomato or rebeccapurple. Type a value and the format is detected automatically — paste #336699, rgb(51 102 153), hsl(210 50% 40%), cmyk(0%, 66%, 80%, 0%) or a name.",
      },
      {
        q: "Does it preserve transparency?",
        a: "Yes. Four- and eight-digit HEX, rgba() and hsla() alpha values are read and kept, and the Opacity slider updates the preview, HEX8, RGBA and HSLA output together. The contrast checker composites translucent colors over white and black the same way a browser renders them.",
      },
      {
        q: "How are the WCAG contrast numbers calculated?",
        a: "Each ratio compares the relative luminance of your color with pure white and with pure black using the WCAG 2.1 formula. AAA means 7:1 or higher, AA means 4.5:1 or higher, AA Large means 3:1 or higher for large text, and Fail means it does not reach 3:1.",
      },
      {
        q: "Is the CMYK value accurate enough for print?",
        a: "CMYK is a direct mathematical conversion without an ICC profile, ink limit or paper simulation, so treat it as a starting point. For a real print job, convert the color in a color-managed app with your printer profile; HEX, RGB and HSL are exact for screen use.",
      },
      {
        q: "Why are HSL, HSV and CMYK values rounded?",
        a: "Hue, saturation, lightness, value and ink percentages are rounded to whole numbers for readability. HEX and RGB stay exact; converting HSL or HSV back can differ by one channel step because of that rounding.",
      },
      {
        q: "Is my input uploaded anywhere?",
        a: "No. Parsing, conversion, contrast math, palettes, downloads and share links all run in your browser tab. The page works offline after it loads and nothing is sent to a server.",
      },
      {
        q: "Can I use the generated values in commercial work?",
        a: "Yes. Color codes, CSS variables and JSON exports are yours to use in client projects, design systems and commercial products with no attribution required.",
      },
    ],
    troubleshoot: [
      {
        symptom: "CMYK does not match my printed proof",
        cause: "CMYK here is a plain formula with no ICC profile, so it cannot model ink, paper or press conditions.",
        fix: "Use the value as a starting point, then convert the color with your printer profile in Photoshop, Illustrator or another color-managed tool before sending files to press.",
      },
      {
        symptom: "HSL or HSV looks slightly different after converting back",
        cause: "Those formats are rounded to whole numbers, so a round trip can shift one channel by one step.",
        fix: "Keep HEX or RGB as the source of truth for screen colors; use HSL/HSV for adjusting hue, saturation or brightness by hand.",
      },
      {
        symptom: "The input says Unrecognised color",
        cause: "The value may be missing percent signs, use a function this page does not support, or have a typo such as rgb(51, 102).",
        fix: "Check the examples under the input: rgb(51, 102, 153), hsl(210, 50%, 40%), hsv(210, 67%, 60%), hwb(210, 20%, 40%), cmyk(67%, 33%, 0%, 40%) or a CSS color name.",
      },
      {
        symptom: "Alpha disappears after I paste a hex code",
        cause: "A 3- or 6-digit hex value is fully opaque; only a 4- or 8-digit hex or rgba()/hsla() carries transparency.",
        fix: "Use #33669999 style hex or rgba(51, 102, 153, 0.6), or set the Opacity slider after entering the color.",
      },
    ],
    examples: [
      {
        title: "HEX #336699 to every format",
        input:
          "#336699",
        output:
          "HEX   #336699\nHEX8  #336699ff\nRGB   rgb(51, 102, 153)\nRGBA  rgb(51, 102, 153)\nHSL   hsl(210, 50%, 40%)\nHSLA  hsl(210, 50%, 40%)\nHSV   hsv(210, 67%, 60%)\nHWB   hwb(210, 20%, 40%)\nCMYK  cmyk(67%, 33%, 0%, 40%)",
        note: "HEX, RGB, HSL, HSV, HWB and CMYK are computed from the same RGB channels; the closest CSS named color is steelblue.",
      },
      {
        title: "RGBA tomato with 60% opacity",
        input:
          "rgba(255, 99, 71, 0.6)",
        output:
          "HEX   #ff6347\nHEX8  #ff634799\nRGB   rgb(255, 99, 71)\nRGBA  rgba(255, 99, 71, 0.6)\nHSL   hsl(9, 100%, 64%)\nHSLA  hsla(9, 100%, 64%, 0.6)\nHSV   hsv(9, 72%, 100%)\nHWB   hwb(9, 28%, 0%)\nCMYK  cmyk(0%, 61%, 72%, 0%)",
        note: "The alpha channel from rgba() is kept in HEX8, RGBA and HSLA while the preview shows the color over a checkerboard.",
      },
      {
        title: "CMYK input converted back to screen colors",
        input:
          "cmyk(0%, 66%, 80%, 0%)",
        output:
          "HEX   #ff5733\nHEX8  #ff5733ff\nRGB   rgb(255, 87, 51)\nRGBA  rgb(255, 87, 51)\nHSL   hsl(11, 100%, 60%)\nHSLA  hsl(11, 100%, 60%)\nHSV   hsv(11, 80%, 100%)\nHWB   hwb(11, 20%, 0%)\nCMYK  cmyk(0%, 66%, 80%, 0%)",
        note: "CMYK input is converted back to screen RGB; the CMYK output can differ slightly from the input because of rounding and the sRGB formulas used here.",
      },
    ],
    updated: '2026-12-29',
  },
  {
    slug: 'unit-converter',
    category: 'convert',
    emoji: '📏',
    name: 'Unit Converter',
    brand: 'Units',
    brandHtml: 'Unit<span>Converter</span>',
    title: 'Unit Converter — Length, Weight, Temperature, Data & More',
    description:
      'Convert length, weight, temperature, area, volume, speed, time and digital storage units instantly. Pick a value and unit, then copy any result. No signup.',
    h1: 'Unit converter for length, weight, temperature and more',
    intro:
      'Enter a number, choose its unit and see it converted to every other unit in the same category. Covers length, weight, temperature, area, volume, speed, time and digital storage, with both decimal (kB, MB, GB) and binary (KiB, MiB, GiB) data units clearly labelled. Results avoid floating-point noise so 1 inch shows as 2.54 cm, not 2.5400000000000005.',
    steps: [
      'Pick a category such as Length, Weight or Temperature.',
      'Choose the unit you are converting from and enter a value.',
      'Read the converted values in the list and copy the one you need.',
    ],
    faq: [
      {
        q: 'Does it handle temperature correctly?',
        a: 'Yes. Celsius, Fahrenheit and Kelvin use the real offset formulas rather than a simple multiplier, so 0 °C gives 32 °F and 273.15 K, and -40 °C equals -40 °F.',
      },
      {
        q: 'What is the difference between kB and KiB?',
        a: 'kB, MB, GB use powers of 1000 as storage vendors and SI use, while KiB, MiB, GiB — and often what operating systems show — use powers of 1024. Both are listed so you can tell them apart.',
      },
      {
        q: 'Are gallons and cups US or imperial?',
        a: 'Volume units are US customary (US gallon, quart, pint, cup, fluid ounce, tablespoon, teaspoon), which is the most common default in recipes and code. Length, weight and speed include both metric and imperial units.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'case-converter',
    category: 'convert',
    emoji: '🔤',
    name: 'Case Converter',
    brand: 'Case',
    brandHtml: 'Case<span>Converter</span>',
    title: 'Case Converter — camelCase, snake_case, kebab-case & More',
    description:
      'Convert any text or identifier into camelCase, PascalCase, snake_case, kebab-case, CONSTANT_CASE, Title Case and 8 more styles live. Batch by line, copy or download.',
    h1: 'Case converter — camelCase, snake_case, kebab-case and 11 more styles',
    intro:
      'Type or paste a phrase, variable name, CSV-style column list or several lines and get 14 naming styles at once: camelCase, PascalCase, snake_case, kebab-case, CONSTANT_CASE, Title Case, Sentence case, lowercase, UPPERCASE, dot.case, path/case, Train-Case, alternating and inverse case. It splits camelCase humps, acronyms and separators like userID-number correctly. Switch on "Convert each line separately" to clean a list of headers at once, then copy one style, copy all, or download a .txt file — everything runs in your browser.',
    steps: [
      'Type or paste a phrase, identifier or one item per line.',
      'Compare all 14 styles live, and tick "Convert each line separately" to batch-convert a list.',
      'Press Copy on the style you need, Copy all styles, or Download .txt.',
    ],
    faq: [
      { q: 'How does it split words like userIDNumber?', a: 'It detects boundaries between lowercase or digits and uppercase letters, keeps acronym runs together and splits on spaces, dashes, underscores and other punctuation, so userID-number becomes the words user, ID and number.' },
      { q: 'Which styles are included?', a: 'camelCase, PascalCase, snake_case, kebab-case, CONSTANT_CASE, Title Case, Sentence case, lowercase, UPPERCASE, dot.case, path/case, Train-Case, alternating case and inverse case — 14 styles in total.' },
      { q: 'Can I convert a whole list of column names at once?', a: 'Yes. Paste one name per line and tick "Convert each line separately". Each line is converted on its own and the result keeps the same line breaks, so you can copy or download the whole batch.' },
      { q: 'Does it work for programming identifiers and URLs?', a: 'Yes. camelCase, PascalCase, snake_case, CONSTANT_CASE and kebab-case follow the usual conventions for JavaScript, Python, Java, Go, SQL columns, CSS classes and URL slugs. Numbers stay attached to their word, for example v2 becomes part of the next or previous word according to the separator.' },
      { q: 'Is my text uploaded to a server?', a: 'No. Conversion runs entirely in your browser as you type. Nothing is sent to a server, stored or logged, so you can paste internal column names safely.' },
      { q: 'Can I use the output in commercial projects?', a: 'Yes. The converted identifiers and text are yours to use in code, websites, documents and client work with no attribution required.' },
    ],
    troubleshoot: [
      { symptom: 'Acronyms such as API or ID come out capitalized unexpectedly', cause: 'Only the first letter of each word is capitalized in styles such as PascalCase and Title Case, while camelCase lowercases the first word.', fix: 'Check the word split in the input preview: APIKey becomes words API and Key, giving apiKey in camelCase and ApiKey in PascalCase.' },
      { symptom: 'Multiple lines collapse into one word', cause: 'By default the whole text is treated as one phrase, so line breaks act as separators.', fix: 'Tick "Convert each line separately" to keep one output line per input line.' },
      { symptom: 'The Copy button says copy was blocked', cause: 'Some browsers block clipboard access without a direct user gesture or on insecure pages.', fix: 'Click Copy again directly on the page, or select the value in the card and copy it with your keyboard.' },
      { symptom: 'Extra spaces or punctuation disappear in identifier styles', cause: 'Identifier styles such as snake_case or camelCase only use letters and digits as words and drop separators.', fix: 'Use Sentence case or Title Case when you want normal words separated by spaces, or remove the unwanted punctuation from the input.' },
    ],
    examples: [
      { title: 'Classic identifier split', input: 'userID-number', output: 'camelCase: userIdNumber · snake_case: user_id_number · kebab-case: user-id-number · CONSTANT_CASE: USER_ID_NUMBER', note: 'Acronym ID is split as one word, then normalized per style (Id in camelCase/PascalCase, ID in CONSTANT_CASE).' },
      { title: 'Batch column headers by line', input: 'user profile settings\norder id', output: 'snake_case: user_profile_settings\norder_id', note: 'With "Convert each line separately" the line breaks stay in place.' },
      { title: 'Display styles keep words', input: 'hello world', output: 'Title Case: Hello World · Sentence case: Hello world · Train-Case: Hello-World', note: 'Display styles keep spaces or hyphens between words.' },
    ],
    updated: '2026-12-29',
  },
  {
    slug: 'sql-formatter',
    category: 'text',
    emoji: '🗄️',
    name: 'SQL Formatter',
    brand: 'SQL',
    brandHtml: 'SQL<span>Formatter</span>',
    title: 'SQL Formatter & Minifier — Format SQL Queries Online Free',
    description:
      'Format messy SQL into readable clauses with syntax highlighting, keyword case and indent options, or minify to one line. Upload or paste — runs in your browser.',
    h1: 'SQL formatter and minifier — clean up queries in your browser',
    intro:
      'Paste or upload a SQL query and get a readable layout: SELECT, FROM, WHERE, JOIN, GROUP BY, ORDER BY, LIMIT and other clauses each start on their own line, lists break one item per line, and AND/OR conditions line up. Choose uppercase, lowercase or preserved keyword case, pick 2 spaces, 4 spaces or tabs, and switch between a highlighted preview and a plain editable result. Minify goes the other way and squeezes the query onto one line. String literals, quoted identifiers and comments are preserved, and everything runs locally in your browser.',
    steps: [
      'Paste your SQL query or upload a .sql file.',
      'Choose keyword case and indentation; the highlighted result updates as you change options.',
      'Press Copy or Download .sql, or switch to Minify for a one-line version.',
    ],
    faq: [
      { q: 'Which SQL dialects does the formatter support?', a: 'The layout rules are dialect-agnostic and work well for PostgreSQL, MySQL, MariaDB, SQL Server, SQLite and BigQuery-style queries. It formats common statements (SELECT, INSERT, UPDATE, DELETE, joins, subqueries, CTEs) rather than validating vendor-specific syntax.' },
      { q: 'Will formatting change my strings or data?', a: 'No. Single-quoted strings, double-quoted and backtick identifiers, numbers and block comments are kept byte-for-byte; only whitespace and keyword casing change, and only when you pick uppercase or lowercase keywords.' },
      { q: 'What does Minify do?', a: 'Minify removes line breaks and extra spaces so the query fits on one line, removing -- line comments while keeping block comments and string literals intact. It is useful for logs, URLs or embedding queries in code.' },
      { q: 'Can I keep my original keyword casing?', a: 'Yes. Set Keywords to Preserve and the formatter keeps your original uppercase or lowercase keywords while still laying out clauses, lists and AND/OR conditions.' },
      { q: 'Is my query uploaded anywhere?', a: 'No. Formatting, minifying and syntax highlighting run locally in your browser tab, which matters when the SQL contains real table or column names.' },
      { q: 'Can I use the formatted SQL commercially?', a: 'Yes. Your queries stay yours and the formatted or minified output can be used in code, documentation and client work with no attribution.' },
    ],
    troubleshoot: [
      { symptom: 'A keyword inside a string or column name got uppercased', cause: 'Keywords are only rewritten outside strings and quoted identifiers, but an unquoted alias that happens to match a keyword will still be treated as a keyword.', fix: 'Wrap the identifier in double quotes or backticks (for example "order" or `limit`) so it is treated as a quoted identifier and left untouched.' },
      { symptom: 'A subquery is not indented the way I expect', cause: 'Subqueries inside parentheses stay inline or use a single indent level, because the formatter focuses on clause layout rather than full nested-pretty-printing.', fix: 'Format the outer query first, then paste the subquery separately if you need deep nested indentation.' },
      { symptom: 'The result looks empty or says to paste SQL', cause: 'The input is empty or only whitespace/comments with no tokens to format.', fix: 'Paste a statement such as SELECT * FROM users;, or press Load sample to see a formatted example.' },
      { symptom: 'Copy did not work', cause: 'Some browsers block clipboard writes when the page is not focused or without a direct click.', fix: 'Turn off Highlight preview to use the editable textarea, select the text and copy it with your keyboard.' },
    ],
    examples: [
      { title: 'One-line SELECT to formatted clauses', input: 'select id, name from users where id = 1 and active = true order by name limit 10', output: 'SELECT\n  id,\n  name\nFROM\n  users\nWHERE\n  id = 1\n  AND active = TRUE\nORDER BY\n  name\nLIMIT\n  10', note: 'Keywords are uppercased and SELECT/ORDER BY lists break one item per line.' },
      { title: 'Keep the original keyword case', input: 'select a from t where x = 1', output: 'select\n  a\nfrom\n  t\nwhere\n  x = 1', note: 'With Keywords set to Preserve the original lowercase stays lowercase while clauses still get their own lines.' },
      { title: 'Minify to one line', input: "SELECT  a , b\nFROM t WHERE x = 'a  b';", output: "SELECT a, b FROM t WHERE x = 'a  b';", note: 'Spaces inside string literals are preserved.' },
    ],
    updated: '2026-12-29',
  },
  {
    slug: 'xml-formatter',
    category: 'text',
    emoji: '📄',
    name: 'XML Formatter',
    brand: 'XML',
    brandHtml: 'XML<span>Formatter</span>',
    title: 'XML Formatter & Minifier — Pretty Print XML Online Free',
    description:
      'Pretty-print messy XML with custom indentation or minify it to one line. Catches mismatched and unclosed tags while formatting. Nothing leaves your tab.',
    h1: 'Pretty print or minify XML in your browser',
    intro:
      'Drop in a one-line XML response, sitemap or config file and get it indented so the hierarchy is easy to scan. Attributes, comments, CDATA sections, processing instructions and the XML declaration are kept as they are, and text-only elements stay on one line. Minify removes the whitespace between tags when you need a compact payload. Structural problems like mismatched or unclosed tags are reported with the tag name.',
    steps: [
      'Paste XML into the left box.',
      'Choose an indent size and press Format XML — or Minify for one line.',
      'Copy the result into your editor, API client or test fixture.',
    ],
    faq: [
      {
        q: 'Does it validate XML against a schema?',
        a: 'It checks tag nesting — mismatched closing tags, unclosed tags and stray closing tags — but it is a formatter, not a DTD or XSD validator.',
      },
      {
        q: 'How does it treat CDATA and comments?',
        a: 'Both are kept verbatim on their own lines. Text content inside a simple element such as <title>Hello</title> stays inline instead of being split over three lines.',
      },
      {
        q: 'Why did it say my tag is unclosed?',
        a: 'Every opening tag needs a matching closing tag, or must be self-closing like <br/>. The message names the tag that was left open so you can fix it.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'word-counter',
    category: 'text',
    emoji: '🔢',
    name: 'Word Counter',
    brand: 'Word Count',
    brandHtml: 'Word<span>Counter</span>',
    title: 'Word Counter — Word & Character Count, Readability & Limits',
    description:
      'Count words and characters live, set a writing goal, check 12 platform limits, Flesch readability and keyword density — private, in your browser.',
    h1: 'Word counter with goals, platform limits and readability',
    intro:
      'Type, paste or drop text to see words, characters, sentences, reading time, Flesch readability, keyword density and 12 platform limits update live. Set a writing goal, check if a draft fits X or Meta, then copy or download a report — all in your browser.',
    steps: [
      'Type, paste, drop a .txt, .md, .csv or .json file, or pick a sample — stats update live.',
      'Set a word or character goal and switch the platform limit to see exact fit and how much to trim.',
      'Review the Flesch score and keyword list, then Copy report or Download report.',
    ],
    faq: [
      {
        q: 'How are words, sentences, paragraphs and lines counted?',
        a: 'A word is a run of Latin letters or digits; internal apostrophes and hyphens stay inside one word, so "don\'t" and "well-known" each count as one. Each Chinese, Japanese or Korean character counts as one word, and emoji are not counted as words. Sentences end at a full stop, question mark, exclamation mark or ellipsis (common abbreviations like Dr. and e.g. are protected, and decimals like 3.14 stay in one sentence). Paragraphs are blocks separated by a blank line, and lines are non-empty lines.',
      },
      {
        q: 'What is the difference between characters and UTF-8 bytes?',
        a: 'Characters count user-perceived symbols, so an emoji or a CJK character counts as one even though it takes several bytes. Characters (no spaces) strips spaces, tabs and line breaks. UTF-8 bytes show the actual encoded size — what databases, APIs and byte limits measure.',
      },
      {
        q: 'How are reading and speaking times estimated?',
        a: 'Reading time assumes 238 words per minute for silent reading by adults, and speaking time assumes 130 words per minute for presentations and voice-overs. Both are estimates; slow technical material or pauses will take longer.',
      },
      {
        q: 'How is the Flesch readability score calculated?',
        a: 'Flesch Reading Ease = 206.835 − 1.015 × (words per sentence) − 84.6 × (syllables per word), mapped to seven bands from Very easy (90–100) to Very confusing (below 30). The grade is the Flesch–Kincaid grade level. It appears once there are at least 10 English words; syllables come from a rule-based English syllable estimator, so treat the score as a guide rather than an exact linguistic count.',
      },
      {
        q: 'How does keyword density work?',
        a: 'Single words counts each word (ignoring numbers) and shows its share of all words; 2-word phrases counts adjacent content words inside the same sentence. Common words like the, and, to are excluded by default — untick the box to include them. The list shows the top 8, and density is occurrences divided by total words in the scanned text. For very long documents, keyword analysis scans the first 250,000 characters while counts still cover the whole text.',
      },
      {
        q: 'Which platform limits are included?',
        a: 'Twelve profiles: X post (280), SMS (160), Meta description (160), SEO title (60), Instagram caption (2,200), LinkedIn post (3,000), TikTok caption (4,000), YouTube title (100), YouTube description (5,000), Facebook post (477), Reddit title (300) and email subject (78). Limits are checked in characters including spaces and reflect common public limits; platforms can change them or weight some characters (like emoji or links) differently, so check the platform composer before publishing.',
      },
      {
        q: 'Can I save or share the results?',
        a: 'Yes. Copy report puts a plain-text summary of counts, goal, readability, top keywords and the selected platform limit on your clipboard, and Download report saves the same summary as word-counter-report.txt. Use Copy text to copy the draft itself. There is no account and no server storage.',
      },
      {
        q: 'Does my text leave my computer?',
        a: 'No. Counting, readability, keywords and reports all run as plain JavaScript in this browser tab. Typed or pasted text is never uploaded; files up to 5 MB are read locally with FileReader and nothing is sent to a server.',
      },
    ],
    updated: '2026-12-28',
  },
  {
    slug: 'image-converter',
    category: 'image',
    emoji: '🖼️',
    name: 'Image Converter',
    brand: 'Image',
    brandHtml: 'Image<span>Converter</span>',
    title: 'Image Converter — PNG, JPG & WebP Convert Online Free',
    description:
      'Convert PNG, JPG, WebP and GIF images in your browser. Batch convert, keep transparency, pick a JPEG background, resize and compare sizes — no upload.',
    h1: 'Image converter — convert PNG, JPG, WebP and GIF in your browser',
    intro:
      'Drop one or many images and convert them to WebP, PNG or JPEG in a single pass. Choose whether transparency should be kept (WebP and PNG) or flattened onto a custom JPEG background color, optionally cap the max width and height while keeping the aspect ratio, and set quality for lossy formats. Each image gets a side-by-side original and converted preview with dimensions, size change and a download button — all processing stays in this browser tab.',
    steps: [
      'Drop images onto the box, paste from the clipboard, or press Try sample to load a transparent PNG sample.',
      'Pick WebP, PNG or JPEG, then set quality, max width/height and (for JPEG) a background color if needed.',
      'Press Convert, compare the original and converted previews and sizes, then Download one file or Download all.',
    ],
    faq: [
      { q: 'Which formats can I convert from and to?', a: 'Any image the browser can open — typically PNG, JPEG, WebP, GIF, BMP and AVIF — can be converted to WebP (smallest while keeping transparency), PNG (lossless and transparent) or JPEG (small, no transparency). The converted file gets the matching extension automatically.' },
      { q: 'Why does JPEG lose transparency?', a: 'JPEG has no alpha channel, so transparent areas must be filled with a solid color. This tool fills them with the JPEG background color you set (white by default). Choose WebP or PNG when you need to keep transparency.' },
      { q: 'Does resizing keep the aspect ratio?', a: 'Yes. Max width and max height form a bounding box: the image is scaled down proportionally to fit inside it and is never enlarged. For example, 3000 × 2000 with max width 1200 becomes 1200 × 800.' },
      { q: 'Are my images uploaded to a server?', a: 'No. Decoding, drawing to canvas, background painting, resizing and re-encoding all happen in your browser tab. Images never leave your device, and the page does not send them to any server.' },
      { q: 'Does converting strip EXIF metadata?', a: 'Yes. The image is redrawn onto a canvas and re-encoded, so EXIF fields such as camera model and GPS location are not copied into the output. That is useful for privacy, but it also means orientation is already applied by the browser before drawing.' },
      { q: 'Can I use converted images commercially?', a: 'Yes. Your images stay yours and the converted files can be used in websites, stores, documents and client work with no watermark or attribution.' },
    ],
    troubleshoot: [
      { symptom: 'The converted file is larger than the original', cause: 'Re-encoding an already optimized image — especially converting JPEG to PNG or PNG to PNG — can add bytes.', fix: 'Convert to WebP or JPEG at quality 75–85%, or set a max width/height to reduce pixels first.' },
      { symptom: 'A transparent image gets a white or black background', cause: 'The output is JPEG, which cannot store transparency, so transparent pixels are painted with the JPEG background/matte color.', fix: 'Choose WebP or PNG to preserve transparency, or set the JPEG background box to the color you want (for example #ffffff or rgb(255, 255, 255)).' },
      { symptom: 'The matte color is rejected', cause: 'The value is not a 3/6-digit hex code or a valid rgb() triplet.', fix: 'Enter a value like #ffffff, #000, or rgb(255, 255, 255); empty falls back to white.' },
      { symptom: 'The browser says it could not encode that format', cause: 'Some browsers or older versions do not support a requested canvas format such as WebP or AVIF output.', fix: 'Switch the output format to JPEG, which is supported everywhere, or update the browser.' },
      { symptom: 'Output dimensions are smaller than expected', cause: 'Max width and max height both apply as a bounding box, so the stricter limit wins, and images smaller than the limits are not upscaled.', fix: 'Clear max width or max height, or raise both values above the original dimensions shown on the original preview.' },
    ],
    examples: [
      { title: 'Resize a 3000 × 2000 photo for the web', input: '3000 × 2000, max width 1200', output: 'Output size: 1200 × 800 (aspect ratio kept)', note: 'fitDimensions scales down proportionally and never upscales.' },
      { title: 'PNG with transparency to JPEG on white', input: 'Transparent PNG, output JPEG, matte #ffffff', output: 'photo.jpg — transparent pixels flattened onto white; dimensions unchanged', note: 'JPEG has no alpha channel; the tool fills the canvas with the matte color first.' },
      { title: 'Check a matte color value', input: 'rgb(300, 0, 0)', output: 'Matte color must be a hex value like #ffffff or rgb(255, 255, 255).', note: 'Each channel must be between 0 and 255.' },
    ],
    updated: '2026-12-29',
  },
  {
    slug: 'image-to-base64',
    category: 'image',
    emoji: '🔣',
    name: 'Image to Base64',
    brand: 'Image ↔ Base64',
    brandHtml: 'Image<span>→Base64</span>',
    title: 'Image to Base64 Converter — Data URI & Raw Base64 Online',
    description:
      'Turn any image into a Base64 data URI or raw Base64 string for HTML and CSS, and decode Base64 back into an image. Runs locally, no upload needed.',
    h1: 'Convert images to Base64 and back, offline',
    intro:
      'Choose an image and immediately get a data:image/…;base64,… URI for inline HTML, CSS or JSON — or copy just the raw Base64 payload. The other panel works in reverse: paste a data URI or raw Base64, preview the image and download it with the detected file type and extension. Both directions run in your browser, so there is no upload limit and no privacy worry.',
    steps: [
      'Drop an image in the left panel to get its data URI and raw Base64.',
      'Or paste Base64 / a data URI in the right panel and press Preview.',
      'Copy the string, or download the decoded image file.',
    ],
    faq: [
      {
        q: 'When is a Base64 data URI a good idea?',
        a: 'For tiny icons, inline SVG/PNG placeholders, email templates or single-file HTML demos. For normal photos a separate image file is smaller and cacheable — Base64 adds roughly 33% overhead.',
      },
      {
        q: 'Does it detect the image type from raw Base64?',
        a: 'Yes for PNG, JPEG, GIF, WebP, SVG and BMP — it sniffs the file signature. If the type cannot be detected, paste the full data:image/...;base64,... URI instead.',
      },
      {
        q: 'Is there a size limit?',
        a: 'The encoder accepts images up to 20 MB in this browser. Very large images make very long strings, and your text editor or server may hit its own field-size limit long before that.',
      },
    ],
    updated: '2026-12-20',
  },

  {
    slug: 'cron-expression-generator',
    category: 'dev',
    emoji: '⏰',
    name: 'Cron Expression Generator',
    brand: 'Cron',
    brandHtml: 'Cron<span>Generator</span>',
    title: 'Cron Expression Parser & Builder — Next Run Times Explained',
    description:
      'Build or paste a 5-field cron expression: plain-English explanation and the next five run times in your timezone. Ranges, lists, steps, names, macros supported.',
    h1: 'Cron expression generator, parser and next run times',
    intro:
      'Type a standard 5-field cron schedule — minute, hour, day of month, month, day of week — and instantly read it in plain English, break each field down, and preview the next five run times in your local timezone. Every calculation runs entirely in your browser, so nothing is uploaded or stored; click a preset or tweak each field to build the schedule you meant.',
    steps: [
      'Paste a 5-field expression, click a preset, or build it field by field in the visual builder.',
      'Read the plain-English description and the per-field breakdown to confirm it matches your schedule.',
      'Check the next five run times in your local timezone, then copy the expression or download the list.',
    ],
    faq: [
      {
        q: 'Which cron syntax is supported?',
        a: 'Standard 5-field cron: minute (0-59), hour (0-23), day of month (1-31), month (1-12 or JAN-DEC), day of week (0-7 or SUN-SAT, where 0 and 7 are both Sunday). Wildcards (*), lists (1,15), ranges (1-5), steps (*/15) and stepped ranges all work.',
      },
      {
        q: 'What does day-of-month and day-of-week together mean?',
        a: 'When both fields are restricted, a time matches if EITHER the day-of-month OR the day-of-week matches — the Vixie cron rule used on Linux. If one field is *, only the other one restricts the day.',
      },
      {
        q: 'Which timezone are the next run times shown in?',
        a: 'Your browser local timezone. The calculation runs entirely on your device, so schedules are previewed against your own clock — good for confirming what a server in another timezone should do.',
      },
      {
        q: 'Is my input sent to a server?',
        a: 'No. The expression, parsing and run-time preview all run locally in your browser; nothing is uploaded, stored, logged or put in the URL. You can close the page and the schedule leaves no trace.',
      },
      {
        q: 'Can I use the result commercially?',
        a: 'Yes. A cron expression is plain system syntax, not licensed output. Use it freely in personal and commercial projects, including crontab files, Kubernetes CronJobs and CI workflows; no attribution is required.',
      },
      {
        q: 'What does 0 9 * * 1-5 mean?',
        a: '0 9 * * 1-5 runs at minute 0 of hour 9, Monday through Friday — 09:00 on weekdays. Paste it above to see the plain-English explanation and the next five run times, or click a preset to build a similar schedule.',
      },
      {
        q: 'Do you support macros and 6-field Quartz/Spring cron?',
        a: 'Macros @hourly, @daily, @midnight, @weekly, @monthly, @yearly, @annually and @reboot are recognized; @reboot runs once at boot and has no future recurring times. Six-field expressions with a leading seconds column (Quartz, Spring, AWS) are not parsed here — trim the seconds field first.',
      },
    ],
    examples: [
      {
        title: 'Weekdays at 9:00 AM',
        input: '0 9 * * 1-5',
        output: '0 9 * * 1-5 → At 09:00, Monday through Friday',
        note: 'Runs at 09:00 every Monday to Friday; the next five runs are listed in your local timezone.',
      },
      {
        title: 'Every 15 minutes',
        input: '*/15 * * * *',
        output: '*/15 * * * * → Every 15 minutes',
        note: 'Fires at minutes 0, 15, 30 and 45 of every hour, every day.',
      },
    ],
    troubleshoot: [
      {
        symptom: 'Expression shows an out-of-range error',
        cause: 'A value sits outside its field range (e.g. minute 60, hour 24, month 13, weekday 8).',
        fix: 'Check each field: minute 0–59, hour 0–23, day 1–31, month 1–12, weekday 0–7 (0 and 7 are Sunday).',
      },
      {
        symptom: 'No future run times appear',
        cause: 'The day and month combination can never occur, such as day 31 in February, or the schedule is too sparse within the 5-year preview window.',
        fix: 'Relax the day or month field; February only reaches day 28 or 29, and months such as April have 30 days.',
      },
      {
        symptom: 'My 6-field expression with seconds is rejected',
        cause: 'This tool uses the standard 5-field Unix crontab format; Quartz, Spring and AWS-style 6-field expressions are not parsed.',
        fix: 'Drop the leading seconds column (and any year field) before pasting, or check your scheduler docs for its cron format.',
      },
    ],
    updated: '2026-12-29',
  },
  {
    slug: 'mock-data-generator',
    category: 'dev',
    emoji: '🧪',
    name: 'Mock Data Generator',
    brand: 'Mock Data',
    brandHtml: 'Mock<span>Data</span>',
    title: 'Mock Data Generator — Fake Users, Products & Orders JSON',
    description:
      'Generate realistic fake users, products, orders or companies as JSON or CSV. Pick a row count and seed for repeatable test data — nothing leaves your browser.',
    h1: 'Generate fake test data as JSON or CSV',
    intro:
      'Produce realistic-looking test records in one click: users with emails and UUIDs, products with SKUs and prices, orders with totals and statuses, or companies with domains and revenue. Choose how many rows you need, download JSON or CSV, and reuse the same seed whenever you need identical data in a unit test or fixture.',
    steps: [
      'Pick a dataset: users, products, orders or companies.',
      'Set the number of rows and a seed (same seed = same data every time).',
      'Choose JSON or CSV, then Copy or Download the result.',
    ],
    faq: [
      {
        q: 'Is the generated data random every time?',
        a: 'No — it is deterministic. The same dataset, row count and seed always produce the exact same records, which makes it safe to commit as test fixtures. Click "New seed" to get a fresh set.',
      },
      {
        q: 'What fields do the datasets include?',
        a: 'Users have id, uuid, name, email, phone, job, company, city, country and timestamps. Products have sku, name, slug, category, price, stock and rating. Orders include an orderId, product, quantity, unit price, total and status. Companies include name, domain, industry, employees, country and revenue.',
      },
      {
        q: 'Is mock data safe to use in fixtures?',
        a: 'Yes. All values are made up — emails use the reserved example.com domain, phone numbers are fake and UUIDs are random. Nothing is sent to a server.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'lorem-ipsum-generator',
    category: 'dev',
    emoji: '📝',
    name: 'Lorem Ipsum Generator',
    brand: 'Lorem Ipsum',
    brandHtml: 'Lorem<span>Ipsum</span>',
    title: 'Lorem Ipsum Generator — Paragraphs, Words & HTML Tags',
    description:
      'Generate Lorem ipsum placeholder text with custom paragraph, sentence and word counts. Optional HTML <p> tags and a seed for repeatable output — free and private.',
    h1: 'Lorem ipsum generator for mockups and layouts',
    intro:
      'When you need filler copy for a wireframe, a CMS test or a design comp, set how many paragraphs, sentences and words you want and grab the result. Optionally wrap each paragraph in HTML tags, and use a seed when you want the same text every time a test runs.',
    steps: [
      'Set the number of paragraphs, sentences per paragraph and words per sentence.',
      'Optionally tick HTML tags, turn off the classic opening line, or enter a seed.',
      'Click Generate, then Copy the placeholder text.',
    ],
    faq: [
      {
        q: 'What is Lorem ipsum used for?',
        a: 'It is scrambled Latin-like filler text that lets designers and developers judge layout, typography and spacing without being distracted by real content. It has been used in typesetting since the 16th century.',
      },
      {
        q: 'When should I use a seed?',
        a: 'Enter a number in the seed field when you want deterministic output — the same settings always produce the same paragraphs, which helps snapshot tests and repeatable demos. Leave it empty for fresh random text each time.',
      },
      {
        q: 'Is the generated text stored anywhere?',
        a: 'No. The generator runs in your browser tab and the text never leaves your device.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'chmod-calculator',
    category: 'dev',
    emoji: '🔓',
    name: 'Chmod Calculator',
    brand: 'Chmod',
    brandHtml: 'Chmod<span>Calculator</span>',
    title: 'Chmod Calculator — Linux File Permissions: Octal & Symbolic',
    description:
      'Convert chmod octal modes like 755 or 644 to symbolic rwxr-xr-x and back. Tick read, write, execute and special bits to get the exact Linux chmod command.',
    h1: 'Chmod calculator — Linux file permissions, octal and symbolic',
    intro:
      'Type an octal permission such as 755, 0644 or 4755 to see the symbolic form (rwxr-xr-x), a ready-to-copy chmod command, and whether setuid, setgid or sticky is set. Or tick the read, write and execute boxes per class and the octal value updates on the fly — handy for ssh configs, deploy scripts and Dockerfiles.',
    steps: [
      'Type an octal mode like 755, or tick the r/w/x checkboxes for owner, group and others.',
      'Read the symbolic form, special bits and chmod command that updates live.',
      'Copy the chmod command into your terminal or script.',
    ],
    faq: [
      {
        q: 'What do the three octal digits mean?',
        a: 'The first digit sets the owner permissions, the second the group and the third everyone else. Each digit is the sum of read (4), write (2) and execute (1), so 7 is rwx, 5 is r-x and 4 is r--. Common modes: 755 for scripts and directories, 644 for files, 600 for private keys.',
      },
      {
        q: 'What is the leading fourth digit for?',
        a: 'Special bits: 4 = setuid (run as the file owner), 2 = setgid (run as the group, or inherit the group on directories), 1 = sticky (only owners can delete files in a shared directory, like /tmp). For example 4755 shows as rwsr-xr-x.',
      },
      {
        q: 'Why does setting setuid without execute show an uppercase S?',
        a: 'A lowercase s/t means the underlying execute bit is also set; an uppercase S/T means the special bit is set but the execute bit is not, which is usually a mistake.',
      },
      { q: 'What does chmod 755 mean?', a: '755 is rwxr-xr-x: the owner can read, write and execute, while group and others can read and execute. It is the standard mode for directories, scripts and executables — type 755 above to see the symbolic form and the chmod 755 command.' },
      { q: 'What is the difference between 644 and 755?', a: '644 (rw-r--r--) lets everyone read but only the owner write, which is normal for files such as configs and uploads. 755 (rwxr-xr-x) adds execute for everyone, needed for directories to be entered and for scripts to run.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'htpasswd-generator',
    category: 'dev',
    emoji: '🔑',
    name: 'htpasswd Generator',
    brand: 'htpasswd',
    brandHtml: 'htpasswd<span>Generator</span>',
    title: 'htpasswd Generator — Apache MD5, SHA-1 & Bcrypt Hashes',
    description:
      'Create .htpasswd entries with Apache MD5 (apr1), SHA-1 or bcrypt hashes for Nginx and Apache basic auth. Runs locally in your browser — passwords never get uploaded.',
    h1: 'Generate .htpasswd lines without sending passwords anywhere',
    intro:
      'Enter a username and password and get a ready-to-paste username:hash line for an Apache or Nginx .htpasswd file. Choose Apache MD5 (apr1, the htpasswd default), SHA-1 ({SHA}) or bcrypt ($2y$), adjust the bcrypt cost, or fix the salt for repeatable apr1 hashes. Everything is computed in your tab, so credentials never touch a server.',
    steps: [
      'Enter the username and password.',
      'Pick the hashing algorithm — Apache MD5 (apr1), SHA-1 or bcrypt.',
      'Copy the username:hash line into your .htpasswd file.',
    ],
    faq: [
      {
        q: 'Which algorithm should I choose?',
        a: 'For new setups use bcrypt (htpasswd -B) — it is salted and deliberately slow, so it resists offline cracking. Apache MD5 (apr1) is the default for older htpasswd-generated files and remains widely supported. SHA-1 is unsalted and only kept for legacy compatibility.',
      },
      {
        q: 'Will this line work with Nginx?',
        a: 'Yes — Nginx auth_basic reads .htpasswd files supporting apr1, {SHA} and bcrypt ($2y$). Point auth_basic_user_file at the file containing the generated line.',
      },
      {
        q: 'Is my password sent anywhere?',
        a: 'No. Hashing runs entirely in this browser tab, so the password never leaves your device and nothing is logged or stored.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'text-diff',
    category: 'text',
    emoji: '🔀',
    name: 'Text Diff Checker',
    brand: 'Text Diff',
    brandHtml: 'Text<span>Diff</span>',
    title: 'Text Diff Checker — Compare Two Texts Online, Side by Side',
    description:
      'Compare two text versions side by side: added, removed and changed lines are highlighted with word-level marks and a unified diff you can copy or download.',
    h1: 'Compare two texts side by side, word by word',
    intro:
      'Compare two versions of any text right in your browser: paste the original on the left and the modified version on the right, and added, removed and changed lines are aligned side by side, with word-level marks inside edited lines and a git-style unified diff you can copy or download. The comparison runs entirely in your browser, so code, configs and notes are never uploaded; ignore case, trailing spaces or all whitespace to cut through reformatting noise.',
    steps: [
      'Paste the original text on the left and the modified version on the right — or drop a plain-text file into either pane.',
      'Review the side-by-side result: red lines are removed, green are added, and changed lines highlight the words that differ.',
      'Copy the git-style unified diff, or download it as a .patch or .txt file for a ticket or review.',
    ],
    faq: [
      {
        q: 'Is my text sent to a server?',
        a: 'No. The comparison runs entirely in your browser tab; neither version leaves your device and nothing is logged, stored or transmitted.',
      },
      {
        q: 'Can I use the result commercially?',
        a: 'Yes. The unified diff and comparison output are yours to use in code reviews, tickets and commercial projects; no attribution is required.',
      },
      {
        q: 'How is the difference detected?',
        a: 'Lines are aligned with a longest-common-subsequence match, then adjacent removed and inserted lines are paired as a changed line and compared word by word inside the line.',
      },
      {
        q: 'What is the unified diff?',
        a: 'A git/patch-style format with ---/+++ headers and @@ hunks around each change, three lines of context by default. Paste it into a patch file or attach it to a PR or ticket.',
      },
      {
        q: 'When should I ignore case or whitespace?',
        a: 'Turn on Ignore case for SQL keywords, email domains or prose where capitalization does not matter; use Trim trailing spaces or Ignore all whitespace when a file was reindented or reformatted and you only want real content changes.',
      },
      {
        q: 'Which file types can I compare?',
        a: 'Plain text, code, logs, CSV, Markdown and JSON loaded as text. Files are read locally in the browser; binary files are rejected.',
      },
    ],
    troubleshoot: [
      {
        symptom: 'Almost every line shows as changed',
        cause: 'The file was re-wrapped, reindented or saved with different line endings, so line alignment breaks.',
        fix: 'Turn on Trim trailing spaces or Ignore all whitespace; if the prose was rewrapped, read the changed words inside the paired lines instead of the whole line.',
      },
      {
        symptom: 'A changed word is not marked inside a changed line',
        cause: 'The line has too many tokens, or the two versions differ by a full rewrite, so the tool falls back to highlighting the whole line.',
        fix: 'That is a deliberate fallback for very long lines; keep the line short, or switch to the Unified view to read the - and + versions.',
      },
      {
        symptom: 'Uploaded file shows garbled text or nothing',
        cause: 'The file is binary, encrypted, or larger than the 5 MB local limit.',
        fix: 'Export a plain text version first, trim it under 5 MB, then paste or drop it into the matching pane.',
      },
    ],
    examples: [
      {
        title: 'Highlight the changed expression in a code line',
        input:
          'function calculateTotal(items) {\n  let total = 0;\n  for (const item of items) {\n    total += item.price;\n  }\n  return total;\n}\n--- modified ---\nfunction calculateTotal(items) {\n  let total = 0;\n  for (const item of items) {\n    total += item.price * item.quantity;\n  }\n  return total;\n}',
        output:
          '--- original\n+++ modified\n@@ -1,7 +1,7 @@\n function calculateTotal(items) {\n   let total = 0;\n   for (const item of items) {\n-    total += item.price;\n+    total += item.price * item.quantity;\n   }\n   return total;\n }',
        note: 'The two versions are paired as one changed line; only the added expression is highlighted inside it.',
      },
      {
        title: 'Compare two short release notes',
        input:
          '# Changelog\nVersion 1.0 shipped in March.\nThe setup guide covers installation steps.\nContact support if the export fails.\n--- modified ---\n# Changelog\nVersion 1.1 shipped in April.\nThe setup guide covers installation and configuration.\nContact support if the export or upload fails.',
        output:
          '--- original\n+++ modified\n@@ -1,4 +1,4 @@\n # Changelog\n-Version 1.0 shipped in March.\n-The setup guide covers installation steps.\n-Contact support if the export fails.\n+Version 1.1 shipped in April.\n+The setup guide covers installation and configuration.\n+Contact support if the export or upload fails.',
        note: 'Three lines changed between the drafts; unchanged context lines keep their original line numbers.',
      },
    ],
    updated: '2026-12-29',
  },
  {
    slug: 'csv-to-json',
    category: 'json',
    emoji: '📊',
    name: 'CSV to JSON Converter',
    brand: 'CSV ↔ JSON',
    brandHtml: 'CSV<span>↔JSON</span>',
    title: 'CSV to JSON Converter — and JSON to CSV, Free & Private',
    description:
      'Convert CSV to a JSON array of objects, or JSON back to CSV. Auto-detects commas, semicolons and tabs, handles quoted fields and infers numbers and booleans.',
    h1: 'Convert CSV to JSON (and JSON to CSV) in your browser',
    intro:
      'Paste a CSV export and get a clean JSON array of objects, with the first row used as keys. Quoted fields, embedded commas, newlines inside quotes and a byte-order mark are handled properly, and numbers and booleans can be inferred automatically. Switch the direction to turn a JSON array of objects back into CSV with union columns.',
    steps: [
      'Pick the direction: CSV → JSON or JSON → CSV.',
      'Paste your data, and keep delimiter on Auto-detect unless you need a specific one.',
      'Click Convert, then copy the result.',
    ],
    faq: [
      {
        q: 'Does it handle quoted fields with commas or newlines?',
        a: 'Yes. The parser follows RFC 4180: values wrapped in double quotes may contain the delimiter, line breaks and escaped quotes (""), and they stay a single field.',
      },
      {
        q: 'How are numbers and booleans detected?',
        a: 'With type inference on, values like 42, -3.14, 1e5 and true/false become JSON numbers and booleans, empty cells become null, and everything else stays a string. Turn inference off to keep every cell as text, which is safer for ZIP codes and phone numbers.',
      },
      {
        q: 'What happens when JSON objects have different keys?',
        a: 'When converting JSON to CSV, the tool collects the union of all keys as columns. Objects that lack a key simply get an empty cell, and nested objects or arrays are written as JSON strings.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'json-to-yaml',
    category: 'json',
    emoji: '📄',
    name: 'JSON to YAML Converter',
    brand: 'JSON ↔ YAML',
    brandHtml: 'JSON<span>↔YAML</span>',
    title: 'JSON to YAML Converter — and YAML to JSON, Free Online',
    description:
      'Convert JSON to clean YAML or YAML back to JSON with a chosen indent size. Nested lists, quoted strings and special values are handled properly — right in your browser.',
    h1: 'Convert JSON to YAML and YAML to JSON',
    intro:
      'Turn a JSON object into readable YAML — for Kubernetes manifests, GitHub Actions workflows or docker-compose files — or parse YAML back into JSON. Choose a 2- or 4-space indent, and long strings are kept on one line instead of being awkwardly wrapped. Conversion happens locally in your browser with a full YAML parser.',
    steps: [
      'Pick the direction: JSON → YAML or YAML → JSON.',
      'Paste your config and choose an indent size.',
      'Click Convert and copy the result.',
    ],
    faq: [
      {
        q: 'Is YAML a superset of JSON?',
        a: 'YAML 1.2 is a superset of JSON, so valid JSON is generally valid YAML. Converting with this tool gives you idiomatic block-style YAML instead of JSON braces, which is easier to read and edit by hand.',
      },
      {
        q: 'Does it support multi-document YAML?',
        a: 'Single-document YAML is fully supported. If a file has multiple documents separated by ---, the parser returns the first document or throws an error depending on structure — split them before converting if needed.',
      },
      {
        q: 'Is my config sent to a server?',
        a: 'No. Parsing and emitting happen in your browser tab, so secrets in Kubernetes manifests or CI configs never leave your device.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'password-generator',
    category: 'dev',
    emoji: '🛡️',
    name: 'Password Generator',
    brand: 'Password',
    brandHtml: 'Password<span>Generator</span>',
    title: 'Password Generator — Strong Random Passwords & Passphrases',
    description:
      'Generate strong random passwords, EFF passphrases or PINs with custom length, symbols and exclusions. See entropy, crack time and export in bulk — locally.',
    h1: 'Strong random password, passphrase and PIN generator',
    intro:
      'Create passwords with your browser’s cryptographic generator: choose 4–128 characters, toggle lowercase, uppercase, numbers and symbols, require at least one character from every selected type, skip look-alikes such as 0/O or 1/l/I, ban repeats or exclude specific symbols. Switch to Passphrase for EFF Short Wordlist phrases (3–12 words with separators, capitals and an optional 2-digit number) or PIN for 3–12 digit codes. A strength panel shows the pool size, entropy in bits and estimated crack time under three attack speeds. Generate up to 50 at once, copy one or all, hide values in one click, or download TXT / CSV — everything runs in your tab with crypto.getRandomValues and nothing is sent or stored.',
    steps: [
      'Pick a tab: Password, Passphrase or PIN — or tap a preset chip such as Strong 20 or Recommended 5.',
      'Adjust length, character sets and options; values regenerate instantly in your browser.',
      'Read the strength and crack-time panel, then Copy one value, Copy all, or download TXT / CSV.',
    ],
    faq: [
      {
        q: 'Are these passwords really random?',
        a: 'Yes. Each character is drawn from crypto.getRandomValues with rejection sampling, which removes modulo bias, and the final characters are shuffled with the same secure source. That is the same kind of randomness browsers use for keys and tokens. The page makes no network request and stores nothing.',
      },
      {
        q: 'Should I use a random password, a passphrase or a PIN?',
        a: 'Use a random password (16+ characters with every character type) for password managers, email, banking and admin accounts. Use a passphrase (5+ EFF words) when you have to type or remember it yourself — it is longer but easier to type. Use a PIN only for a device or card unlock screen with retry limits; 6–8 digits is normal, and 4 digits is only 13.3 bits.',
      },
      {
        q: 'Why exclude look-alike characters, and does no-repeat reduce strength?',
        a: 'Look-alikes (0 and O, 1, l and I) are often misread when you type or read a password by hand, so excluding them reduces human errors. No repeated characters guarantees every character is unique, which slightly narrows the pool; this page recalculates entropy without replacement so the bit count stays accurate. It also caps the length at the pool size (for example 76 characters with all four sets).',
      },
      {
        q: 'What does “require at least one of every selected type” do?',
        a: 'It guarantees the password contains at least one lowercase letter, uppercase letter, digit and symbol when those sets are enabled — useful when a site demands every class. The security cost is tiny at 12+ characters. The entropy figure shown uses length × log2(pool size), a close upper bound when the option is on.',
      },
      {
        q: 'How is entropy turned into crack time?',
        a: 'Entropy in bits measures how many guesses an attacker who knows your settings would need on average (2^(bits−1)). The panel converts that with three rates: an online throttled login at 100 guesses/sec, an offline leak hashed with bcrypt or Argon2 at 10,000 guesses/sec, and a weak fast hash attacked on a GPU rig at 100 billion guesses/sec. These assume the password is random and not reused — a leaked or reused password breaks regardless of length.',
      },
      {
        q: 'Which word list is used for passphrases?',
        a: 'The EFF Short Wordlist #1: 1,296 short, distinct words that are easy to type and remember (10.34 bits per word). Five words give about 51.7 bits on their own, and 6–7 words is a comfortable margin for a master password; adding the 2-digit number contributes 6.64 more bits. Capitals are a fixed formatting choice, so they do not add entropy.',
      },
      {
        q: 'Is anything sent, logged or saved between visits?',
        a: 'No. Passwords are generated and shown entirely in this browser tab: no server call, no analytics payload with passwords, no localStorage, no URL parameters. If you close the tab they are gone, so paste them into your password manager before you leave.',
      },
      {
        q: 'Can I generate many passwords at once and export them?',
        a: 'Yes — choose 1, 5, 10, 20 or 50 at a time, copy a single row, Copy all (newline-separated), Hide values before sharing your screen, or download a .txt or .csv file (index, value, type, bits).',
      },
    ],
    updated: '2026-12-28',
  },
  {
    slug: 'aes-encrypt-decrypt',
    category: 'dev',
    emoji: '🔒',
    name: 'AES Encryption',
    brand: 'AES',
    brandHtml: 'AES<span>Encrypt</span>',
    title: 'AES Encryption Online — Encrypt & Decrypt Text in Browser',
    description:
      'Encrypt and decrypt text with AES-256-GCM and a passphrase, right in your browser. Keys are derived with PBKDF2-SHA256 — nothing is uploaded or stored.',
    h1: 'AES-256-GCM encrypt and decrypt text',
    intro:
      'Protect a message, a note or a config value with a passphrase. This tool derives a 256-bit key from your passphrase with PBKDF2-SHA256 (150,000 rounds), encrypts with AES-256-GCM and packs the random salt and IV into a compact CT1: string. Paste that string back with the same passphrase to decrypt — everything happens in your tab using the Web Crypto API.',
    steps: [
      'Keep Encrypt selected, type the text and a strong passphrase.',
      'Press Encrypt and copy the CT1:… result; share the passphrase separately.',
      'To read it later, switch to Decrypt, paste the CT1:… text, enter the passphrase and press Decrypt.',
    ],
    faq: [
      {
        q: 'Which encryption algorithm is used?',
        a: 'AES-256-GCM, an authenticated cipher that detects tampered ciphertext. The key is derived from your passphrase with PBKDF2-SHA256 over 150,000 iterations and a random 16-byte salt. A fresh 12-byte IV is generated for every encryption.',
      },
      {
        q: 'What does the CT1: prefix mean?',
        a: 'It marks the format of the output: CT1: followed by base64 of salt + IV + ciphertext. The version prefix lets the tool recognise its own ciphertext so you can paste an entire encrypted block without extra fields.',
      },
      {
        q: 'Can I recover the text if I forget the passphrase?',
        a: 'No. There is no backdoor or key escrow — without the exact passphrase the data cannot be decrypted. This is why strong, unique passphrases matter.',
      },
      {
        q: 'Is my text uploaded to decrypt?',
        a: 'Never. Key derivation, encryption and decryption all run in your browser with the Web Crypto API; nothing leaves your device.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'markdown-editor',
    category: 'text',
    emoji: '✍️',
    name: 'Markdown Editor',
    brand: 'Markdown',
    brandHtml: 'Markdown<span>Editor</span>',
    title: 'Markdown Editor — Live Preview & HTML Output, Free Online',
    description:
      'Write Markdown with live preview, GFM tables, task lists and code blocks. Copy clean sanitized HTML — everything runs in your browser and is never uploaded.',
    h1: 'Markdown editor with live preview and HTML export',
    intro:
      'Type Markdown on the left and see a live preview on the right — headings, lists, task lists, tables, blockquotes, code blocks and links all render as you type. Switch to the HTML tab to grab the generated markup for a README, blog draft or email. The output is sanitized (scripts and event handlers are stripped) and nothing is uploaded.',
    steps: [
      'Type or paste Markdown in the left panel.',
      'Check the live preview on the right, or switch to the HTML tab.',
      'Press Copy HTML to copy the sanitized markup.',
    ],
    faq: [
      {
        q: 'Which Markdown features are supported?',
        a: 'GitHub-flavored Markdown: headings, bold and italic, links, images, blockquotes, ordered and unordered lists, task lists, tables, fenced code blocks, horizontal rules and inline code.',
      },
      {
        q: 'Is the HTML safe to embed?',
        a: 'The preview and copied HTML are sanitized: script and style blocks, iframes, forms and event handler attributes like onclick are removed, and javascript: URLs are neutralised before display.',
      },
      {
        q: 'Is my Markdown sent to a server?',
        a: 'No. Parsing and previewing run entirely in this browser tab.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'morse-code-translator',
    category: 'text',
    emoji: '📡',
    name: 'Morse Code Translator',
    brand: 'Morse',
    brandHtml: 'Morse<span>Translator</span>',
    title: 'Morse Code Translator — Text to Morse & Morse to Text',
    description:
      'Translate text to Morse code and Morse code back to text, with letters, numbers and punctuation. Play the dots and dashes as audio — all in your browser.',
    h1: 'Morse code translator with audio playback',
    intro:
      'Convert plain text into International Morse code (letters A–Z, digits and punctuation) or decode Morse back into text. Letters are separated by a space and words by a slash, and you can press Play sound to hear the dots and dashes as tones. Both directions run instantly in your browser — handy for puzzles, learning Morse or checking a message.',
    steps: [
      'Choose Text → Morse or Morse → Text.',
      'Type or paste your text in the left box and watch the result update live.',
      'Copy the result, or press Play sound to hear the Morse tones.',
    ],
    faq: [
      {
        q: 'How are letters and words separated in Morse?',
        a: 'Each letter is written as dots and dashes (SOS is ... --- ...), letters are separated by a single space and words by " / ". The decoder also accepts | or multiple spaces between words.',
      },
      {
        q: 'What characters are supported?',
        a: 'All 26 letters A–Z, digits 0–9 and common punctuation such as . , ? ! / ( ) & : ; = + - _ " $ @. Characters without a Morse code are marked with a question mark.',
      },
      {
        q: 'How does the sound playback work?',
        a: 'The browser’s Web Audio API plays short and long tones for dots and dashes, using timing similar to standard Morse. No audio file is downloaded and nothing is sent to the server.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'remove-duplicate-lines',
    category: 'text',
    emoji: '🧹',
    name: 'Remove Duplicate Lines',
    brand: 'Dedupe',
    brandHtml: 'Dedupe<span>Lines</span>',
    title: 'Remove Duplicate Lines — Dedupe & Sort Text Lists Free',
    description:
      'Remove duplicate lines from any list, optionally ignoring case, trimming spaces, dropping empty lines and sorting A–Z. See how many were removed instantly.',
    h1: 'Remove duplicate lines from a list',
    intro:
      'Paste any list — keywords, emails, URLs, IDs or log lines — and get a clean list with duplicates removed. The first occurrence of each line is kept, and you can optionally ignore case, trim surrounding spaces, remove empty lines and sort A–Z or Z–A. A live counter shows how many lines went in, how many came out and how many were removed.',
    steps: [
      'Paste your list into the input box — one item per line.',
      'Tick the options you need: ignore case, trim spaces, remove empty lines, or sort.',
      'Copy the deduplicated list from the right panel.',
    ],
    faq: [
      {
        q: 'Which duplicate is kept?',
        a: 'The first occurrence in the original order. When sorting is off, the output keeps the order of the remaining lines; with ignore case on, the first spelling seen is the one that appears in the result.',
      },
      {
        q: 'Can I remove empty lines?',
        a: 'Yes — tick "Remove empty lines" and lines that are empty or contain only spaces are dropped before counting, so a trailing newline does not show up as an extra entry.',
      },
      {
        q: 'Is the list uploaded?',
        a: 'No. The whole operation runs in your browser tab and the text never leaves your device.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'roman-numeral-converter',
    category: 'convert',
    emoji: '🏛️',
    name: 'Roman Numeral Converter',
    brand: 'Roman',
    brandHtml: 'Roman<span>Numerals</span>',
    title: 'Roman Numeral Converter — Numbers to Roman & Back Free',
    description:
      'Convert numbers from 1 to 3,999 to Roman numerals and Roman numerals back to numbers. Strict validation rejects forms like IIII or IC — instant and private.',
    h1: 'Roman numeral converter (1 to 3,999)',
    intro:
      'Type a number to see its Roman numeral — 2026 becomes MMXXVI — or type a Roman numeral such as MCMXCIV to get its value. The converter uses standard subtractive notation (IV, IX, XL, XC, CD, CM) and rejects non-standard forms like IIII or VV, so you always get the canonical answer. Both directions update as you type.',
    steps: [
      'Type a number between 1 and 3,999 in the left box, or a Roman numeral in the right box.',
      'Read the converted value — both fields work in both directions.',
      'Press Copy to grab the result.',
    ],
    faq: [
      {
        q: 'Why is the range limited to 1–3,999?',
        a: 'Classic Roman numerals use I, V, X, L, C, D and M, where M is 1,000. The largest standard numeral is MMMCMXCIX (3,999); above that a bar over a letter would be needed, which is not supported here.',
      },
      {
        q: 'Why does it reject IIII or IC?',
        a: 'Standard Roman numerals use the shortest subtractive forms: 4 is IV, not IIII, and 99 is XCIX, not IC. The converter validates the parsed number by converting it back, so only the canonical spelling is accepted.',
      },
      {
        q: 'Does the converter work offline?',
        a: 'Yes. The conversion runs entirely in your browser tab and needs no network connection.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'number-to-words',
    category: 'convert',
    emoji: '🔢',
    name: 'Number to Words',
    brand: 'Number↔Words',
    brandHtml: 'Number<span>↔Words</span>',
    title: 'Words to Numbers & Number to Words Converter — Free',
    description:
      'Convert numbers to English words or English number words back to digits — 1,234,567.89 to written words, or "one million two hundred thirty-four" to 1234.',
    h1: 'Convert numbers to words and words to numbers',
    intro:
      'Number to Words runs entirely in your browser — type digits to get English words, or paste English words such as "one million two hundred thirty-four thousand five hundred sixty-seven point eight" to get 1234567.8 in digits, with no sign-up and no upload. Go both ways: 1,234,567.89 becomes "one million two hundred thirty-four thousand five hundred sixty-seven point eight nine". Handles negatives, decimals and values up to 999 trillion using short-scale English (thousand, million, billion, trillion).',
    steps: [
      'Type a number such as 1234, 1,234,567.89 or -250 to get English words.',
      'Or type English words such as "one thousand one" or "three point one four" to get digits.',
      'Press Copy to grab whichever result you need.',
    ],
    faq: [
      {
        q: 'How are decimals read?',
        a: 'Digits after the decimal point are read one by one: 3.14 is "three point one four", and "three point one four" converts back to 3.14.',
      },
      {
        q: 'Which scale is used for large numbers?',
        a: 'Short scale used in the US and most English-speaking countries: 1,000,000 is one million and 1,000,000,000 is one billion. Numbers up to 999 trillion are supported in both directions.',
      },
      {
        q: 'Can I use commas, spaces or "and" in English number words?',
        a: 'Yes. "one hundred and five", "one hundred five" and "one hundred, five" all give 105. Hyphens are ignored too, so "forty-two" works.',
      },
      { q: 'How do I write a number in digits instead of words?', a: 'Paste the English words into the "English words to number" box — for example "one million two hundred thirty-four thousand five hundred sixty-seven point eight" gives 1234567.8 instantly.' },
      { q: 'Is my input sent to a server?', a: 'No. Both directions run locally in your browser; the number or words you type stay on your device and are never uploaded.' },
      { q: 'Can I use the result commercially?', a: 'Yes. The words or digits you generate are yours to use in documents, invoices, teaching and commercial work; no attribution is required.' },
    ],
    troubleshoot: [
      { symptom: 'Number input shows an error', cause: 'The value has more than 15 digits, more than 10 decimal places, or non-numeric text.', fix: 'Use digits, commas and one decimal point only; keep values under 999 trillion and decimals to at most 10 digits.' },
      { symptom: 'Words-to-number rejects valid English', cause: 'An unsupported scale or a typo such as "one thousand million".', fix: 'Use short-scale words: thousand, million, billion, trillion. Check spelling and avoid mixing two scales in the same group.' },
      { symptom: 'Decimals look different from what I expected', cause: 'Digits after the decimal point are read one by one, not as one number.', fix: '3.14 becomes "three point one four"; when converting back, write the decimal digits in order, e.g. "point eight nine" for .89.' },
    ],
    examples: [
      { title: 'Digits to English words', input: '1,234,567.89', output: 'one million two hundred thirty-four thousand five hundred sixty-seven point eight nine', note: 'Decimal digits are read one by one: 89 becomes "eight nine" — exactly how the tool handles every decimal.' },
      { title: 'English words to digits (long query)', input: 'one million two hundred thirty-four thousand five hundred sixty-seven point eight', output: '1234567.8', note: 'Commas, hyphens and the word "and" are ignored, so ordinary written English converts cleanly.' },
    ],
    updated: '2026-12-29',
  },
  {
    slug: 'date-calculator',
    category: 'time',
    emoji: '📅',
    name: 'Date Calculator',
    brand: 'Date Calc',
    brandHtml: 'Date<span>Calculator</span>',
    title: 'Date Calculator — Days Between Dates & Add or Subtract',
    description:
      'Count the days between two dates, add or subtract days, weeks, months or years, and see weekdays, ISO week and leap-year facts. Instant, no signup.',
    h1: 'Date calculator: days between dates and date math',
    intro:
      'Find out exactly how many days lie between two dates — plus how many weeks, weekdays and weekend days that covers — or add and subtract days, weeks, months and years from any date. Month and year arithmetic clamps correctly to month ends (31 January + 1 month = 28 or 29 February), and a facts panel shows the weekday, day of year, ISO week and leap-year status of your start date.',
    steps: [
      'Pick a start date and an end date to see the number of days between them.',
      'In the second panel choose an amount and unit (days, weeks, months or years) to add or subtract.',
      'Check the result date and weekday, or read the facts panel for the start date.',
    ],
    faq: [
      {
        q: 'Are the calculations affected by daylight saving time?',
        a: 'No. Dates are compared as calendar days using UTC internally, so a DST change never adds or removes a day from the count.',
      },
      {
        q: 'How are weekdays counted?',
        a: 'Weekdays are Monday to Friday and weekend days are Saturday and Sunday in the half-open range from the start date up to the day before the end date. For example Monday to next Monday counts 5 weekdays and 2 weekend days.',
      },
      {
        q: 'What happens when I add a month to January 31?',
        a: 'The result is clamped to the last valid day of the target month, so 31 January + 1 month is 28 February (29 in a leap year), the same behaviour as most date libraries.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'timezone-converter',
    category: 'time',
    emoji: '🌐',
    name: 'Time Zone Converter',
    brand: 'Time Zones',
    brandHtml: 'Time<span>Zones</span>',
    title: 'Time Zone Converter — Convert Time With Time Zone Online',
    description:
      'Convert a date and time between any two time zones, see the UTC offset and time difference, and check a live world clock. Uses your browser timezone data.',
    h1: 'Time zone converter and world clock',
    intro:
      'Pick a date, a time and two time zones to see what that moment looks like on both clocks, including the exact UTC offset in effect on that date — so daylight saving time is handled automatically. A short line tells you how many hours the target zone is ahead or behind, and the live world clock below shows the current time in ten major cities.',
    steps: [
      'Choose the date and time and the "From" time zone — your own zone is preselected.',
      'Pick the "To" time zone, or press ⇄ to swap them.',
      'Read both clocks, the UTC offsets and the time difference.',
    ],
    faq: [
      {
        q: 'Is daylight saving time handled?',
        a: 'Yes. Offsets are computed for the exact date you pick using the browser’s built-in IANA timezone database, so New York shows UTC−5 in winter and UTC−4 in summer automatically.',
      },
      {
        q: 'Which time zones can I choose?',
        a: 'Around 40 common IANA zones covering the Americas, Europe, Africa, Asia, Australia and the Pacific, plus UTC. Your own browser zone is preselected when it is in the list.',
      },
      {
        q: 'Does the converter send my time to a server?',
        a: 'No. All conversions use the Intl API built into your browser; no network request is made.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'keyboard-tester',
    category: 'dev',
    emoji: '⌨️',
    name: 'Keyboard Tester',
    brand: 'Keyboard',
    brandHtml: 'Keyboard<span>Tester</span>',
    title: 'Keyboard Tester — Test Every Key & See Key Codes Online',
    description:
      'Press any key to test your keyboard and see event.key, event.code and keyCode. Keys light up on the board and stay marked once tested — free and private.',
    h1: 'Online keyboard tester with key codes',
    intro:
      'Click the on-screen keyboard and press keys to check that every key registers. The board highlights each key while it is held and leaves a tint on keys you have already tested, while the panel above shows event.key, event.code, keyCode/which, location and active modifiers — handy for testing a new keyboard, a laptop or remote desktop, and for developers checking which code a key produces.',
    steps: [
      'Click anywhere on the on-screen keyboard to give it focus.',
      'Press the keys you want to test — the key lights up and the details appear above.',
      'Press Esc to release focus, or Reset to clear the tested marks.',
    ],
    faq: [
      {
        q: 'Why does pressing Tab or Space not move the page?',
        a: 'While the board has focus it captures keys so Tab, Space, arrows and function keys can be tested without triggering browser actions. Press Esc (or click outside) to release focus and use the page normally.',
      },
      {
        q: 'What is the difference between event.key and event.code?',
        a: 'key is the character or action produced (for example "a" or "A", depending on Shift), while code is the physical key position ("KeyA") and does not change with Shift or keyboard layout. keyCode is the legacy numeric code some older sites still check.',
      },
      {
        q: 'Why do some keys on my keyboard not light up?',
        a: 'The board covers a standard ANSI layout. Numpad keys, media keys or keys remapped by the keyboard firmware may still show their details in the panel but have no matching key on the board.',
      },
      {
        q: 'How do I test keyboard ghosting?',
        a: 'Press and hold three or more keys at the same time and watch which ones light up. If a key you are holding never registers, the keyboard matrix is ghosting. Ghosting happens on keyboards without anti-ghosting diodes and is most common on cheap membrane boards when you press keys that share a row and column.',
      },
      {
        q: 'How do I test key rollover (2KRO / 6KRO / NKRO)?',
        a: 'Hold down more and more keys at once and see how many register simultaneously. Rollover is the number of keys a keyboard can report at the same time: 2KRO and 6KRO keyboards drop extra keys beyond that limit, while N-key rollover (NKRO) reports every key held. The panel above lists each key individually, so you can count them.',
      },
      {
        q: 'How do I test keyboard chatter or a double-typing key?',
        a: 'Press a key once and release it — if it produces two or more keydown events, or the same character repeats without you pressing again, the switch is chattering (bouncing contacts). Tap each key slowly a few times and watch the event log. Cleaning with compressed air sometimes helps; a worn switch on a mechanical keyboard needs replacing.',
      },
      {
        q: 'How do I tell if a keyboard key is broken?',
        a: 'Press the key here: if neither the on-screen board lights up nor any event appears, the key is not sending a signal. Try another USB port or computer to rule out the port, and check that the keyboard is in the right mode (some wireless boards switch between Bluetooth and 2.4 GHz). If it stays silent everywhere, the switch or membrane is faulty.',
      },
      {
        q: 'Does this work for laptop keyboards and 60% / TKL / full-size layouts?',
        a: 'Yes. Laptop keyboards send the same events; keys that exist on the laptop (for example the Fn row) still show their event.key and event.code in the panel even if the on-screen ANSI board has no matching key. 60% and TKL keyboards are a subset of the same layout, so every key they have is covered by the full-size board above.',
      },
    ],
    troubleshoot: [
      {
        symptom: 'One key does nothing when pressed',
        cause: 'Dust or debris under the keycap, a worn switch or a break in a membrane contact.',
        fix: 'Unplug and reconnect, try another USB port, then test the same key on another computer. If it still never registers, the switch or membrane is faulty — clean a mechanical switch with compressed air, or have a laptop keyboard replaced.',
      },
      {
        symptom: 'A key types twice or repeats on its own (keyboard chatter)',
        cause: 'The switch contact is bouncing — it makes and breaks contact twice on one press.',
        fix: 'Tap each key slowly once and check the event log for repeated keydown events. Blow out the switch with compressed air; if chatter continues, replace the switch or use the laptop maker’s warranty service.',
      },
      {
        symptom: 'Some keys are missed when several are held together (ghosting)',
        cause: 'A keyboard matrix without anti-ghosting diodes cannot detect certain 3+ key combinations.',
        fix: 'Press the same keys on another keyboard or use an NKRO / anti-ghosting model for gaming and shortcuts. The panel above shows exactly which keys were registered.',
      },
      {
        symptom: 'A key looks stuck, or Ctrl / Alt / Shift acts held down',
        cause: 'A stuck modifier, liquid spill, debris, or the OS Sticky Keys / Filter Keys feature.',
        fix: 'Tap every modifier key, unplug the keyboard for 10 seconds, check the OS sticky-keys setting, and let the keyboard dry fully if anything was spilled on it before testing again.',
      },
      {
        symptom: 'The key lights up but the wrong character appears',
        cause: 'The OS keyboard layout (e.g. US vs UK), an input method editor, or firmware remapping.',
        fix: 'Compare event.key with event.code: right code but wrong key means the OS layout is set differently; wrong code means the keyboard firmware has remapped the key.',
      },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'xpath-tester',
    category: 'dev',
    emoji: '🧭',
    name: 'XPath Tester',
    brand: 'XPath',
    brandHtml: 'XPath<span>Tester</span>',
    title: 'XPath Tester Online — Evaluate XPath on XML & HTML',
    description:
      'Paste XML or HTML, enter an XPath expression and see every matching node with its attributes and text. Supports node sets, counts and boolean results.',
    h1: 'XPath tester for XML and HTML',
    intro:
      'Paste an XML or HTML document, type an XPath expression such as //book[price>35]/title, and see every matching node with its tag, attributes and text. Works with node sets, numbers (count(...)), strings (string(...)) and booleans, reports clear syntax errors and shows malformed XML. Everything runs in your browser with the native XPath engine.',
    steps: [
      'Paste XML or HTML in the document box, or press Load sample.',
      'Enter an XPath expression and choose XML or HTML as the document type.',
      'Press Evaluate XPath (or Enter) to see the matches.',
    ],
    faq: [
      {
        q: 'Which XPath version is supported?',
        a: 'XPath 1.0 as implemented natively by your browser (document.evaluate). It covers paths, predicates, functions like count(), contains(), text(), position() and axes such as descendant or following-sibling.',
      },
      {
        q: 'What is the difference between XML and HTML mode?',
        a: 'XML mode parses strictly and reports malformed markup as an error, and tag names are case sensitive. HTML mode uses the forgiving HTML parser, lowercases tag names and tolerates omitted closing tags.',
      },
      {
        q: 'Is my document uploaded?',
        a: 'No. Parsing and evaluation happen inside your browser tab with DOMParser and document.evaluate.',
      },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'css-formatter',
    category: 'text',
    emoji: '🎨',
    name: 'CSS Formatter',
    brand: 'CSS',
    brandHtml: 'CSS<span>Formatter</span>',
    title: 'CSS Formatter & Minifier — Beautify or Compress CSS Online',
    description:
      'Format messy CSS into clean, indented rules or minify it to shrink file size. Handles @media, @import, calc() and strings — free, private and instant.',
    h1: 'CSS formatter and minifier',
    intro:
      'Paste any stylesheet to beautify it with consistent indentation, or minify it to cut comments and whitespace before shipping. Nested @media and @supports blocks are indented properly, calc() keeps its required spaces, strings with braces are left alone, and brace or string mistakes are reported with a clear message. Formatting runs entirely in your browser.',
    steps: [
      'Paste your CSS into the input box, or edit the sample that is loaded.',
      'Choose an indent size, then press Format CSS or Minify CSS.',
      'Press Copy result, or Use result as input to make another pass.',
    ],
    faq: [
      { q: 'What does the CSS minifier remove?', a: 'It strips comments (except /*! license comments), collapses whitespace around selectors and declarations, removes semicolons before closing braces, and tightens media queries. Spaces inside calc() and around keywords like "and" are preserved so the output stays valid.' },
      { q: 'Which CSS features are supported?', a: 'Standard rules, selectors, comments, quoted strings, @media, @supports, @keyframes-style blocks, @import statements and custom properties. It is a formatter rather than a validator — it reports unbalanced braces, unclosed strings and unclosed comments.' },
      { q: 'Is my CSS uploaded to a server?', a: 'No. All parsing and formatting happens in your browser tab, so stylesheets never leave your device.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'hex-converter',
    category: 'text',
    emoji: '🔢',
    name: 'Hex Converter',
    brand: 'Hex',
    brandHtml: 'Hex<span>Converter</span>',
    title: 'Hex Converter — Text to Hex & English to Hex Translator Online',
    description:
      'Translate text to hex (English to hexadecimal translator) and convert hex back to readable text. Supports UTF-8 and Latin-1, 0x or \\x prefixes — runs in your browser.',
    h1: 'Text to hex and hex to text converter',
    intro:
      'Hex Converter runs entirely in your browser — turn text into UTF-8 hex bytes or paste hex back to readable text, with no sign-up and no upload. Encoding uses UTF-8 so accents, CJK characters and emoji convert exactly, with options for uppercase letters and space, colon, comma, 0x or \\x formatting. Decoding accepts hex pasted in almost any common style and reports unexpected characters, odd digit counts and invalid UTF-8 clearly.',
    steps: [
      'Choose Text → Hex or Hex → Text at the top.',
      'Type or paste your content into the input box.',
      'Press Convert, then Copy result or Swap sides to convert back.',
    ],
    faq: [
      { q: 'How is text converted to hex?', a: 'Each character is encoded to its UTF-8 bytes and every byte is written as two hex digits, so "Hi" becomes 48 69 and é becomes C3 A9.' },
      { q: 'Why does hex to text say my input is not valid UTF-8?', a: 'Some byte sequences are not valid UTF-8, for example the single byte FF. Tick "Decode as Latin-1" to map each byte directly to the matching character instead.' },
      { q: 'Is my input sent to a server?', a: 'No — the conversion runs entirely in your browser with JavaScript, so pasted text and hex stay on your device and are never uploaded.' },
      { q: 'Can I use the result commercially?', a: 'Yes. The hex or decoded text you produce is yours to use in any project, including commercial work; no attribution is required.' },
      { q: 'When should I use UTF-8 instead of Latin-1?', a: 'Use UTF-8 for normal web text, accents, CJK characters and emoji because it encodes every Unicode character. Switch to Latin-1 only when you are decoding single-byte legacy data such as an old ISO-8859-1 file.' },
    ],
    troubleshoot: [
      { symptom: 'Hex to text says the input is not valid UTF-8', cause: 'The bytes are not a valid UTF-8 sequence, for example a single FF byte.', fix: 'Tick "Decode as Latin-1" to map each byte directly, or check that you copied the complete hex sequence.' },
      { symptom: 'Hex needs an even number of digits', cause: 'Each byte must be exactly two hex digits, and one digit is missing.', fix: 'Remove stray characters and add the missing leading zero, for example 9 becomes 09.' },
      { symptom: 'Unexpected character error', cause: 'The input contains non-hex text or punctuation the decoder does not accept.', fix: 'Use only 0-9, A-F and separators such as spaces, colons, commas, 0x or \\x; remove quotes and other text.' },
    ],
    examples: [
      { title: 'Text to UTF-8 hex (uppercase)', input: 'Hello', output: '48 65 6C 6C 6F', note: 'Default output: uppercase bytes separated by spaces.' },
      { title: 'Hex back to text (CJK)', input: 'E4 B8 AD E6 96 87', output: '中文', note: 'UTF-8 bytes decode exactly; invalid sequences return a clear error instead of garbled characters.' },
    ],
    updated: '2026-12-29',
  },
  {
    slug: 'unicode-converter',
    category: 'text',
    emoji: '🔣',
    name: 'Unicode Converter',
    brand: 'Unicode',
    brandHtml: 'Unicode<span>Converter</span>',
    title: 'Unicode Converter — Escape & Unescape \\u, U+ and HTML Entities',
    description:
      'Escape text into \\uXXXX, \\u{…}, U+XXXX or HTML numeric entities, and decode any of them back to readable text. Emoji surrogate pairs handled — free and private.',
    h1: 'Unicode escape and unescape converter',
    intro:
      'See the hidden code points behind any text, and turn escaped text back into something readable. Escape to JavaScript \\uXXXX sequences (including UTF-16 surrogate pairs), ES6 \\u{…} code points, HTML entities like &#x4E16; or U+XXXX notation, and unescape any mix of those formats back to plain text. Handy for debugging JSON, i18n strings, regexes and "weird characters" in logs.',
    steps: [
      'Pick Text → Escaped or Escaped → Text.',
      'Choose the output notation, then type or paste your text.',
      'Press the convert button and copy the result, or Swap sides to reverse it.',
    ],
    faq: [
      { q: 'What is the difference between \\uXXXX and \\u{…}?', a: '\\uXXXX is the classic JavaScript escape and only holds four hex digits, so characters above U+FFFF such as emoji are written as a surrogate pair. ES6 \\u{…} takes the full code point in one escape and requires the u flag in regexes.' },
      { q: 'Which escaped formats can it decode?', a: 'It understands \\uXXXX, \\u{1F600}, \\xXX, U+XXXX lists, HTML hexadecimal entities like &#x4E16; and decimal entities like &#19990;.' },
      { q: 'Is the conversion done locally?', a: 'Yes. Nothing you paste leaves your browser.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'robots-txt-generator',
    category: 'network',
    emoji: '🤖',
    name: 'Robots.txt Generator',
    brand: 'Robots.txt',
    brandHtml: 'Robots.txt<span>Generator</span>',
    title: 'Robots.txt Generator — Build a Valid robots.txt File Online',
    description:
      'Create a clean robots.txt for any website in seconds. Allow all, block all or set custom allow and disallow paths, crawl-delay and sitemap URLs. Free and instant.',
    h1: 'robots.txt generator for any website',
    intro:
      'Build a valid robots.txt file without memorising the syntax. Choose to allow every crawler, block everything, or write custom Allow and Disallow paths for a specific bot such as Googlebot or GPTBot, optionally add a crawl-delay and one or more sitemap URLs, then copy or download the file. It validates sitemap URLs and warns about characters that would break the format.',
    steps: [
      'Enter the user-agent (use * for all crawlers) and pick an access policy.',
      'For custom rules, list the paths to allow and disallow, one per line.',
      'Add optional crawl-delay and sitemap URLs, then copy or download robots.txt.',
    ],
    faq: [
      { q: 'Where do I put the robots.txt file?', a: 'Upload it to the root of your domain so it is reachable at https://yourdomain.com/robots.txt. Crawlers only read it from the root.' },
      { q: 'Does robots.txt stop pages from appearing in Google?', a: 'Not directly. robots.txt tells crawlers not to fetch a URL, but those URLs can still be indexed if linked elsewhere. To keep a page out of search results, use a noindex meta tag or header as well.' },
      { q: 'Why must sitemap entries be full URLs?', a: 'The robots.txt specification requires the Sitemap line to contain an absolute http:// or https:// URL. The generator rejects relative paths or other schemes with a clear message.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'http-status-codes',
    category: 'network',
    emoji: '📡',
    name: 'HTTP Status Codes',
    brand: 'HTTP',
    brandHtml: 'HTTP<span>Status Codes</span>',
    title: 'HTTP Status Codes — Complete List & Search (200, 404, 500…)',
    description:
      'Searchable list of every standard HTTP status code with plain-English meanings. Filter by 1xx–5xx class, search by number or name, and copy any code — free.',
    h1: 'HTTP status codes list and lookup',
    intro:
      'A complete, searchable reference of standard HTTP response status codes, from 100 Continue to 511 Network Authentication Required. Filter by class (1xx informational, 2xx success, 3xx redirect, 4xx client errors, 5xx server errors), search by number, name or description, and click any row to copy the code with its name. Useful when debugging APIs, reading server logs or writing docs.',
    steps: [
      'Type a number or word such as 429, redirect or timeout in the search box.',
      'Optionally narrow the list with the class buttons (1xx to 5xx).',
      'Click a row to select it, then press Copy code + name.',
    ],
    faq: [
      { q: 'How many HTTP status codes are listed?', a: 'The table covers all commonly used codes registered with IANA, including 1xx informational, 2xx success, 3xx redirection, 4xx client error and 5xx server error responses.' },
      { q: 'What is the difference between 401 and 403?', a: '401 Unauthorized means the request lacks valid authentication credentials, while 403 Forbidden means the server understood the request but refuses to authorize it even with credentials.' },
      { q: 'Does it need a network connection?', a: 'No. The entire table is built into the page and runs in your browser, so lookups work offline once loaded.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'user-agent-parser',
    category: 'network',
    emoji: '🧭',
    name: 'User-Agent Parser',
    brand: 'User-Agent',
    brandHtml: 'User-Agent<span>Parser</span>',
    title: 'User Agent String Parser — Detect Browser, OS & Device Online',
    description:
      'Use this user agent string parser to see the browser, browser version, rendering engine, operating system, device type and whether a UA is a bot. Free, instant, private.',
    h1: 'User-Agent string parser',
    intro:
      'Decode a User-Agent header into something readable. Paste the string from a log, analytics report or HTTP request and instantly see the browser and version, rendering engine, operating system and version, device type (desktop, mobile, tablet or bot) and whether it is a crawler. Covers Chrome, Safari, Firefox, Edge, Opera, Samsung Internet, curl, Postman, Googlebot and more.',
    steps: [
      'Paste a User-Agent string, or click a sample such as Chrome / macOS.',
      'Press Parse User-Agent to see the decoded fields.',
      'Use Copy UA to copy the cleaned string for bug reports or tickets.',
    ],
    faq: [
      { q: 'What information does a User-Agent contain?', a: 'A UA string normally lists the browser name and version, the rendering engine, the operating system and sometimes the device model. It is self-reported by the client and can be spoofed or frozen, so treat it as a hint rather than proof.' },
      { q: 'How are bots detected?', a: 'Common crawler names such as Googlebot, Bingbot, YandexBot, Applebot, Slackbot and Twitterbot are matched first, then any string containing bot, crawler, spider or slurp is flagged as a bot.' },
      { q: 'Is the UA string sent anywhere?', a: 'No. Parsing happens entirely in your browser.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'bcrypt-generator',
    category: 'dev',
    emoji: '🔐',
    name: 'Bcrypt Generator',
    brand: 'Bcrypt',
    brandHtml: 'Bcrypt<span>Generator</span>',
    title: 'Bcrypt Hash Generator & Verifier — Hash Passwords Online Free',
    description:
      'Generate secure bcrypt password hashes with a chosen cost factor or verify an existing bcrypt hash online. Runs in your browser with bcryptjs — nothing is uploaded.',
    h1: 'Bcrypt hash generator and verifier',
    intro:
      'Create bcrypt password hashes for testing or development, and check whether a password matches an existing $2a$, $2b$ or $2y$ hash. Choose the cost factor from 8 to 14, see the full 60-character hash with its built-in random salt, and verify hashes copied from a database or seed script. Everything runs locally with bcryptjs, so passwords never leave the page.',
    steps: [
      'Choose Hash password, type a password (up to 72 bytes) and pick a cost factor.',
      'Press Hash password and copy the resulting $2… hash.',
      'To check a hash, switch to Verify hash, paste the hash and the password, then press Verify password.',
    ],
    faq: [
      { q: 'What is a bcrypt cost factor?', a: 'The cost factor (rounds) is the base-2 logarithm of the key setup iterations. Each step doubles the work: cost 10 takes about a tenth of a second on a laptop, cost 12 about four times longer. Use 10–12 for web logins and higher for long-lived secrets.' },
      { q: 'Why is my long password rejected?', a: 'bcrypt only uses the first 72 bytes of a password. To avoid silent truncation the tool rejects anything longer — use a passphrase under 72 bytes, which is plenty of entropy.' },
      { q: 'Is it safe to type a real password here?', a: 'Hashing runs entirely in your browser with no network requests, so the password is not uploaded. For production secrets, still prefer hashing on your own server.' },
      { q: 'What is the difference between $2a$, $2b$ and $2y$ bcrypt hashes?', a: 'They are bcrypt format versions that differ in how they handle edge-case characters. This tool generates $2b$ hashes (the current standard) and verifies existing $2a$, $2b$ and $2y$ hashes copied from a database or framework such as PHP, Node or Python.' },
      { q: 'How do I verify a password against a bcrypt hash?', a: 'Switch to Verify hash, paste the stored hash ($2a$, $2b$ or $2y$) and the plain password, then press Verify password. bcrypt cannot be decrypted — it re-hashes the password with the salt stored inside the hash and compares the result.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'random-number-generator',
    category: 'dev',
    emoji: '🎲',
    name: 'Random Number Generator',
    brand: 'Random',
    brandHtml: 'Random<span>Number Generator</span>',
    title: 'Random Number Generator — Pick Numbers, Unique or Sorted',
    description:
      'Generate random integers in any range with the browser crypto random source. Pick up to 1000 numbers, unique or repeated, sorted or not — free.',
    h1: 'Random number generator',
    intro:
      'Draw one number or a whole list between any minimum and maximum, inclusive. Choose how many numbers you need, optionally require every number to be unique (like a lottery draw), sort ascending or descending, and copy the result as a list or CSV. Uses the browser\'s cryptographically secure random generator rather than Math.random.',
    steps: [
      'Set the minimum and maximum values (both inclusive).',
      'Choose how many numbers to draw, then tick "All numbers unique" if needed.',
      'Press Generate, then copy the list or Copy as CSV.',
    ],
    faq: [
      { q: 'Are the numbers truly random?', a: 'They come from the Web Crypto API (crypto.getRandomValues) with rejection sampling to avoid modulo bias, so each value in the range is equally likely. That is far better than Math.random for draws, giveaways or test data.' },
      { q: 'Can I pick unique numbers, like for a raffle?', a: 'Yes. Tick "All numbers unique" and the tool will never repeat a value. If you ask for more unique numbers than the range holds, it tells you instead of looping forever.' },
      { q: 'What is the largest list I can generate?', a: 'Up to 1000 numbers at a time, with minimum and maximum values anywhere within JavaScript\'s safe integer range.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'barcode-generator',
    category: 'dev',
    emoji: '🏷️',
    name: 'Barcode Generator',
    brand: 'Barcode',
    brandHtml: 'Barcode<span>Generator</span>',
    title: 'Code 128 Barcode Generator — Free Online Barcode Maker (SVG)',
    description:
      'Create Code 128 barcodes from any ASCII text or numbers. Adjust bar width and height, preview instantly, and download crisp SVG or PNG — free, private, no sign-up.',
    h1: 'Code 128 barcode generator',
    intro:
      'Turn any ASCII text, order number or SKU into a scannable Code 128 barcode. The generator builds the symbol set, checksum and start/stop patterns according to the Code 128B specification, renders a crisp vector preview, and lets you tune bar width, height and caption before downloading an SVG or high-resolution PNG. Everything is created in your browser.',
    steps: [
      'Type the text or number to encode (printable ASCII, up to 80 characters).',
      'Adjust bar width, bar height and whether the text caption is shown.',
      'Download the barcode as an SVG for print or a PNG for documents and labels.',
    ],
    faq: [
      { q: 'Which barcode symbology does this use?', a: 'Code 128, subset B. It encodes all printable ASCII characters with a built-in modulo-103 checksum and is widely supported by scanners, warehouse systems and label printers.' },
      { q: 'Why can\'t I enter accented letters or emoji?', a: 'Code 128B only covers standard ASCII characters 32–126. For non-ASCII text, use a QR code instead.' },
      { q: 'Can I print the downloaded barcode at any size?', a: 'Yes — the SVG is a vector file that scales cleanly. Keep the quiet zone around the bars, print in black on white, and make sure the bars stay at least 2–3 pixels wide.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'stopwatch',
    category: 'time',
    emoji: '⏱️',
    name: 'Stopwatch',
    brand: 'Stopwatch',
    brandHtml: 'Stop<span>watch</span>',
    title: 'Online Stopwatch with Laps — Accurate Digital Stopwatch',
    description:
      'A free online stopwatch with lap times, readable to 10 milliseconds. Start, pause, record splits and copy results. Works offline in your browser with no sign-up.',
    h1: 'Online stopwatch with lap times',
    intro:
      'Online Stopwatch with Laps runs entirely in your browser — start, pause and record split times with no sign-up and no upload. It stays accurate to 10 milliseconds using the browser\'s high-resolution performance clock. Start and pause with a click or the Space bar, record as many laps as you need to see each split and cumulative time, copy the lap table to your clipboard, and reset when you are done. Works offline and keeps running while you use other tabs.',
    steps: [
      'Press Start (or the Space bar) to begin timing.',
      'Press Lap (or L) while running to record split and total times.',
      'Pause when finished, copy the lap table, or press Reset to start over.',
    ],
    faq: [
      { q: 'How accurate is the stopwatch?', a: 'It displays centiseconds and measures with performance.now(), a monotonic high-resolution clock, so it is not affected by system clock changes. Timing accurately depends on the browser timer, typically within a few milliseconds.' },
      { q: 'Will it keep timing if I switch tabs?', a: 'Yes. The elapsed time is computed from real timestamps rather than counting frames, so switching tabs or locking the screen does not lose time — the display simply catches up when you return.' },
      { q: 'Does it work without the internet?', a: 'Yes. The stopwatch runs entirely in your browser and keeps working offline once the page has loaded.' },
      { q: 'Is my input sent to a server?', a: 'No. Everything runs locally in your browser, so your start, pause and lap actions stay on your device.' },
      { q: 'Can I use the result commercially?', a: 'Yes. Lap times and copied results are yours to use, including in coaching, classes and commercial work; no attribution is required.' },
    ],
    troubleshoot: [
      { symptom: 'Timer looks stuck or jumps after switching tabs', cause: 'Browsers throttle background tabs, so animation frames pause.', fix: 'Elapsed time is computed from real timestamps — return to the tab and the display catches up. Pause before switching if you want a clean stop.' },
      { symptom: 'Lap button stays disabled', cause: 'Lap only works while the stopwatch is running.', fix: 'Press Start (or Space), then press Lap (or L). Pause first if you want to finish a lap at a specific moment.' },
      { symptom: 'Copy laps reports blocked', cause: 'No laps have been recorded yet, or clipboard access is denied.', fix: 'Record at least one lap, then press Copy laps again. If the browser blocks clipboard access, select the lap table and copy it manually.' },
    ],
    examples: [
      { title: 'Two laps: split vs total', input: 'Press Lap at 00:12.40, then again at 00:24.50', output: 'Lap 1 — split 00:12.40 · total 00:12.40\nLap 2 — split 00:12.10 · total 00:24.50', note: 'Split is the time since the previous lap; total is the running clock.' },
      { title: 'Pausing does not add time', input: 'Start, run 10.00 s, Pause for 5 s, then Start again for 15.00 s', output: 'Displayed time: 00:25.00', note: 'Elapsed time ignores the paused interval because it is calculated from performance.now() timestamps.' },
    ],
    updated: '2026-12-29',
  },
  {
    slug: 'age-calculator',
    category: 'time',
    emoji: '🎂',
    name: 'Age Calculator',
    brand: 'Age',
    brandHtml: 'Age<span>Calculator</span>',
    title: 'Age Calculator — Calculate Exact Age in Years, Months & Days',
    description:
      'Enter a date of birth to see the exact age in years, months and days, plus total weeks, days and hours, the day you were born and your next birthday countdown.',
    h1: 'Exact age calculator',
    intro:
      'Work out an exact age from a date of birth, either as of today or any other date. See the age in years, months and days, totals in weeks, days and hours, the weekday you were born and how many days remain until the next birthday — with leap-day birthdays handled correctly (29 February becomes 28 February in non-leap years). Runs locally and updates as you type.',
    steps: [
      'Pick a date of birth; the age as of today appears immediately.',
      'Optionally set an "Age at date" to calculate the age on another day, or press Use today.',
      'Read the years, months and days plus total days, weekday and next birthday countdown.',
    ],
    faq: [
      { q: 'How is the age in years, months and days calculated?', a: 'It counts full months from the birth date to the chosen date, clamping to the end of shorter months (31 January plus one month lands on 28 or 29 February), then counts the remaining days. This matches the usual calendar-age convention.' },
      { q: 'When is the next birthday for someone born on 29 February?', a: 'In non-leap years the tool treats 28 February as the birthday, while in leap years it counts down to 29 February.' },
      { q: 'Is my date of birth stored anywhere?', a: 'No. All calculations happen in your browser and nothing is sent to a server.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'image-compressor',
    category: 'image',
    emoji: '🗜️',
    name: 'Image Compressor',
    brand: 'Image',
    brandHtml: 'Image<span>Compressor</span>',
    title: 'Image Compressor — Shrink JPG, PNG & WebP Online Free',
    description:
      'Compress JPG, PNG, WebP and GIF images in your browser. Batch drop, quality presets, resize, target file size and before/after preview — nothing uploaded.',
    h1: 'Image compressor — shrink JPG, PNG and WebP in your browser',
    intro:
      'Drop one or many images, choose WebP, JPEG or PNG, then tune quality, cap the width or height, or set a target file size and let the tool find the best quality that fits. Every image gets a side-by-side original and compressed preview, exact before/after sizes, saved bytes and compression ratio, with single or batch download. Decoding, resizing and encoding all run in this browser tab — your images are never uploaded.',
    steps: [
      'Drop images onto the box, paste from the clipboard, or press Try sample to load a generated test image.',
      'Pick WebP, JPEG or PNG, then use a preset or set quality, max width/height, and an optional target size in KB.',
      'Press Compress, compare the original and compressed previews and sizes, then Download one file or Download all.',
    ],
    faq: [
      { q: 'Which format gives the smallest file?', a: 'WebP is usually smallest for both photos and graphics, with JPEG close behind for photos. PNG is lossless, so it only shrinks when you lower the max width/height. The tool shows the exact saved bytes for whichever format you choose.' },
      { q: 'How does target size compression work?', a: 'When you enter a target such as 200 KB, the tool tries quality levels from 95% down to 5% in 5% steps and keeps the highest quality whose encoded size fits the target. If even 5% is larger than the target, it tells you to lower the width or height or switch format.' },
      { q: 'Does resizing keep the aspect ratio?', a: 'Yes. Max width and max height act as a bounding box: the image is scaled down proportionally to fit both, and images that already fit are never enlarged. For example, 4000 × 3000 with max width 1280 becomes 1280 × 960.' },
      { q: 'Does compressing reduce image quality?', a: 'JPEG and WebP are lossy, so lower quality levels discard detail in exchange for a smaller file. Quality around 75–85% is usually visually indistinguishable for photos. PNG and resizing stay sharp, and PNG ignores the quality slider.' },
      { q: 'Are my images uploaded to a server?', a: 'No. Reading, canvas resizing, re-encoding, previews and downloads all happen in your browser tab. The page works without sending the file anywhere, so private photos stay on your device.' },
      { q: 'Can I compress several images at once?', a: 'Yes. Select or drop multiple files (or paste an image from the clipboard); each one is queued with its own status, stats and Download button, and Download all saves every finished result one after another.' },
    ],
    troubleshoot: [
      { symptom: 'The compressed file is larger than the original', cause: 'Re-encoding an already small or already compressed image can add bytes instead of removing them.', fix: 'Try WebP or JPEG at a lower quality, set a max width/height, or enter a target size in KB so the tool picks a quality that actually fits.' },
      { symptom: 'Target size says it could not reach the limit', cause: 'Even the lowest quality (5%) at the current dimensions is larger than the requested KB value.', fix: 'Lower the max width or height (for example 1280 or 800 px), switch from PNG or JPEG to WebP, or raise the target size.' },
      { symptom: 'A transparent PNG turns white after choosing JPEG', cause: 'JPEG has no alpha channel, so transparent areas are filled with white before encoding.', fix: 'Choose WebP or PNG if you need transparency. WebP keeps alpha and is usually smaller than PNG.' },
      { symptom: 'The quality slider is disabled or target size does not apply', cause: 'PNG is lossless, so there is no quality setting and target-size compression is skipped.', fix: 'Switch output to WebP or JPEG for quality and target-size control, or shrink the PNG with max width/height instead.' },
      { symptom: 'The browser says it cannot encode that format', cause: 'Some browsers do not support every canvas output format, most often WebP in older versions.', fix: 'Pick JPEG, which every browser can encode, then try again.' },
    ],
    examples: [
      { title: 'Fit a 4000 × 3000 photo into 1280 px wide', input: '4000 × 3000, max width 1280', output: 'Output size: 1280 × 960 (aspect ratio kept, never upscaled)', note: 'fitDimensions keeps the aspect ratio and rounds to whole pixels.' },
      { title: 'Reach a 200 KB target', input: 'Target size: 200 KB', output: 'Quality search: 95%, 90%, 85% … 5% (step 5%) → highest quality whose encoded bytes ≤ 204800', note: 'The tool re-encodes the canvas at each quality step and keeps the best fit; if none fits it reports the smallest result.' },
      { title: 'Validate a max width value', input: 'abc', output: 'Width must be a whole number of pixels.', note: 'Empty means keep the original width; values must be integers from 1 to 10000.' },
    ],
    updated: '2026-12-29',
  },
  {
    slug: 'slug-generator',
    category: 'text',
    emoji: '🔗',
    name: 'URL Slug Generator',
    brand: 'URL Slug',
    brandHtml: 'URL<span>Slug</span>',
    title: 'URL Slug Generator — Turn Titles into Clean Slugs, Free',
    description:
      'Turn any title or list of titles into clean, lowercase URL slugs. Choose hyphen or underscore, strip accents, cap the length and copy them in one click.',
    h1: 'URL slug generator — titles to clean slugs',
    intro:
      'Paste a page title, product name or a whole list of headlines and get URL-friendly slugs instantly. Accents are folded to plain ASCII (Café becomes cafe, Straße becomes strasse), punctuation is dropped, spaces become hyphens or underscores, and you can cap the maximum length or keep non-English characters. Every line is converted separately, and everything runs in your browser.',
    steps: [
      'Paste one or more titles into the box — one title per line.',
      'Pick the separator, optionally set a max length, and toggle lowercase or non-English characters.',
      'Read the slugs below and press Copy slugs to use them in your URLs.',
    ],
    faq: [
      { q: 'How are accented and non-English letters handled?', a: 'Accented Latin letters are folded to their plain ASCII form (é becomes e, ü becomes u) and special letters like ß, ø and æ expand to ss, o and ae. Other scripts are removed unless you tick “Keep non-English characters”.' },
      { q: 'What does the max length option do?', a: 'It cuts the slug to at most that many characters and trims any trailing separator so the result never ends with a hyphen or underscore. Leave it empty for no limit.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'csp-generator',
    category: 'network',
    emoji: '🛡️',
    name: 'CSP Generator',
    brand: 'CSP',
    brandHtml: 'CSP<span>Generator</span>',
    title: 'Content-Security-Policy Generator — Build CSP Header Free',
    description:
      'Build a Content-Security-Policy header with presets and per-directive inputs, then check any existing policy for common mistakes like unsafe-inline or duplicates.',
    h1: 'Content-Security-Policy generator and checker',
    intro:
      'Create a Content-Security-Policy response header without remembering the directive syntax. Fill in default-src, script-src, style-src, img-src, connect-src and the other common directives, or start from a strict or basic preset, toggle upgrade-insecure-requests and add a report-uri. Each source is validated as you go. You can also paste an existing policy to spot common problems such as uppercase directive names, duplicated directives, unsafe-inline in script-src or a missing default-src. Everything runs in your browser.',
    steps: [
      'Fill in the directives you need or click a preset (Strict or Basic) to start.',
      'Press Generate policy, then copy the value into your Content-Security-Policy header.',
      'Optionally paste an existing policy in the checker to review common mistakes.',
    ],
    faq: [
      { q: 'What does the checker look for?', a: 'It flags empty policies, uppercase directive names, duplicated directives, script-src using unsafe-inline or unsafe-eval, default-src combining none with other sources, and policies without default-src or script-src that barely restrict scripts.' },
      { q: 'Will the generated policy break my site?', a: 'A strict policy blocks anything not explicitly allowed, so test it in report-only mode first (Content-Security-Policy-Report-Only) and add the CDN, API and font domains your site really uses.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'mime-type-lookup',
    category: 'dev',
    emoji: '🗂️',
    name: 'MIME Type Lookup',
    brand: 'MIME',
    brandHtml: 'MIME<span>Lookup</span>',
    title: 'MIME Type Lookup — Extension to MIME & MIME to Extension',
    description:
      'Look up the MIME type for any file extension, file name or URL, or find extensions for a MIME type. Search 100+ common types, filter by kind and copy in one click.',
    h1: 'MIME type lookup — extension and content-type finder',
    intro:
      'Type an extension such as png, a file name like report.pdf, a full URL or a MIME type like image/jpeg. The tool finds the matching Content-Type and shows the kind of file (image, video, text, archive and so on). You can filter the whole table by kind, search by words like image or json, and click any row to copy the MIME type to your clipboard. The table covers more than a hundred of the most common web and developer file types.',
    steps: [
      'Type an extension, file name, URL or MIME type into the search box.',
      'Optionally filter by file kind, or click a sample chip to try a common type.',
      'Click any row in the results table to copy its MIME type.',
    ],
    faq: [
      { q: 'Can I look up which extensions belong to a MIME type?', a: 'Yes. Type a full MIME type such as image/jpeg and a summary row lists every extension mapped to it, such as jpg, jpeg and jfif, while the table lists the matching entries.' },
      { q: 'Is a MIME type the same as a Content-Type header?', a: 'The Content-Type header uses the MIME type as its value, sometimes with an extra parameter such as charset=utf-8. This tool returns the bare type, which is what you need for servers, uploads and validation rules.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'jwt-encoder',
    category: 'dev',
    emoji: '🔐',
    name: 'JWT Encoder & Verifier',
    brand: 'JWT',
    brandHtml: 'JWT<span>Encoder</span>',
    title: 'JWT Generator & Encoder — Sign HS256, HS384, HS512 Online',
    description:
      'Generate and sign a JSON Web Token (JWT) with HS256, HS384 or HS512, then verify any token. Checks the HMAC signature, exp and nbf locally in your browser.',
    h1: 'JWT generator, encoder and verifier — sign and check HMAC tokens',
    intro:
      'Generate a signed JSON Web Token (JWT) from a JSON payload using HMAC-SHA256, HS384 or HS512, optionally adding an exp claim from a number of minutes. Then paste any token into the verifier to check its HMAC signature with your secret and see whether it is active, expired or not valid yet. Verification uses a constant-time comparison, rejects alg none and other unsupported algorithms, and shows the decoded header, payload and key timestamps. Signing and verifying happen locally with Web Crypto — tokens and secrets never leave your browser.',
    steps: [
      'Paste a JSON object as the payload, pick an algorithm, enter a secret and optionally set minutes until expiry.',
      'Press Sign token, then copy the result — it is filled into the verifier for a quick round-trip.',
      'To check a token from elsewhere, paste it in the verifier with the secret and press Verify token.',
    ],
    faq: [
      { q: 'Which algorithms are supported?', a: 'The HMAC family: HS256, HS384 and HS512. Asymmetric algorithms such as RS256 or ES256 and the insecure alg none are not supported, and tokens using them are clearly reported as unsupported.' },
      { q: 'Is it safe to paste my real secret here?', a: 'Hashing and signing run entirely in your browser using the Web Crypto API, and nothing is sent to a server. Even so, treat production secrets with care — use test keys while experimenting and never share live tokens.' },
      { q: 'How do I set an expiry time on the token?', a: 'Type a number of minutes into “Expires in (min)” and press Sign token. The tool adds an exp claim set to now plus that many minutes, plus an iat claim with the current time, so you can watch a short-lived token expire in the verifier.' },
      { q: 'Why does verification say my token is invalid or expired?', a: 'Invalid means the HMAC signature did not match — usually a different secret, a different algorithm than the one in the header, or an edited header or payload. Expired means the signature is fine but the exp claim is in the past. Tokens using alg none or asymmetric algorithms are reported as unsupported on purpose.' },
      { q: 'Is this a JWT generator, encoder or signer?', a: 'All three words describe the same thing: the tool takes a header and payload, Base64url-encodes them and signs the result with your HMAC secret, producing a complete JWT ready to send. To inspect an existing token without a secret, use the JWT Decoder page.' },
      { q: 'Can I use the generated token to test an API?', a: 'Yes. Press Sign token, copy the result and send it in the Authorization header as Bearer <token>. Set a short expiry in minutes to test how your API rejects expired tokens — the verifier on this page flags them as expired.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'ulid-generator',
    category: 'dev',
    emoji: '🆔',
    name: 'ULID Generator',
    brand: 'ULID',
    brandHtml: 'ULID<span>Generator</span>',
    title: 'ULID Generator — Create Sortable Unique IDs Online, Free',
    description:
      'Generate up to 100 sortable ULIDs at once, with an optional timestamp. Monotonic within a batch, Crockford base32, 26 characters — made locally in your browser.',
    h1: 'ULID generator — sortable unique IDs',
    intro:
      'ULIDs are 26-character identifiers that start with a 48-bit millisecond timestamp and end with 80 bits of randomness, so they sort by creation time and stay unique without coordination. Generate 1 to 100 at once using your browser’s secure random source, optionally pin the timestamp to test a specific date, and see each ID with its decoded time. IDs generated in one batch are monotonic, so the order never goes backwards. Click a row to copy one ULID or copy them all at once.',
    steps: [
      'Choose how many ULIDs you need (1–100), and optionally enter a timestamp in milliseconds.',
      'Press Generate ULIDs — IDs appear with their decoded time.',
      'Click any row to copy a single ULID, or use Copy all for the full list.',
    ],
    faq: [
      { q: 'What makes ULIDs different from UUIDs?', a: 'A ULID is 128 bits stored as 26 Crockford base32 characters and starts with a timestamp, so sorting by string sorts by creation time. Random UUIDs carry no time information and are longer when written with hyphens.' },
      { q: 'Are the generated ULIDs unique and safe to use as IDs?', a: 'Yes, for practical use. Each ID mixes the timestamp with 80 random bits from your browser’s cryptographic random generator, and IDs in the same batch increment the random part so they never collide or sort out of order.' },
      { q: 'Can I decode the timestamp from a ULID?', a: 'Yes. The first 10 characters are the 48-bit millisecond timestamp in Crockford base32 and the remaining 16 characters are random. Each row this tool generates shows the decoded time next to the ID.' },
      { q: 'How do I generate a ULID for a specific date?', a: 'Enter the time in milliseconds (Unix epoch) in the timestamp field and press Generate ULIDs — every ID is built around that timestamp while the random part still varies. Leave the field empty to use the current time.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'json-to-kotlin',
    category: 'json',
    emoji: '🧩',
    name: 'JSON to Kotlin',
    brand: 'JSON to Kotlin',
    brandHtml: 'JSON<span>→Kotlin</span>',
    title: 'JSON to Kotlin Data Class — Gson & kotlinx.serialization',
    description:
      'Generate Kotlin data classes from any JSON sample, with nested classes, nullable fields and Gson @SerializedName or kotlinx.serialization @Serializable output.',
    h1: 'JSON to Kotlin data class generator — Gson and kotlinx.serialization',
    intro:
      'Paste a JSON sample and get ready-to-use Kotlin data classes. Whole numbers become Long, decimals become Double, arrays become List<T>, and nested objects are emitted as their own data classes. Choose Gson to get @SerializedName annotations for unusual keys, or kotlinx.serialization to get @Serializable classes with @SerialName and the right imports. Fields missing from some array elements, or null values when you tick the optional option, become nullable with a default of null, and keywords are wrapped in backticks. Nothing is uploaded.',
    steps: [
      'Paste a JSON object or array into the left box.',
      'Optionally change the data class name, tick “Mark nullable fields optional”, and pick Gson or kotlinx.serialization.',
      'Press Convert, then use Copy to paste the Kotlin classes into your project.',
    ],
    faq: [
      { q: 'Which JSON library do the annotations target?', a: 'Choose Gson to get @SerializedName annotations, or kotlinx.serialization to get @Serializable classes with @SerialName and the import lines. Moshi and Jackson annotations are not generated — property names are already valid Kotlin, so only the annotation line needs swapping.' },
      { q: 'How are arrays with mixed values typed?', a: 'All elements are merged into one type. Whole numbers mixed with decimals widen to Double, and an array seen empty in the sample becomes List<Any> until you provide an example item.' },
      { q: 'How are nullable fields decided?', a: 'A key whose value is null, or that is missing from some objects in an array, becomes optional; tick “Mark nullable fields optional” to add a trailing question mark and a default value of null. Properties that are always present with a non-null value stay non-nullable.' },
      { q: 'What if my JSON is a top-level array?', a: 'The generator models objects, so a top-level array becomes a typealias to List with the item data class generated separately. Pasting an object sample gives the cleanest single root data class.' },
      { q: 'How do I generate a kotlinx.serialization data class from JSON?', a: 'Paste the JSON, set Serialization to kotlinx.serialization and press Convert. Every class is prefixed with @Serializable, keys that are not valid property names get @SerialName("original-key"), and the output starts with the kotlinx.serialization imports.' },
      { q: 'What if my key is a Kotlin keyword like val or fun?', a: 'It becomes a backticked property such as val `val`: Long, which is valid Kotlin. No annotation is needed because the property name still matches the JSON key.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'json-to-python',
    category: 'json',
    emoji: '🐍',
    name: 'JSON to Python',
    brand: 'JSON to Python',
    brandHtml: 'JSON<span>→Python</span>',
    title: 'JSON to Python Dataclass & Pydantic Model Generator — Free',
    description:
      'Convert JSON into Python dataclasses or Pydantic v2 BaseModel classes with type hints, nested models, snake_case fields and Optional fields ordered safely.',
    h1: 'JSON to Python dataclass and Pydantic model generator',
    intro:
      'Turn a JSON sample into Python models with full type hints. Pick dataclasses from the standard library for zero dependencies, or Pydantic v2 BaseModel classes with Field(alias="original-key") for renamed fields. Keys are converted to snake_case, Python keywords get a trailing underscore, duplicate names are disambiguated, and nested objects become their own classes while arrays become list[T]. Optional fields are wrapped in Optional with a default of None. The generated file starts with the imports you need, and nothing is uploaded.',
    steps: [
      'Paste a JSON object or array into the left box.',
      'Optionally change the class name, tick “Mark nullable fields optional”, and choose dataclasses or Pydantic v2.',
      'Press Convert, then use Copy to paste the Python code into your project.',
    ],
    faq: [
      { q: 'Why do optional fields move to the bottom?', a: 'In a dataclass, fields with defaults must come after fields without defaults, so optional fields are placed last to keep the class valid Python. Pydantic models do not have that restriction.' },
      { q: 'Does it generate Pydantic models or plain dataclasses?', a: 'Both: choose dataclasses (standard library) for zero dependencies, or Pydantic v2 to get BaseModel classes with Field(alias="original-key") for renamed fields. Optional fields get a default of None in both modes.' },
      { q: 'What if my JSON is a top-level array?', a: 'Python dataclasses model objects, so when the root is an array the generator still emits the dataclass for the item object (for example Item) and notes the root type as list[Item] in a comment. Use that item class inside list[Item] in your own code.' },
      { q: 'How do I create a Pydantic model from JSON?', a: 'Paste the JSON, set Model style to Pydantic v2 and press Convert. You get one BaseModel class per object with the needed imports, snake_case attributes and Field(alias="...") wherever the JSON key differs, so model_validate(payload) reads the original camelCase or hyphenated keys.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'favicon-generator',
    category: 'image',
    emoji: '⭐',
    name: 'Favicon Generator',
    brand: 'Favicon',
    brandHtml: 'Favicon<span>Generator</span>',
    title: 'Favicon Generator — favicon.ico, PNG & PWA Icons (192/512)',
    description:
      'Turn any image into favicon.ico, 16×16–48×48 PNGs, a 180×180 Apple touch icon and 192/512 PWA icons. Center-crops to square and gives paste-ready HTML tags.',
    h1: 'Favicon generator — favicon.ico, PNG and PWA icons',
    intro:
      'Drop a logo or image and get a complete favicon set: a multi-size favicon.ico containing 16, 32 and 48 pixel icons, separate favicon-16x16.png, favicon-32x32.png and favicon-48x48.png files, a 180x180 apple-touch-icon.png, and 192x192 and 512x512 android-chrome PNG icons for PWA and Android home screens. Non-square images are center-cropped to a square, and you can add a background color for transparent logos. Previews and file sizes are shown for each icon, and a copyable HTML snippet adds the right link tags to your site. Images are processed locally with canvas and never uploaded.',
    steps: [
      'Drop an image onto the box or click to choose a file.',
      'Optionally tick the background option to fill transparent logos with a solid color.',
      'Press Generate favicons, then download favicon.ico and the PNG files and use Copy HTML tags for the <link> snippet.',
    ],
    faq: [
      { q: 'Which files do I need to upload to my website?', a: 'Upload favicon.ico and the PNG files to your site root and paste the four link tags shown by the Copy HTML tags button into your page head. Browsers pick favicon.ico or the PNG they prefer, and iOS uses apple-touch-icon.png for home screen shortcuts.' },
      { q: 'Does it work with transparent PNG logos?', a: 'Yes. Transparency is preserved by default. If your logo is dark or thin and disappears on dark browser tabs, tick “Add background color” to fill the icon with a solid color before generating.' },
      { q: 'Which icon sizes does it generate?', a: 'favicon.ico containing 16, 32 and 48 pixel icons, separate favicon-16x16.png, favicon-32x32.png and favicon-48x48.png, a 180x180 apple-touch-icon.png, plus 192x192 and 512x512 android-chrome PNGs for PWA and Android home screen icons. Non-square images are center-cropped to a square before resizing.' },
      { q: 'Why is my new favicon not showing in the browser?', a: 'Browsers cache favicons aggressively. After uploading the files to your site root and updating your head tags, do a hard refresh (Ctrl or Cmd + Shift + R), open the site in a private window, or clear the browser\'s cached favicons.' },
      { q: 'How do I add the favicon to my HTML?', a: 'Press Copy HTML tags after generating: the snippet includes <link rel="icon" href="/favicon.ico" sizes="any">, the 16/32 PNG favicons, the 192 and 512 icons and the Apple touch icon. Upload the files to your site root and paste the tags into <head>.' },
    ],
    updated: '2026-12-20',
  },
  {
    slug: 'json-to-dart',
    category: 'json',
    emoji: '🎯',
    name: 'JSON to Dart',
    brand: 'JSON to Dart',
    brandHtml: 'JSON<span>→Dart</span>',
    title: 'JSON to Dart Classes — Null-Safe fromJson & toJson',
    description:
      'Generate null-safe Dart classes from JSON with fromJson and toJson methods, nested models, List types and keyword-safe names. Runs in your browser.',
    h1: 'JSON to Dart class generator — null-safe models with fromJson and toJson',
    intro:
      'Paste a JSON sample and get null-safe Dart classes ready for Flutter or any Dart project. Whole numbers become int, decimals become double (parsed with num.toDouble so an integer value never throws), arrays become List<T>, and nested objects become their own classes emitted alongside the root model. Every class gets a constructor, a fromJson factory and a toJson method, classes whose JSON key differs from the Dart field name keep the original key, and Dart keywords such as class are safely renamed with a trailing underscore. Keys missing from some array elements become nullable, and the optional checkbox marks null values optional too. Nothing is uploaded.',
    steps: [
      'Paste a JSON object or array into the left box.',
      'Optionally change the class name and tick “Mark nullable fields optional”.',
      'Press Convert, then use Copy to paste the Dart classes into your project.',
    ],
    faq: [
      { q: 'How do I generate Dart classes from JSON?', a: 'Paste your JSON into the left box, optionally change the class name from Root, and press Convert. You get one class per object with a constructor, a fromJson factory and a toJson method, plus List and Map imports are not needed because the output only relies on dart:core.' },
      { q: 'Is the generated Dart code null-safe?', a: 'Yes. Fields that were null in the sample, or that are missing from some objects in an array, are typed with a trailing question mark and become optional constructor parameters. Tick “Mark nullable fields optional” to make the same treatment apply to every null value in the sample.' },
      { q: 'How are nested objects and arrays of objects handled?', a: 'Each nested object becomes its own class (for example Item) emitted after the root class, and arrays of objects become List<Item>. The fromJson factory maps each element with Item.fromJson and toJson calls toJson on every nested object so jsonEncode works out of the box.' },
      { q: 'Why is a number typed as double when my JSON has an integer?', a: 'A field is typed double only when a decimal value appears for that key anywhere in the sample. The parser reads it as (json["x"] as num).toDouble(), so 3 and 3.5 both work without a cast error at runtime.' },
      { q: 'Can I use the output with json_serializable or freezed?', a: 'The generated classes are plain Dart with hand-written fromJson and toJson, so they work without build_runner or any package. If you prefer json_serializable, you can keep the class and field names and replace the factory with a part directive yourself.' },
    ],
    updated: '2026-12-21',
  },
  {
    slug: 'json-to-swift',
    category: 'json',
    emoji: '🦅',
    name: 'JSON to Swift',
    brand: 'JSON to Swift',
    brandHtml: 'JSON<span>→Swift</span>',
    title: 'JSON to Swift Codable Structs — CodingKeys & Optionals',
    description:
      'Convert JSON into Swift Codable structs with nested types, optional fields, CodingKeys for snake_case keys and a JSONValue fallback. 100% private.',
    h1: 'JSON to Swift struct generator — Codable models with CodingKeys and optionals',
    intro:
      'Turn a JSON sample into Swift structs that conform to Codable and work directly with JSONDecoder. Keys are converted to camelCase properties, and whenever a property name differs from the JSON key a CodingKeys enum is generated so decoding still reads the original snake_case or hyphenated key. Null values and keys missing from some array elements become optional, integer values become Int and decimals become Double, arrays become [T], and nested objects become separate structs. Values that cannot be typed from the sample fall back to a small Codable JSONValue enum included in the output. The result starts with import Foundation and nothing leaves your browser.',
    steps: [
      'Paste a JSON object or array into the left box.',
      'Optionally change the struct name and tick “Mark nullable fields optional”.',
      'Press Convert, then use Copy to paste the Swift structs into your project.',
    ],
    faq: [
      { q: 'How do I generate Swift structs from JSON?', a: 'Paste the JSON, optionally set the root struct name, and press Convert. You get Codable structs using let properties, ready to decode with JSONDecoder().decode(Root.self, from: data).' },
      { q: 'How are snake_case or hyphenated keys handled?', a: 'Properties are renamed to camelCase for Swift style, and a nested CodingKeys enum maps each property back to the exact JSON key, for example case userName = "user_name". Keys that already match stay as plain case entries.' },
      { q: 'How are null and missing fields handled?', a: 'A key whose sample value is null becomes an optional property, and a key missing from some objects in an array becomes optional as well. Optional properties decode missing keys as nil automatically with Codable.' },
      { q: 'What is the JSONValue enum in the output?', a: 'It is a tiny Codable enum included only when a field could not be typed from the sample, such as a null or mixed-type value. It handles strings, numbers, booleans, arrays, objects and null.' },
      { q: 'What if my JSON is a top-level array?', a: 'Swift structs model objects, so a top-level array becomes a typealias to an array of the item struct, for example typealias Root = [Item], with the Item struct generated separately.' },
    ],
    updated: '2026-12-21',
  },
  {
    slug: 'json-to-zod',
    category: 'json',
    emoji: '🛡️',
    name: 'JSON to Zod',
    brand: 'JSON to Zod',
    brandHtml: 'JSON<span>→Zod</span>',
    title: 'JSON to Zod Schema Generator — TypeScript Validation',
    description:
      'Turn a JSON sample into a Zod validation schema with nested objects, arrays, integer checks and optional keys, plus the inferred TypeScript type. Free.',
    h1: 'JSON to Zod schema generator — create a validation schema from JSON',
    intro:
      'Paste a JSON sample and get a Zod schema that validates the same shape at runtime, together with the TypeScript type inferred from it. Whole numbers become z.number().int(), decimals become z.number(), booleans become z.boolean(), null values become z.null(), arrays become z.array(...), and nested objects become nested z.object({...}) blocks with readable indentation. Keys that are missing from some objects in an array get .optional(), unusual key names such as user-name are quoted correctly, and unknown values use z.unknown(). The output starts with the zod import and ends with export type Root = z.infer<typeof RootSchema>. Nothing is uploaded.',
    steps: [
      'Paste a JSON object or array into the left box.',
      'Optionally change the schema name and tick “Mark nullable fields optional”.',
      'Press Convert, then use Copy to paste the schema into your TypeScript project.',
    ],
    faq: [
      { q: 'How do I generate a Zod schema from JSON?', a: 'Paste a JSON sample and press Convert. The tool infers types from the values and emits a z.object(...) or z.array(...) schema with the matching TypeScript type from z.infer. Install zod with npm i zod and export the schema from a shared file.' },
      { q: 'How are optional or missing fields handled?', a: 'A key that is missing from some objects in an array is marked .optional(). Tick “Mark nullable fields optional” to also mark keys whose sample value is null as optional, which is handy when an API sometimes omits fields instead of sending null.' },
      { q: 'Does it validate numbers as integers?', a: 'Yes. When every sample value for a key is a whole number, the schema uses z.number().int(), so 1.5 is rejected. A key that sees a decimal anywhere in the sample becomes z.number().' },
      { q: 'Can I infer the TypeScript type from the Zod schema?', a: 'The generated file already exports export type Root = z.infer<typeof RootSchema>, so your code can use the type for props and API responses while the schema validates data at runtime.' },
      { q: 'Are string formats like email or date detected?', a: 'Values are inferred as z.string() rather than email or datetime formats, so the validation stays true to any string the sample contains. You can add .email() or .datetime() to specific fields in your editor.' },
    ],
    updated: '2026-12-21',
  },
  {
    slug: 'yaml-to-json',
    category: 'convert',
    emoji: '📄',
    name: 'YAML to JSON',
    brand: 'YAML to JSON',
    brandHtml: 'YAML<span>→JSON</span>',
    title: 'YAML to JSON Converter — Free, Private, Instant Online',
    description:
      'Convert YAML to JSON online with clear error messages for invalid indentation. Nested maps, lists and anchors are handled in your browser — nothing uploaded.',
    h1: 'YAML to JSON converter — turn YAML config into formatted JSON',
    intro:
      'Paste YAML configuration, Kubernetes manifests, GitHub Actions workflows or Docker Compose snippets and get formatted JSON instantly. Nested mappings, lists, anchors and aliases, quoted strings, booleans, numbers and null values are handled by a full YAML parser, and you can choose a JSON indent of 2 or 4 spaces. Invalid YAML shows a clear error message instead of a broken result. The converter runs entirely in your browser, so secrets from config files never leave your machine. You can also switch direction to convert JSON back to YAML on the same page.',
    steps: [
      'Paste YAML into the input box (the page opens in YAML → JSON mode).',
      'Choose the JSON indent — 2 or 4 spaces.',
      'Press Convert, then use Copy result to grab the JSON.',
    ],
    faq: [
      { q: 'How do I convert YAML to JSON online?', a: 'Paste your YAML into the input box above and press Convert. You get pretty-printed JSON immediately; the page defaults to YAML → JSON direction, and you can switch to JSON → YAML with the Direction dropdown at any time.' },
      { q: 'Is my YAML uploaded to a server?', a: 'No. Parsing and formatting run in JavaScript inside your browser tab, so Kubernetes secrets, API keys and private config values never leave your machine.' },
      { q: 'Which YAML features are supported?', a: 'The parser handles nested mappings and sequences, comments, anchors and aliases, multi-line strings, quoted scalars and typed values such as numbers, booleans and null. Multi-document streams with --- separators are not supported and show a parse error.' },
      { q: 'Why does YAML to JSON fail with an indentation error?', a: 'YAML relies on consistent spaces for nesting. Tabs are not allowed for indentation and sibling keys must line up exactly; the error message names the line where the parser stopped so you can fix the spacing.' },
    ],
    updated: '2026-12-21',
  },
  {
    slug: 'curl-to-code',
    category: 'dev',
    emoji: '🌀',
    name: 'cURL to Code',
    brand: 'cURL to Code',
    brandHtml: 'cURL<span>→Code</span>',
    title: 'cURL to Fetch, Axios, Python & Go — Free Code Converter',
    description:
      'Convert curl commands into JavaScript fetch, Axios, Python requests or Go net/http code. Headers, JSON bodies, forms and auth stay intact — runs locally.',
    h1: 'cURL to code converter — JavaScript fetch, Axios, Python requests and Go',
    intro:
      'Paste a curl command from API docs or Chrome DevTools “Copy as cURL” and get ready-to-run code in JavaScript fetch, Axios, Python requests or Go net/http. The parser understands shell quoting, line continuations and ANSI-C quoted strings, then carries over the method (-X), URL, headers (-H), JSON or text bodies (-d, --data-raw, --data-binary, --json), form fields and file uploads (-F), basic auth (-u), user agent (-A), cookies (-b), redirects (-L), insecure TLS (-k) and --compressed. JSON bodies are pretty-printed as objects in fetch and Axios and as json= payloads in Python; GET without extra flags stays a one-liner. Tokens in Authorization headers never leave your browser.',
    steps: [
      'Copy a request as cURL from your browser Network tab or API docs and paste it into the box.',
      'Pick the output language: JavaScript fetch, Axios, Python requests or Go net/http.',
      'Press Convert, then use Copy code to paste it into your project.',
    ],
    faq: [
      { q: 'How do I convert a curl command to JavaScript fetch or Python requests?', a: 'Paste the curl command, choose JavaScript fetch or Python requests in the Output language dropdown, and press Convert. The code updates as you type, and Copy code puts it on your clipboard.' },
      { q: 'Which curl options are supported?', a: 'Method (-X), headers (-H), URL as an argument or --url, JSON and text bodies (-d, --data, --data-raw, --data-binary, --json), --data-urlencode, multipart forms (-F), basic auth (-u), user agent (-A), referer (-e), cookies (-b), --get, --head, redirects (-L), --compressed and insecure TLS (-k). Unknown options such as --proxy or -o are ignored with a note.' },
      { q: 'Are my API tokens or headers sent anywhere?', a: 'No. Parsing and code generation run entirely in your browser tab, so Authorization headers, cookies and request bodies stay on your machine.' },
      { q: 'How are file uploads with -F handled?', a: 'fetch and Axios output builds a FormData object and notes where to pass the chosen file, Python requests uses files={"field": open("path", "rb")} for file fields and data for text fields, and Go output creates a multipart writer with the file part shown as ready-to-uncomment code.' },
      { q: 'Why is my GET request turned into a POST?', a: 'curl sends POST automatically when you pass a body with -d or -F, so the converter follows that rule. Add -X GET or use -G to force a GET and move the data into the query string.' },
      { q: 'What happens to the Cookie header in browser fetch code?', a: 'Browsers do not allow scripts to set the Cookie header. The fetch output keeps it with a comment explaining that it works in Node.js 18+, and suggests credentials: "include" when the cookie is already in the browser.' },
    ],
    updated: '2026-12-21',
  },

  // ── Email deliverability & TLS tools (batch 1) ─────────────────────────
  {
    slug: 'dkim-record-generator',
    category: 'network',
    emoji: '✉️',
    name: 'DKIM Record Generator',
    brand: 'DKIM Generator',
    brandHtml: 'DKIM<span>Generator</span>',
    title: 'DKIM Record Generator — 2048-bit Key & DNS TXT Record',
    description:
      'Generate a 2048-bit DKIM key pair in your browser and build a ready-to-paste DKIM TXT record, with selector, public key and private key export.',
    h1: 'DKIM record generator with a real 2048-bit key pair',
    intro:
      'Create the two things DKIM needs in one place: a fresh RSA key pair generated inside your browser and the exact TXT record to paste into your DNS panel. The private key is exported as PKCS#8 PEM for your mail server, the public key becomes the p= tag, and you can also paste the base64 public key from an existing key. A checker below validates any DKIM record you already have live on your domain.',
    steps: [
      'Enter the selector your mail server uses (s1, google, default — anything you pick), and optionally the domain for the DNS name hint.',
      'Click Generate 2048-bit key pair, copy the private key into your mail server, then press Build DKIM record.',
      'Publish the TXT record at <selector>._domainkey.yourdomain.com and verify it with the checker below.',
    ],
    faq: [
      { q: 'Is my DKIM private key sent to your server?', a: 'No. The key pair is generated with your browser’s built-in Web Crypto API and never leaves the tab. Only you see the private key, and it only moves when you copy or download it.' },
      { q: 'Where do I put the DKIM record?', a: 'Create a TXT record at <selector>._domainkey.yourdomain.com. For selector s1 and domain example.com the host is s1._domainkey.example.com. Many DNS panels only want s1._domainkey as the name and append the domain for you.' },
      { q: 'Which selector should I use?', a: 'Any label that contains only letters, digits, dots, hyphens and underscores works. Use the same selector in your mail server’s DKIM configuration and in the DNS name. Keeping the default s1 is fine, or match the provider’s default such as google for Google Workspace.' },
      { q: 'Why does my validator show “key not found” after adding the record?', a: 'DNS propagation usually takes a few minutes but can take up to 24–48 hours on some providers. Check that the TXT record has no line breaks inserted and that the selector in your mail server matches the one in the DNS name.' },
      { q: 'Can I reuse this record with an existing private key?', a: 'Yes. Click “I already have a public key”, paste the base64 public key (the part after p= from your old record, or the output of openssl rsa -pubout), and build the record again.' },
      { q: 'Does DKIM alone stop spoofing?', a: 'No. DKIM proves the message was signed by a domain that holds the private key, but it does not tell receivers what to do when the signature fails. Add SPF and a DMARC record to set a policy for failures.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'spf-record-generator',
    category: 'network',
    emoji: '📮',
    name: 'SPF Record Generator',
    brand: 'SPF Generator',
    brandHtml: 'SPF<span>Generator</span>',
    title: 'SPF Record Generator — Create a Valid DNS TXT Record',
    description:
      'Build an SPF record from Google, Microsoft 365, Mailchimp, SendGrid and other presets. See the DNS lookup count and copy the ready-to-paste TXT value.',
    h1: 'SPF record generator with a live DNS lookup counter',
    intro:
      'Add the services that send email for your domain — Google Workspace, Microsoft 365, Zoho, Mailchimp, SendGrid, Amazon SES, Mailgun and more — and get a single v=spf1 record that covers all of them. The lookup counter follows the RFC 7208 limit of 10 DNS lookups as you tick boxes, so you find out before deploying, not after mail starts failing. You can also paste an existing SPF record in the checker to see why receivers reject it.',
    steps: [
      'Tick the mail providers you use, or type their include domains and your own sending IPs directly.',
      'Choose how strict the end should be: -all rejects unlisted senders, ~all marks them as suspicious.',
      'Copy the TXT value into a single SPF record at your root domain, then check the result below.',
    ],
    faq: [
      { q: 'Where does the SPF record go?', a: 'At the root of your domain: a TXT record with the host name @ or yourdomain.com. A domain must have exactly one SPF record — if one already exists, edit it instead of adding a second.' },
      { q: 'What is the 10-lookup limit?', a: 'RFC 7208 allows at most 10 DNS lookups (include, a, mx, ptr, exists, redirect) when validating an SPF record. Each include counts as one lookup and may contain more nested includes, so a record can exceed the limit without looking long. This tool counts the top-level mechanisms for you.' },
      { q: 'Should I end with -all or ~all?', a: 'Use -all (hard fail) once you are sure every legitimate sender is listed, because it tells receivers to reject everything else. While you are still finding senders, ~all (soft fail) marks unlisted mail as suspicious without blocking it. Start strict only after you have checked your DMARC reports.' },
      { q: 'Does SPF work with forwarded email?', a: 'Forwarding breaks SPF because the forwarding server’s IP is not in your record. DKIM survives forwarding, which is why DMARC checks both. Publishing DKIM is the reliable fix for forwarded mail.' },
      { q: 'Why does my SPF fail when I send through a CRM or helpdesk?', a: 'Any service that sends on your behalf needs its include domain in your SPF record. Look at the Return-Path of a test email or your DMARC aggregate report to find the sending domain, then add it here.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'dmarc-record-generator',
    category: 'network',
    emoji: '🛡️',
    name: 'DMARC Record Generator',
    brand: 'DMARC Generator',
    brandHtml: 'DMARC<span>Generator</span>',
    title: 'DMARC Record Generator — Build a DMARC DNS TXT Record',
    description:
      'Create a DMARC record with policy, subdomain policy, reporting address and alignment options. Check syntax, then copy the ready-to-paste TXT value.',
    h1: 'DMARC record generator with policy guidance and a syntax checker',
    intro:
      'Write a DMARC record without memorising the tag order: choose p=none, quarantine or reject, optionally set a subdomain policy, add a reporting address for aggregate XML reports and control how strictly SPF and DKIM must align. The tool warns you when a setting is likely to block legitimate mail — for example rejecting everything on day one — and includes a checker for records you already have.',
    steps: [
      'Pick a policy. Start with p=none if you are new to DMARC, then move to quarantine and reject after reading reports.',
      'Add a reporting address such as dmarc@yourdomain.com so you get daily XML reports.',
      'Copy the TXT value and publish it at _dmarc.yourdomain.com, then check the record below.',
    ],
    faq: [
      { q: 'Where does the DMARC record go?', a: 'A TXT record at _dmarc.yourdomain.com. In most DNS panels enter _dmarc as the host name; the panel appends your domain. There should be only one DMARC record per domain.' },
      { q: 'Should I start with p=none or p=reject?', a: 'Start with p=none. It asks receivers to report failures without changing delivery, so you can see which services send mail as your domain. After you have added every legitimate sender to SPF and DKIM, move to p=quarantine, then p=reject.' },
      { q: 'What does pct= do?', a: 'pct sets the percentage of failing messages the policy applies to. 100 applies it to everything. Lower values were used for slow roll-outs, but modern practice is to keep pct=100 and step the policy from none to quarantine to reject.' },
      { q: 'Does DMARC need SPF and DKIM?', a: 'DMARC passes when either SPF or DKIM passes and aligns with the From: domain. You need at least one of them working; having both is strongly recommended. Use the SPF and DKIM generators on this site to set them up.' },
      { q: 'What is relaxed vs strict alignment?', a: 'Relaxed alignment (the default) accepts mail when the authenticated domain is a subdomain of the From: domain, such as mail.example.com for example.com. Strict requires an exact match. Leave both blank unless you have a specific reason to tighten them.' },
      { q: 'Why am I getting no reports even though rua is set?', a: 'Receivers send aggregate reports roughly once a day, and not all of them send reports to external addresses unless your domain publishes a _report._dmarc record authorising it. Make sure the address exists and check again after 24–48 hours.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'email-header-analyzer',
    category: 'network',
    emoji: '📧',
    name: 'Email Header Analyzer',
    brand: 'Header Analyzer',
    brandHtml: 'Header<span>Analyzer</span>',
    title: 'Email Header Analyzer — Trace Hops, SPF, DKIM & DMARC',
    description:
      'Paste raw email headers to see every Received hop and its delay, SPF, DKIM and DMARC results, the sender IP, Message-ID and what to check next.',
    h1: 'Email header analyzer: trace the route and read the auth results',
    intro:
      'Paste the full raw headers from a delivered or bounced message and get a readable report: the From, To, Subject, Message-ID and Return-Path, the SPF, DKIM and DMARC verdicts from Authentication-Results, and a hop-by-hop table of the Received chain with the delay between servers. It ends with a short list of what to check, so you can tell whether a delivery problem is authentication, a slow relay or a misconfigured mail server.',
    steps: [
      'Open the message in your mail client and choose “Show original”, “View source” or “Download .eml”.',
      'Paste everything above the message body into the box — the Received lines matter most.',
      'Press Analyze headers to see auth verdicts, hops with delays, and the issues to investigate.',
    ],
    faq: [
      { q: 'Are my email headers uploaded anywhere?', a: 'No. Parsing happens entirely in your browser tab. Headers often contain addresses, IP addresses and message IDs, so keeping them local is the point.' },
      { q: 'Where do I find the raw headers?', a: 'In Gmail open the message, click the three dots and choose “Show original”. In Outlook choose More actions → View → View message source. In Apple Mail use View → Message → Raw Source. Copy everything before the first blank line.' },
      { q: 'Which hop is the sender’s server?', a: 'The Received headers are prepended as a message travels, so the bottom-most Received line is the first hop and the top-most is the last. This tool sorts them oldest first and shows the delay between each hop.' },
      { q: 'SPF, DKIM and DMARC all say pass — why is the mail in spam?', a: 'Authentication is only part of the score. Reputation, content, links, sending history and engagement also matter. Hops with long delays (5 minutes or more) can also push a message into spam; this tool flags those.' },
      { q: 'There is no Authentication-Results header. What now?', a: 'Some clients strip it, and some receiving servers do not add it. Check the DKIM-Signature and Return-Path fields instead, or run a test email through a service that includes an Authentication-Results header.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'csr-generator',
    category: 'network',
    emoji: '📜',
    name: 'CSR Generator',
    brand: 'CSR Generator',
    brandHtml: 'CSR<span>Generator</span>',
    title: 'CSR Generator — Create a Certificate Signing Request & Key',
    description:
      'Generate a CSR and RSA private key in your browser, with SAN and organization fields, then copy or download both PEM files. Nothing is uploaded.',
    h1: 'CSR generator — create a certificate request and its private key locally',
    intro:
      'Fill in the name your certificate should protect, add the Subject Alternative Names a CA requires, and generate a 2048- or 4096-bit RSA key pair together with a PEM-encoded CSR. Both are created inside your browser with Web Crypto-grade randomness and never leave the page. A decoder below reads any existing CSR and shows the subject, SAN list, key size and signature algorithm, so you can confirm your request is correct before paying a CA.',
    steps: [
      'Enter the Common Name (for example example.com) and one Subject Alternative Name per line — usually example.com and www.example.com.',
      'Optionally fill in organization, country and email fields, and pick 2048 or 4096 bits.',
      'Press Generate CSR & private key, then send the .csr to your CA and keep the .key on your server.',
    ],
    faq: [
      { q: 'Is the private key sent over the internet?', a: 'No. The key pair and the CSR are generated locally in your browser. The key is shown only to you and stays in this tab until you copy or download it.' },
      { q: 'Which fields are required?', a: 'Only the Common Name is required. Most certificate authorities also need the domain in the SAN list, and the tool will use the CN for SAN when you leave that box empty. Organization, OU, city, state and country are optional depending on the certificate type.' },
      { q: '2048 or 4096-bit RSA?', a: '2048-bit is the standard for TLS certificates and is faster to generate and handshake. 4096-bit is stronger but slower; some CAs accept it, and most websites do not need it.' },
      { q: 'Can I decode a CSR someone sent me?', a: 'Yes. Paste it into “Decode an existing CSR” below. You can verify the CN, SANs, key size and signature algorithm without uploading it anywhere.' },
      { q: 'What do I do with the CSR after generating it?', a: 'Send the CSR to your CA when ordering a certificate. Keep the private key on the server where the certificate will be installed. When the CA returns the certificate, match it with that key and configure your web server.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'x509-certificate-decoder',
    category: 'network',
    emoji: '🔍',
    name: 'X.509 Certificate Decoder',
    brand: 'X.509 Decoder',
    brandHtml: 'X.509<span>Decoder</span>',
    title: 'X.509 Certificate Decoder — Decode PEM, SAN & Expiry',
    description:
      'Decode a PEM or DER certificate, chain, CSR or key: subject, issuer, SAN, validity and days left, key size, fingerprints and key usage. Runs locally.',
    h1: 'X.509 certificate decoder — read any PEM or DER certificate in your browser',
    intro:
      'Paste a certificate, a fullchain file, a CSR or a key and see what is actually inside: subject and issuer, serial number, valid-from and valid-to with a days-left badge, the complete SAN list, public key size, signature algorithm, SHA-256 and SHA-1 fingerprints, CA flag and key usage. It accepts PEM blocks or bare base64 DER, handles multiple certificates in one paste, and marks private keys so you know not to share them.',
    steps: [
      'Paste a PEM certificate (-----BEGIN CERTIFICATE-----), a fullchain, a CSR, a key, or a base64 DER blob.',
      'Press Decode. Each block gets its own card in order.',
      'Check the SAN list and expiry badge first, then copy the summary if you need to paste the details elsewhere.',
    ],
    faq: [
      { q: 'Is my certificate uploaded?', a: 'No. Decoding runs entirely in your browser with the same parser used by node-forge. A private key you paste is parsed locally and never transmitted.' },
      { q: 'Which formats are supported?', a: 'PEM text for certificates, chains, CSRs, private keys (PKCS#1 and unencrypted PKCS#8) and public keys, plus base64-encoded DER certificates without PEM headers.' },
      { q: 'How is “days left” calculated?', a: 'It is the number of whole days between now and the certificate’s not-after date. A negative value means the certificate has expired; 30 days or fewer is flagged as a warning.' },
      { q: 'Why does the SAN list not match the Common Name?', a: 'Modern browsers ignore the Common Name and check only SAN entries. A certificate with a correct CN but missing SAN will still show a name mismatch warning, which is why the SAN chips are shown prominently.' },
      { q: 'Can I decode a certificate chain?', a: 'Yes. Paste the whole fullchain file — each certificate is decoded and displayed separately in order, starting with the leaf, so you can compare subject and issuer across the chain.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'self-signed-certificate-generator',
    category: 'network',
    emoji: '📄',
    name: 'Self-Signed Certificate Generator',
    brand: 'Self-Signed Cert',
    brandHtml: 'Self-Signed<span>Certificate</span>',
    title: 'Self-Signed Certificate Generator — Free, 100% Local',
    description:
      'Create a self-signed X.509 certificate and private key in your browser. Set common name, SAN, validity and CA flag, then download the .crt and .key.',
    h1: 'Self-signed certificate generator with SHA-256 and SAN support',
    intro:
      'Create a working HTTPS certificate for localhost, an internal hostname or a dev server in a few seconds. The certificate is signed with SHA-256, includes the exact SANs browsers require, and comes with a matching RSA private key in PEM format. It runs entirely in your browser, so the key is never sent anywhere, and you get both files ready to download as .crt and .key.',
    steps: [
      'Enter the Common Name and one Subject Alternative Name per line — localhost and 127.0.0.1 are filled in by default.',
      'Choose the validity in days (up to 3650) and leave “Mark as CA” off unless you are making a local certificate authority.',
      'Press Generate, download cert.crt and cert.key, and configure your server to use them.',
    ],
    faq: [
      { q: 'Why do browsers show a warning for self-signed certificates?', a: 'A self-signed certificate is not signed by a trusted authority, so browsers cannot verify its origin. That is expected. For local development you can trust the certificate manually, or use mkcert to create a local CA. Never use a self-signed certificate on a public store — use Let’s Encrypt or a real CA.' },
      { q: 'Is the private key uploaded?', a: 'No. The key pair and certificate are generated inside your browser using Web Crypto and node-forge, and never leave the page.' },
      { q: 'Does the Common Name still matter?', a: 'Browsers check the Subject Alternative Name list, not the CN. Always include every hostname you will open (for example localhost and 127.0.0.1) in the SAN box. If you leave SAN empty, the tool uses the CN.' },
      { q: 'What is the CA checkbox for?', a: 'It sets the basicConstraints CA flag and adds keyCertSign and cRLSign key usages, so the certificate can sign other certificates. Only enable it when you are building a local development CA; for a normal server certificate leave it off.' },
      { q: 'How do I use the files with nginx or Node.js?', a: 'Save the downloaded files as cert.crt and cert.key on your server. In nginx set ssl_certificate /path/cert.crt and ssl_certificate_key /path/cert.key. In Node.js pass { key: fs.readFileSync("cert.key"), cert: fs.readFileSync("cert.crt") } to https.createServer.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'mysql-to-postgresql',
    category: 'convert',
    emoji: '🐘',
    name: 'MySQL to PostgreSQL Converter',
    brand: 'MySQL → Postgres',
    brandHtml: 'MySQL<span>→Postgres</span>',
    title: 'MySQL to PostgreSQL Converter — Free SQL Migration Tool',
    description:
      'Convert MySQL dumps to PostgreSQL in your browser: CREATE TABLE, INSERT and SELECT statements with type mapping, quoted identifiers and a list of items to review.',
    h1: 'MySQL to PostgreSQL converter — paste DDL or a dump, get PostgreSQL SQL',
    intro:
      'Paste MySQL CREATE TABLE and INSERT statements, or a whole mysqldump, and get PostgreSQL SQL you can run as-is or after a quick review. The converter rewrites backtick identifiers, maps column types such as int unsigned, tinyint(1), datetime, enum, blob and json to their PostgreSQL equivalents, turns AUTO_INCREMENT into identity columns, converts keys and indexes, and translates INSERT escaping and LIMIT offsets. Every automatic change is listed, and anything it cannot safely translate is reported as a warning instead of being changed silently.',
    steps: [
      'Paste your MySQL DDL, INSERT or SELECT statements, or click Load sample to try a realistic dump.',
      'Read the “What changed automatically” chips and the “Check before running” warnings below the output.',
      'Copy the PostgreSQL SQL or download it as a .sql file, then run it in psql, pgAdmin or your migration tool.',
    ],
    faq: [
      { q: 'Is my SQL uploaded to a server?', a: 'No. The converter is plain JavaScript bundled with this page; parsing and rewriting happen entirely in your browser tab. You can disconnect from the network after the page loads and it still works.' },
      { q: 'Which MySQL types are converted automatically?', a: 'Integer types (tinyint, smallint, mediumint, int, bigint, signed and unsigned), tinyint(1) to boolean, float to real, double to double precision, decimal to numeric, datetime to timestamp, timestamp to timestamptz, date, time, year, char, varchar, text variants, blob and varbinary to bytea, json to jsonb, and enum to text with a CHECK constraint. set columns become text with a warning.' },
      { q: 'Why are some statements skipped or flagged?', a: 'Statements that only make sense inside MySQL, such as SET NAMES, USE, LOCK TABLES and conditional comments like /*!40101 ... */, are removed with a warning. Things PostgreSQL genuinely behaves differently on, such as ON UPDATE CURRENT_TIMESTAMP, FULLTEXT indexes, prefix indexes, GROUP_CONCAT, DATE_FORMAT and ON DUPLICATE KEY UPDATE, are listed so you can rewrite them by hand.' },
      { q: 'Does AUTO_INCREMENT become an identity column?', a: 'Yes. AUTO_INCREMENT is converted to GENERATED BY DEFAULT AS IDENTITY, which keeps the same insert behaviour. If you prefer serial or bigserial columns you can find-and-replace the generated line.' },
      { q: 'Can I convert a full mysqldump?', a: 'Yes for typical table dumps: CREATE TABLE, INSERT, indexes and simple SELECT statements are all handled. Dumps with triggers, stored routines, events or views may contain MySQL-only syntax that the converter flags as unsupported rather than rewriting incorrectly.' },
      { q: 'What about string escaping in INSERT values?', a: 'MySQL backslash escapes inside quoted strings (\\\', \\\", \\n, \\t and so on) are converted to standard SQL quoting, where a single quote is doubled and backslashes are literal. That keeps values such as O’Reilly intact when loaded into PostgreSQL.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'excel-to-json',
    category: 'convert',
    emoji: '📗',
    name: 'Excel to JSON Converter',
    brand: 'Excel → JSON',
    brandHtml: 'Excel<span>→JSON</span>',
    title: 'Excel to JSON Converter — Free, Private, No Upload',
    description:
      'Convert .xlsx, .xls or .csv files to a JSON array of objects right in your browser. Pick the sheet, keep types and dates, and copy or download the JSON.',
    h1: 'Excel to JSON converter — turn .xlsx, .xls and .csv sheets into JSON',
    intro:
      'Choose an Excel workbook or CSV file and get a clean JSON array of objects, with the header row as keys. Multiple sheets are listed in a dropdown, numbers, booleans and dates keep their types (dates become ISO strings), duplicate or blank headers are renamed automatically, and you can decide whether empty cells are omitted or written as null. The file is parsed with SheetJS inside your browser, so nothing is uploaded and spreadsheets with private data can be converted safely.',
    steps: [
      'Drop an .xlsx, .xls or .csv file onto the box, or tap it to open the file picker.',
      'Pick the sheet if the workbook has several, and toggle header row, empty cells as null and pretty print.',
      'Copy the JSON or download it as a .json file. For other formats, feed the result into JSON to CSV or JSON to SQL.',
    ],
    faq: [
      { q: 'Is my spreadsheet uploaded anywhere?', a: 'No. The workbook is read with the SheetJS library bundled into this page and parsed in memory in your browser. The file never leaves your device, which makes it safe for payroll, customer lists and other private sheets.' },
      { q: 'How are dates and numbers handled?', a: 'Numbers stay numbers and booleans stay true or false. Cells formatted as dates or times become ISO-style strings such as 2025-01-15 or 2025-01-15T09:30:00, using the wall-clock value stored in the workbook with no timezone shift.' },
      { q: 'What happens to empty cells?', a: 'By default empty cells are omitted from each object, which keeps the JSON compact and is usually what APIs expect. Tick “Empty cells as null” to keep the key with a null value instead. Fully blank rows are dropped in both modes.' },
      { q: 'Which sheet is converted if there are several?', a: 'The first sheet is converted by default. After the file loads, use the Sheet dropdown to switch and the JSON updates immediately without re-uploading. Each sheet is converted on its own.' },
      { q: 'My headers are duplicated or missing. What happens?', a: 'Duplicate header names get a numeric suffix such as price and price_2, and empty header cells become column_1, column_2 and so on. Turn off “First row is header” to convert raw rows as arrays instead.' },
      { q: 'Is there a file size limit?', a: 'Files up to 20 MB are accepted, with a warning above 5 MB because large sheets can take a few seconds and produce a lot of text on phones. If you hit the limit, split the workbook or remove columns you do not need.' },
      { q: 'Can I convert CSV as well?', a: 'Yes. CSV files are parsed by the same engine, so you can drop a .csv export here too. For more delimiter and type-inference options, see the dedicated CSV to JSON tool.' },
      { q: 'Why does my number lose leading zeros?', a: 'Excel stores 00123 as the number 123 unless the cell is formatted as text. Convert that column to text in Excel first, or place an apostrophe before the value, then convert again.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'json-to-sql',
    category: 'convert',
    emoji: '🗄️',
    name: 'JSON to SQL Converter',
    brand: 'JSON → SQL',
    brandHtml: 'JSON<span>→SQL</span>',
    title: 'JSON to SQL Converter — CREATE TABLE & INSERT Statements',
    description:
      'Turn a JSON array of objects into CREATE TABLE and INSERT statements for PostgreSQL, MySQL or SQLite. Infers column types and handles nested JSON or child tables.',
    h1: 'JSON to SQL converter — generate CREATE TABLE and INSERT for PostgreSQL, MySQL or SQLite',
    intro:
      'Paste a JSON array of objects and get SQL you can run: a CREATE TABLE with inferred column types plus batched INSERT statements for PostgreSQL, MySQL or SQLite. The converter scans every row to decide between integer, float, boolean, text and JSON columns, marks columns nullable when a key is missing or null, and keeps strings safely escaped. Choose whether nested objects and arrays stay as JSON columns, are flattened into underscore-joined columns, or become child tables with a foreign key.',
    steps: [
      'Paste a JSON array of objects (or a single object) and pick PostgreSQL, MySQL or SQLite.',
      'Set the table name, how nested objects and arrays are handled, and whether you want batched, single-row or schema-only output.',
      'Copy or download the SQL, and review the inferred column types and warnings before running it on real data.',
    ],
    faq: [
      { q: 'How are column types inferred?', a: 'Every row is scanned per key. Integers become integer (bigint when outside 32-bit range), decimals become double precision or DOUBLE, true/false become boolean or TINYINT(1), objects and arrays become jsonb, JSON or TEXT, and everything else becomes text. Missing or null values make the column nullable.' },
      { q: 'What if a field has mixed types in different rows?', a: 'The column falls back to text when primitives are mixed, or to a JSON column when objects or arrays appear alongside other values, and a warning names the column. Check those columns: a clean dataset usually gives cleaner types.' },
      { q: 'What do the nested object options do?', a: 'Keep as JSON stores nested objects and arrays in a single JSON column. Flatten objects turns deep keys into columns such as meta_plan, which is convenient for spreadsheets and BI tools. Split arrays into child tables pulls arrays of objects into a separate table named <table>_<field> with a foreign key back to the parent row.' },
      { q: 'How does the split mode link child rows to parents?', a: 'If every parent object has a scalar id, it becomes the primary key and child rows carry it as <table>_id. If there is no id, the converter adds a synthetic integer id numbered 1 to N and tells you in the warnings. Empty arrays simply produce no child rows.' },
      { q: 'Can I run the PostgreSQL output directly?', a: 'Yes. The generated CREATE TABLE and INSERT statements use standard PostgreSQL syntax with quoted identifiers, TRUE/FALSE literals and jsonb values as strings. Insert booleans into jsonb columns, and add your own primary key, defaults or indexes as needed afterwards.' },
      { q: 'Why are strings stored as text instead of varchar(255)?', a: 'JSON has no length information, so guessing a varchar size could truncate or reject real data later. text has no length limit in PostgreSQL and SQLite; in MySQL it is returned as TEXT, which you can narrow to VARCHAR(n) once you know your limits.' },
      { q: 'Is there a size limit?', a: 'Conversion runs in the browser, so the practical limit is your device’s memory and how much text you can paste. Arrays over 50,000 rows get a warning, and INSERTs are chunked into multi-row statements of 200 rows each.' },
      { q: 'Does it need a server or upload my data?', a: 'No. Everything happens locally in the page with plain JavaScript, so JSON containing customer data, tokens or internal IDs never leaves your machine.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'json-to-openapi',
    category: 'dev',
    emoji: '🧩',
    name: 'JSON to OpenAPI Converter',
    brand: 'JSON → OpenAPI',
    brandHtml: 'JSON<span>→OpenAPI</span>',
    title: 'JSON to OpenAPI Converter — OpenAPI 3.0 & Swagger 2.0',
    description:
      'Generate an OpenAPI 3.0 or Swagger 2.0 spec from a JSON example in your browser. Infers schemas, formats and required fields, then outputs YAML or JSON you can edit.',
    h1: 'JSON to OpenAPI converter — build a schema and spec from a sample payload',
    intro:
      'Paste a JSON example and get a ready-to-edit API description: a schema inferred from your payload plus a minimal path, operation and response that references it. The generator recognises integers, decimals, booleans, dates, date-times, emails, UUIDs and URLs, merges arrays of objects to find optional fields, treats null or missing keys as nullable, and turns conflicting types into oneOf instead of guessing. Fill in the title, path, method and model name, pick OpenAPI 3.0 or Swagger 2.0, and copy the result as YAML or JSON.',
    steps: [
      'Paste a JSON request or response example, or click Load sample to try a user object.',
      'Fill in the API title, path, method and model name — POST, PUT and PATCH also add a requestBody that references the same schema.',
      'Choose OpenAPI 3.0.3 or Swagger 2.0 and YAML or JSON, then copy or download openapi.yaml and review the inferred required fields.',
    ],
    faq: [
      { q: 'How are required fields decided?', a: 'A field is marked required when it appears in every sampled object with a non-null value. Keys missing from some rows or set to null become nullable and are left out of the required list. Review the required array before publishing: your API may require a field that happens to be missing from this sample.' },
      { q: 'Which string formats are detected?', a: 'YYYY-MM-DD becomes date, ISO date-times become date-time, email addresses become email, UUIDs become uuid and http(s) links become uri. Everything else stays a plain string. Integers get int32 or int64 depending on size and decimals get double.' },
      { q: 'What happens when a field has different types across rows?', a: 'OpenAPI 3.0 output uses oneOf with each observed type so the conflict is visible in the spec. Swagger 2.0 has no oneOf, so the field becomes an untyped schema with a note to check it. Either way it is a signal to tidify your sample or fix the field by hand.' },
      { q: 'Is the output valid for Swagger Editor?', a: 'The YAML is produced by a standard serializer and the structure is self-checked for info, paths and schemas before display. It is a useful minimal starting point — add security schemes, error responses, parameters and examples as needed. You can paste it into Swagger Editor or swagger-cli validate to confirm before committing.' },
      { q: 'How do I document a list endpoint?', a: 'Paste a JSON array of objects. The schema becomes an array whose items describe one object, with required fields being the keys present in every item. Alternatively generate a single-object model and wrap it in an array in your spec.' },
      { q: 'What is the difference between OpenAPI 3.0 and Swagger 2.0 output?', a: 'OpenAPI 3.0 puts schemas under components.schemas with $ref #/components/schemas/Model and describes bodies with requestBody/content. Swagger 2.0 puts them under definitions with $ref #/definitions/Model, uses a body parameter for requests, and has no nullable keyword, so nullable fields are written as empty schemas.' },
      { q: 'Can I edit the generated spec?', a: 'Yes — the output is plain YAML or JSON in a text box. Tweak names, descriptions, examples and required lists, then copy or download. Reload the page to start over from a new sample.' },
      { q: 'Is my payload sent to a server?', a: 'No. Schema inference and YAML serialization run in your browser; API examples with real data never leave the tab.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'llms-txt-generator',
    category: 'dev',
    emoji: '🤖',
    name: 'llms.txt Generator',
    brand: 'llms.txt',
    brandHtml: 'llms.txt<span>Generator</span>',
    title: 'llms.txt Generator — Create & Validate llms.txt Online',
    description:
      'Build a valid llms.txt file for AI crawlers: site name, summary, grouped links and an optional section. Copy or download it, then validate any edits in your browser.',
    h1: 'llms.txt generator and validator — make your site easy for AI crawlers to read',
    intro:
      'Generate an llms.txt file in the format AI crawlers look for: an H1 with your site name, a blockquote summary, optional details, then grouped sections of links with short descriptions. Paste plain URLs or lines in “Title | URL | Description” form and the generator fills in titles and clean https links, groups them into sections, and places an “Optional” section last. The built-in validator checks any text you paste or edit for a missing H1, missing summary, malformed links and other formatting problems before you publish it at /llms.txt.',
    steps: [
      'Enter your site name and a one-line summary, and optionally a short details paragraph.',
      'In each section, paste one link per line — either a bare URL or Title | URL | Description. Add more sections, or name one Optional for background links.',
      'Click Generate llms.txt, fix anything the validator flags, then copy or download llms.txt and upload it to your site root.',
    ],
    faq: [
      { q: 'What is llms.txt?', a: 'llms.txt is a proposed plain-text file placed at the root of a website (https://example.com/llms.txt) that gives large language models a curated map of your site: a title, a short summary and lists of links with descriptions. It is designed to be easy for AI systems to read alongside your HTML pages.' },
      { q: 'Where should I publish the file?', a: 'Serve it as UTF-8 plain text at https://yourdomain.com/llms.txt with HTTP 200 and no redirects or authentication. On static hosts such as Cloudflare Pages, Netlify or Vercel, put llms.txt in the public or output folder so it is copied to the site root.' },
      { q: 'How should links be formatted?', a: 'Each link is a list item in the form - [Title](https://example.com/page): short description. Absolute http(s) URLs work best. Descriptions are recommended, not required — the validator warns when one is missing but still accepts the file.' },
      { q: 'What does the validator check?', a: 'It checks that the first line is a single H1 (“# Site name”), that a “>” summary blockquote is present, that headings are H2 sections only, that list items match the - [Title](url) pattern with absolute http(s) links, and it warns about duplicate URLs, empty sections and lines that look like plain text inside a section. It cannot test whether a URL actually resolves from your browser.' },
      { q: 'What is the Optional section for?', a: 'By convention, links that are secondary or optional for understanding the site go under a final section named “Optional”. Name any section Optional and the generator places it last, after the main sections.' },
      { q: 'Can I edit the generated text by hand?', a: 'Yes. The output box is editable and re-validates as you type, so you can tweak wording or add links and immediately see whether the format still passes before downloading.' },
      { q: 'Can I use it with my existing /llms.txt?', a: 'This tool only generates text for you to copy or download — it does not read or overwrite files on your site. Paste your current llms.txt into the output box to validate it, or rebuild it from a URL list.' },
      { q: 'Does it submit my site to any AI crawler?', a: 'No. Generating llms.txt does not notify or register anything. It only creates the file; AI crawlers discover it when they fetch your domain. Everything in this tool runs locally in your browser.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'json-schema-validator',
    category: 'dev',
    emoji: '🧪',
    name: 'JSON Schema Validator',
    brand: 'JSON Schema',
    brandHtml: 'JSON Schema<span>Validator</span>',
    title: 'JSON Schema Validator — Check JSON Online (Draft-07 & 2020-12)',
    description:
      'Validate JSON against a JSON Schema in your browser. Supports Draft-07 and Draft 2020-12, shows the exact error path and explains each failed keyword.',
    h1: 'JSON Schema validator — check JSON data against Draft-07 or Draft 2020-12 schemas',
    intro:
      'Paste a JSON Schema and the JSON you want to check: the validator compiles the schema with Ajv and lists every failure with its JSON Pointer path, the keyword that failed and a plain-English reason. Switch between Draft-07 and Draft 2020-12, or let the $schema field pick it automatically, and load the sample to see required fields, formats, patterns and nested objects in action. Everything runs locally in your browser.',
    steps: [
      'Paste your JSON Schema on the left and the JSON value to test on the right, or click Load sample to try a user-profile schema.',
      'Pick Draft-07 or Draft 2020-12 — if the schema contains a $schema field the matching draft is selected automatically.',
      'Click Validate or wait for the live check: valid data turns green, invalid data lists each error with its path, keyword and reason.',
    ],
    faq: [
      { q: 'What is a JSON Schema validator?', a: 'A JSON Schema validator checks whether a JSON document follows the rules described in a schema — required keys, value types, string lengths, number ranges, patterns, formats and so on. It answers whether a payload is shaped the way the API expects without running the application itself.' },
      { q: 'Which drafts are supported?', a: 'Draft-07 and Draft 2020-12, the two most widely used versions. If the schema has a $schema field it is used to detect the draft; otherwise use the dropdown. Some keywords differ between drafts (items vs prefixItems, definitions vs $defs), so pick the draft the schema was written for.' },
      { q: 'What do the error paths mean?', a: 'Paths use JSON Pointer syntax: "" is the root value, /email is the email property and /items/0/name is the name of the first array element. The path points at the value that failed, while the message and keyword say why.' },
      { q: 'Are format checks like email and date-time enforced?', a: 'Yes — ajv-formats is bundled, so format email, uri, date-time, uuid, ipv4 and friends are validated. Formats only apply when your schema includes the format keyword; schemas without it skip those checks.' },
      { q: 'Is my schema or data uploaded?', a: 'No. Ajv compiles the schema and validates inside your browser tab; nothing is sent to a server. For batch validation or CI pipelines, run Ajv or a similar validator locally in your own build.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'yaml-validator',
    category: 'dev',
    emoji: '📋',
    name: 'YAML Validator',
    brand: 'YAML',
    brandHtml: 'YAML<span>Validator</span>',
    title: 'YAML Validator — Check Syntax, Format & Convert to JSON Online',
    description:
      'Validate YAML syntax online with exact line and column errors. Format with 2- or 4-space indentation, keep comments, handle multi-document files and convert to JSON.',
    h1: 'YAML validator — check syntax errors, format indentation and convert YAML to JSON',
    intro:
      'Paste YAML (or several documents separated by ---) to validate it instantly: indentation mistakes, unclosed quotes or brackets, tabs, duplicate keys and other syntax errors are reported with the exact line and column. Valid input is also cleaned up into consistently indented YAML with comments preserved, or converted to JSON for APIs and config tools. Everything is parsed locally in your browser.',
    steps: [
      'Paste your YAML — one document or several separated by --- — or click Load sample to see a multi-document example.',
      'Fix any red issue rows showing line and column; valid input is formatted automatically with your chosen 2- or 4-space indent.',
      'Switch Output format to JSON to convert, then copy or download the result.',
    ],
    faq: [
      { q: 'Why does YAML fail on a colon or indentation?', a: 'YAML is indentation-sensitive: nested blocks must line up under their parent key, and tabs are not allowed for indentation. A colon followed by a space starts a mapping, so unquoted values containing a colon and space need quotes. The validator points to the line and column where the parser got confused, which is often just after the real mistake.' },
      { q: 'How are multiple documents handled?', a: 'Documents separated by --- are validated separately. Formatting outputs each document separated by ---, and switching to JSON returns an array with one entry per document (or a single object when there is only one).' },
      { q: 'Are comments kept when formatting?', a: 'Yes. Formatting uses the yaml library’s document model, which keeps comments attached to their nodes and re-indents the rest. Comments that are syntactically invalid for the parsed structure can still be dropped by the library — review the formatted output before committing.' },
      { q: 'Does it catch duplicate keys?', a: 'Yes. Duplicate keys in the same mapping are reported as errors, because most YAML loaders either reject them or silently keep the last value. Fixing duplicates avoids surprising production config behaviour.' },
      { q: 'Is the YAML uploaded anywhere?', a: 'No. Validation, formatting and JSON conversion all run in your browser. Very large files of several MB may take a moment on mobile because parsing happens on your device.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'csv-to-sql',
    category: 'convert',
    emoji: '🗄️',
    name: 'CSV to SQL',
    brand: 'CSV',
    brandHtml: 'CSV<span>to SQL</span>',
    title: 'CSV to SQL Converter — Generate CREATE TABLE & INSERT Online',
    description:
      'Convert CSV or TSV into SQL for PostgreSQL, MySQL or SQLite. Detects delimiters, infers column types and handles quoted commas, escaped quotes and line breaks.',
    h1: 'CSV to SQL converter — generate CREATE TABLE and INSERT statements from a spreadsheet',
    intro:
      'Paste a CSV or TSV file, or upload one from your computer, and get ready-to-run SQL for PostgreSQL, MySQL or SQLite. The converter auto-detects the delimiter, treats the first row as column names, infers integer, boolean and decimal types from your data and builds a CREATE TABLE plus INSERT statements with quoted identifiers. Quoted fields, doubled quotes, commas and line breaks inside values are handled properly.',
    steps: [
      'Upload a .csv/.tsv file or paste the text; the delimiter is auto-detected and the first row becomes your column names.',
      'Choose the database, table name and INSERT style — or adjust the delimiter, header row and type inference options.',
      'Click Generate SQL, check the inferred column types, then copy or download the .sql file.',
    ],
    faq: [
      { q: 'How are column types decided?', a: 'Each column is scanned across all rows: whole numbers become integer (or bigint if they exceed 32-bit), decimals become double precision, true/false become boolean, and everything else stays text. Values with leading zeros such as ZIP codes stay text so 00123 is not turned into 123. Empty cells become NULL and make the column nullable. Turn off Infer column types to keep every column as text.' },
      { q: 'Which databases are supported?', a: 'PostgreSQL, MySQL/MariaDB and SQLite. Identifiers are quoted with double quotes for PostgreSQL and SQLite and backticks for MySQL; boolean literals are TRUE/FALSE for PostgreSQL and MySQL and 1/0 for SQLite.' },
      { q: 'How are commas, quotes and newlines in cells handled?', a: 'The parser follows CSV rules: a field wrapped in double quotes may contain the delimiter, newlines and doubled quotes (two double quotes become one). The generated INSERT escapes single quotes by doubling them, so names such as O’Reilly remain valid SQL.' },
      { q: 'Can I change the table name or generate only the schema?', a: 'Yes. Edit the table name box and choose One INSERT per row or CREATE TABLE only from the INSERT style dropdown. Names with spaces or punctuation are normalised into safe identifiers.' },
      { q: 'Is my CSV uploaded?', a: 'No. Files are read with the browser File API and parsed locally; the data never leaves your device. Very large exports of tens of thousands of rows can produce large SQL — consider chunking them or loading with COPY.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'jwt-secret-generator',
    category: 'dev',
    emoji: '🔐',
    name: 'JWT Secret Generator',
    brand: 'JWT',
    brandHtml: 'JWT<span>Secret</span>',
    title: 'JWT Secret Generator — Random HS256 / HS512 Keys Online',
    description:
      'Generate cryptographically random JWT secrets in base64, hex or alphanumeric formats for HS256, HS384 and HS512. Runs in your browser and includes setup snippets.',
    h1: 'JWT secret generator — create strong random signing keys for HS256, HS384 and HS512',
    intro:
      'Generate a cryptographically random secret for signing JSON Web Tokens with HMAC algorithms: 256-bit for HS256, 384-bit for HS384 or 512-bit for HS512. Choose base64, base64url, hex or alphanumeric output, copy it straight into your .env file, and grab short examples for Node.js, Python and Java. A strength checker also estimates how many bits of entropy an existing secret has.',
    steps: [
      'Pick the key size that matches your signing algorithm — HS256 uses 256-bit, HS384 uses 384-bit, HS512 uses 512-bit.',
      'Choose an output format and click Generate new secret; each click creates a fresh random value from your browser’s secure generator.',
      'Copy the secret into your environment variables and use the ready snippets for .env, Node.js, Python or Java.',
    ],
    faq: [
      { q: 'How long should a JWT secret be?', a: 'Match the hash size: at least 32 random bytes (256 bits) for HS256, 48 bytes for HS384 and 64 bytes for HS512. RFC 7518 requires a key at least as long as the hash output. Longer random keys are fine; short or human-chosen passwords are not, because attackers can brute-force offline against a captured token.' },
      { q: 'Which output format should I use?', a: 'Base64 or base64url is the best default for environment variables: compact, URL-safe in the base64url variant, and easy to load in every language. Hex is longer but safe everywhere. Alphanumeric avoids special characters entirely if a config system mangles symbols. Whatever you pick, keep the same exact string on every server that verifies tokens.' },
      { q: 'Is this random number generator safe?', a: 'Yes. The secret comes from the browser’s Web Crypto crypto.getRandomValues(), a cryptographically secure random number generator seeded by the operating system. The value is generated on your device and never sent over the network; generate a new one if you suspect it was exposed on screen.' },
      { q: 'How do I use the secret in my app?', a: 'Store it as an environment variable such as JWT_SECRET in your deployment platform’s secret manager, then read it at runtime. The snippets show the standard pattern for jsonwebtoken (Node.js), PyJWT (Python) and jjwt (Java). Never hard-code the secret in front-end code or commit it to git.' },
      { q: 'What if my secret leaks?', a: 'Rotate it immediately: issue a new secret, deploy it, and invalidate existing tokens (for example by changing a token version claim or rotating the signing key ID). Also check where it was exposed — logs, CI output, a public repository or client-side bundle — and remove it there before rotating.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'env-to-json',
    category: 'convert',
    emoji: '🔁',
    name: 'ENV to JSON',
    brand: '.env',
    brandHtml: '.env<span>to JSON</span>',
    title: 'ENV to JSON Converter — Convert .env Files Both Ways Online',
    description:
      'Convert .env files to JSON and JSON back to .env in your browser. Handles comments, quotes, export prefixes, multiline values, duplicate keys and escaping.',
    h1: '.env to JSON converter — switch between dotenv files and JSON objects',
    intro:
      'Convert a .env file into a tidy JSON object, or take a JSON object and turn it back into dotenv lines with values quoted correctly. The parser understands comments, blank lines, export prefixes, single, double and backtick quotes, escape sequences, inline comments after values and multiline quoted values; duplicate keys produce a warning and the last value wins. In the other direction, values containing spaces, #, quotes or newlines are escaped so they survive a reload.',
    steps: [
      'Choose .env → JSON or JSON → .env, then paste your text or upload a file.',
      'Click Load sample to try comments, quoted values, export prefixes and multiline strings — output updates as you type.',
      'Use Swap direction to convert the result back, then copy or download the output.',
    ],
    faq: [
      { q: 'Which .env syntax is supported?', a: 'KEY=value lines with optional spaces around =, # comments on their own lines, inline comments after a value, an optional export prefix, and values wrapped in single quotes (literal), double quotes (with backslash-n, backslash-t, escaped quote and backslash escapes) or backticks. Multiline values wrapped in quotes are joined into one string.' },
      { q: 'How are comments and empty values handled?', a: 'Full-line comments are ignored, and an unquoted # only starts a comment when it follows whitespace, so URLs like https://x/#anchor keep their fragment. KEY= produces an empty string, which is preserved in JSON and written back as KEY=.' },
      { q: 'Why does JSON → .env add quotes around some values?', a: 'dotenv parsers trim whitespace and treat # as a comment unless the value is quoted. Any value containing spaces, #, quotes, backslashes or newlines is therefore wrapped in double quotes with escapes. Simple values such as production, 3000 or https://example.com stay unquoted.' },
      { q: 'What about nested JSON objects?', a: 'Environment variables are flat strings, so a nested object or array is serialised into a single-line JSON string and a note is shown. If your app needs structured config, consider keeping that part in a JSON file instead.' },
      { q: 'Is my .env content sent anywhere?', a: 'No. Parsing, conversion and file reading happen entirely in your browser. Since .env files often hold secrets, be careful with browser extensions and shared screens; this tool does not store or log your input.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'meta-tag-generator',
    category: 'dev',
    emoji: '🏷️',
    name: 'Meta Tag Generator',
    brand: 'Meta Tags',
    brandHtml: 'Meta<span>Tags</span>',
    title: 'Meta Tag Generator — SEO, Open Graph & Twitter Card Tags',
    description:
      'Generate SEO meta tags, Open Graph and Twitter Card markup with live Google and social previews, character counters and HTML escaping. Free, no signup.',
    h1: 'Meta tag generator — SEO, Open Graph and Twitter Card tags with live previews',
    intro:
      'Fill in a page title, description, URL and image to get the full set of head tags: title, meta description, robots, viewport, canonical link, Open Graph tags and Twitter Card tags in the right order. Live previews show how the page will look in Google search results and in social share cards, while character counters and length hints keep titles around 50–60 characters and descriptions around 70–160. All attribute values are HTML-escaped.',
    steps: [
      'Enter your page title, description and canonical URL — optionally add a 1200 × 630 social image, site name and X handle.',
      'Adjust Twitter card, robots and page type options while the Google result and social share card previews update live.',
      'Fix any length or URL tips, then copy the generated tags or download them as meta-tags.html and paste them inside <head>.',
    ],
    faq: [
      { q: 'Which tags does it generate?', a: 'A title element, meta description, robots and viewport, a canonical link when you enter a URL, Open Graph tags (og:type, og:site_name, og:title, og:description, og:url, og:image, og:locale) and Twitter Card tags (twitter:site, twitter:card, twitter:title, twitter:description, twitter:image). Empty optional fields are skipped.' },
      { q: 'How long should the title and description be?', a: 'Aim for 50–60 characters for the title and 70–160 for the description. Google truncates by pixel width, so these are practical guidelines rather than hard limits; the tool warns when you go over 60 or 160 or when text is very short. Put the main keyword near the start of the title.' },
      { q: 'What size should the og:image be?', a: 'Provide an absolute https URL to a 1200 × 630 px image with a 1.91:1 aspect ratio in JPG or PNG. That is the size X, Facebook, LinkedIn and Slack use for large summary cards. Relative paths cannot be read by social crawlers, so the tool requires a full URL.' },
      { q: 'Why do my new tags not show up when I share the link?', a: 'Social platforms cache link previews. After deploying the tags, paste the URL into the platform’s sharing debugger, such as Facebook Sharing Debugger or LinkedIn Post Inspector, to force a fresh scrape. Google may take days to weeks to reflect changes depending on crawl frequency.' },
      { q: 'Does it replace a full SEO audit?', a: 'No. Meta tags control how a page appears in results and shares, but rankings also depend on content, internal links, page speed and backlinks. Use this tool to get clean, valid tags and sensible lengths, then check the live page in a crawler or Rich Results test.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'html-to-markdown',
    category: 'convert',
    emoji: '📝',
    name: 'HTML to Markdown',
    brand: 'HTML',
    brandHtml: 'HTML<span>→ Markdown</span>',
    title: 'HTML to Markdown Converter — Convert HTML to Clean Markdown',
    description:
      'Convert HTML to clean GitHub-flavoured Markdown in your browser. Handles headings, lists, tables, code blocks, links and images — no upload, free.',
    h1: 'HTML to Markdown converter — turn web pages and HTML files into clean Markdown',
    intro:
      'Paste HTML or upload an .html file and get tidy GitHub-flavoured Markdown: headings, bold, italic, strikethrough, nested and task lists, links, images, blockquotes, fenced code blocks with their language and GFM tables with column alignment. Scripts, styles, comments, head content and inline styles are stripped automatically, and everything runs in your browser so nothing is uploaded.',
    steps: [
      'Paste HTML into the box or upload an .html file up to 5 MB — Markdown output appears immediately.',
      'Toggle Keep links or Keep images if you want a cleaner text-only result, and check the counts above the output.',
      'Copy the Markdown or download it as converted.md and paste it into your README, docs or CMS.',
    ],
    faq: [
      { q: 'Which HTML elements are supported?', a: 'Headings h1–h6, paragraphs, strong/b, em/i, del/s, links, images, ordered and unordered lists (including nesting and task-list checkboxes), blockquotes, pre/code blocks with language detection from class="language-…", horizontal rules, definition lists, details/summary and tables with header rows and alignment. Unknown inline tags are simply unwrapped so their text is kept.' },
      { q: 'What happens to scripts, styles and comments?', a: 'The entire head, plus script, style, noscript, svg, iframe, canvas, form controls, templates and comments, are dropped before conversion so they never leak into the Markdown. Inline style attributes are stripped, while class names are ignored except for language-xxx on code blocks.' },
      { q: 'How are tables converted?', a: 'Each table becomes a GitHub-flavoured Markdown table using the first row as the header. Header cells with align="right" or align="center" produce the :---: alignment row, and pipe characters inside cells are escaped. Cells containing line breaks are joined with <br> so the row stays intact.' },
      { q: 'Are links and images optional?', a: 'Yes. Untick Keep links to keep only the anchor text, or untick Keep images to drop image syntax. Unsafe URLs such as javascript: links are always dropped and left as plain text, and images without a source are skipped.' },
      { q: 'Is my HTML uploaded anywhere?', a: 'No. Parsing and conversion use a small HTML parser bundled with the page and run entirely on your device. Nothing is sent to a server, which matters when converting internal dashboards, emails or docs that contain private text.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'markdown-to-html',
    category: 'convert',
    emoji: '📄',
    name: 'Markdown to HTML',
    brand: 'MD',
    brandHtml: 'Markdown<span>→ HTML</span>',
    title: 'Markdown to HTML Converter — Sanitized HTML with Live Preview',
    description:
      'Convert Markdown to sanitized HTML with live preview and XSS protection. Tables, task lists and code blocks supported. Copy or download the HTML — free.',
    h1: 'Markdown to HTML converter — live preview plus XSS-safe, sanitized HTML output',
    intro:
      'Turn Markdown into clean HTML with a live rendered preview and a copy-ready source view. GitHub-flavoured Markdown is supported — tables, task lists, fenced code blocks, blockquotes and strikethrough. Every tag is rebuilt from a strict allowlist after parsing, so raw HTML in your Markdown such as script tags, iframes, onerror attributes and javascript: links is stripped before it reaches the preview or the copied source.',
    steps: [
      'Paste Markdown or upload a .md file up to 2 MB — the preview and HTML source update as you type.',
      'Switch between Preview and HTML source, or click Try XSS test to watch the sanitizer strip scripts, event handlers and javascript: links.',
      'Copy the sanitized HTML or download it as converted.html and paste it into your page or CMS.',
    ],
    faq: [
      { q: 'How does the sanitizer work?', a: 'After parsing, the HTML is re-serialized from scratch: every tag is checked against an allowlist (paragraphs, headings, lists, tables, code, links, images, task checkboxes, details and a few inline tags) and only safe attributes are kept. Script, style, iframe, object, embed, svg, form and similar elements are dropped together with their content, event-handler attributes are removed, and link or image URLs are limited to safe schemes. The badge shows how many tags, attributes and URLs were neutralised.' },
      { q: 'Will my preview match the copied HTML?', a: 'Yes. The preview is an isolated iframe that receives exactly the sanitized HTML you copy or download, so there are no scripts running in the page context and no difference between what you see and what you ship. The iframe is sandboxed so links open safely in a new tab.' },
      { q: 'Which Markdown features are supported?', a: 'GitHub-flavoured Markdown: ATX headings, bold, italic, strikethrough, inline code, fenced and indented code blocks, blockquotes, ordered and unordered lists, task lists with disabled checkboxes, GFM tables with alignment, horizontal rules and autolinked URLs. Raw HTML is accepted but sanitized before output.' },
      { q: 'Can I use the output in a blog, README or email?', a: 'The copied source is an HTML fragment — paste it into a blog template, static site generator partial or docs page. For email newsletters, note that many clients strip classes and style blocks, so keep to simple paragraphs, lists and tables. For a full standalone page, wrap the fragment in your own html/head/body tags.' },
      { q: 'Does any Markdown leave my browser?', a: 'No. Markdown parsing, sanitization and preview rendering all happen locally in your browser; uploaded files are read with the File API and never transmitted.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'toml-to-json',
    category: 'convert',
    emoji: '⚙️',
    name: 'TOML to JSON',
    brand: 'TOML',
    brandHtml: 'TOML<span>to JSON</span>',
    title: 'TOML to JSON Converter — TOML, JSON and YAML Both Ways Online',
    description:
      'Convert TOML to JSON or YAML and back in your browser. Handles Cargo.toml, pyproject.toml, arrays of tables, dates and reports errors with line numbers.',
    h1: 'TOML to JSON converter — convert TOML, JSON and YAML in both directions',
    intro:
      'Convert TOML to JSON or YAML, and convert JSON or YAML back to TOML, all in your browser. The parser follows TOML 1.0: dotted keys, inline tables, arrays of tables such as [[bin]], multi-line strings, numeric formats and dates. Date values stay as ISO date strings in JSON and YAML, JSON null values are skipped with a clear note because TOML has no null type, and syntax errors point to the exact line and column.',
    steps: [
      'Pick a direction — TOML → JSON, TOML → YAML, JSON → TOML or YAML → TOML — and paste your config or upload a file.',
      'Click Load sample for a realistic Cargo.toml or pyproject.toml, then click ⇄ Swap direction to convert the output straight back.',
      'Copy the output or download it as converted.json, converted.yaml or converted.toml.',
    ],
    faq: [
      { q: 'Which TOML features are supported?', a: 'Tables, dotted keys, inline tables, arrays, arrays of tables ([[bin]], [[tool.poetry.source]]), basic, literal and multi-line strings, integers in decimal, hex, octal and binary, floats including inf and nan, booleans, offset and local dates, times and datetimes. Parsing and serialization use the spec-compliant smol-toml library.' },
      { q: 'How are dates represented?', a: 'TOML dates are converted to ISO 8601 strings in JSON and YAML — a local date such as 2024-01-02 stays 2024-01-02, and datetimes keep their offset or Z suffix — because JSON and YAML have no native date literal. Converting back to TOML writes them as strings; if your tool needs real TOML datetime values, adjust those fields after converting.' },
      { q: 'Why is a null field missing from TOML output?', a: 'TOML has no null type. When converting JSON or YAML to TOML, keys whose value is null are skipped and a warning names the path, for example Skipped null value at "legacy". Either delete the key or replace it with an empty string or false, whichever your application expects.' },
      { q: 'Why does TOML need an object at the top level?', a: 'TOML is a document of key/value pairs, so the root must be a table. If your input JSON or YAML is a bare array or scalar, wrap it in an object first, for example { "items": [ ... ] }, and convert again.' },
      { q: 'Is my config file sent to a server?', a: 'No. Parsing, conversion and file reading happen entirely in your browser, so Cargo.toml, pyproject.toml or config files with credentials never leave your device.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'schema-markup-generator',
    category: 'dev',
    emoji: '🧩',
    name: 'Schema Markup Generator',
    brand: 'Schema',
    brandHtml: 'Schema<span>Markup</span>',
    title: 'Schema Markup Generator — JSON-LD for FAQ, Product & Article',
    description:
      'Generate valid JSON-LD schema markup for FAQ, Product, Article, HowTo, Breadcrumb and Organization with field validation and instant copy-ready script tags.',
    h1: 'Schema markup generator — validated JSON-LD for Product, Article, HowTo, Breadcrumb and Organization',
    intro:
      'Fill in a simple form and get ready-to-paste JSON-LD structured data for six of the most useful schema.org types: FAQPage, Product, Article, HowTo, BreadcrumbList and Organization. Each type is validated against the fields Google expects for rich results — required properties, URL format, ISO dates, currency codes, ratings and durations — with clear error messages and practical length tips. Copy the complete script tag or download the .jsonld file.',
    steps: [
      'Choose a schema type — FAQPage, Product, Article, HowTo, BreadcrumbList or Organization — or click Load sample to see a filled example.',
      'Complete the fields or adjust the sample; the JSON-LD, field errors and tips update as you type.',
      'Fix any errors, then copy the ready-to-paste <script> tag or download the .jsonld file and add it to your page.',
    ],
    faq: [
      { q: 'Which schema types can I generate?', a: 'FAQPage with question/answer pairs, Product with price, currency, availability, brand, SKU and optional ratings, Article with headline, images, dates, author and publisher, HowTo with description, total time and ordered steps, BreadcrumbList with names and URLs, and Organization with name, URL, logo, contact email and profile URLs.' },
      { q: 'How is the output validated?', a: 'Each type checks the properties Google requires or recommends for rich results: FAQ needs at least one complete question and answer pair; Product needs a name and either an offer (price plus currency) or aggregate rating; Article needs headline, image, published date, author and publisher; HowTo needs a name and at least one step with a valid ISO 8601 duration; BreadcrumbList needs at least two items with full http(s) URLs; Organization needs a name and URL. Errors block the script tag; tips such as long headlines are shown as warnings.' },
      { q: 'Where do I paste the script tag?', a: 'Anywhere in the page HTML — the head or body both work. The generator wraps the JSON-LD in a <script type="application/ld+json"> tag and escapes < as \\u003c so the markup can never break out of the script element. The structured data must describe content that is actually visible on the page, otherwise Google may ignore it or flag a mismatch.' },
      { q: 'Can I use more than one schema type on a page?', a: 'Yes. Most pages use one primary type — for example Article on a blog post, Product on a product page — and you can add BreadcrumbList or Organization alongside it with separate script tags. Generate each one, then paste both tags into the page.' },
      { q: 'How do I check that Google accepts my markup?', a: 'After deploying, paste the page URL into Google’s Rich Results Test and the Schema Markup Validator. They report which rich result types the page is eligible for and any missing recommended fields. Validation here catches field-level mistakes early, but Google makes the final call.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'ai-robots-txt-generator',
    category: 'dev',
    emoji: '🤖',
    name: 'AI Robots.txt Generator',
    brand: 'AI Robots',
    brandHtml: 'AI<span>Robots.txt</span>',
    title: 'AI Robots.txt Generator — Block GPTBot, ClaudeBot & CCBot',
    description:
      'Generate robots.txt rules to block or allow AI crawlers like GPTBot, ClaudeBot and CCBot, and check what your existing robots.txt lets AI bots access.',
    h1: 'AI robots.txt generator and checker — block or allow GPTBot, ClaudeBot, CCBot and other AI crawlers',
    intro:
      'Decide exactly which AI crawlers may access your site and generate the matching robots.txt rules. The generator covers 16 known AI agents — GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, CCBot, Google-Extended, Bytespider, Amazonbot and more — with one-click presets such as block AI training while keeping AI search. The checker reads an existing robots.txt and shows, bot by bot, whether it is allowed or blocked and which rule matched, using real robots.txt precedence rules.',
    steps: [
      'In Generate, pick a preset such as Block AI training, keep AI search, or set Block / Allow / Default for each crawler individually.',
      'Optionally add your domain for the comment header and your Sitemap URL, then copy or download the generated robots.txt lines.',
      'Switch to Check existing, paste your current robots.txt or load the sample, and review the per-crawler allowed/blocked table and warnings.',
    ],
    faq: [
      { q: 'Which AI crawlers are covered?', a: 'Sixteen: GPTBot, OAI-SearchBot and ChatGPT-User from OpenAI; ClaudeBot, Claude-User, Claude-SearchBot and anthropic-ai from Anthropic; CCBot (Common Crawl); PerplexityBot and Perplexity-User; Google-Extended; Applebot-Extended; Bytespider; Amazonbot; Meta-ExternalAgent; and AI2Bot. Each entry shows the owner and whether the bot is used for model training, AI search indexing or user-triggered fetches.' },
      { q: 'Should I block AI training but keep AI search?', a: 'That is a common policy: block training crawlers such as GPTBot, ClaudeBot, CCBot and Google-Extended, while allowing OAI-SearchBot, Claude-SearchBot, PerplexityBot and ChatGPT-User so your site can still appear in AI answers with links. The Block AI training, keep AI search preset sets exactly that arrangement.' },
      { q: 'How are the rules written and matched?', a: 'Blocked crawlers get a group with User-agent: <token> and Disallow: /, and explicitly allowed ones get Allow: /. When checking, a group naming a specific bot overrides User-agent: *, the longest matching Allow or Disallow pattern wins, and Allow wins ties — the same precedence Google documents. The checker evaluates the root path / for every known AI crawler plus Googlebot and Bingbot.' },
      { q: 'Will blocking AI crawlers hurt my Google rankings?', a: 'Not if you leave Googlebot alone. Googlebot and Bingbot are listed separately in the checker so you can confirm they stay allowed. Google-Extended only controls Gemini and AI training use, not Search; blocking it does not remove pages from Google Search. Avoid a wildcard Disallow: / without explicit Allow groups, because that blocks search engines too — the checker warns when it sees this.' },
      { q: 'Does robots.txt stop AI companies from using my content?', a: 'robots.txt is a voluntary request: OpenAI, Anthropic, Google, Apple and most major crawlers respect it, but some scrapers ignore it, and it cannot undo content already crawled or used for training. Treat it as one layer alongside terms of service, rate limiting and blocking at the firewall or CDN for known bad agents.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'kubernetes-yaml-validator',
    category: 'dev',
    emoji: '☸️',
    name: 'Kubernetes YAML Validator',
    brand: 'K8s YAML',
    brandHtml: 'K8s<span>YAML Validator</span>',
    title: 'Kubernetes YAML Validator — Check Deployment & Service YAML',
    description:
      'Validate Kubernetes YAML in your browser: syntax errors with line numbers, Deployment, Service, Ingress and ConfigMap checks, plus best-practice warnings.',
    h1: 'Kubernetes YAML validator — catch manifest errors before you run kubectl apply',
    intro:
      'Paste a Kubernetes manifest or multi-document YAML file and get fast feedback before deploying. The validator first reports YAML syntax errors with line numbers and columns, then checks each resource — Deployment, StatefulSet, DaemonSet, Pod, Job, CronJob, Service, Ingress, ConfigMap, Secret, Namespace, ServiceAccount and PVC — for missing fields, invalid names, selector and template label mismatches, :latest images, out-of-range ports, bad resource quantities, missing volumes, Service and Ingress backend mismatches, non-base64 Secret data, removed API versions and duplicate resources. Everything runs locally in your browser.',
    steps: [
      'Paste your YAML (use --- between resources) or upload a .yaml file, or click Load valid sample / Load sample with errors.',
      'Read the summary and the per-resource cards: errors in red, warnings in amber, each with the line number and field path.',
      'Fix the errors in your editor, re-validate, and copy the report if you want to share it — then confirm with kubectl apply --dry-run=server.',
    ],
    faq: [
      { q: 'Which Kubernetes kinds are checked?', a: 'Deployment, StatefulSet, DaemonSet, ReplicaSet, Pod, Job, CronJob, Service, Ingress, ConfigMap, Secret, Namespace, ServiceAccount and PersistentVolumeClaim, each with a version-aware check (for example Ingress uses networking.k8s.io/v1 and removed extensions/v1beta1 versions are flagged). Other kinds such as custom resources still get generic apiVersion/metadata checks and are marked as not fully checked.' },
      { q: 'What kind of mistakes does it catch?', a: 'Mismatched selector.matchLabels and pod template labels, missing container names or images, the :latest tag, replicas that are not numbers, container ports outside 1–65535, duplicate or too-long port names, invalid CPU/memory quantities, requests above limits, volumeMounts without a matching volume, Service targetPort or nodePort problems, Ingress missing pathType or pointing at a Service that is not in the file, ConfigMap values that are not strings, Secret data that is not base64, and duplicate kind/namespace/name resources.' },
      { q: 'Does a green result mean the manifest will definitely apply?', a: 'No. This is a heuristic static check, not a kubectl dry-run or a full API server schema — admission webhooks, CRDs, cluster-specific defaults and RBAC are not evaluated. Use it as a fast first pass, then run kubectl apply --dry-run=server or apply to a staging cluster before production.' },
      { q: 'How are multiple resources in one file handled?', a: 'Documents separated by --- are validated independently and shown as separate cards with their starting line. Cross-resource checks such as Service selectors matching workload labels and Ingress backends referencing a Service in the same file work across all documents in the file.' },
      { q: 'Is my manifest uploaded to a server?', a: 'No. Parsing and validation run entirely in your browser, so manifests containing internal hostnames, secret names or registry URLs never leave your device.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'open-graph-generator',
    category: 'dev',
    emoji: '🔗',
    name: 'Open Graph Generator',
    brand: 'Open Graph',
    brandHtml: 'Open<span>Graph</span>',
    title: 'Open Graph Generator — OG Tags & Social Share Preview',
    description:
      'Generate Open Graph and Twitter Card tags, preview how your link looks on X, Discord and Slack, and check image size and text length live in your browser.',
    h1: 'Open Graph generator — build og:* and twitter:* tags with live X, Discord and Slack previews',
    intro:
      'Fill in a title, description, URL and image to get clean Open Graph and Twitter Card tags for your page head. Live previews approximate how the link will look on X, Discord and Slack, so you can spot a missing image or a cut-off title before sharing. The tool validates URLs, warns about long titles and descriptions that get truncated, reads the real pixel size of your og:image in the browser with one click, and copies or downloads the tags ready to paste.',
    steps: [
      'Enter the page title, description, URL and the absolute image URL — optionally add image alt text, site name, locale and X handles.',
      'Press Detect to read the image’s real width and height in your browser, and watch the X, Discord and Slack previews update as you type.',
      'Fix any errors or length tips, then copy the tags or download them as open-graph-tags.html and paste them inside <head>.',
    ],
    faq: [
      { q: 'Which tags does it generate?', a: 'Open Graph tags (og:type, og:site_name, og:title, og:description, og:url, og:image, og:image:width, og:image:height, og:image:alt, og:image:type, og:locale, fb:app_id) followed by Twitter Card tags (twitter:card, twitter:site, twitter:creator, twitter:title, twitter:description, twitter:image, twitter:image:alt). Empty optional fields are skipped and every value is HTML-escaped. twitter:title, description and image fall back to the Open Graph values unless you set a different card value.' },
      { q: 'What size should an og:image be?', a: 'Use a 1200 × 630 px JPG or PNG with a 1.91:1 aspect ratio under about 5 MB, and give it an absolute https URL — relative paths cannot be fetched by social crawlers. The Detect button loads the image in your browser to read its real pixel size and fills in og:image:width and og:image:height; if the image is hotlink-protected or invalid, enter the dimensions manually. Other ratios are flagged because large cards crop them.' },
      { q: 'Do I need Twitter Card tags if I already have Open Graph?', a: 'X falls back to Open Graph tags, but explicit twitter:card and twitter:image remove ambiguity — especially the choice between summary (small square) and summary_large_image (big rectangle) — and twitter:site / twitter:creator credit your handle. This tool writes both sets, so the same snippet works everywhere.' },
      { q: 'How long should the title and description be?', a: 'Aim for 50–60 characters for the title and 110–160 for the description. X cuts titles around 70 characters and descriptions around 125, while Discord shows about 200 characters of description. Slack surfaces the site name and title more prominently. The tool warns when you go over or when the description is too short to fill a card.' },
      { q: 'Why does my link still show the old preview after updating the tags?', a: 'Social platforms cache scraped previews, often for days. After deploying the new tags, re-scrape the URL with the platform’s tool — for example Facebook Sharing Debugger or LinkedIn Post Inspector — or share it with a cache-busting query string to test. X and Slack will refresh their own cache on their schedule, so give it a few tries.' },
      { q: 'How is this different from the Meta Tag Generator?', a: 'The Meta Tag Generator builds a complete head block for search: title, meta description, robots, viewport, canonical plus Open Graph and Twitter tags with a Google result preview. This page focuses only on social sharing: Open Graph and Twitter Card tags, three platform-accurate previews (X, Discord, Slack), image size detection and platform-specific truncation warnings. Use both if you want one full snippet — keep the values consistent.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'cors-checker',
    category: 'network',
    emoji: '🌐',
    name: 'CORS Checker',
    brand: 'CORS Checker',
    brandHtml: 'CORS<span>Checker</span>',
    title: 'CORS Checker — Test Access-Control-Allow-Origin Headers',
    description:
      'Test any API for CORS: send a preflight and GET from your origin, see Access-Control-Allow-* headers, get a clear verdict and Nginx or Express fix snippets.',
    h1: 'CORS checker — see exactly which Access-Control-Allow-* headers your API returns',
    intro:
      'Paste the API URL and the Origin your frontend uses, pick the HTTP method and any custom request headers, and this checker probes the server to show what CORS headers it really returns. For simple requests it sends the actual GET or HEAD with an Origin header; for POST, PUT, PATCH or DELETE it sends only the preflight OPTIONS request, so checking never modifies data. You get a pass/fail verdict, a line-by-line checklist covering origin, methods and allowed headers, the raw Access-Control-* response headers, and ready-to-paste Nginx or Express middleware that fixes the policy for that origin.',
    steps: [
      'Enter the API URL, your frontend origin (scheme + host + port, e.g. https://app.example.com) and the request method.',
      'For JSON bodies or auth headers, list the request header names to test — for example content-type, authorization — then press Check CORS.',
      'Review the checklist and issues, then copy the Nginx or Express snippet and adjust it for your route and whether you send credentials.',
    ],
    faq: [
      { q: 'How does this CORS checker work?', a: 'A Cloudflare edge helper makes the request for you. When the method is POST, PUT, PATCH or DELETE, or when you list custom request headers, it sends an OPTIONS request with Origin, Access-Control-Request-Method and Access-Control-Request-Headers exactly as a browser would. For GET and HEAD it also sends the real request with an Origin header. The response headers are evaluated with browser rules: the origin must match exactly (or be * without credentials), the method must appear in Access-Control-Allow-Methods, and every requested header must appear in Access-Control-Allow-Headers. Preflight must return a 2xx status, usually 204.' },
      { q: 'Why do POST, PUT, PATCH and DELETE only test the preflight?', a: 'Sending the actual write request could create or delete data on a live API. The preflight is what decides whether a browser is allowed to send the real request at all: if OPTIONS fails, the browser never sends the POST. If the preflight passes but your real request still fails, the actual response is missing Access-Control-Allow-Origin — check that your route returns it on success and error responses too.' },
      { q: 'This says CORS is allowed, but my browser still shows a CORS error. Why?', a: 'A server-side probe cannot reproduce everything a browser enforces. Check that the Origin matches exactly (http vs https, www vs apex, port), that you set credentials: include only when the server returns Access-Control-Allow-Credentials: true with an exact origin (never *), and that redirects, cookies, mixed content (https page calling http API) and browser extensions are not involved. Look at the browser Network tab for the failed request — a preflight failure and a missing header on the actual response need different fixes.' },
      { q: 'Why is Access-Control-Allow-Origin: * with credentials rejected?', a: 'The Fetch standard forbids wildcard origins when credentials are included. If you send cookies or use credentials mode, the server must echo the exact request origin (or pick it from an allowlist) and add Vary: Origin so caches do not serve one origin’s header to another. This checker flags the combination because browsers refuse to expose the response.' },
      { q: 'Do I need CORS for server-to-server calls or curl?', a: 'No. CORS is a browser rule for JavaScript reading cross-origin responses; curl, Postman and backend services ignore it. If only your own backend calls the API, you do not need CORS headers at all. You need them when browser JavaScript on a different origin calls the API directly.' },
      { q: 'Which headers trigger a preflight?', a: 'Any method other than GET, HEAD or POST, plus any request header outside the small simple-header set (Accept, Accept-Language, Content-Language, and Content-Type limited to form/text values). Sending Content-Type: application/json or Authorization always triggers a preflight. The preflight response must then include Access-Control-Allow-Headers listing those header names (case-insensitive) — note that * does not cover Authorization when credentials are used.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'sql-to-er-diagram',
    category: 'diagram',
    emoji: '🗺️',
    name: 'SQL to ER Diagram',
    brand: 'SQL ER',
    brandHtml: 'SQL<span>ER</span>',
    title: 'SQL to ER Diagram — Turn CREATE TABLE into an ER Diagram',
    description:
      'Paste SQL CREATE TABLE statements and get an ER diagram with primary keys, foreign key arrows, Mermaid export and SVG download. All in your browser.',
    h1: 'SQL to ER diagram — turn CREATE TABLE DDL into a readable schema map',
    intro:
      'Paste the CREATE TABLE statements of an existing database and get a clean entity-relationship diagram without opening a diagram tool. The parser reads columns, types, primary keys, unique keys, composite keys, inline REFERENCES and table-level FOREIGN KEY constraints (plus ALTER TABLE … ADD FOREIGN KEY), strips comments, and lays tables out left to right with parents before children. Columns named like user_id with no declared foreign key are suggested as dashed links when a matching table exists, and you can export a standalone SVG for docs or copy Mermaid erDiagram code for GitHub, Notion or Mermaid Live.',
    steps: [
      'Paste one or more CREATE TABLE statements (and any ALTER TABLE … ADD FOREIGN KEY lines), or upload a .sql file, or click Load sample.',
      'Check the diagram and the badges: solid arrows are declared foreign keys, dashed arrows are guessed from *_id column names — untick the guess option if you only want declared links.',
      'Press Download SVG for a standalone image, or Copy Mermaid to paste erDiagram source into Markdown, GitHub or Mermaid Live.',
    ],
    faq: [
      { q: 'Which SQL dialects and features are supported?', a: 'Standard CREATE TABLE syntax as used by MySQL, MariaDB, PostgreSQL, SQLite and SQL Server: backtick, double-quoted or bracket-quoted identifiers, schema prefixes such as public.users, column types with arguments (VARCHAR(255), DECIMAL(10,2)), NOT NULL, DEFAULT, UNIQUE, inline PRIMARY KEY and inline REFERENCES, table-level PRIMARY KEY, UNIQUE and FOREIGN KEY … REFERENCES, and ALTER TABLE … ADD FOREIGN KEY / ADD PRIMARY KEY. Index-only lines (KEY, INDEX, FULLTEXT) are ignored because they do not change entities or relationships. Views, functions and stored procedures are not parsed.' },
      { q: 'What do the dashed arrows mean?', a: 'Dashed amber arrows are suggestions, not declared relations. When a column is named like user_id or category_id and the SQL has no foreign key for it, the tool looks for a table named users or categories with an id column and proposes the link. This is handy for legacy schemas that never declared constraints, but naming conventions can be wrong — verify each dashed link before relying on it, or untick “Suggest missing FK links” to hide them completely.' },
      { q: 'How do I export the diagram?', a: 'Download SVG saves a standalone vector file with the tables, keys and arrows; it opens in any browser, Figma, Illustrator or docs tool and stays sharp at any zoom. Copy Mermaid copies erDiagram source that renders on GitHub, GitLab, Notion, Obsidian and Mermaid Live. Hover an arrow in the SVG to see the exact from-column → to-column relation.' },
      { q: 'Why is my table missing, or why did parsing fail?', a: 'The parser needs complete CREATE TABLE statements with balanced parentheses and a column list. A missing closing parenthesis, a table defined only through SELECT INTO, or a dump that uses unsupported vendor extensions (Oracle types, MySQL table partitioning clauses before the column list) shows a specific error with the table name. ALTER TABLE for a table that has not been defined yet is skipped with a warning — put all CREATE TABLE statements first.' },
      { q: 'Does it handle composite primary keys and self-references?', a: 'Yes. Composite primary keys mark each key column as PK, and two foreign keys from the same table to different parents are drawn as separate arrows. A self-referencing foreign key such as categories.parent_id → categories.id is supported and drawn as a loop. Links from a single-column unique key or single-column primary key are marked one-to-one in the Mermaid output; composite-key columns are treated as many-to-one.' },
      { q: 'Is my schema uploaded anywhere?', a: 'No. Parsing, layout and SVG generation all run in your browser tab, so production DDL with internal table names never leaves your device. You can save the page and use it offline after it loads.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'pfx-p12-to-pem',
    category: 'network',
    emoji: '🔐',
    name: 'PFX / P12 to PEM Converter',
    brand: 'PFX to PEM',
    brandHtml: 'PFX<span>→PEM</span>',
    title: 'PFX to PEM Converter — Extract Cert & Key from .pfx/.p12',
    description:
      'Convert a .pfx or .p12 file to PEM in your browser: extract the leaf certificate, RSA private key, CA chain and fullchain. Your password never leaves the device.',
    h1: 'PFX / P12 to PEM converter — extract the certificate, private key and CA chain locally',
    intro:
      'Got a .pfx or .p12 from IIS, a Windows export or a certificate authority, and need PEM files for Nginx, Apache, Docker or a load balancer? Pick the file, type its password and this tool decrypts it in your browser and splits it into separate PEM blocks: the leaf certificate, the unencrypted RSA private key, the CA chain and a combined fullchain ready for Nginx. The leaf is chosen by matching its public key with the private key, the chain is ordered from issuer to root, and certificate details such as subject, issuer, SANs and expiry are shown so you can sanity-check the export. Nothing is uploaded and the password never leaves the page.',
    steps: [
      'Choose or drag in the .pfx / .p12 file, enter its export password (leave empty if the file has none), and press Convert to PEM.',
      'Check the certificate details and expiry, then copy or download the blocks you need — for Nginx usually Fullchain plus Private key.',
      'Delete downloaded PEM files from shared machines and never commit the private key to git.',
    ],
    faq: [
      { q: 'How do I convert a .pfx to PEM?', a: 'Select the .pfx file, type the password that was set when it was exported, and press Convert to PEM. You get four blocks: Certificate (leaf, for SSL_CERTIFICATE), Private key (unencrypted RSA key in PKCS#1 PEM, for SSL_CERTIFICATE_KEY), CA chain (intermediate and root certificates) and Fullchain (leaf followed by the chain). Each block has its own Copy and Download button so you can save only what your server needs.' },
      { q: 'Is it safe to enter my password here?', a: 'Yes — the file is read with the File API and decrypted by node-forge inside this browser tab. There is no upload and no server call. The only network request on the page is loading the page itself; you can even disconnect after it loads and the conversion still works. Still, treat the downloaded private key as a secret: use a trusted computer, avoid shared screens, and delete files you no longer need.' },
      { q: 'Why do I get “Incorrect password”?', a: 'Passwords are case-sensitive, so check Caps Lock and keyboard layout first — especially for exports from Windows or IIS where a copy-paste may include a trailing space. If you did not set a password, leave the field empty. Some files use modern AES-based PKCS#12 encryption or contain ECDSA keys that the browser library cannot decrypt; in that case re-export the certificate or convert it with OpenSSL: openssl pkcs12 -in file.pfx -out bundle.pem -nodes.' },
      { q: 'Which PEM file do I need for Nginx or Apache?', a: 'Nginx: ssl_certificate should point at fullchain.pem (leaf + intermediates) and ssl_certificate_key at the private key. Apache 2.4.8+: SSLCertificateFile fullchain.pem and SSLCertificateKeyFile private-key.pem; older Apache uses SSLCertificateFile for the leaf and SSLCertificateChainFile for chain.pem. Docker, Kubernetes TLS secrets and most load balancers want the private key plus the fullchain. Keep the original .pfx only as a backup on Windows.' },
      { q: 'What key format is exported, and can I encrypt it again?', a: 'The private key is exported as an unencrypted RSA key in PKCS#1 PEM (-----BEGIN RSA PRIVATE KEY-----), which Nginx, Apache, HAProxy and most libraries accept. If you want a passphrase-protected key instead, run openssl pkey -in private-key.pem -aes256 -out private-key-encrypted.pem. Files whose key is ECDSA or whose certificate bags use unsupported PKCS#12 encryption are reported with an error instead of a broken PEM.' },
      { q: 'Does it handle files with multiple certificates or friendly names?', a: 'Yes. A .pfx often contains the leaf certificate, one or more intermediate CA certificates and a root. The tool matches the private key’s public modulus to find the leaf, then orders the remaining certificates from the leaf’s issuer up to a self-signed root, so Fullchain comes out in the right order. Windows friendly names and bag attributes are not part of PEM format, so they are dropped; the subject and issuer fields shown in the Certificate details panel let you identify each certificate.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'json-repair',
    category: 'json',
    emoji: '🩹',
    name: 'JSON Repair',
    brand: 'JSON Repair',
    brandHtml: 'JSON<span>Repair</span>',
    title: 'JSON Repair — Fix Broken JSON Online, Free and Private',
    description:
      'Paste broken JSON and repair it instantly: trailing commas, single quotes, comments, unquoted keys, missing quotes and truncated input. Runs in your browser.',
    h1: 'JSON repair — fix broken JSON from API logs, config files and chat messages',
    intro:
      'Paste JSON that fails to parse and get valid JSON back, with a clear list of what was fixed. The repair pass handles the problems that show up most often in real life: trailing commas, single quotes, JavaScript or Python comments, unquoted keys, smart quotes copied from documents, literal newlines inside strings, Python True/False/None and JS NaN/Infinity values, missing commas between members, and output that was cut off mid-string or mid-object. You can copy the repaired JSON, copy a minified version, or download it as a .json file — everything runs in your browser, so nothing is uploaded.',
    steps: [
      'Paste the broken JSON, load the broken sample, or upload a .json / .txt file.',
      'Read the list of fixes and warnings above the output — anything marked as a warning (for example Python None turned into null, or truncated input closed automatically) deserves a second look.',
      'Copy the repaired JSON or minified JSON, or download repaired.json.',
    ],
    faq: [
      { q: 'Is it safe to paste my broken JSON here?', a: 'Yes. Parsing, repair and formatting all run in this browser tab with JavaScript — there is no upload and no API call. That makes it safe for API responses, config files and logs that contain internal data. You can even disconnect from the network after the page loads.' },
      { q: 'What kinds of broken JSON can it repair?', a: 'Trailing commas in objects and arrays, single-quoted strings, unquoted object keys, JavaScript // and /* */ comments and Python # comments, smart quotes “ ” and ‘ ’, raw newlines and tabs inside strings, missing commas between key-value pairs, Python True/False/None and JS NaN/Infinity, truncated input that stops mid-string or mid-object, ndjson (one object per line), and extra wrappers such as a key=value prefix or a trailing semicolon from a console.log output.' },
      { q: 'What does “truncated input” mean and what happens to it?', a: 'It means the text ends before the JSON is complete — common when a log was cut off or a copy-paste missed the end. The repair closes an open string, closes any open arrays and objects, and turns a dangling key like "name": into "name": null. The fixes list tells you exactly what was closed or added so you can decide whether the result is good enough or you need the full payload.' },
      { q: 'Does it convert JSON5, JSONC or Python dicts?', a: 'It fixes the individual features of those formats rather than claiming full support: comments, trailing commas, unquoted keys and single-quoted strings are all handled. Python dicts work except for tuples and bytes literals, which are not JSON values; True, False and None are converted to true, false and null with a warning in the fixes list.' },
      { q: 'Will repairing change my data?', a: 'Only where the input was not valid JSON to begin with. Strings stay strings, numbers stay numbers, key order is preserved, and duplicate keys are kept as written. Conversions that can lose meaning — NaN or Infinity becoming null, numbers with leading zeros kept as strings — are listed as warnings so you can check them before using the output.' },
      { q: 'Can it repair large files or newline-delimited JSON?', a: 'Yes for typical API payloads and config files — repair is fast for files up to a few megabytes on a normal laptop. Newline-delimited JSON (NDJSON, where each line is its own object) is detected automatically and wrapped into a JSON array. If your file is larger than a few megabytes, repair the part you need or split it first.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'xml-validator',
    category: 'json',
    emoji: '📐',
    name: 'XML Validator',
    brand: 'XML Check',
    brandHtml: 'XML<span>Check</span>',
    title: 'XML Validator — Check XML Well-Formedness Online, Free',
    description:
      'Validate XML in your browser: catch unclosed tags, mismatched closing tags, bad attributes, duplicate attributes and undefined entities with exact line numbers.',
    h1: 'XML validator — find syntax errors in XML with exact line and column numbers',
    intro:
      'Paste an XML document, RSS feed, SOAP envelope or sitemap and check whether it is well-formed. The validator reads the document tag by tag and reports every problem with its line and column: a closing tag that does not match its opener, tags that are never closed, multiple root elements, text outside the root, attribute values without quotes, duplicate attributes, a missing = after an attribute name, a raw < inside an attribute value, a bare & and references to entities that were never defined. Namespace prefixes that are used but never declared are flagged as warnings. A stats panel shows elements, attributes, maximum depth, namespaces and the root element, and you can pretty-print or minify the document while you are there.',
    steps: [
      'Paste your XML, load a valid or broken sample, or upload an .xml file.',
      'Check the error list — click any error to jump to that line in the editor; switch the output pane between Pretty and Minified if you want a clean copy.',
      'Fix the reported lines, then press Copy or Download for the formatted XML.',
    ],
    faq: [
      { q: 'What is the difference between “well-formed” and “valid” XML?', a: 'Well-formed means the document follows the XML syntax rules: one root element, properly nested and closed tags, quoted attribute values, and only defined entities. This validator checks well-formedness plus common namespace mistakes. “Valid” additionally means the document matches a schema such as a DTD, XML Schema (XSD) or Relax NG — that needs the schema file and a different validator.' },
      { q: 'Which errors does this XML validator detect?', a: 'Mismatched closing tags, unclosed tags (reported with the line of the opening tag), multiple root elements, text or content before the root element, invalid tag or attribute names, attributes missing quotes, unquoted spaces in attribute values, duplicate attribute names on the same element, a raw < inside an attribute value, missing = after an attribute name, a bare & and unknown entity names, malformed comments, CDATA sections and processing instructions, and an undeclared namespace prefix as a warning.' },
      { q: 'Does it handle XML namespaces, CDATA and DOCTYPE?', a: 'Yes. XML declarations, comments, CDATA sections, processing instructions and DOCTYPE declarations (including an internal subset) are understood and skipped correctly by the scanner. Namespace-declared prefixes like xmlns:soap and elements such as soap:Envelope are accepted, and a prefix used without a matching xmlns declaration is flagged as a warning because the document will fail in namespace-aware parsers.' },
      { q: 'Why do I get an error for an entity like &nbsp;?', a: 'In XML only five entities are predefined: &amp; &lt; &gt; &quot; &apos;, plus numeric character references like &#160; or &#xA0;. Names such as &nbsp; only exist in HTML. Replace them with a numeric reference or wrap the content in CDATA. If your DOCTYPE internal subset declares the entity, it is accepted.' },
      { q: 'Is my XML uploaded to a server?', a: 'No. The whole validation and formatting runs in your browser tab, so internal feeds, SOAP payloads and sitemaps never leave your device. You can save the page and use it offline.' },
      { q: 'Can it validate a sitemap, RSS feed or SOAP envelope?', a: 'It checks well-formedness for any of them, which is where most real breakage comes from: an unescaped & in a URL, an unclosed <item> or a stray tag. It does not check sitemap XSD rules (like the 50,000 URL limit) or SOAP schema conformance — for those, feed the document to your platform’s validator after it passes here.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'docker-run-to-compose',
    category: 'dev',
    emoji: '🐳',
    name: 'docker run to Compose',
    brand: 'run → compose',
    brandHtml: 'run <span>→ compose</span>',
    title: 'docker run to docker-compose.yml Converter — Free Online',
    description:
      'Paste a docker run command and get a docker-compose.yml: ports, volumes, env vars, networks, restart policy, health checks and more. Runs in your browser.',
    h1: 'docker run to docker-compose.yml — convert any run command into a Compose file',
    intro:
      'Paste a docker run command and get a clean docker-compose.yml ready for docker compose up -d. The converter understands real commands copied from docs, scripts and shell history: multi-line commands with backslashes, $ prompts, quoted arguments, and several commands pasted one after another (each becomes its own service). Ports, volumes, bind mounts and tmpfs, environment variables and env-file, networks, restart policies, resource limits, labels, entrypoint and command arguments, health checks, logging and security options are all translated into the fields Compose expects. Anything that cannot be expressed as a container setting — like --rm, -d or an externally managed network — is called out in a notes list instead of being silently dropped.',
    steps: [
      'Paste one or more docker run commands, or load the nginx sample or the app + database sample.',
      'Check the notes list: it explains skipped flags and things to adjust by hand, like an external network or published ports on the host.',
      'Copy the YAML or download docker-compose.yml, then run docker compose up -d where the file lives.',
    ],
    faq: [
      { q: 'Does the output work with Docker Compose v2?', a: 'Yes. The generated file follows the Compose Specification used by docker compose (v2): no obsolete version: top-level key, ports and volumes quoted so YAML never turns 8080:80 into a number, and command/entrypoint written as lists so quoting survives. You can verify the result locally with docker compose config, which prints the normalised file or points at any mistake.' },
      { q: 'Which docker run flags are converted?', a: 'The common ones: --name, -p/--publish, -e/--env, --env-file, -v/--volume, --mount, --network/--net, --network-alias, --restart, -m/--memory, --cpus, --cpu-shares, -u, -w, -h, -l/--label, --entrypoint, -i, -t, --expose, --cap-add/--cap-drop, --privileged, --read-only, --init, --device, --tmpfs, --dns, --add-host, --security-opt, --sysctl, --ulimit, --userns, --pids-limit, --shm-size, --platform, --pull, --health-cmd, --log-driver/--log-opt, --stop-signal, --stop-timeout, --gpus, --link, --volumes-from, --pid, --ipc, --runtime. A full mapping table is on the page.' },
      { q: 'Why is --rm or -d listed in the notes?', a: 'Compose has no field for --rm: containers started with docker compose up stay in the list after exiting, and docker compose rm cleans them up. -d is already what docker compose up -d does. Detached mode and one-shot container flags do not change the service definition, so they are reported in the notes instead of being invented as YAML.' },
      { q: 'How are multiple docker run commands handled?', a: 'Each command becomes its own service under services:. The service name comes from --name when present (lowercased, with characters like dots or dashes kept only where Compose allows them), otherwise from the image name with a counter. A command with --name api --network appnet references the network appnet and marks it external so Compose attaches to a network you create once with docker network create appnet.' },
      { q: 'What about -v volumes and named volumes?', a: 'Relative and absolute host paths like ./html:/usr/share/nginx/html:ro become short-syntax volumes with the :ro option kept. A bare name like certs:/etc/nginx/certs is kept as short syntax too — Compose treats it as a named volume and creates it automatically. --mount type=bind,source=...,target=...,readonly becomes the equivalent long-syntax entry, including read_only: true.' },
      { q: 'Is my command or any secret in it sent anywhere?', a: 'No. Parsing and YAML generation run entirely in your browser tab. Note that if your docker run command contains -e API_KEY=... values, the generated compose file will contain those values literally — as your original command did. Prefer --env-file or a pass-through -e API_KEY with no value (which the converter keeps as a variable to fill from your shell or .env file) before committing the file to git.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'url-parser',
    category: 'network',
    emoji: '🔎',
    name: 'URL Parser',
    brand: 'URL Parser',
    brandHtml: 'URL<span>Parser</span>',
    title: 'URL Parser — Break Down and Rebuild Any URL Online',
    description:
      'Parse any URL into protocol, host, port, path, query parameters and fragment, decode percent-encoding, and rebuild a clean URL. All in your browser.',
    h1: 'URL parser — inspect protocol, host, path and query parameters, then rebuild a clean URL',
    intro:
      'Paste any URL to see how it is put together. The parser splits it into scheme, username and password, host name, port (and whether that port is the scheme default), origin, path, every query parameter in order, and the fragment. Each parameter is shown three ways: the decoded key and value, exactly as written in the URL, and whether it decoded cleanly. You also get the path split into segments, the decoded fragment, a normalized URL, and warnings for common problems such as a missing scheme, an unencoded space, a malformed percent escape, duplicate parameters or a default port written out explicitly. An edit-and-rebuild panel lets you change any part and get a properly encoded URL back.',
    steps: [
      'Paste a URL into the box or press Load sample — the breakdown updates as you type.',
      'Read the key-value overview, the query parameters table (decoded next to the original form) and any warnings.',
      'To clean a link, edit the scheme, host, port, path, query or fragment in the rebuild panel and copy the rebuilt URL.',
    ],
    faq: [
      { q: 'Does it handle repeated query parameters?', a: 'Yes. Parameters are kept in the order they appear, so ?tag=sale&tag=new&sort=price+asc shows tag twice with its own value each time. Copy query as JSON turns them into an object where repeated keys become arrays, which is how most frameworks read them — but be aware that this loses duplicate ordering if a key repeats three times or has an empty value.' },
      { q: 'Why is a + in my query string turned into a space?', a: 'In the query part of a URL, application/x-www-form-urlencoded data uses + to mean a space, so ?q=a+b becomes a b in the decoded value and the “As written” column keeps a+b. Inside the path, + is a literal plus. If your server expects a literal plus in a query value, it must be written as %2B — that is what the rebuild panel produces when you type a + in a value.' },
      { q: 'What happens if I paste a URL without https://?', a: 'The parser assumes https, parses the rest, and adds a warning that the scheme was added. Protocol-relative URLs like //example.com/path also work the same way. This is convenient for hostnames copied from a browser address bar, but double-check the scheme before using the normalized URL in code or a redirect.' },
      { q: 'What is the normalized URL?', a: 'It is the browser-normalised form of what you typed: scheme and host lowercased, default ports removed (https://example.com:443 becomes https://example.com), Unicode host names converted to punycode, spaces and non-ASCII characters percent-encoded, dot segments in the path resolved, and the fragment kept at the end. Two URLs that differ only in those ways normalise to the same string.' },
      { q: 'Why are there warnings for default ports or credentials in the URL?', a: 'Writing :80 on http or :443 on https changes nothing for browsers and only makes URLs noisy, so it is flagged. A username or password in the URL (user:pass@host) is a security risk because it is visible in logs, browser history and Referer headers, and many HTTP clients refuse to send it; the warning reminds you to check before sharing the link.' },
      { q: 'Is the fragment sent to the server?', a: 'No. Everything after # is processed only by the browser on the client side — servers never see it and proxies do not forward it. That is why SPA routes and anchor links live there while tracking parameters belong in the query string. The parser decodes the fragment too, since single-page apps often encode parameters inside it.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'hmac-generator',
    category: 'dev',
    emoji: '✍️',
    name: 'HMAC Generator',
    brand: 'HMAC',
    brandHtml: 'HMAC<span>signer</span>',
    title: 'HMAC Generator — Compute HMAC-SHA256, SHA1, SHA512 Online',
    description:
      'Generate HMAC signatures with SHA-256, SHA-1, SHA-512, SHA-384 or MD5, verify an existing signature, and copy code snippets. Runs locally in your browser.',
    h1: 'HMAC generator — compute and verify HMAC signatures in your browser',
    intro:
      'Compute an HMAC (hash-based message authentication code) for a message and a secret key, without sending either one anywhere. Pick HMAC-SHA256, SHA-1, SHA-384, SHA-512 or legacy HMAC-MD5, enter the message as UTF-8 text, hex or Base64, enter the key the same way, and get the signature as hex, Base64 and URL-safe Base64. Paste a signature you received from a webhook or API to check whether it matches — the comparison ignores case, spaces and dashes and runs in constant time. Ready-to-paste snippets for Node.js, Python, PHP, Go and Java use the same algorithm and input encoding so server-side verification agrees with what you see here.',
    steps: [
      'Pick the algorithm (HMAC-SHA256 unless your API documentation names another one).',
      'Enter the message and the secret key, choosing UTF-8, hex or Base64 encoding to match how your API signs them — or press Load sample for a webhook-style example.',
      'Copy the hex, Base64 or Base64url signature, or paste the expected signature into the verify box to check it; copy a code snippet to reproduce it in your backend.',
    ],
    faq: [
      { q: 'What is HMAC used for?', a: 'HMAC proves two things: the message was created by someone who knows the shared secret, and it was not changed in transit. It is the standard way webhooks (Stripe, GitHub, Shopify, Slack), API request signing, JWT HS256/384/512, TOTP codes and signed cookies are authenticated. The receiver recomputes the HMAC with its copy of the secret and compares it with the one in the request.' },
      { q: 'Which algorithms are supported, and which should I use?', a: 'HMAC-SHA256 is the default and the right choice for almost everything new. SHA-512 and SHA-384 are used by JWT HS512/HS384 and some financial APIs. SHA-1 and MD5 are included for legacy systems that still require them — both are older hash functions and should not be chosen for new designs. The output length is the hash size: 32 bytes (64 hex characters) for SHA-256, 64 bytes for SHA-512, 20 for SHA-1 and 16 for MD5.' },
      { q: 'Should I send hex, Base64 or Base64url?', a: 'Whatever the receiving API documents. Hex (lowercase by default, tick the uppercase box if needed) is most common in webhook signature headers like X-Hub-Signature-256. Standard Base64 is used by some PHP and Java systems. Base64url replaces + and / with - and _ and drops padding, which makes it safe inside URLs and matches JWT. The verify box accepts any of the three forms, which is handy when you are not sure which one the sender used.' },
      { q: 'Why does my signature not match the server’s?', a: 'Check four things in order: (1) the exact message bytes — a trailing newline, pretty-printed JSON or re-serialised JSON changes the result; sign the raw request body exactly as received; (2) the algorithm name the API expects; (3) the key encoding — if the API gives a Base64 secret, switch the key selector to Base64 bytes instead of treating it as UTF-8 text; (4) the output encoding, hex vs Base64 vs Base64url. Paste the server’s signature into the verify box to test without changing your setup.' },
      { q: 'Is it safe to enter my secret key here?', a: 'The signature is computed inside this browser tab: SHA-1/256/384/512 use the built-in Web Crypto API and HMAC-MD5 is computed in pure JavaScript. No key or message is uploaded or logged. Still, for production secrets it is good practice to use a secret label or a test secret when experimenting, and to clear the box afterwards if you are on a shared computer.' },
      { q: 'How do I reproduce the result in code?', a: 'The snippets panel generates working Node.js, Python, PHP, Go and Java code for the selected algorithm and input encodings. For Node.js: crypto.createHmac(\'sha256\', key).update(message).digest(\'hex\'). Python: hmac.new(key, msg, hashlib.sha256).hexdigest(). For comparing signatures in your own server, use a constant-time compare (crypto.timingSafeEqual in Node, hmac.compare_digest in Python) rather than === to avoid timing leaks.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'openapi-validator',
    category: 'dev',
    emoji: '📋',
    name: 'OpenAPI Validator',
    brand: 'OpenAPI Check',
    brandHtml: 'OpenAPI<span>Check</span>',
    title: 'OpenAPI Validator — Validate OpenAPI 3.x & Swagger 2.0 Specs',
    description:
      'Validate OpenAPI 3.0, 3.1 and Swagger 2.0 YAML or JSON in your browser: structure, responses, parameters, schemas, $refs and an operations report.',
    h1: 'OpenAPI validator — check OpenAPI 3.x and Swagger 2.0 specs before you publish',
    intro:
      'Paste or upload an OpenAPI 3.0, 3.1 or Swagger 2.0 document in YAML or JSON and find structural mistakes before your docs, gateway or SDK generator does. The validator checks the version and info block, servers, security schemes and security requirements, every path and operation, path parameters that must be declared as required and match the template, request body content types, response keys and descriptions, schema types, required property names and array items, duplicate operationIds, and local $ref targets such as #/components/schemas/Order. Errors and warnings come with the JSON pointer path to the exact spot, and a stats panel plus an operations table sum up what the document describes.',
    steps: [
      'Paste your YAML or JSON, load a valid sample or a sample with deliberate errors, or upload a .yaml / .yml / .json file.',
      'Fix every error first — they break tooling. Warnings are usually worth fixing too: missing operationIds, descriptions or unused security schemes.',
      'Copy the validation report or use the operations table to review paths, methods, summaries and tags at a glance.',
    ],
    faq: [
      { q: 'What does this OpenAPI validator check?', a: 'Version and info fields (title, version), servers and their URLs, security schemes and security requirements, paths starting with /, duplicate operationIds, missing responses, invalid response keys, missing response descriptions, path template variables that have no matching required path parameter, parameters missing name or in, request body content types, schema type values, required properties that do not exist in properties, array schemas without items, enum values that are not arrays, and local $ref targets that cannot be resolved. Swagger 2.0 is recognised with its own rules.' },
      { q: 'Is it a replacement for a full OpenAPI linter?', a: 'It catches the structural and reference errors that break Swagger UI, code generators and API gateways, and it runs fully offline with no install. It is not a style linter: it does not enforce things like every operation having a description or tag naming conventions, and it does not validate examples against schemas or enforce XSD-level constraints. Pair it with Spectral or your gateway’s validator for organisation-specific rules.' },
      { q: 'Does it support OpenAPI 3.1?', a: 'Yes. The validator recognises openapi: 3.1.x and accepts the 3.1 changes that affect common documents: the info summary field, JSON Schema 2020-12 type arrays such as type: [string, "null"], and the webhooks section. Some 3.1-only keywords are passed through without extra checks — the report tells you which specification version was detected.' },
      { q: 'Can it validate external $ref files?', a: 'Local references like #/components/schemas/Order and nested pointers such as #/components/schemas/Order/properties/id are resolved and checked; a broken local reference is an error. External references to other files or URLs are reported as warnings and left unresolved, because the other file is not available in this page — bundle the spec into one file (for example with Redocly CLI bundle) if you want them checked.' },
      { q: 'What do the errors and warnings look like?', a: 'Each item shows a message plus the JSON pointer to the exact location, such as /paths/~1orders~1{orderId}/get/parameters or /components/schemas/Order/required. The tilde escaping (~1 for /) is standard JSON pointer. Errors mean the document violates the OpenAPI structure; warnings point at suspicious things that are allowed but often mistakes, like a path template variable that is never used or an operation without operationId or summary.' },
      { q: 'Is my API spec uploaded anywhere?', a: 'No. Parsing the YAML or JSON, validating it and building the report all happen in your browser tab. Internal API specifications, server URLs and schema names stay on your device, so you can check a private or unreleased API safely.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'css-to-tailwind',
    category: 'dev',
    emoji: '🎨',
    name: 'CSS to Tailwind',
    brand: 'Tailwind Convert',
    brandHtml: 'Tailwind<span>Convert</span>',
    title: 'CSS to Tailwind Converter — Convert CSS Rules to Utilities',
    description:
      'Convert CSS rules into Tailwind utility classes in your browser. Covers spacing, flex, grid, colours, radius, shadows, hover, dark mode and media queries.',
    h1: 'CSS to Tailwind converter — turn plain CSS into utility classes',
    intro:
      'Paste plain CSS and get the Tailwind classes that replace it. Each selector is converted separately: layout, spacing, sizing, typography, colours, borders, radius, shadows, opacity, transitions and transforms map to utilities, while :hover, :focus and other pseudo-classes become hover: and focus: variants. Media queries turn into responsive prefixes (sm:, md:, lg:, xl:, 2xl: and max-sm: and friends), and prefers-color-scheme: dark becomes dark:. Declarations without a reliable equivalent are kept as-is and listed next to the rule, so nothing is silently dropped, and selectors that cannot be expressed as one class list are flagged. !important can be written as in Tailwind v3 (!mt-4) or v4 (mt-4!). Everything runs in your browser.',
    steps: [
      'Paste your CSS rules into the box on the left, or press “Load sample” to see how variants and media queries are handled.',
      'Pick the !important style that matches your Tailwind version, then press Convert to Tailwind.',
      'Copy the generated class list for each selector and paste it into your class attribute. Check the “kept as-is” notes for declarations Tailwind has no direct utility for.',
    ],
    faq: [
      { q: 'How does the CSS to Tailwind conversion work?', a: 'The tool parses each CSS rule into its selector and declarations, then maps each declaration to one or more Tailwind utility classes. Selectors with a single simple class become a class list; :hover, :focus, ::before and similar pseudo selectors become Tailwind variants; @media blocks become responsive or state prefixes. Rules it cannot map safely are left untouched and shown in the output so you can finish them by hand.' },
      { q: 'Which CSS properties are supported?', a: 'Common layout and styling properties: display, position and offsets, flex and grid properties, gap, margin and padding (including 2–4 value shorthands collapsed into axis or side classes), width and height, min/max sizes, typography (font size, weight, alignment, line height, letter spacing, text decoration, text transform), colours and backgrounds, borders and border radius, box shadow, opacity, overflow, z-index, outline, cursor, transitions and transforms. Pseudo-elements, :hover/:focus/:active and disabled variants plus min-width and max-width media queries are supported as prefixes.' },
      { q: 'What happens to declarations Tailwind has no utility for?', a: 'They are kept as-is and listed under the rule in the output, and they are counted in the “kept as-is” badge. That way you can see exactly what still needs a custom class, an arbitrary value like p-[18px], or an addition to your tailwind.config file — no code is dropped silently.' },
      { q: 'Should I use prefix or suffix !important?', a: 'Tailwind v3 and earlier use the prefix form: !mt-4. Tailwind v4 moved the important marker to the end: mt-4!. Switch the option above the button to match the version in your project.' },
      { q: 'Does it convert selectors like .card .title or HTML element selectors?', a: 'Only selectors that can be expressed as one element and variant list are converted directly. Descendant or child selectors such as .card .title, tag selectors or attribute selectors are kept as original CSS with a warning, because the right Tailwind answer depends on your markup — you usually apply the classes on the child element or use a group or arbitrary variant instead.' },
      { q: 'Is my CSS uploaded to a server?', a: 'No. Parsing, mapping and formatting all happen in your browser tab. Private stylesheets, internal class names and design tokens stay on your device.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'nginx-config-generator',
    category: 'dev',
    emoji: '⚙️',
    name: 'Nginx Config Generator',
    brand: 'Nginx Config',
    brandHtml: 'Nginx<span>Config</span>',
    title: 'Nginx Config Generator — Reverse Proxy, Static & SPA Blocks',
    description:
      'Generate an nginx server block in your browser: reverse proxy, static site or SPA fallback with HTTPS, HTTP/2, gzip, WebSocket, caching and security headers.',
    h1: 'nginx config generator — reverse proxy, static site and SPA server blocks',
    intro:
      'Describe what nginx should do and get a complete, commented server block you can save and reload. Reverse proxy mode forwards to an app server and can add Host, X-Real-IP, X-Forwarded-For and X-Forwarded-Proto headers, WebSocket upgrade headers with the matching map block, custom timeouts and a client_max_body_size limit. Static mode serves files from a document root with an index list and optional long-lived cache headers for hashed assets. SPA mode adds the try_files fallback to /index.html and keeps index.html uncached so new deploys show up immediately. Every mode can enable HTTPS on port 443 with modern HTTP/2 syntax, an automatic HTTP to HTTPS redirect, TLS 1.2/1.3 settings, gzip and security headers. Inputs are validated and the result is plain text generated in your browser.',
    steps: [
      'Pick a preset — reverse proxy with HTTPS, static site or single-page app — or choose the mode and fill in your domain, upstream address or document root.',
      'Toggle HTTPS, HTTP/2 syntax, redirect, WebSocket, gzip, caching and security headers as needed, then set certificate paths if HTTPS is on.',
      'Copy the config or download the .conf file, save it under /etc/nginx/sites-available/, test it with sudo nginx -t and reload nginx.',
    ],
    faq: [
      { q: 'What does the generated nginx config include?', a: 'A server block with listen directives for IPv4 and IPv6, server_name, your chosen mode (proxy_pass, a static root with index and try_files, or SPA fallback to /index.html), optional WebSocket upgrade map and headers, proxy headers, timeouts, client_max_body_size, gzip settings, long cache headers for static assets, security headers, and a deny rule for dotfiles. With HTTPS enabled it also adds an HTTP server that redirects to HTTPS, an HTTPS server on port 443, certificate paths, session settings and modern TLS protocols and ciphers.' },
      { q: 'Which HTTP/2 syntax should I choose?', a: 'nginx 1.25.1 and newer prefers the separate directive http2 on; inside the server block, which is the default here. Older nginx versions only understand listen 443 ssl http2; — untick “Modern HTTP/2 syntax” if your server runs an older version or your config test complains about http2 on;.' },
      { q: 'How do I use WebSocket with the reverse proxy?', a: 'Tick “WebSocket support”. The generator adds a map block that sets the Connection header to upgrade when the Upgrade header is present (and close otherwise), plus proxy_http_version 1.1 and the Upgrade and Connection proxy headers. Some apps also need a longer proxy_read_timeout, which you can set in the timeout field.' },
      { q: 'Where do the SSL certificate paths come from?', a: 'The default paths follow the Let’s Encrypt / certbot layout: /etc/letsencrypt/live/your-domain/fullchain.pem and privkey.pem. If you use Cloudflare Origin certificates, a custom CA or another ACME client, replace both paths with the real locations on your server. The file is just text — edit it before reloading nginx if your certificates live elsewhere.' },
      { q: 'Does it check my domain, upstream and paths?', a: 'Yes. The domain must look like a hostname (or _ for a catch-all), the upstream must be a valid http:// or https:// address with a port number between 1 and 65535, HTTPS requires both a certificate and a key path, and client_max_body_size and timeouts must use nginx size or time units such as 10m or 60s. Errors are shown above the output instead of generating a broken file.' },
      { q: 'Is the config generated on a server?', a: 'No. The whole generator runs in your browser, so your domain names, upstream addresses and certificate paths never leave your device.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'html-minifier',
    category: 'dev',
    emoji: '🗜️',
    name: 'HTML Minifier',
    brand: 'HTML Minify',
    brandHtml: 'HTML<span>Minify</span>',
    title: 'HTML Minifier & Formatter — Minify HTML, CSS and JS Online',
    description:
      'Minify or beautify HTML, CSS and JavaScript in your browser: safe whitespace collapsing, comment removal, inline style/script trimming and HTML formatting.',
    h1: 'HTML minifier and formatter — shrink or beautify HTML, CSS and JavaScript',
    intro:
      'Shrink HTML, CSS and JavaScript before you ship, or format messy markup so you can read it. The HTML minifier removes comments (keeping IE conditional comments), collapses whitespace between block elements, optionally strips unnecessary attribute quotes, preserves the exact contents of pre and textarea, and can minify inline style blocks, script blocks and JSON-LD data. The JavaScript minifier is token-based: it never touches strings, template literals or regular expressions, keeps license comments that start with /*!, and preserves newlines where automatic semicolon insertion needs them. CSS minification keeps /*! license comments too. Switch the mode to beautify HTML or JavaScript when you need readable, indented output. Everything runs locally in your browser.',
    steps: [
      'Choose what to do: minify HTML, format HTML, minify CSS, minify JavaScript or format JavaScript.',
      'Paste your code or press “Load sample”, then adjust the options — for HTML you can keep comments, remove optional attribute quotes or keep inline CSS and JS untouched.',
      'Press Run and check the size badge, copy the result or download it as a file.',
    ],
    faq: [
      { q: 'Is the HTML minifier safe for my markup?', a: 'It only removes comments and collapses runs of whitespace between block-level elements. Content inside pre and textarea is kept exactly as written, whitespace between inline elements such as spans and links is preserved as a single space, and whitespace inside script and style blocks is handled by the JavaScript and CSS minifiers rather than the HTML pass.' },
      { q: 'What gets minified inside inline style and script tags?', a: 'Style blocks are minified as CSS (comments removed except /*! license comments, whitespace and trailing semicolons trimmed). JavaScript blocks are minified with a token-aware minifier that skips strings, template literals and regular expressions. Script tags with type="application/ld+json" are parsed and re-serialised as compact JSON when valid, which makes schema markup smaller without changing its meaning. You can turn inline minification off if you prefer to keep those blocks untouched.' },
      { q: 'Can minifying JavaScript break my code?', a: 'The JavaScript minifier is deliberately conservative: it only removes comments and unnecessary whitespace, never renames variables or restructures code, leaves strings, template literals and regular expressions intact, and keeps newlines where automatic semicolon insertion could change behaviour (for example after return, or between let a = 1 and let b = 2). Still, review minified output before deploying — if a script relies on unusual constructs, test it in a staging environment first.' },
      { q: 'How much smaller will my HTML get?', a: 'Typical hand-written HTML with comments and indentation shrinks by roughly 15–35%; minified machine output or HTML packed with inline scripts shrinks less. The result header shows the exact before and after sizes and the percentage saved.' },
      { q: 'What is the difference between the HTML minifier and the formatter?', a: 'The minifier removes whitespace and comments to reduce page weight for production. The formatter adds indentation and line breaks so nested structure is easy to read, keeping pre content and raw script/style contents intact. Formatting usually makes a file larger — use it while editing, not in production.' },
      { q: 'Does the tool upload my HTML or JavaScript?', a: 'No. All minification and formatting happens in your browser tab, so templates, inline scripts and JSON-LD data stay on your device — safe for private projects and staging pages.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'json-to-php',
    category: 'json',
    emoji: '🐘',
    name: 'JSON to PHP',
    brand: 'JSON to PHP',
    brandHtml: 'JSON<span>→PHP</span>',
    title: 'JSON to PHP Converter — Associative Arrays & Typed DTO Classes',
    description:
      'Convert JSON to PHP associative arrays or typed classes with fromArray() and toArray(). Infers property types, handles nested objects, nulls and odd keys.',
    h1: 'JSON to PHP converter — associative arrays and typed DTO classes',
    intro:
      'Turn a JSON sample into PHP you can paste straight into a controller, repository or plain script. Array mode produces an associative array literal using short [] syntax (or legacy array() if you prefer) wrapped in $data, keeping keys and order intact. Class mode builds one final class per object with a constructor promoted-property list, inferred types for int, float, string, bool, array and mixed, a docblock for arrays of objects, and static fromArray() / toArray() helpers so you can hydrate from decoded JSON and convert back. Null values become mixed with a null default, integer-like property names and keys with dashes are sanitised into valid identifiers, and you can add declare(strict_types=1) and a namespace. Nothing is uploaded — conversion happens in your browser.',
    steps: [
      'Paste a JSON object or array into the left box, or press “Load sample”.',
      'Choose the output style: a $data associative array, or typed DTO classes with a root class name and optional namespace and strict_types declaration.',
      'Copy the generated PHP or download it as a .php file. Review the warnings for renamed keys or mixed-typed fields.',
    ],
    faq: [
      { q: 'What is the difference between array mode and class mode?', a: 'Array mode outputs a PHP array literal such as $data = [\'id\' => 1, \'name\' => \'Ada\']; — quickest for scripts, configs and APIs that work with decoded JSON directly. Class mode creates one final class per nested object with typed constructor properties plus fromArray() and toArray() methods, which is better for DTOs, frameworks like Laravel or Symfony, and code that benefits from autocompletion and static analysis.' },
      { q: 'How are PHP types inferred from JSON?', a: 'Integers become int, numbers with a decimal point become float, strings become string, true and false become bool, arrays become array (with a @param list type when all elements share a shape), and nested objects become their own class. A field that is null has no observable type in JSON, so it is typed mixed with a default of null (and you can tighten it after seeing your real data).' },
      { q: 'Are PHP keywords and unusual keys handled?', a: 'Keys that are not valid PHP identifiers — containing dashes, spaces, starting with a digit or colliding with reserved words — are converted to safe camelCase property names such as firstName or _123, and warnings explain each rename. The original key names are preserved in fromArray() lookups and toArray() output, so the data round-trips against the same JSON.' },
      { q: 'Which array syntax should I choose?', a: 'Short array syntax [] has been standard since PHP 5.4 and is the default here. Untick the option if you maintain very old legacy code that still prefers array( … ); the output stays functionally identical.' },
      { q: 'Why does a big number become a string in the output?', a: 'JSON numbers larger than PHP_INT_MAX cannot be represented as a native PHP integer, so the converter emits them as strings and notes this. Keep this in mind for 64-bit IDs unless your app handles them with a string or big integer library — PHP integers already cover 64-bit values on modern builds.' },
      { q: 'Is my JSON sent anywhere?', a: 'No. Parsing and code generation happen entirely in your browser tab. Private payloads, customer fields and API responses stay on your device.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'utm-builder',
    category: 'network',
    emoji: '🔗',
    name: 'UTM Builder',
    brand: 'UTM Builder',
    brandHtml: 'UTM<span>Builder</span>',
    title: 'UTM Builder — Create GA4 Campaign Tracking Links with Presets',
    description:
      'Build UTM tracking links in your browser: set source, medium, campaign, term and content, catch typos early and save presets for repeat campaigns.',
    h1: 'UTM builder — create clean campaign tracking links for GA4 and ads',
    intro:
      'Build a campaign URL with utm_source, utm_medium, utm_campaign, utm_term and utm_content without hand-editing query strings. Enter the destination page and the tool produces a properly encoded link, keeps existing non-UTM query parameters and the hash fragment, replaces any old UTM values instead of duplicating them, and turns spaces into %20 so analytics reports do not show plus signs. Live warnings catch the usual mistakes: missing source, medium or campaign, uppercase letters or spaces that split the same channel into several rows in GA4, and a URL pasted into utm_source. Save named presets for recurring campaigns such as a weekly newsletter or a partner link — they are stored only in this browser. A parameter table explains what each field means while you fill it in.',
    steps: [
      'Paste the destination URL and fill in utm_source, utm_medium and utm_campaign — utm_term and utm_content are optional for paid keywords and split tests.',
      'Read the warnings: fix uppercase letters, spaces or missing core parameters, or tick “Lowercase all values” to normalise them in one click.',
      'Copy the tagged URL, optionally save it as a preset, and set the same URL as the link in your email, ad or social post.',
    ],
    faq: [
      { q: 'Which UTM parameters are required?', a: 'Google Analytics needs at least utm_source, utm_medium and utm_campaign for a campaign to be grouped correctly. utm_term is used for paid search keywords and utm_content for A/B tests or differentiating two links in the same email or ad. The builder still produces a link with only some fields filled, but warns you which of the three required ones is missing.' },
      { q: 'Why does case and spacing matter in UTM values?', a: 'GA4 treats Google, google and GOOGLE as three different sources, and “spring sale” and “spring_sale” as two different campaigns. The tool warns when values contain uppercase letters or spaces, and the lowercase option trims and lowercases every value before building the URL. Spaces are always percent-encoded as %20 rather than plus signs, which is safer for analytics tools.' },
      { q: 'What happens to query parameters already in the URL?', a: 'They are kept by default (for example ?plan=pro stays alongside the UTM parameters), and existing UTM parameters are replaced with the new values instead of duplicated. Untick “Keep existing non-UTM query parameters” if you want a clean link with only your UTM fields.' },
      { q: 'Where are my saved presets stored?', a: 'In your browser’s localStorage under this site only. They never leave your device and are not synced between browsers or devices — clearing site data removes them. Each preset saves the destination URL, all UTM fields and the lowercase / keep-parameters options.' },
      { q: 'Do UTM links work on internal links or redirects?', a: 'UTMs are for external campaigns: putting them on internal links overwrites the original source of a visit, and on redirects they can be lost unless the redirect is on the same domain. Use them on emails, ads, social posts, partner links and QR codes, and make sure your landing page does not strip or rewrite the query string.' },
      { q: 'Is the link built on a server?', a: 'No. The URL is assembled in your browser tab, so campaign names, partner links and unpublished landing pages never leave your device.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: 'html-to-jsx',
    category: 'dev',
    emoji: '⚛️',
    name: 'HTML to JSX',
    brand: 'HTML to JSX',
    brandHtml: 'HTML<span>→JSX</span>',
    title: 'HTML to JSX Converter — Turn HTML into React Components Online',
    description:
      'Convert HTML to React JSX in your browser: className, htmlFor, style objects, arrow-function events, self-closing tags, fragments and component wrapper.',
    h1: 'HTML to JSX converter — turn HTML markup into React components',
    intro:
      'Paste HTML and get JSX ready for a React component. The converter renames attributes that differ in JSX — class to className, for to htmlFor, tabindex to tabIndex, maxlength to maxLength and the rest — while leaving data-* and aria-* attributes untouched. Inline style strings become style objects with camelCased properties (vendor prefixes become WebkitTransform, msTransform and so on). Inline event handlers such as onclick become arrow functions on onClick, void elements like img, br and input are self-closed, comments become {/* */}, braces in text are escaped as HTML entities, and multiple top-level nodes get wrapped in a fragment. Inline script and style blocks move into dangerouslySetInnerHTML with a warning, and input value without an onChange becomes defaultValue. Tick the wrapper option to get a ready export default function component.',
    steps: [
      'Paste your HTML into the left box, or press “Load sample”.',
      'Keep or disable the function component wrapper and set a component name, then press Convert to JSX.',
      'Review the warnings (inline scripts, renamed inputs, unclosed tags) and copy or download the .jsx file.',
    ],
    faq: [
      { q: 'Which HTML attributes are renamed for React?', a: 'class becomes className, for becomes htmlFor, tabindex becomes tabIndex, maxlength and minlength become maxLength and minLength, readonly becomes readOnly, autofocus becomes autoFocus, autocomplete becomes autoComplete, colspan and rowspan become colSpan and rowSpan, contenteditable becomes contentEditable, srcset becomes srcSet, crossorigin becomes crossOrigin, novalidate becomes noValidate, playsinline becomes playsInline and several more. SVG attributes like stroke-width become strokeWidth. data-* and aria-* names are kept exactly as written, as React expects.' },
      { q: 'What happens to inline style and event handler attributes?', a: 'A style attribute like style="color: red; font-size: 14px" becomes style={{ color: \'red\', fontSize: \'14px\' }} with camelCased CSS properties, including vendor prefixes such as WebkitTransform and custom properties like \'--brand\'. An inline handler such as onclick="doThing()" becomes onClick={() => { doThing() }} so you can then move the body into a named function. HTML event names like onkeydown are mapped to their React camelCase equivalents.' },
      { q: 'How are void elements, comments and braces handled?', a: 'Void elements (img, br, input, hr, meta, link and friends) and empty elements are self-closed with a space before the slash, as JSX requires. HTML comments become JSX comments {/* ... */}, and a doctype is dropped with a warning because JSX files do not use one. Literal { and } characters in text are escaped as HTML entities so they are not parsed as JavaScript expressions.' },
      { q: 'Why is my input value renamed to defaultValue?', a: 'In React, an input with a value prop but no onChange handler is treated as read-only and triggers a console warning. When the HTML input has value but no onchange or oninput, the converter emits defaultValue instead and adds a warning; add an onChange handler if you actually want a controlled input.' },
      { q: 'What does the function component wrapper do?', a: 'With the wrapper enabled, the JSX is placed inside export default function YourName() { return ( … ); } with proper indentation. The component name must be PascalCase — invalid names fall back to Component with a warning. Leave the wrapper off if you only need the JSX fragment to paste into an existing component.' },
      { q: 'Is my HTML uploaded anywhere?', a: 'No. Parsing and conversion run entirely in your browser, so private templates, internal components and markup with customer data stay on your device.' },
    ],
    updated: '2026-12-24',
  },
  {
    slug: "sql-to-json",
    category: "convert",
    emoji: "🗄️",
    name: "SQL to JSON",
    brand: "SQL to JSON",
    brandHtml: "SQL<span>→JSON</span>",
    title: "SQL to JSON Converter — Turn INSERT Statements into JSON Rows",
    description: "Convert SQL CREATE TABLE and INSERT statements into JSON rows in your browser. Multi-row inserts, NULLs, escapes and multiple tables supported.",
    h1: "SQL to JSON converter — turn INSERT statements into clean JSON rows",
    intro: "Paste SQL containing CREATE TABLE and INSERT INTO statements and get a JSON array of row objects. Column names come from the INSERT column list first, then from CREATE TABLE, so INSERT INTO users (id, name) VALUES (1, 'Ada'); produces an array with id and name keys. Multi-row inserts, quoted strings with doubled quotes or backslash escapes, newline escapes, NULL, TRUE and FALSE, negative and decimal numbers, comments, backtick or double-quote identifiers and ON CONFLICT / ON DUPLICATE KEY tails are handled. With several tables the output is one object keyed by table name, and a switch returns arrays of values instead of objects. Warnings tell you when generic column names had to be invented or when the number of values does not match the column list.",
    steps: [
      "Paste your SQL — at least one INSERT INTO … VALUES statement, plus CREATE TABLE if you want real column names when the INSERT omits them.",
      "Pick array-of-objects or array-of-values output and keep or turn off pretty-printing to match your API payload or test fixture format.",
      "Check the warnings (generic column names, mismatched value counts, skipped statements) and copy the JSON or download data.json.",
    ],
    faq: [
      { q: "Can it convert INSERT statements that have no column list?", a: "Yes. When INSERT INTO items VALUES (1, 'Mug') has no column list, the converter uses the column order from a matching CREATE TABLE statement. If there is no CREATE TABLE either, it falls back to generic keys column1, column2 and so on, and warns you so you can rename them." },
      { q: "How are NULL, booleans and numbers converted?", a: "NULL becomes JSON null, TRUE and FALSE become true and false, and unquoted integers or decimals become JSON numbers. Values wrapped in quotes stay strings, so '42' is kept as text, which matches how SQL stores character columns." },
      { q: "What happens when the SQL contains several tables?", a: "Each table becomes a key in one JSON object, for example {\"customers\": [...], \"orders\": [...]}. If only one table has INSERT rows, the output is the plain array of rows for that table." },
      { q: "Does it work with MySQL, PostgreSQL and SQLite dumps?", a: "The parser understands backtick, double-quote and bracketed identifiers, single-quoted strings with '' or backslash escapes, --, # and /* */ comments, multi-row VALUES lists and ON CONFLICT / ON DUPLICATE KEY / RETURNING tails. It only converts CREATE TABLE and INSERT statements; SELECT, UPDATE, SET and other statements are skipped with a note." },
      { q: "Can it read INSERT INTO … SELECT or stored procedure calls?", a: "No. Only literal VALUES tuples are converted, because INSERT … SELECT needs a database to know the resulting rows. Export the rows as INSERT statements first, then paste them here." },
      { q: "Is my SQL uploaded anywhere?", a: "No. Parsing and JSON generation run entirely in your browser tab, so schemas, customer rows and credentials inside sample data never leave your device." },
    ],
    updated: '2026-12-24',
  },
  {
    slug: "iam-policy-generator",
    category: "dev",
    emoji: "🛡️",
    name: "IAM Policy Generator",
    brand: "IAM Policy",
    brandHtml: "IAM<span>Policy</span>",
    title: "AWS IAM Policy Generator — Build Least-Privilege JSON Policies",
    description: "Build AWS IAM policies in your browser: pick a service, tick actions, scope resource ARNs, add conditions and get valid JSON with least-privilege warnings.",
    h1: "AWS IAM policy generator — least-privilege JSON policies without hand-typing ARNs",
    intro: "Build an AWS IAM policy document by pointing and clicking instead of memorising action names and ARN formats. For each statement choose Allow or Deny, pick a service such as S3, DynamoDB, Lambda, CloudWatch Logs, EC2, SQS, Secrets Manager or KMS, tick only the actions the task needs, then paste or generate the resource ARNs — each service shows the exact ARN pattern it expects and a one-click template. Add an optional condition such as aws:SecureTransport with Bool, aws:SourceIp with IpAddress or aws:PrincipalArn with ArnLike. The output is a Version 2012-10-17 policy with single values collapsed to strings, ready for the IAM JSON editor. Built-in checks flag wildcard actions like s3:*, Resource \"*\", placeholder account IDs, unknown action names and duplicate statements, and ready-made presets cover common read-only and logging roles.",
    steps: [
      "Start from a preset or add a statement: choose Allow or Deny, then pick the AWS service and tick the actions you need.",
      "Set the resource ARNs (use the template button for the correct format) and optionally add a condition such as aws:SecureTransport = true.",
      "Review the least-privilege warnings, then copy the policy or download iam-policy.json and paste it into IAM.",
    ],
    faq: [
      { q: "Should I use wildcard actions like s3:* or Resource \"*\"?", a: "Only when the action has no resource-level permissions, such as many EC2 Describe calls or logs:CreateLogGroup, which must use \"*\". The generator warns whenever a wildcard or Resource \"*\" appears so you can decide consciously; for data access, listing exact actions and scoping to a bucket or table ARN is safer." },
      { q: "How do conditions appear in the generated policy?", a: "A condition becomes a standard Condition block: the operator you pick contains the condition key and its values, for example Bool with aws:SecureTransport set to false to deny plain HTTP requests. Bool values are lowercased automatically, and you can separate several values with commas." },
      { q: "What do the resource ARN templates look like?", a: "Each service shows its usual ARN shape, for example arn:aws:s3:::my-bucket/* for objects, arn:aws:dynamodb:region:account:table/name for a DynamoDB table or arn:aws:lambda:region:account:function:name for a function. The Insert ARN template button fills in an example you replace with your own bucket, table or account ID." },
      { q: "Does it know which actions exist in AWS?", a: "It ships with a curated catalog of the most common actions for 18 services and checks the format service:Action. An action that is not in the catalog still goes into the policy but triggers a warning to verify the exact name in the AWS Service Authorization Reference, because AWS action names change over time." },
      { q: "Can I build multi-statement policies?", a: "Yes. Add as many statements as you need, mix Allow and Deny, and include both Allow and an explicit Deny for the same actions with different conditions — a common pattern for requiring HTTPS or blocking requests from outside a VPC. Duplicate statements are flagged so you can remove them." },
      { q: "Is the policy applied to my AWS account automatically?", a: "No. The tool only generates JSON in your browser; nothing is sent to AWS and no credentials are needed. Review the policy, attach it to a role, user or bucket in the IAM console and test it with the IAM Policy Simulator before production." },
    ],
    updated: '2026-12-24',
  },
  {
    slug: "hreflang-generator",
    category: "dev",
    emoji: "🌐",
    name: "Hreflang Generator",
    brand: "Hreflang",
    brandHtml: "Hreflang<span>Generator</span>",
    title: "Hreflang Generator & Checker — SEO Tags and Sitemap XML",
    description: "Generate hreflang link tags and sitemap xhtml:link blocks, auto-add x-default and check pasted tags for duplicate languages, relative URLs and missing self-references.",
    h1: "Hreflang generator and checker — correct alternate-language tags in seconds",
    intro: "Generate the alternate-language annotations for a multilingual site without hand-writing them for every page. Add one row per language with its BCP 47 code — en, en-US, zh-CN, es-419, x-default and dozens more are suggested as you type — and the absolute URL of that version. The generator adds the required self-referencing tag for each page, appends an x-default fallback (pointing at the first row, any row you choose, or omitted if you prefer), and flags mistakes before you deploy: duplicate language codes, invalid codes such as “French” or uppercase regions in the wrong place, relative or malformed URLs, http links, rows that reuse the same URL for two languages and a missing self-reference for the page URL you enter. Copy the link tags for the head section or switch to the sitemap output, which lists every page as a url entry with all xhtml:link alternates. A checker tab validates tags pasted from a live page.",
    steps: [
      "Add a row for every language version: a code like en, es or ja and the full https:// URL of that page.",
      "Choose what x-default should point to (or turn it off) and optionally paste the current page URL to check the self-referencing tag.",
      "Copy the <link rel=\"alternate\"> tags into the head of every language page, or switch the output to sitemap XML — fix anything listed in the warnings first.",
    ],
    faq: [
      { q: "What is hreflang and when do I need it?", a: "hreflang tells Google which language or region a page is for and which other URLs are translations of the same content. It matters as soon as a site has more than one language or region version, such as /en/ and /es/ pages, so search results show the version that matches the visitor instead of treating the pages as duplicates." },
      { q: "Why does x-default matter?", a: "x-default marks the page to show when no other language matches the visitor, for example an English page for someone searching in a language you do not offer. The generator adds it automatically and points it at the first language row unless you pick another row or disable it." },
      { q: "What does “self-referencing hreflang” mean?", a: "Every page in the language set must include a tag pointing at itself in addition to all the other languages. If the page you enter as “this page URL” is not among the rows, the checker warns you, because a missing self-reference is one of the most common reasons Google ignores a whole hreflang set." },
      { q: "Should hreflang tags go in the HTML head or the sitemap?", a: "Both work. HTML link tags in the head of every page are the most common option; the sitemap form with xhtml:link elements is useful for large sites or when you cannot edit templates. Do not mix conflicting sets — pick one method per site and make sure every version lists all the others." },
      { q: "What mistakes does the checker catch?", a: "Duplicate language codes, invalid or misspelled codes, codes in the wrong case, relative URLs such as /de/, invalid URLs, http links, the same URL claimed for two languages, more than one x-default, missing x-default, multiple hosts across the set and a missing self-referencing tag when you provide the page URL." },
      { q: "Is my URL list sent to a server?", a: "No. Tag generation, sitemap output and checking all run in your browser, so staging domains and unpublished URLs stay private." },
    ],
    updated: '2026-12-24',
  },
  {
    slug: "postman-to-curl",
    category: "dev",
    emoji: "🌀",
    name: "Postman to cURL",
    brand: "Postman to cURL",
    brandHtml: "Postman<span>→cURL</span>",
    title: "Postman to cURL Converter — Collection or Raw HTTP to cURL",
    description: "Convert Postman collections, single requests or raw HTTP into copy-ready curl commands: headers, auth, JSON, form-data, GraphQL and bash or cmd quoting.",
    h1: "Postman to cURL converter — from exported collection to curl in one paste",
    intro: "Turn a Postman collection or a single request into curl commands you can paste into a terminal, a README or a CI script. Paste the JSON you exported from Postman and the converter walks folders recursively, one command per request, naming each with its folder path. It maps methods and headers, bearer, basic and API-key auth (inherited from the collection or overridden per folder or request), and every common body mode: raw JSON, x-www-form-urlencoded as --data-urlencode, form-data with files as -F key=@path and GraphQL as a JSON payload. Collection variables replace {{placeholders}} anywhere in the URL, headers or body, and anything still unresolved is listed in a warning. Query strings built from Postman’s URL object are reassembled. You can also paste a raw HTTP request — request line, Host header, headers and body — to get the equivalent curl, with POSIX single-quote escaping for bash or double quotes for Windows cmd, multiline or one line.",
    steps: [
      "Choose Postman JSON or Raw HTTP request, then paste the exported collection, a single request or a raw HTTP message.",
      "Pick bash or Windows cmd and keep or turn off line continuations; unresolved {{variables}} are highlighted under the output.",
      "Copy the curl command, or download requests.sh / requests.bat to save all generated commands.",
    ],
    faq: [
      { q: "Does it work with exported Postman collections?", a: "Yes, collection format v2.1 and v2.0. Folders are traversed recursively, every request becomes one curl command named after its folder path, and collection, folder and request-level auth or headers are respected. A single Postman request object with method, url, header and body fields works too." },
      { q: "How are {{variables}} in the collection handled?", a: "Variables defined in the collection’s variable list are substituted into the URL, headers and body. Variables that only exist in a Postman environment (or are otherwise undefined) are left as {{name}} and listed in a warning, so you can replace them with shell variables or real values before running." },
      { q: "How are different request bodies converted?", a: "Raw JSON becomes --data-raw with a Content-Type: application/json header added if missing. Form-urlencoded pairs become --data-urlencode key=value with the matching Content-Type header. Form-data becomes -F key=value, and file fields become -F key=@/path/to/file. GraphQL bodies are serialised to a JSON query/variables payload." },
      { q: "Can it convert a raw HTTP request I copied from DevTools or a log?", a: "Yes. Paste the request starting with a line such as POST /api/login HTTP/1.1 and a Host header; the tool builds the full URL, assumes https unless the host uses port 80 or 8080, converts headers, and turns an x-www-form-urlencoded body into --data-urlencode pairs or keeps any other body as --data-raw. A full URL in the request line is used as-is." },
      { q: "Why bash or Windows cmd — what changes?", a: "Bash and zsh use single quotes, which need no escaping for JSON, and $’…’ for bodies containing newlines; Windows cmd uses double quotes with escaped inner quotes and ^ as the line-continuation character. Pick the shell you will actually run the command in." },
      { q: "Is my Postman data uploaded to a server?", a: "No. Parsing and curl generation happen in your browser; API keys, tokens and request bodies never leave your device." },
    ],
    updated: '2026-12-24',
  },
  {
    slug: "graphql-formatter",
    category: "dev",
    emoji: "🟣",
    name: "GraphQL Formatter",
    brand: "GraphQL",
    brandHtml: "GraphQL<span>Formatter</span>",
    title: "GraphQL Formatter & Validator — Pretty-Print and Check Queries",
    description: "Format, minify and validate GraphQL queries in your browser: indentation, arguments, directives, fragments and clear syntax errors with line and column.",
    h1: "GraphQL formatter and validator — readable queries with instant syntax checks",
    intro: "Paste a GraphQL query, mutation, subscription or fragment — including a minified one-liner from a network tab — and get it back neatly indented, with one field per line, readable arguments and nested input objects, aliases such as viewer: user kept on one line, directives like @include attached to their field, inline fragments (... on Admin) and fragment spreads preserved, variable definitions and defaults formatted, long argument lists wrapped one per line, and comments kept. Before formatting, a built-in syntax checker reports the exact line and column for the usual mistakes: a missing selection set after an operation, unbalanced braces or brackets, an empty selection set {}, unterminated strings, a missing value after a colon, a stray $ or @, an unknown fragment spread, duplicate operation names and mixed anonymous and named operations. Switch to Minify to collapse the same query into a single line with commas and comments removed.",
    steps: [
      "Paste your GraphQL into the input box, or press Load sample to try a query with variables, directives and a fragment.",
      "Fix any syntax error listed with its line and column — the formatted query appears as soon as the document is valid.",
      "Choose 2 or 4 space indentation, copy the result or download query.graphql; use the Minify tab for a one-line version.",
    ],
    faq: [
      { q: "Does the formatter handle mutations, subscriptions and fragments?", a: "Yes. Named and anonymous operations, mutations, subscriptions, fragment definitions, inline fragments (... on Type), fragment spreads (...Name), aliases, arguments, directives, default variable values, lists and nested input objects are all formatted and counted in the summary chips above the output." },
      { q: "What syntax errors does the validator catch?", a: "Unterminated strings and block strings, unexpected characters, missing selection sets after query/mutation/subscription, unbalanced braces, parentheses or brackets, empty selection sets, a colon without a value, $ without a variable name, @ without a directive name, inline fragments without a type, unknown fragment spreads, malformed variable definitions and stray tokens at the top level. Each error includes the line and column." },
      { q: "Does formatting change how the query behaves?", a: "No. GraphQL treats commas and most whitespace as insignificant, and formatting only rearranges layout and adds optional commas in argument lists. Aliases, arguments, variable names, directives, string values and field order are left exactly as written; comments stay on their own lines." },
      { q: "What does the Minify tab do?", a: "Minify removes comments, optional commas and unnecessary whitespace, producing a single-line query suitable for a URL parameter, log line or embedded script. It runs the same syntax check first, so invalid queries are rejected with the same line and column message." },
      { q: "Does it validate against my schema or run the query?", a: "No. It performs a full syntax check and structural hints such as duplicate operation names and unknown fragment spreads, but it has no schema, so it cannot tell whether a field exists or whether arguments match your types. Run the formatted query in GraphiQL, Apollo Explorer or your API to validate against the schema." },
      { q: "Is my query sent anywhere?", a: "No. Tokenising, validation and formatting happen entirely in your browser, so internal fields and variables stay on your device." },
    ],
    updated: '2026-12-24',
  },
  {
    slug: "gitignore-generator",
    category: "dev",
    emoji: "📄",
    name: "Gitignore Generator",
    brand: "Gitignore & Dockerfile",
    brandHtml: "Gitignore<span>&amp; Dockerfile</span>",
    title: "Gitignore & Dockerfile Generator — Templates for Any Stack",
    description: "Generate .gitignore files for 31 stacks, tools and editors, plus multi-stage Dockerfile and .dockerignore templates for Node, Next.js, Python, Go, Java and more.",
    h1: "Gitignore and Dockerfile generator — sensible templates for your next project",
    intro: "Start a repository with a clean .gitignore and a production-shaped Dockerfile instead of copying stale snippets from blog posts. The .gitignore builder groups 31 templates — Node.js, Next.js, Astro, Vite, Python, Django, Go, Rust, Java, Gradle, Kotlin, Ruby, Rails, PHP, Laravel, .NET, C/C++, Dart and Flutter, Swift and Xcode, Unity, Terraform, environment and secrets, logs, Docker overrides, VS Code, JetBrains, Vim, Neovim, Sublime, macOS, Windows and Linux — and merges the ones you select into one file with headers, removing duplicate patterns so the result stays tidy. The Dockerfile tab generates multi-stage templates for Node.js apps, Next.js standalone output, Astro or static sites on nginx, Python with pip, Go on distroless, Maven-built Java jars, Rust release binaries and PHP with Apache, with ports, node version, npm/pnpm/yarn or binary name configurable, a non-root runtime user and a matching .dockerignore that keeps node_modules, .git and env files out of the build context.",
    steps: [
      "In the .gitignore tab, toggle the stack, tool and editor templates you use — the merged file with duplicate patterns removed updates instantly.",
      "Open the Dockerfile tab, choose your stack, expose port, package manager or version tags, then read the notes under the output.",
      "Copy or download .gitignore, Dockerfile and .dockerignore, and adjust the starting CMD or build paths to match your project.",
    ],
    faq: [
      { q: "How are several .gitignore templates merged?", a: "Each selected template contributes its patterns under a comment header, in the catalog’s order. A pattern already written by an earlier template is skipped, so enabling both Node.js and Python does not repeat dist/ or .DS_Store twice. Negated rules such as !.vscode/extensions.json and !.env.example are kept with their parent group so the un-ignore still works." },
      { q: "Which stacks does the Dockerfile generator support?", a: "Node.js apps, Next.js with standalone output, Astro or static sites served by nginx, Python with pip, Go compiled into a distroless nonroot image, Java built with Maven and run on a JRE, Rust release binaries and PHP 8.3 with Apache. Every template is multi-stage where it matters and runs as a non-root user unless the base image already does." },
      { q: "Why does the Next.js Dockerfile need output: \"standalone\"?", a: "Standalone output makes Next.js copy only the server files and dependencies the app actually needs into .next/standalone, which lets the runtime stage start with node server.js without installing node_modules. Without that setting the build will not produce the standalone directory the Dockerfile copies, so enable it in next.config.js first." },
      { q: "What is in the generated .dockerignore?", a: "Common noise such as .git, .gitignore, .DS_Store, logs and .env files, plus stack-specific folders — node_modules, dist, .next and coverage for Node.js, __pycache__ and .venv for Python, target for Rust or Java, vendor for PHP or Go. Keeping those out makes builds faster and avoids baking local config or secrets into image layers." },
      { q: "Should I commit these files as-is?", a: "They are reviewed starting points. Pin exact base image versions or digests for reproducible builds, change the final CMD in the Node.js template if your entry file is not server.js, add PHP extensions with docker-php-ext-install if needed, and add builder stages for native dependencies. The notes under each output list the assumptions the template makes." },
      { q: "Is anything uploaded while generating?", a: "No. Template selection, merging and Dockerfile generation all run in your browser; nothing is saved or sent anywhere." },
    ],
    updated: '2026-12-24',
  },
    {
    "slug": "json-to-java",
    "category": "json",
    "emoji": "☕",
    "name": "JSON to Java",
    "brand": "JSON to Java",
    "brandHtml": "JSON<span>→Java</span>",
    "title": "JSON to Java POJO Generator — Records, Classes & Lombok",
    "description": "Convert JSON to Java records, POJO classes with getters and setters, or Lombok @Data classes. Handles nested objects, lists, nulls and Jackson annotations.",
    "h1": "JSON to Java converter — records, POJOs and Lombok classes",
    "intro": "Turn a JSON sample into Java classes you can paste into a Spring controller, a DTO package or a plain project. Choose the output style: a compact Java 16+ record per object, a plain class with a no-arg constructor plus getters and setters, or a Lombok class annotated with @Data, @NoArgsConstructor, @AllArgsConstructor and optionally @Builder. Type inference maps whole numbers to Integer or int, larger ones to Long, decimals to Double or BigDecimal, strings to String, arrays to List<T>, and nested objects to their own class named after the key (orders → Order, addresses → Address). Null-only and mixed-type fields fall back to Object and are listed as warnings. Keys become camelCase fields, Java keywords get a trailing underscore, and the Jackson option adds @JsonProperty(\"original_key\") wherever the JSON key differs so deserialization still works. Set an optional package and class name; only the root class is public, so the file compiles as RootName.java.",
    "steps": [
      "Paste a JSON object or an array of objects, or press Load sample.",
      "Pick the Java style — record, plain class with getters and setters, or Lombok @Data — and set the root class name and optional package.",
      "Toggle wrapper types, BigDecimal or Jackson annotations, then copy the code or download RootName.java."
    ],
    "faq": [
      {
        "q": "Should I choose a record, a plain class or Lombok?",
        "a": "Records are the shortest option for Java 16+ and are immutable, ideal for DTOs and JSON mapping. Plain classes give you a no-arg constructor and getters/setters for frameworks that need mutable beans or Java 8–11. Lombok classes keep the fields only and generate the boilerplate at compile time with @Data, @NoArgsConstructor and @AllArgsConstructor."
      },
      {
        "q": "How are Java types chosen from JSON values?",
        "a": "Whole numbers become Integer (or Long when they exceed the 32-bit range), decimals become Double, true/false become Boolean and strings become String. Arrays become List<T> and nested objects become their own class. Null-only fields and arrays with mixed value types fall back to Object and are flagged in the warnings so you can set the real type."
      },
      {
        "q": "Why are primitive types used only when wrapper types are off?",
        "a": "With wrapper types on, every number and boolean is Integer, Long, Double or Boolean so a null in the JSON never breaks deserialization. Untick the option to get int, long, double and boolean where the value is never null; fields that are nullable keep their wrapper type automatically."
      },
      {
        "q": "How are snake_case, keywords and odd keys handled?",
        "a": "JSON keys like full_name or order_id become camelCase fields (fullName, orderId). Keys that are Java keywords such as class get a trailing underscore, and keys with dashes or spaces are cleaned into valid identifiers. With Jackson annotations on, @JsonProperty(\"original\") is added so Jackson still maps the original key."
      },
      {
        "q": "What does the BigDecimal option change?",
        "a": "Decimal numbers are typed as BigDecimal instead of Double, which avoids floating-point rounding for money and prices. You then map them with Jackson or your ORM as usual; whole numbers keep their integer types."
      },
      {
        "q": "Is my JSON uploaded anywhere?",
        "a": "No. Parsing, type inference and code generation run entirely in your browser tab. Private payloads, customer data and API responses stay on your device."
      }
    ],
    "updated": "2026-12-24"
  },
  {
    "slug": "json-to-rust",
    "category": "json",
    "emoji": "🦀",
    "name": "JSON to Rust",
    "brand": "JSON to Rust",
    "brandHtml": "JSON<span>→Rust</span>",
    "title": "JSON to Rust Struct Generator — serde Serialize & Deserialize",
    "description": "Generate Rust serde structs from JSON: snake_case fields, Option for nulls, Vec for arrays, rename attributes for camelCase or dashed keys, i64 and f64 types.",
    "h1": "JSON to Rust struct generator — serde-ready structs from any JSON sample",
    "intro": "Turn a JSON sample into Rust structs ready for serde_json. Every object becomes a struct with #[derive(Debug, Clone, Serialize, Deserialize)], pub fields, i64 for whole numbers, f64 for decimals, bool, String, Vec<T> for arrays and Option<T> whenever a value is ever null. Keys are converted to snake_case; camelCase keys are mapped back automatically with #[serde(rename_all = \"camelCase\")], while keys with dashes, spaces, dots or Rust keywords such as type get their own #[serde(rename = \"…\")]. Nested objects and arrays of objects become extra structs named after the key (orders → Order). Empty and mixed-type arrays fall back to Vec<serde_json::Value> so the code still compiles, with a warning pointing at the field to tighten. Options add skip_serializing_if for Option fields, drop pub for private models, or derive PartialEq.",
    "steps": [
      "Paste a JSON object or an array of objects, or press Load sample.",
      "Set the root struct name and choose whether to emit pub fields, rename_all camelCase, skip_serializing_if and PartialEq.",
      "Copy the structs or download models.rs, and make sure serde with the derive feature plus serde_json are in Cargo.toml."
    ],
    "faq": [
      {
        "q": "Which crates does the generated code need?",
        "a": "serde with the derive feature (serde = { version = \"1\", features = [\"derive\"] }) for Serialize and Deserialize, and serde_json for parsing and for the serde_json::Value fallback used by empty or mixed arrays."
      },
      {
        "q": "How are null and optional fields represented?",
        "a": "A field that is null in the sample, or null in some array items, becomes Option<T>. Tick skip_serializing_if to add #[serde(default, skip_serializing_if = \"Option::is_none\")] so None fields are left out when serializing. Null-only fields are typed Option<serde_json::Value> with a warning until you pick the real type."
      },
      {
        "q": "How are camelCase, dashed and keyword keys mapped?",
        "a": "Keys are turned into snake_case field names. With rename_all enabled, camelCase keys are matched back by #[serde(rename_all = \"camelCase\")]; any key that does not follow that rule — a dash, space, dot or a Rust keyword like type — gets an explicit #[serde(rename = \"…\")] on that field so deserialization still works."
      },
      {
        "q": "What happens with arrays of different value types?",
        "a": "Integer and decimal numbers in the same array widen to f64. Arrays mixing unrelated types, or empty arrays where there is nothing to infer, become Vec<serde_json::Value> and a warning names the field so you can replace it with a concrete type such as Vec<String> or an enum."
      },
      {
        "q": "Are numbers always i64 and f64?",
        "a": "Whole numbers become i64 and decimals f64, which covers almost all JSON APIs. Integers larger than i64 become f64 with a warning — use String or i128 in that case if the exact digits matter, such as 64-bit IDs."
      },
      {
        "q": "Is my JSON sent anywhere?",
        "a": "No. Parsing, struct naming and code generation happen in your browser tab. Internal schemas and payloads never leave your machine."
      }
    ],
    "updated": "2026-12-24"
  },
  {
    "slug": "json-to-ruby",
    "category": "json",
    "emoji": "💎",
    "name": "JSON to Ruby",
    "brand": "JSON to Ruby",
    "brandHtml": "JSON<span>→Ruby</span>",
    "title": "JSON to Ruby Converter — Hash Literals & Class Definitions",
    "description": "Convert JSON to Ruby hash literals with string or symbol keys, or to classes with attr_accessor, initialize(attrs) and to_h. Handles nested objects, arrays and nil.",
    "h1": "JSON to Ruby converter — hash literals and plain classes with to_h",
    "intro": "Turn a JSON sample into Ruby you can paste into a script, a Rails helper or a service object. Hash mode prints a ready literal — nested hashes, arrays, nil, true/false and strings with #{…} escaped — using string keys by default or symbol keys (:id => …) if you tick the option, wrapped as data = { … } under any variable name. Class mode generates one class per object with attr_accessor, an initialize(attrs) that takes a parsed JSON hash (string keys, nested objects and arrays of objects converted automatically into their classes) and a to_h that returns the JSON shape again, optionally wrapped in a module such as Models. Keys become snake_case methods, Ruby keywords such as class get a trailing underscore, and the original JSON key is used when reading and writing.",
    "steps": [
      "Paste a JSON object, or press Load sample.",
      "Choose Hash literal or Classes, then name the variable or root class (and an optional module).",
      "Copy the Ruby or download the .rb file — tick Symbol keys if your code prefers :id => values."
    ],
    "faq": [
      {
        "q": "When should I use hash mode versus class mode?",
        "a": "Hash mode is quickest for scripts, configs, tests and passing data to JSON.generate or a template. Class mode is easier to pass around in application code: you get named objects with methods, nested objects are real instances of their classes, and to_h converts the whole tree back to plain hashes and arrays."
      },
      {
        "q": "How does initialize read the JSON?",
        "a": "Pass a parsed hash with string keys — JSON.parse gives exactly that — and the constructor reads attrs[\"key\"]. It normalises symbol keys with transform_keys(&:to_s), builds nested objects with their class, maps arrays of objects into arrays of instances, and leaves nil values as nil."
      },
      {
        "q": "Are symbol keys supported?",
        "a": "Yes. Tick Symbol keys in hash mode to get :id => 1 style hashes; keys that are Ruby keywords or contain unusual characters are quoted as :\"class\" so the literal stays valid Ruby. Class mode always reads and writes the original JSON string keys."
      },
      {
        "q": "How are Ruby keywords and tricky keys handled?",
        "a": "Attributes and hash keys are converted to snake_case. A key that is a Ruby keyword such as class, end or def gets a trailing underscore (class_), and keys with dashes or spaces become valid method names — while the original JSON key is preserved for reading from the hash and writing back in to_h."
      },
      {
        "q": "Does the generated Ruby handle strings with interpolation?",
        "a": "Yes. Strings are double-quoted with escapes for quotes, newlines, control characters and #{…}, #$ or #@ sequences, so values that look like Ruby interpolation are emitted literally and never evaluated."
      },
      {
        "q": "Is my JSON uploaded anywhere?",
        "a": "No. Parsing and code generation run entirely in your browser tab; nothing is sent to a server."
      }
    ],
    "updated": "2026-12-24"
  },
  {
    "slug": "px-to-rem",
    "category": "dev",
    "emoji": "📐",
    "name": "PX to REM Converter",
    "brand": "PX to REM",
    "brandHtml": "PX<span>↔ REM</span>",
    "title": "PX to REM Converter — px and rem with Any Root Font Size",
    "description": "Convert px to rem and rem to px instantly. Set any root font size, batch-convert whole CSS blocks, pick decimal places and copy a common px-to-rem table.",
    "h1": "PX to REM converter — convert values or whole CSS blocks in both directions",
    "intro": "Convert px to rem and rem to px as you type, for a single value or a whole stylesheet. Set the root font size to match your html { font-size } — 16 is the browser default, 10 is the common 62.5% trick — and every value is divided (px → rem) or multiplied (rem → px) by it. Paste CSS with selectors, calc(), negative margins and several values per property: px → rem turns 24px 16px into 1.5rem 1rem, 0px becomes 0, and text inside url(...), quoted content and comments is left alone. Choose 2, 3, 4 or 6 decimals (trailing zeros trimmed), use Swap to convert the output straight back, and click any row in the common px table to copy its rem value.",
    "steps": [
      "Choose px → rem or rem → px, then set the root font size (16px by default) and the number of decimals.",
      "Paste a single value like 24px or a whole CSS block — the converted output updates as you type.",
      "Copy or download the result, or click a row in the common px → rem table to copy that rem value."
    ],
    "faq": [
      {
        "q": "What root font size should I use?",
        "a": "16px unless your site sets html { font-size } to something else — that is the browser default and what most design systems assume. Some projects set html { font-size: 62.5% } so 1rem equals 10px, which makes mental maths easy; enter 10 here to match. Whatever value you use, keep it the same as your CSS so the converted rem values render at the intended pixel size."
      },
      {
        "q": "How does the maths work?",
        "a": "px → rem: value ÷ root font size, so 24px at a 16px root is 24 ÷ 16 = 1.5rem. rem → px: value × root font size, so 1.5rem × 16 = 24px. The tool runs the same formula on every value in the text and rounds to the number of decimals you choose."
      },
      {
        "q": "Can I paste a whole stylesheet?",
        "a": "Yes. Selectors, property names, calc() expressions, negative values and multi-value shorthands are preserved; only numbers followed by px (or rem) are rewritten. 0px and 0rem become 0, numbers inside url(...), quoted strings and comments are skipped so file names like icon-16px.png and content: \"16px\" stay intact, and values inside custom property names such as --gap-16px are not touched."
      },
      {
        "q": "Why does 0px turn into 0 without a unit?",
        "a": "Zero is zero in every unit, and unitless 0 is the conventional CSS style — it works in margins, padding, borders and calc() alike. No other value changes its unit."
      },
      {
        "q": "What does Swap do?",
        "a": "Swap flips the direction (px → rem becomes rem → px or the reverse) and, if there is already converted output, moves that output back into the input and converts it the other way — a quick way to check a round trip or to undo the conversion."
      },
      {
        "q": "Is my CSS uploaded anywhere?",
        "a": "No. Conversion happens in your browser as you type; your stylesheets never leave your device."
      }
    ],
    "updated": "2026-12-24"
  }
];

export const toolBySlug = (slug: string) => tools.find((t) => t.slug === slug);
export const categories = [...new Set(tools.map((t) => t.category))];

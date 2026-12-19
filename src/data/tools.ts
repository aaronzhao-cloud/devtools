// 工具注册表 —— 加新工具只在这里加一条，路由 / 首页 / sitemap 自动生成
// 一个 slug 对应一个长尾词，一个页面只服务这一个词
export type ToolCategory = 'json' | 'diagram' | 'text' | 'network';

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
      'Type or paste text into the left box and press Encode, or paste Base64 on the right and press Decode.',
      'Tick URL-safe if the output goes into a URL or JWT-style token.',
      'Copy the result with the Copy button.',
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
    updated: '2026-12-19',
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
      'Safely display code snippets, user input or HTML source by escaping &, <, >, quotes and apostrophes to entities — or do the reverse and decode entities like &amp;, &lt; and &#39; back to plain text. Useful when debugging templating output or building snippets by hand.',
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
        q: 'Is anything uploaded?',
        a: 'No. Conversion runs entirely in your browser tab.',
      },
    ],
    updated: '2026-12-19',
  },
  {
    slug: 'unix-timestamp-converter',
    category: 'text',
    emoji: '🕒',
    name: 'Unix Timestamp Converter',
    brand: 'Timestamp',
    brandHtml: 'Time<span>stamp</span>',
    title: 'Unix Timestamp Converter — Seconds, Milliseconds, ISO, UTC',
    description:
      'Convert Unix timestamps to dates and dates to timestamps in your browser. See seconds, milliseconds, ISO 8601, local time and UTC at a glance.',
    h1: 'Unix timestamp to date, and back',
    intro:
      'Paste a Unix timestamp in seconds or milliseconds, or a date string like 2026-12-19T12:00:00Z, and get every common representation at once: seconds, milliseconds, ISO 8601, local time, timezone and UTC. Runs entirely in your browser, so log timestamps from production stay private.',
    steps: [
      'Paste a timestamp (10 digits for seconds, 13 for milliseconds) or a date string.',
      'Press Convert — or hit Use current time to fill in now.',
      'Copy any row with its Copy button.',
    ],
    faq: [
      {
        q: 'How does it tell seconds from milliseconds?',
        a: 'Numbers with an absolute value below 100,000,000,000 are treated as seconds and multiplied by 1000; larger numbers are treated as milliseconds. That covers dates from 1973 to the year 5138.',
      },
      {
        q: 'Is the local time in my timezone?',
        a: 'Yes. Local time uses your browser’s timezone, and the Timezone row shows the detected zone name and UTC offset. ISO 8601 is always output in UTC.',
      },
      {
        q: 'Does it work offline?',
        a: 'Yes — after the page loads, conversions need no network request.',
      },
    ],
    updated: '2026-12-19',
  },
  {
    slug: 'regex-tester',
    category: 'text',
    emoji: '🧪',
    name: 'Regex Tester',
    brand: 'Regex',
    brandHtml: 'Re<span>gex</span>',
    title: 'Regex Tester Online — Live Highlight & Match Groups, Free',
    description:
      'Test regular expressions against sample text with live match highlighting and a list of capturing groups. JavaScript regex flags supported, nothing uploaded.',
    h1: 'Regex tester with live highlighting and groups',
    intro:
      'Type a pattern and flags, paste your sample text, and see every match highlighted as you type. The match list shows each match index and any capturing groups, and syntax errors are reported immediately. Built for JavaScript regular expressions and runs completely in your browser.',
    steps: [
      'Enter a pattern and flags such as g, i, m, s or u.',
      'Paste or type the text you want to test in the test string box.',
      'Read the highlighted matches and the numbered group list below.',
    ],
    faq: [
      {
        q: 'Which regex flavour is used?',
        a: 'JavaScript regular expressions, run natively by your browser engine. That is the same syntax used in Node.js and browser front-ends, including lookbehind, named groups and Unicode property escapes in modern browsers.',
      },
      {
        q: 'Why is my pattern always treated as global?',
        a: 'To list every match and highlight them all, the tester ensures the g flag is set internally. It does not change the pattern itself — it just finds all occurrences in the sample text.',
      },
      {
        q: 'Is my text sent to a server?',
        a: 'No. Matching and highlighting happen in this tab. Very large inputs (over 200,000 characters) are limited to keep the page responsive.',
      },
      {
        q: 'How do I avoid catastrophic backtracking?',
        a: 'Patterns like (a+)+ against long repeated strings can hang the browser. Keep the sample short while iterating, prefer specific character classes, and use the match count to notice when a run stalls.',
      },
    ],
    updated: '2026-12-19',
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
    title: 'JSON Viewer — Collapsible Tree, Search & Stats, Free Online',
    description:
      'View any JSON as an interactive collapsible tree. Filter keys and values, copy any node, see node counts and depth, with everything parsed in your browser.',
    h1: 'JSON viewer with tree, filter and node stats',
    intro:
      'Paste JSON and explore it as a collapsible tree instead of a wall of text. Objects and arrays expand on click, the filter box highlights matching keys and values across the whole document, every node has a one-click copy button, and a stats line shows node count, keys and maximum nesting depth. Everything runs in your tab.',
    steps: [
      'Paste JSON into the left box and press View (or load the sample).',
      'Click rows to expand or collapse; use Expand all / Collapse all for the whole tree.',
      'Type in the filter box to find keys or values, and use copy on any row.',
    ],
    faq: [
      {
        q: 'How does filtering work?',
        a: 'The filter matches key names and primitive values anywhere in the document. Matching branches are expanded automatically and non-matching rows are hidden.',
      },
      {
        q: 'Is there a size limit for the tree?',
        a: 'The tree stops rendering after 8,000 nodes to keep the page snappy. For bigger files, use the Large JSON Formatter or the JSON Editor, or copy the full document with Copy JSON.',
      },
      {
        q: 'Can I edit values in the tree?',
        a: 'The viewer is read-only. Use the Online JSON Editor if you want to edit the source while watching the tree update live.',
      },
      {
        q: 'Does my JSON leave my computer?',
        a: 'No. Parsing and rendering are plain JavaScript in your browser tab with no upload and no network request.',
      },
    ],
    updated: '2026-12-19',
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

];

export const toolBySlug = (slug: string) => tools.find((t) => t.slug === slug);
export const categories = [...new Set(tools.map((t) => t.category))];

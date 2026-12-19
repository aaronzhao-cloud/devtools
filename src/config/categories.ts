// 分类元数据（导航、首页侧栏、分类页 SEO 文案统一从这里取）
import type { Tool, ToolCategory } from '../data/tools.ts';

export type CategoryMeta = {
  id: ToolCategory;
  label: string; // 侧栏 / 面包屑显示
  navLabel: string; // 顶部导航显示
  href: string;
  heading: string;
  blurb: string;
  title: string;
  description: string;
};

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'json',
    label: 'JSON',
    navLabel: 'JSON',
    href: '/json/',
    heading: 'JSON tools',
    blurb: 'Format, validate, compare, view and convert JSON — all processed locally in your browser.',
    title: 'JSON Tools — Format, Validate, Convert, Compare | CodeTiny',
    description:
      'Free JSON tools: formatter, viewer, online editor, diff, escape, JSON to TypeScript, Java, C#, Go, Excel, JSON Schema, CSV and YAML — all running in your browser.',
  },
  {
    id: 'diagram',
    label: 'Diagrams',
    navLabel: 'Diagrams',
    href: '/diagram/',
    heading: 'Diagram tools',
    blurb: 'Turn plain text into diagrams. PlantUML and more, rendered in your browser.',
    title: 'Diagram Tools — PlantUML Editor in Your Browser | CodeTiny',
    description:
      'Create PlantUML and text-based diagrams in your browser. Render SVG instantly, no server, no login, no upload.',
  },
  {
    id: 'text',
    label: 'Text & Encoding',
    navLabel: 'Text',
    href: '/text/',
    heading: 'Text & Encoding tools',
    blurb: 'Encode, escape, diff, edit and convert text — all in your browser, nothing uploaded.',
    title: 'Text & Encoding Tools — Base64, Hash, Diff, Markdown | CodeTiny',
    description:
      'Free text tools: Base64, URL encode, HTML escape, JWT decoder, hash generator, case converter, text diff, Markdown editor, Morse code, word counter and more.',
  },
  {
    id: 'network',
    label: 'Network & Web',
    navLabel: 'Network',
    href: '/network/',
    heading: 'Network & Web tools',
    blurb: 'DNS, WHOIS, SSL certificates, HTTP headers and QR decoding — checking the web, live.',
    title: 'Network & Web Tools — DNS, WHOIS, SSL, HTTP Headers, QR | CodeTiny',
    description:
      'Free web and network tools: DNS lookup, WHOIS lookup, SSL certificate checker, HTTP headers checker, subnet calculator and QR code generator and decoder.',
  },
  {
    id: 'convert',
    label: 'Converters',
    navLabel: 'Converters',
    href: '/convert/',
    heading: 'Converter tools',
    blurb: 'Color, unit, case, number base, Roman numerals and more — instant converters in your browser.',
    title: 'Converter Tools — Color, Units, Case, Roman, Numbers | CodeTiny',
    description:
      'Free online converters: HEX/RGB/HSL color, units (length, weight, temperature, data), text case, number base, Roman numerals and number to English words.',
  },
  {
    id: 'image',
    label: 'Images',
    navLabel: 'Images',
    href: '/image/',
    heading: 'Image tools',
    blurb: 'Convert images and turn them into Base64 — all processed on your device, nothing uploaded.',
    title: 'Image Tools — Convert PNG, JPEG, WebP & Image to Base64 | CodeTiny',
    description:
      'Free browser-based image tools: convert PNG, JPEG and WebP, resize and compress images, and turn images into Base64 data URIs or decode Base64 back to an image.',
  },
  {
    id: 'time',
    label: 'Time & Date',
    navLabel: 'Time',
    href: '/time/',
    heading: 'Time & Date tools',
    blurb: 'Unix timestamps, date math and time zone conversion — accurate and instant in your browser.',
    title: 'Time & Date Tools — Timestamp, Date Calculator, Time Zones',
    description:
      'Free time and date tools: Unix timestamp converter, date calculator for days between dates, add or subtract time, and a time zone converter with a live world clock.',
  },
  {
    id: 'dev',
    label: 'Dev & Test',
    navLabel: 'Dev & Test',
    href: '/dev/',
    heading: 'Developer & Testing tools',
    blurb: 'Cron, mock data, passwords, AES, chmod, htpasswd, keyboard tester, XPath and more — everyday developer and QA helpers.',
    title: 'Developer & Testing Tools — Cron, Mock Data, Password, AES',
    description:
      'Free developer and QA tools: cron expression generator, mock data generator, password generator, AES encryption, chmod calculator, htpasswd, keyboard tester and XPath.',
  },
];

export const categoryById = (id: ToolCategory): CategoryMeta =>
  CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];

export const categoryHref = (id: ToolCategory): string => categoryById(id).href;

/** CollectionPage + BreadcrumbList + ItemList JSON-LD for a category index page. */
export function categoryJsonLd(meta: CategoryMeta, list: Tool[], domain: string, siteName = 'CodeTiny') {
  const url = `${domain}${meta.href}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: meta.title,
        description: meta.description,
        url,
        isPartOf: { '@type': 'WebSite', name: siteName, url: domain },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: siteName, item: domain },
          { '@type': 'ListItem', position: 2, name: meta.label, item: url },
        ],
      },
      {
        '@type': 'ItemList',
        numberOfItems: list.length,
        itemListElement: list.map((t, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: t.name,
          url: `${domain}/${t.slug}/`,
        })),
      },
    ],
  };
}
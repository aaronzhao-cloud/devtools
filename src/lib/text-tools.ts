// Morse code, duplicate-line removal and Markdown rendering helpers. No DOM.

/* ======================= Morse code ======================= */

export const MORSE_MAP: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
  K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
  U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....',
  '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--', '/': '-..-.',
  '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...', ';': '-.-.-.', '=': '-...-',
  '+': '.-.-.', '-': '-....-', '_': '..--.-', '"': '.-..-.', '$': '...-..-', '@': '.--.-.',
};

const MORSE_REVERSE: Record<string, string> = Object.fromEntries(
  Object.entries(MORSE_MAP).map(([ch, code]) => [code, ch]),
);

/** Convert plain text to Morse. Letters are separated by a space, words by " / ". Unknown symbols become "?". */
export function textToMorse(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words
    .map((word) =>
      [...word.toUpperCase()]
        .map((ch) => MORSE_MAP[ch] ?? '?')
        .join(' '),
    )
    .join(' / ');
}

/** Convert Morse back to text. Words may be separated by "/" or "|"; 7+ spaces also count as a word gap. */
export function morseToText(morse: string): string {
  const cleaned = morse.trim();
  if (!cleaned) return '';
  const words = cleaned.split(/\s*(?:\/|\|)\s*|\s{3,}/).filter((w) => w.trim().length > 0);
  return words
    .map((w) =>
      w
        .trim()
        .split(/\s+/)
        .map((code) => MORSE_REVERSE[code] ?? '?')
        .join(''),
    )
    .join(' ');
}

/* ======================= Duplicate lines ======================= */

export type DedupeOptions = {
  ignoreCase?: boolean;
  trim?: boolean;
  removeEmpty?: boolean;
  sort?: 'none' | 'asc' | 'desc';
};

export function dedupeLines(input: string, opts: DedupeOptions = {}): { text: string; before: number; after: number; removed: number } {
  const rawLines = input.replace(/\r\n?/g, '\n').split('\n');
  const before = rawLines.length;
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const raw of rawLines) {
    const line = opts.trim ? raw.trim() : raw;
    if (opts.removeEmpty && line.trim() === '') continue;
    const key = opts.ignoreCase ? line.toLowerCase() : line;
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(line);
  }
  if (opts.sort === 'asc') kept.sort((a, b) => a.localeCompare(b));
  else if (opts.sort === 'desc') kept.sort((a, b) => b.localeCompare(a));
  const text = kept.join('\n');
  return { text, before, after: kept.length, removed: before - kept.length };
}

/* ======================= Markdown ======================= */

const BLOCKED_TAGS = ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select', 'link', 'meta', 'base'];

/** Strip dangerous markup (scripts, event handlers, javascript: URLs) from rendered HTML. */
export function sanitizeHtml(html: string): string {
  let out = html;
  for (const tag of BLOCKED_TAGS) {
    const pair = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
    const single = new RegExp(`<\\/?${tag}\\b[^>]*>`, 'gi');
    out = out.replace(pair, '').replace(single, '');
  }
  // Event handler attributes: on<name>="..." / '...' / unquoted
  out = out.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  // javascript: / vbscript: / data:text/html URLs in href/src/action/xlink:href
  out = out.replace(/\s(href|src|action|xlink:href|formaction|srcset)\s*=\s*("|')\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"']*\2/gi, ' $1="#"');
  return out;
}
/* ======================= URL slug generation ======================= */

export type SlugOptions = {
  separator?: '-' | '_';
  lowercase?: boolean;
  maxLength?: number;
  keepUnicode?: boolean;
};

/** Turn a title into a URL-safe slug. Accents are folded to ASCII unless keepUnicode is set. */
export function slugify(input: string, opts: SlugOptions = {}): string {
  const sep = opts.separator === '_' ? '_' : '-';
  const lower = opts.lowercase !== false;
  let s = String(input ?? '');
  if (!opts.keepUnicode) {
    s = s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    s = s.replace(/[ß]/g, 'ss').replace(/[øØ]/g, 'o').replace(/[æÆ]/g, 'ae').replace(/[œŒ]/g, 'oe').replace(/[łŁ]/g, 'l').replace(/[đĐ]/g, 'd').replace(/[þÞ]/g, 'th');
  }
  if (lower) s = s.toLowerCase();
  // Letters/numbers (any script when keepUnicode, ASCII otherwise) become runs; everything else becomes the separator.
  const word = opts.keepUnicode ? /[\p{L}\p{N}]+/gu : /[A-Za-z0-9]+/g;
  const parts = s.match(word) || [];
  let out = parts.join(sep);
  const max = opts.maxLength && opts.maxLength > 0 ? Math.floor(opts.maxLength) : 0;
  if (max && out.length > max) {
    out = out.slice(0, max);
    // Do not leave a dangling separator or half a word when we can avoid it.
    const cut = out.lastIndexOf(sep);
    if (cut > Math.floor(max * 0.6)) out = out.slice(0, cut);
    out = out.replace(new RegExp('[' + sep + ']+$'), '');
  }
  return out;
}

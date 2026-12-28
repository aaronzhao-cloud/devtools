/**
 * Word counter & writing analyzer — pure logic, no DOM.
 * Used by WordCounterTool.astro and covered by test/word-counter-tool.test.ts.
 */

export type TextStats = {
  chars: number;
  charsNoSpaces: number;
  bytes: number;
  words: number;
  latinWords: number;
  cjkChars: number;
  sentences: number;
  paragraphs: number;
  lines: number;
  uniqueWords: number;
  uniqueRatio: number;
  avgWordLength: number;
  avgSentenceWords: number;
  longestSentenceWords: number;
  longestSentence: string;
  longSentences: number;
  letters: number;
  digits: number;
  spaces: number;
  readingSeconds: number;
  speakingSeconds: number;
};

export type ReadabilityLevel = {
  min: number;
  label: string;
  grade: string;
  tone: 'easy' | 'plain' | 'hard' | 'veryhard';
  tip: string;
};

export type Readability = {
  score: number;
  rawScore: number;
  grade: number;
  label: string;
  gradeLabel: string;
  tone: ReadabilityLevel['tone'];
  tip: string;
  words: number;
  sentences: number;
  syllables: number;
  avgSentenceWords: number;
  avgSyllablesPerWord: number;
};

export type KeywordMode = 'single' | 'phrase';

export type KeywordItem = {
  term: string;
  count: number;
  density: number;
  share: number;
};

export type KeywordAnalysis = {
  mode: KeywordMode;
  items: KeywordItem[];
  scannedWords: number;
  uniqueTerms: number;
  truncated: boolean;
  partial: boolean;
  excludeStopWords: boolean;
};

export type LimitStatus = {
  used: number;
  limit: number;
  remaining: number;
  over: number;
  ratio: number;
  pct: number;
  status: 'empty' | 'ok' | 'near' | 'over';
};

export type LimitProfile = {
  id: string;
  label: string;
  limit: number;
  hint: string;
};

export type GoalUnit = 'words' | 'chars';

export type GoalStatus = {
  active: boolean;
  current: number;
  target: number;
  pct: number;
  rawPct: number;
  remaining: number;
  over: number;
  done: boolean;
};

export type WritingAnalysis = {
  stats: TextStats;
  readability: Readability | null;
  keywords: KeywordAnalysis;
};

export const READING_WPM = 238;
export const SPEAKING_WPM = 130;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const KEYWORD_SCAN_CHARS = 250_000;
export const MIN_READABILITY_WORDS = 10;

export const WRITING_LIMITS: LimitProfile[] = [
  { id: 'x', label: 'X post', limit: 280, hint: '280 characters per post' },
  { id: 'sms', label: 'SMS message', limit: 160, hint: '160 characters per single SMS' },
  { id: 'meta', label: 'Meta description', limit: 160, hint: 'About 160 characters before Google truncates' },
  { id: 'seo-title', label: 'SEO title', limit: 60, hint: 'About 60 characters before Google truncates' },
  { id: 'instagram', label: 'Instagram caption', limit: 2200, hint: '2,200 characters per caption' },
  { id: 'linkedin', label: 'LinkedIn post', limit: 3000, hint: '3,000 characters per post' },
  { id: 'tiktok', label: 'TikTok caption', limit: 4000, hint: '4,000 characters per caption' },
  { id: 'youtube-title', label: 'YouTube title', limit: 100, hint: '100 characters per title' },
  { id: 'youtube-desc', label: 'YouTube description', limit: 5000, hint: '5,000 characters per description' },
  { id: 'facebook', label: 'Facebook post', limit: 477, hint: 'About 477 characters before Facebook truncates' },
  { id: 'reddit-title', label: 'Reddit title', limit: 300, hint: '300 characters per title' },
  { id: 'email-subject', label: 'Email subject', limit: 78, hint: 'About 78 characters visible in most inboxes' },
];

export const QUICK_LIMIT_IDS = ['x', 'sms', 'meta', 'seo-title', 'instagram'];

export const GOAL_PRESETS: Record<GoalUnit, number[]> = {
  words: [250, 500, 800, 1000],
  chars: [160, 280, 500, 1000],
};

export const WORD_COUNTER_SAMPLES = [
  {
    id: 'essay',
    label: 'Blog intro',
    text: `A calm morning is not a luxury. It is a small system you can design.

Start the night before. Put your phone in another room and write down the three tasks that matter most tomorrow. When you wake up, drink a glass of water before you touch your coffee. The first hour should belong to deep work, not to email.

Protect that hour with a simple rule: no meetings before ten. If a meeting is unavoidable, keep it short and ask for an agenda in advance. A clear agenda turns a long discussion into a focused decision.

By lunch, review what you finished. Move unfinished work to a realistic slot, close the notebook, and take a real break away from the screen. A calm morning does not make you slower. It makes your attention easier to keep.`,
  },
  {
    id: 'tweet',
    label: 'X post',
    text: `Most writing tools count words. Few help you see whether your words work. Paste a draft here to check length, readability, keyword density, and platform limits — all in one screen, with nothing uploaded.`,
  },
  {
    id: 'meta',
    label: 'Meta tag',
    text: `Count words, characters and reading time as you type. Check social post limits and reading level in your browser — nothing is uploaded.`,
  },
] as const;

export const STOP_WORDS = new Set<string>([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'than', 'so', 'because', 'while', 'although',
  'of', 'to', 'in', 'on', 'at', 'by', 'for', 'with', 'from', 'as', 'about', 'into', 'onto', 'through',
  'during', 'before', 'after', 'above', 'below', 'between', 'off', 'per', 'via', 'vs', 'over', 'under',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am', 'do', 'does', 'did', 'have', 'has', 'had',
  'will', 'would', 'can', 'could', 'should', 'may', 'might', 'must', 'shall',
  'this', 'that', 'these', 'those', 'it', 'its', 'i', 'you', 'your', 'he', 'him', 'she', 'her', 'they',
  'them', 'we', 'our', 'us', 'his', 'their', 'my', 'me',
  'not', 'no', 'yes', 'also', 'just', 'very', 'too', 'more', 'most', 'some', 'any', 'all', 'each',
  'every', 'both', 'few', 'many', 'much', 'other', 'another', 'such', 'only', 'own', 'same',
  'up', 'down', 'out', 'again', 'once', 'here', 'there', 'when', 'where', 'why', 'how', 'what',
  'which', 'who', 'whom', 'whose',
  "don't", "doesn't", "didn't", "isn't", "aren't", "wasn't", "weren't", "won't", "wouldn't",
  "can't", "couldn't", "shouldn't", "haven't", "hasn't", "hadn't", "it's", "i'm", "you're",
  "we're", "they're", "that's", "there's", "let's",
]);

const LATIN_TOKEN_RE = /[\p{Script=Latin}\p{N}]+(?:['’\-][\p{Script=Latin}\p{N}]+)*/gu;
const CJK_CHAR_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;
const LETTER_RE = /\p{L}/gu;
const DIGIT_RE = /\p{Nd}/gu;
const SPACE_RE = /\s/gu;
const ABBREV_RE = /\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e)\./gi;
const SENTENCE_SPLIT_RE = /(?:[.!?]+["'”’)\]]*(?=\s|$)|[。！？]+["'”’)\]]*)\s*/u;
const PROTECT_DOT = '\uE000';

function normalizeToken(token: string): string {
  return token.toLowerCase().replace(/^['’\-]+|['’\-]+$/g, '');
}

/** Latin/numeric words; internal apostrophes and hyphens stay inside the word. */
export function tokenizeLatinTokens(text: string): string[] {
  return text.match(LATIN_TOKEN_RE) ?? [];
}

/** CJK characters, counted one per character (common convention for zh/ja/ko text). */
export function tokenizeCjkChars(text: string): string[] {
  return text.match(CJK_CHAR_RE) ?? [];
}

/** All countable words: Latin/numeric runs plus one word per CJK character. */
export function tokenizeWords(text: string): string[] {
  return [...tokenizeLatinTokens(text), ...tokenizeCjkChars(text)];
}

/** Split text into sentences; blank fragments without words are dropped. */
export function splitSentences(text: string): string[] {
  const flat = text.replace(/\r\n?/g, '\n').replace(/\s+/g, ' ').trim();
  if (!flat) return [];
  const protectedText = flat.replace(ABBREV_RE, (m) => m.replace(/\./g, PROTECT_DOT));
  const pieces = protectedText.split(new RegExp(`(${SENTENCE_SPLIT_RE.source})`, 'u'));
  const out: string[] = [];
  for (let i = 0; i < pieces.length; i += 2) {
    const body = pieces[i] ?? '';
    const delimiter = pieces[i + 1] ?? '';
    const sentence = `${body}${delimiter.replace(/\s+$/u, '')}`.replaceAll(PROTECT_DOT, '.').trim();
    if (sentence && tokenizeWords(sentence).length > 0) out.push(sentence);
  }
  return out;
}

/** Heuristic English syllable counter (1 for empty / non-letter words is never used). */
export function countSyllables(word: string): number {
  let w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  // Keep the extra syllable in -le endings (table, simple), but drop other silent e / ed / es.
  if (!/[^aeiouy]le$/.test(w)) w = w.replace(/e$/, '');
  w = w.replace(/(?:[^laeiouy]es|ed)$/, '').replace(/^y/, '');
  const groups = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s} sec`;
  const m = Math.floor(s / 60);
  const remS = s % 60;
  if (m < 60) return remS === 0 ? `${m} min` : `${m} min ${remS} sec`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM === 0 ? `${h} hr` : `${h} hr ${remM} min`;
}

export function analyzeText(text: string): TextStats {
  const chars = Array.from(text).length;
  const charsNoSpaces = Array.from(text.replace(/\s/gu, '')).length;
  const bytes = new TextEncoder().encode(text).length;
  const latinTokens = tokenizeLatinTokens(text);
  const cjkChars = tokenizeCjkChars(text);
  const words = latinTokens.length + cjkChars.length;
  const sentencesRaw = splitSentences(text);
  const sentences = sentencesRaw.length;
  const paragraphs = text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n+/)
    .filter((p) => tokenizeWords(p).length > 0).length;
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0).length;

  const wordTokens = [...latinTokens, ...cjkChars];
  const uniqueSet = new Set<string>();
  let tokenChars = 0;
  for (const tok of wordTokens) {
    const norm = normalizeToken(tok);
    if (norm) uniqueSet.add(norm);
    tokenChars += Array.from(tok).length;
  }
  const uniqueWords = uniqueSet.size;
  const avgWordLength = words > 0 ? Math.round((tokenChars / words) * 10) / 10 : 0;
  const avgSentenceWords = sentences > 0 ? Math.round((words / sentences) * 10) / 10 : 0;

  let longestSentenceWords = 0;
  let longestSentence = '';
  let longSentences = 0;
  for (const s of sentencesRaw) {
    const n = tokenizeWords(s).length;
    if (n > longestSentenceWords) {
      longestSentenceWords = n;
      longestSentence = s;
    }
    if (n > 25) longSentences += 1;
  }

  const letters = text.match(LETTER_RE)?.length ?? 0;
  const digits = text.match(DIGIT_RE)?.length ?? 0;
  const spaces = text.match(SPACE_RE)?.length ?? 0;
  const readingSeconds = words > 0 ? Math.ceil((words / READING_WPM) * 60) : 0;
  const speakingSeconds = words > 0 ? Math.ceil((words / SPEAKING_WPM) * 60) : 0;

  return {
    chars,
    charsNoSpaces,
    bytes,
    words,
    latinWords: latinTokens.length,
    cjkChars: cjkChars.length,
    sentences,
    paragraphs,
    lines,
    uniqueWords,
    uniqueRatio: words > 0 ? Math.round((uniqueWords / words) * 1000) / 10 : 0,
    avgWordLength,
    avgSentenceWords,
    longestSentenceWords,
    longestSentence,
    longSentences,
    letters,
    digits,
    spaces,
    readingSeconds,
    speakingSeconds,
  };
}

const READABILITY_LEVELS: ReadabilityLevel[] = [
  { min: 90, label: 'Very easy', grade: '5th grade', tone: 'easy', tip: 'Short and simple — great for quick instructions and social posts.' },
  { min: 80, label: 'Easy', grade: '6th grade', tone: 'easy', tip: 'Easy for almost any reader — a good fit for blog intros and explainers.' },
  { min: 70, label: 'Fairly easy', grade: '7th grade', tone: 'easy', tip: 'Comfortable for a general audience. Keep one idea per sentence.' },
  { min: 60, label: 'Plain English', grade: '8th–9th grade', tone: 'plain', tip: 'A solid target for web copy. Cut a few long sentences to lift it.' },
  { min: 50, label: 'Fairly difficult', grade: '10th–12th grade', tone: 'hard', tip: 'Some sentences are heavy. Split long sentences and swap jargon for plain words.' },
  { min: 30, label: 'Difficult', grade: 'College level', tone: 'hard', tip: 'Dense prose — shorten sentences and prefer simpler words where you can.' },
  { min: -Infinity, label: 'Very confusing', grade: 'Graduate level', tone: 'veryhard', tip: 'Hard to read at speed. Break it into short sentences and one point per paragraph.' },
];

export function readabilityLevel(score: number): ReadabilityLevel {
  return READABILITY_LEVELS.find((l) => score >= l.min) ?? READABILITY_LEVELS[READABILITY_LEVELS.length - 1];
}

/**
 * Flesch Reading Ease + Flesch–Kincaid grade for mostly English text.
 * Returns null when the text has fewer than MIN_READABILITY_WORDS Latin words,
 * or when Latin words make up less than 60% of all words.
 */
export function analyzeReadability(text: string, stats?: TextStats): Readability | null {
  const s = stats ?? analyzeText(text);
  const latinWordTokens = tokenizeLatinTokens(text).filter((t) => /[A-Za-z]/.test(t));
  if (latinWordTokens.length < MIN_READABILITY_WORDS) return null;
  if (s.words > 0 && latinWordTokens.length / s.words < 0.6) return null;
  if (s.sentences < 1) return null;

  let syllables = 0;
  for (const tok of latinWordTokens) {
    syllables += countSyllables(tok) || 1;
  }
  const words = latinWordTokens.length;
  const asl = words / s.sentences;
  const asw = syllables / words;
  const rawScore = 206.835 - 1.015 * asl - 84.6 * asw;
  const score = Math.max(0, Math.min(100, Math.round(rawScore * 10) / 10));
  const rawGrade = 0.39 * asl + 11.8 * asw - 15.59;
  const grade = Math.max(1, Math.min(18, Math.round(rawGrade)));
  const level = readabilityLevel(score);
  return {
    score,
    rawScore: Math.round(rawScore * 10) / 10,
    grade,
    label: level.label,
    gradeLabel: level.grade,
    tone: level.tone,
    tip: level.tip,
    words,
    sentences: s.sentences,
    syllables,
    avgSentenceWords: Math.round(asl * 10) / 10,
    avgSyllablesPerWord: Math.round(asw * 100) / 100,
  };
}

function keywordSource(text: string): { slice: string; partial: boolean } {
  if (text.length <= KEYWORD_SCAN_CHARS) return { slice: text, partial: false };
  return { slice: text.slice(0, KEYWORD_SCAN_CHARS), partial: true };
}

/** Top single words or two-word phrases, excluding common stop words by default. */
export function keywordDensity(
  text: string,
  mode: KeywordMode = 'single',
  options: { excludeStopWords?: boolean; limit?: number } = {}
): KeywordAnalysis {
  const excludeStopWords = options.excludeStopWords ?? true;
  const limit = Math.max(1, options.limit ?? 8);
  const { slice, partial } = keywordSource(text);
  const scannedWords = tokenizeWords(slice).length;
  const counts = new Map<string, number>();

  if (mode === 'single') {
    for (const raw of tokenizeLatinTokens(slice)) {
      const tok = normalizeToken(raw);
      if (!tok || /^\d+$/.test(tok)) continue;
      if (excludeStopWords && STOP_WORDS.has(tok)) continue;
      counts.set(tok, (counts.get(tok) ?? 0) + 1);
    }
  } else {
    for (const sentence of splitSentences(slice)) {
      let seq = tokenizeLatinTokens(sentence)
        .map(normalizeToken)
        .filter((t) => t.length > 0 && !/^\d+$/.test(t));
      if (excludeStopWords) seq = seq.filter((t) => !STOP_WORDS.has(t));
      for (let i = 0; i < seq.length - 1; i++) {
        const phrase = `${seq[i]} ${seq[i + 1]}`;
        counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
      }
    }
  }

  const sorted = [...counts.entries()]
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const maxCount = sorted.length ? sorted[0][1] : 1;
  const items: KeywordItem[] = sorted.slice(0, limit).map(([term, count]) => ({
    term,
    count,
    density: scannedWords > 0 ? Math.round((count / scannedWords) * 1000) / 10 : 0,
    share: Math.round((count / maxCount) * 100),
  }));

  return {
    mode,
    items,
    scannedWords,
    uniqueTerms: sorted.length,
    truncated: sorted.length > items.length,
    partial,
    excludeStopWords,
  };
}

export function analyzeWriting(
  text: string,
  options: { keywordMode?: KeywordMode; excludeStopWords?: boolean; keywordLimit?: number } = {}
): WritingAnalysis {
  const stats = analyzeText(text);
  const readability = analyzeReadability(text, stats);
  const keywords = keywordDensity(text, options.keywordMode ?? 'single', {
    excludeStopWords: options.excludeStopWords,
    limit: options.keywordLimit,
  });
  return { stats, readability, keywords };
}

export function limitProfile(id: string): LimitProfile {
  return WRITING_LIMITS.find((p) => p.id === id) ?? WRITING_LIMITS[0];
}

export function limitStatus(used: number, limit: number): LimitStatus {
  const safeLimit = Math.max(1, limit);
  const ratio = used / safeLimit;
  const status: LimitStatus['status'] = used <= 0 ? 'empty' : used > safeLimit ? 'over' : ratio >= 0.9 ? 'near' : 'ok';
  return {
    used,
    limit: safeLimit,
    remaining: Math.max(0, safeLimit - used),
    over: Math.max(0, used - safeLimit),
    ratio,
    pct: Math.min(100, Math.max(0, ratio * 100)),
    status,
  };
}

export function goalStatus(current: number, target: number): GoalStatus {
  const active = Number.isFinite(target) && target > 0;
  if (!active) {
    return { active: false, current, target: 0, pct: 0, rawPct: 0, remaining: 0, over: 0, done: false };
  }
  const rawPct = (current / target) * 100;
  return {
    active: true,
    current,
    target,
    pct: Math.min(100, Math.max(0, Math.round(rawPct))),
    rawPct: Math.round(rawPct * 10) / 10,
    remaining: Math.max(0, target - current),
    over: Math.max(0, current - target),
    done: current >= target,
  };
}

export type ReportInput = {
  stats: TextStats;
  readability: Readability | null;
  keywords: KeywordAnalysis;
  limit?: { profile: LimitProfile; status: LimitStatus } | null;
  goal?: { unit: GoalUnit; status: GoalStatus } | null;
};

/** Plain-text summary that users can copy or download as a .txt report. */
export function buildTextReport(input: ReportInput): string {
  const { stats: s, readability: r, keywords: kw } = input;
  const lines: string[] = [];
  lines.push('WORD COUNTER REPORT');
  lines.push('===================');
  lines.push('');
  lines.push('COUNTS');
  lines.push(`Words: ${s.words}`);
  lines.push(`Characters: ${s.chars}`);
  lines.push(`Characters (no spaces): ${s.charsNoSpaces}`);
  lines.push(`Sentences: ${s.sentences}`);
  lines.push(`Paragraphs: ${s.paragraphs}`);
  lines.push(`Lines (non-empty): ${s.lines}`);
  lines.push(`UTF-8 bytes: ${s.bytes}`);
  lines.push(`Unique words: ${s.uniqueWords} (${s.uniqueRatio}%)`);
  lines.push(`Average word length: ${s.avgWordLength} characters`);
  lines.push(`Average sentence length: ${s.avgSentenceWords} words`);
  lines.push(`Longest sentence: ${s.longestSentenceWords} words`);
  lines.push(`Reading time: ${formatDuration(s.readingSeconds)} (${READING_WPM} wpm)`);
  lines.push(`Speaking time: ${formatDuration(s.speakingSeconds)} (${SPEAKING_WPM} wpm)`);
  lines.push('');
  if (input.goal?.status.active) {
    const g = input.goal;
    lines.push(`GOAL (${g.unit === 'words' ? 'words' : 'characters'})`);
    lines.push(g.status.done
      ? `Reached: ${g.status.current} / ${g.status.target} (${g.status.rawPct}%${g.status.over > 0 ? `, ${g.status.over} over` : ''})`
      : `Progress: ${g.status.current} / ${g.status.target} (${g.status.rawPct}%, ${g.status.remaining} to go)`);
    lines.push('');
  }
  if (r) {
    lines.push('READABILITY');
    lines.push(`Flesch Reading Ease: ${r.score.toFixed(1)} / 100 — ${r.label}`);
    lines.push(`Flesch–Kincaid grade: ${r.grade} — ${r.label}`);
    lines.push(`Average sentence: ${r.avgSentenceWords} words · syllables per word: ${r.avgSyllablesPerWord}`);
    lines.push('');
  } else {
    lines.push('READABILITY');
    lines.push(`Not enough English text (needs at least ${MIN_READABILITY_WORDS} English words).`);
    lines.push('');
  }
  lines.push(`KEYWORD DENSITY (${kw.mode === 'single' ? 'single words' : 'two-word phrases'}${kw.excludeStopWords ? ', common words excluded' : ''})`);
  if (kw.items.length) {
    for (const item of kw.items) {
      lines.push(`${item.term}: ${item.count} × (${item.density}%)`);
    }
  } else {
    lines.push('No keywords found yet.');
  }
  if (kw.partial) lines.push('Note: keyword analysis covered the first 250,000 characters only.');
  lines.push('');
  if (input.limit) {
    const { profile, status } = input.limit;
    lines.push(`PLATFORM LIMIT — ${profile.label} (${profile.limit} characters)`);
    lines.push(status.used <= status.limit
      ? `${status.used} / ${status.limit} characters — ${status.remaining} remaining`
      : `${status.used} / ${status.limit} characters — over by ${status.over}`);
    lines.push('');
  }
  lines.push('Generated locally in your browser at codetiny.org/word-counter/');
  return lines.join('\n');
}
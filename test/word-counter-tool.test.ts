import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeText,
  analyzeWriting,
  analyzeReadability,
  readabilityLevel,
  splitSentences,
  tokenizeWords,
  tokenizeLatinTokens,
  tokenizeCjkChars,
  countSyllables,
  keywordDensity,
  limitStatus,
  goalStatus,
  formatDuration,
  buildTextReport,
  limitProfile,
  analyzeReadability as readabilityFn,
  WORD_COUNTER_SAMPLES,
  WRITING_LIMITS,
  MIN_READABILITY_WORDS,
} from '../src/lib/word-counter-tool.ts';

test('analyzeText counts words, chars, sentences and timings on short English text', () => {
  const s = analyzeText('One two three. Four five!');
  assert.equal(s.chars, 25);
  assert.equal(s.charsNoSpaces, 21);
  assert.equal(s.bytes, 25);
  assert.equal(s.words, 5);
  assert.equal(s.sentences, 2);
  assert.equal(s.paragraphs, 1);
  assert.equal(s.lines, 1);
  assert.equal(s.uniqueWords, 5);
  assert.equal(s.uniqueRatio, 100);
  assert.equal(s.avgWordLength, 3.8);
  assert.equal(s.avgSentenceWords, 2.5);
  assert.equal(s.longestSentenceWords, 3);
  assert.equal(s.longestSentence, 'One two three.');
  assert.equal(s.longSentences, 0);
  assert.equal(s.readingSeconds, 2);
  assert.equal(s.speakingSeconds, 3);
});

test('paragraph and line counting ignores blank blocks and whitespace-only text', () => {
  assert.equal(analyzeText('First line\nsecond line.\n\nThird paragraph!\n\n   ').paragraphs, 2);
  assert.equal(analyzeText('First line\nsecond line.\n\nThird paragraph!').lines, 3);
  assert.equal(analyzeText('   \n\n  ').paragraphs, 0);
  assert.equal(analyzeText('   \n\n  ').lines, 0);
  assert.equal(analyzeText('   \n\n  ').words, 0);
});

test('characters count user-perceived symbols and bytes count UTF-8', () => {
  const s = analyzeText('hi 😀');
  assert.equal(s.chars, 4); // h i space emoji
  assert.equal(s.charsNoSpaces, 3);
  assert.equal(s.bytes, 7); // 1 + 1 + 1 + 4
  assert.equal(s.words, 1);
});

test('tokenizers handle contractions, hyphens, numbers and CJK characters', () => {
  assert.deepEqual(tokenizeLatinTokens("Don't stop — well-known idea 42"), ["Don't", 'stop', 'well-known', 'idea', '42']);
  assert.deepEqual(tokenizeCjkChars('你好 world 今天'), ['你', '好', '今', '天']);
  const s = analyzeText('你好 world. 今天 test!');
  assert.equal(s.words, 6);
  assert.equal(s.latinWords, 2);
  assert.equal(s.cjkChars, 4);
  assert.equal(s.sentences, 2);
  assert.equal(s.chars, 18);
  assert.equal(s.bytes, 26);
  assert.equal(s.avgSentenceWords, 3);
  assert.equal(s.longestSentence, '你好 world.');
  assert.equal(tokenizeWords('a b').length, 2);
});

test('sentence splitting keeps punctuation and protects abbreviations and decimals', () => {
  assert.deepEqual(
    splitSentences('Dr. Smith went home. e.g. this works! Version 3.14 is out. Really?'),
    ['Dr. Smith went home.', 'e.g. this works!', 'Version 3.14 is out.', 'Really?']
  );
  assert.deepEqual(splitSentences('Wait... really?! Yes.'), ['Wait...', 'really?!', 'Yes.']);
  assert.deepEqual(splitSentences('   '), []);
});

test('long sentences (>25 words) are counted and the longest one is reported', () => {
  const long = Array.from({ length: 27 }, (_, i) => `word${i}`).join(' ');
  const text = `Short sentence here. ${long} ends now. Another short one.`;
  const s = analyzeText(text);
  assert.equal(s.sentences, 3);
  assert.equal(s.longSentences, 1);
  assert.equal(s.longestSentenceWords, 29);
  assert.ok(s.longestSentence.startsWith('word0'));
  assert.ok(s.longestSentence.endsWith('ends now.'));
});

test('countSyllables follows common English patterns', () => {
  const cases: Array<[string, number]> = [
    ['cat', 1],
    ['code', 1],
    ['hello', 2],
    ['table', 2],
    ['simple', 2],
    ['banana', 3],
    ['beautiful', 4],
    ['', 0],
  ];
  for (const [word, expected] of cases) assert.equal(countSyllables(word), expected, word);
});

test('readability gives easy text a high score and dense prose a low score', () => {
  const easyText = 'The cat sat on the mat. The dog ran to the park. We like to play.';
  const easy = analyzeReadability(easyText);
  assert.ok(easy);
  assert.equal(easy.score, 100); // clamped from >100
  assert.equal(easy.label, 'Very easy');
  assert.equal(easy.tone, 'easy');
  assert.equal(easy.grade, 1);
  assert.equal(easy.words, 16);
  assert.equal(easy.sentences, 3);

  const hardText =
    'Notwithstanding the aforementioned considerations, the comprehensive implementation of organizational methodologies necessitates considerable deliberation regarding interdisciplinary collaboration and administrative accountability.';
  const hard = analyzeReadability(hardText);
  assert.ok(hard);
  assert.ok(hard.score < 30, `expected hard score <30, got ${hard.score}`);
  assert.equal(hard.label, 'Very confusing');
  assert.equal(hard.tone, 'veryhard');
  assert.ok(hard.score < easy.score);
  assert.ok(hard.avgSentenceWords > easy.avgSentenceWords);
});

test('readability returns null when text is too short or mostly non-English', () => {
  assert.equal(analyzeReadability('Too short text here.'), null);
  assert.equal(analyzeReadability('你好世界，这是一个中文句子。今天天气很好，我们去公园散步吧。'), null);
  const shortEnglishWords = Array.from({ length: MIN_READABILITY_WORDS - 1 }, () => 'word').join(' ');
  assert.equal(analyzeReadability(shortEnglishWords), null);
  const justEnough = Array.from({ length: MIN_READABILITY_WORDS }, () => 'word').join(' ') + '.';
  assert.ok(analyzeReadability(justEnough));
  assert.equal(readabilityFn('The cat sat on the mat. The dog ran to the park. We like to play.')?.score, 100);
});

test('readabilityLevel maps score thresholds to labels and tones', () => {
  assert.equal(readabilityLevel(95).label, 'Very easy');
  assert.equal(readabilityLevel(85).label, 'Easy');
  assert.equal(readabilityLevel(75).label, 'Fairly easy');
  assert.equal(readabilityLevel(65).label, 'Plain English');
  assert.equal(readabilityLevel(55).label, 'Fairly difficult');
  assert.equal(readabilityLevel(35).label, 'Difficult');
  assert.equal(readabilityLevel(10).label, 'Very confusing');
  assert.equal(readabilityLevel(10).tone, 'veryhard');
});

test('single-word keyword density excludes stop words, ranks by count and computes density', () => {
  const text = 'The cat and the hat. The cat sat on the mat.';
  const kw = keywordDensity(text, 'single');
  assert.equal(kw.mode, 'single');
  assert.equal(kw.scannedWords, 11);
  assert.equal(kw.uniqueTerms, 4);
  assert.equal(kw.truncated, false);
  assert.equal(kw.partial, false);
  assert.equal(kw.items[0].term, 'cat');
  assert.equal(kw.items[0].count, 2);
  assert.equal(kw.items[0].density, 18.2);
  assert.equal(kw.items[0].share, 100);
  assert.ok(!kw.items.some((i) => i.term === 'the'));

  const withStop = keywordDensity(text, 'single', { excludeStopWords: false });
  assert.equal(withStop.items[0].term, 'the');
  assert.equal(withStop.items[0].count, 4);

  const limited = keywordDensity(text, 'single', { limit: 2 });
  assert.equal(limited.items.length, 2);
  assert.equal(limited.truncated, true);
  assert.equal(limited.uniqueTerms, 4);
});

test('two-word phrase density counts adjacent content words within sentences only', () => {
  const text = 'Calm morning helps. A calm morning works. Calm morning again.';
  const kw = keywordDensity(text, 'phrase');
  assert.equal(kw.mode, 'phrase');
  assert.equal(kw.items[0].term, 'calm morning');
  assert.equal(kw.items[0].count, 3);
  assert.ok(!kw.items.some((i) => i.term === 'a calm'));

  const withStop = keywordDensity(text, 'phrase', { excludeStopWords: false });
  assert.ok(withStop.items.some((i) => i.term === 'a calm'));
  assert.equal(withStop.items.find((i) => i.term === 'calm morning')?.count, 3);
});

test('keyword analysis marks very long documents as partial', () => {
  const longText = 'word '.repeat(60_000); // 300,000 chars > 250,000 cap
  const kw = keywordDensity(longText, 'single');
  assert.equal(kw.partial, true);
  assert.equal(kw.items[0].term, 'word');
  assert.equal(kw.items[0].count, 50_000);
  assert.equal(kw.items[0].density, 100);
});

test('analyzeWriting combines stats, readability and keywords', () => {
  const a = analyzeWriting(WORD_COUNTER_SAMPLES[0].text, { keywordMode: 'single' });
  assert.equal(a.stats.words, 137);
  assert.equal(a.stats.sentences, 13);
  assert.ok(a.readability);
  assert.equal(a.readability.label, 'Easy');
  assert.equal(a.keywords.items[0].count, 2);
  const phrase = analyzeWriting(WORD_COUNTER_SAMPLES[0].text, { keywordMode: 'phrase' });
  assert.equal(phrase.keywords.items[0].term, 'calm morning');
  assert.equal(phrase.keywords.items[0].count, 2);

  const empty = analyzeWriting('');
  assert.equal(empty.stats.words, 0);
  assert.equal(empty.readability, null);
  assert.deepEqual(empty.keywords.items, []);
});

test('platform limit profiles are unique and limitStatus reports state, remaining and overflow', () => {
  assert.equal(new Set(WRITING_LIMITS.map((p) => p.id)).size, WRITING_LIMITS.length);
  assert.equal(limitProfile('x').limit, 280);
  assert.equal(limitProfile('not-a-real-profile').id, WRITING_LIMITS[0].id);

  const empty = limitStatus(0, 280);
  assert.equal(empty.status, 'empty');
  assert.equal(empty.pct, 0);

  const ok = limitStatus(100, 280);
  assert.equal(ok.status, 'ok');
  assert.equal(ok.remaining, 180);
  assert.equal(ok.over, 0);

  const near = limitStatus(260, 280);
  assert.equal(near.status, 'near');
  assert.equal(near.remaining, 20);

  const exact = limitStatus(280, 280);
  assert.equal(exact.status, 'near');
  assert.equal(exact.remaining, 0);
  assert.equal(exact.over, 0);

  const over = limitStatus(281, 280);
  assert.equal(over.status, 'over');
  assert.equal(over.over, 1);
  assert.equal(over.pct, 100);
  assert.equal(over.remaining, 0);
});

test('goalStatus tracks progress, completion and overflow; non-positive target is inactive', () => {
  const g = goalStatus(137, 500);
  assert.deepEqual(g, { active: true, current: 137, target: 500, pct: 27, rawPct: 27.4, remaining: 363, over: 0, done: false });
  const done = goalStatus(500, 500);
  assert.equal(done.done, true);
  assert.equal(done.pct, 100);
  const over = goalStatus(550, 500);
  assert.equal(over.done, true);
  assert.equal(over.pct, 100);
  assert.equal(over.rawPct, 110);
  assert.equal(over.over, 50);
  assert.equal(goalStatus(10, 0).active, false);
  assert.equal(goalStatus(10, Number.NaN).active, false);
});

test('formatDuration formats seconds, minutes and hours', () => {
  assert.equal(formatDuration(0), '0 sec');
  assert.equal(formatDuration(45), '45 sec');
  assert.equal(formatDuration(60), '1 min');
  assert.equal(formatDuration(95), '1 min 35 sec');
  assert.equal(formatDuration(3600), '1 hr');
  assert.equal(formatDuration(3660), '1 hr 1 min');
});

test('sample documents have expected sizes and fit their intended platform limits', () => {
  const byId = Object.fromEntries(WORD_COUNTER_SAMPLES.map((s) => [s.id, s]));
  const essay = analyzeText(byId.essay.text);
  assert.equal(essay.words, 137);
  assert.equal(essay.paragraphs, 4);
  assert.equal(essay.chars, 738);
  const tweet = analyzeText(byId.tweet.text);
  assert.equal(tweet.chars, 203);
  assert.equal(limitStatus(tweet.chars, limitProfile('x').limit).status, 'ok');
  const meta = analyzeText(byId.meta.text);
  assert.equal(meta.chars, 135);
  assert.equal(limitStatus(meta.chars, limitProfile('meta').limit).status, 'ok');
  assert.ok(limitStatus(essay.chars, limitProfile('x').limit).status === 'over');
});

test('buildTextReport includes all sections and limit/goal outcomes', () => {
  const stats = analyzeText(WORD_COUNTER_SAMPLES[0].text);
  const readability = analyzeReadability(WORD_COUNTER_SAMPLES[0].text, stats);
  const keywords = keywordDensity(WORD_COUNTER_SAMPLES[0].text, 'single');
  const profile = limitProfile('x');
  const report = buildTextReport({
    stats,
    readability,
    keywords,
    limit: { profile, status: limitStatus(stats.chars, profile.limit) },
    goal: { unit: 'words', status: goalStatus(stats.words, 500) },
  });
  assert.ok(report.startsWith('WORD COUNTER REPORT'));
  assert.ok(report.includes('Words: 137'));
  assert.ok(report.includes('Characters: 738'));
  assert.ok(report.includes('Flesch Reading Ease: 80.7 / 100 — Easy'));
  assert.ok(report.includes('KEYWORD DENSITY (single words, common words excluded)'));
  assert.ok(report.includes('calm: 2 × (1.5%)'));
  assert.ok(report.includes('PLATFORM LIMIT — X post (280 characters)'));
  assert.ok(report.includes('over by 458'));
  assert.ok(report.includes('GOAL (words)'));
  assert.ok(report.includes('27.4%, 363 to go'));

  const emptyReport = buildTextReport({
    stats: analyzeText(''),
    readability: null,
    keywords: keywordDensity('', 'single'),
    limit: null,
    goal: null,
  });
  assert.ok(emptyReport.includes('Not enough English text'));
  assert.ok(emptyReport.includes('No keywords found yet.'));
  assert.ok(!emptyReport.includes('PLATFORM LIMIT'));
});
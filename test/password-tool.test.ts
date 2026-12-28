import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PASSPHRASE_WORDS,
  LOWER_CHARS,
  UPPER_CHARS,
  NUMBER_CHARS,
  SYMBOL_SETS,
  AMBIGUOUS_CHARS,
  passwordGroups,
  randomPool,
  generateRandomPasswordChecked,
  generateRandomPassword,
  entropyBitsForRandom,
  generatePassphraseChecked,
  generatePassphrase,
  passphraseBitsPerWord,
  entropyBitsForPassphrase,
  generatePinChecked,
  generatePin,
  entropyBitsForPin,
  strengthFromBits,
  crackTimeForBits,
  crackTimes,
  formatDuration,
  poolBreakdown,
} from '../src/lib/password-tool.ts';

const base = {
  length: 16,
  lower: true,
  upper: true,
  numbers: true,
  symbols: true,
  symbolSet: 'common' as const,
  includeEach: true,
  excludeAmbiguous: false,
  noRepeat: false,
  excludeChars: '',
};

test('wordlist: 1296 unique lowercase words', () => {
  assert.equal(PASSPHRASE_WORDS.length, 1296);
  assert.equal(new Set(PASSPHRASE_WORDS).size, 1296);
  assert.ok(PASSPHRASE_WORDS.every((w) => /^[a-z-]+$/.test(w)));
  assert.ok(Math.abs(passphraseBitsPerWord() - 10.34) < 0.01);
});

test('random password: length, character pool and includeEach', () => {
  const pw = generateRandomPassword(base);
  assert.equal(pw.length, 16);
  assert.match(pw, /[a-z]/);
  assert.match(pw, /[A-Z]/);
  assert.match(pw, /[0-9]/);
  assert.match(pw, /[!@#$%^&*()\-_=+]/);
  const pool = new Set([LOWER_CHARS, UPPER_CHARS, NUMBER_CHARS, SYMBOL_SETS.common].join(''));
  assert.ok([...pw].every((c) => pool.has(c)));
  // Different calls differ (crypto RNG)
  const set = new Set(Array.from({ length: 20 }, () => generateRandomPassword(base)));
  assert.ok(set.size >= 19);
});

test('random password: every generated password includes each selected type across many draws', () => {
  const o = { ...base, length: 8, includeEach: true };
  for (let i = 0; i < 200; i++) {
    const pw = generateRandomPassword(o);
    assert.match(pw, /[a-z]/);
    assert.match(pw, /[A-Z]/);
    assert.match(pw, /[0-9]/);
    assert.match(pw, /[!@#$%^&*()\-_=+]/);
  }
});

test('exclude ambiguous removes 0 O 1 l I |', () => {
  const o = { ...base, excludeAmbiguous: true, includeEach: false };
  const res = generateRandomPasswordChecked({ ...o, length: 128 });
  assert.ok(res.ok);
  if (res.ok) for (const c of AMBIGUOUS_CHARS) assert.ok(!res.password.includes(c), `should not contain ${c}`);
  const groups = passwordGroups({ ...base, excludeAmbiguous: true });
  const all = groups.map((g) => g.chars).join('');
  for (const c of AMBIGUOUS_CHARS) assert.ok(!all.includes(c));
  assert.equal(randomPool({ ...base, excludeAmbiguous: true }).size, 26 + 26 + 10 + 14 - 5);
});

test('excludeChars removes custom characters from groups and pool', () => {
  const o = { ...base, excludeChars: 'aeiou015' };
  const groups = passwordGroups(o);
  const all = groups.map((g) => g.chars).join('');
  for (const c of 'aeiou015') assert.ok(!all.includes(c));
  assert.equal(groups.find((g) => g.id === 'lower')!.chars.length, 21);
  assert.equal(groups.find((g) => g.id === 'numbers')!.chars.length, 7);
  const pw = generateRandomPassword({ ...o, length: 40, includeEach: false });
  for (const c of 'aeiou015') assert.ok(!pw.includes(c));
});

test('noRepeat: unique characters and limit error', () => {
  const o = { ...base, length: 40, noRepeat: true, includeEach: false };
  const pw = generateRandomPassword(o);
  assert.equal(pw.length, 40);
  assert.equal(new Set(pw).size, 40);
  const err = generateRandomPasswordChecked({ ...o, length: 77 });
  assert.equal(err.ok, false);
  if (!err.ok) assert.match(err.error, /at most 76 characters/);
  const letterErr = generateRandomPasswordChecked({ ...o, length: 27, upper: false, numbers: false, symbols: false });
  assert.equal(letterErr.ok, false);
  if (!letterErr.ok) assert.match(letterErr.error, /at most 26 characters/);
});

test('validation errors: no sets, too short for includeEach, bad length, empty pool', () => {
  const none = generateRandomPasswordChecked({ ...base, lower: false, upper: false, numbers: false, symbols: false });
  assert.equal(none.ok, false);
  if (!none.ok) assert.match(none.error, /Select at least one character type/);
  const short = generateRandomPasswordChecked({ ...base, length: 3 });
  assert.equal(short.ok, false);
  if (!short.ok) assert.match(short.error, /between 4 and 128/);
  const tooMany = generateRandomPasswordChecked({ ...base, length: 4, lower: true, upper: true, numbers: true, symbols: true, includeEach: true });
  assert.equal(tooMany.ok, true); // 4 groups, length 4 ok
  const impossible = generateRandomPasswordChecked({ ...base, length: 4, includeEach: true, excludeChars: LOWER_CHARS + UPPER_CHARS + NUMBER_CHARS + SYMBOL_SETS.common });
  assert.equal(impossible.ok, false);
  // length 4 with 4 groups but one group emptied by exclusion -> fewer groups, still ok if >=1 group left
  const oneGroup = generateRandomPasswordChecked({ ...base, length: 4, includeEach: true, lower: false, upper: false, numbers: false, symbols: true });
  assert.equal(oneGroup.ok, true);
});

test('deterministic rng: zero rng produces expected deterministic picks', () => {
  const rng = () => 0;
  const res = generateRandomPasswordChecked({ ...base, length: 4, includeEach: false, noRepeat: false, symbols: false, numbers: false, upper: false }, rng);
  assert.equal(res.ok, true);
  if (res.ok) assert.equal(res.password, 'aaaa');
});

test('entropy: random pool math (standard and no-repeat)', () => {
  const bits = entropyBitsForRandom({ ...base, length: 16 });
  assert.ok(Math.abs(bits - 16 * Math.log2(76)) < 1e-9);
  const noRep = entropyBitsForRandom({ ...base, length: 10, lower: true, upper: false, numbers: false, symbols: false, noRepeat: true });
  let expected = 0;
  for (let i = 0; i < 10; i++) expected += Math.log2(26 - i);
  assert.ok(Math.abs(noRep - expected) < 1e-9);
  assert.ok(noRep < 10 * Math.log2(26));
  assert.equal(entropyBitsForRandom({ ...base, lower: false, upper: false, numbers: false, symbols: false }), 0);
});

test('poolBreakdown reports counts per selected group', () => {
  const b = poolBreakdown({ ...base, excludeAmbiguous: true });
  assert.deepEqual(b, [
    { label: 'lowercase', count: 25 },
    { label: 'uppercase', count: 24 },
    { label: 'numbers', count: 8 },
    { label: 'symbols', count: 14 },
  ]);
});

test('passphrase: word count, separator, capitalize, number, entropy', () => {
  const rng = () => 0;
  const p1 = generatePassphraseChecked({ words: 5, separator: '-', capitalize: false, number: false }, rng);
  assert.ok(p1.ok);
  if (p1.ok) {
    assert.equal(p1.passphrase, Array(5).fill(PASSPHRASE_WORDS[0]).join('-'));
    assert.ok(Math.abs(p1.entropyBits - 5 * Math.log2(1296)) < 1e-9);
  }
  const p2 = generatePassphrase({ words: 4, separator: ' ', capitalize: true, number: true });
  const parts = p2.split(' ');
  assert.equal(parts.length, 5);
  assert.match(parts[4], /^\d{2}$/);
  for (const w of parts.slice(0, 4)) assert.match(w, /^[A-Z]/);
  assert.ok(Math.abs(entropyBitsForPassphrase({ words: 4, separator: ' ', capitalize: true, number: true }) - (4 * Math.log2(1296) + Math.log2(100))) < 1e-9);
  const p3 = generatePassphrase({ words: 6, separator: '', capitalize: false, number: false });
  assert.equal(p3.length >= 18, true);
  const bad = generatePassphraseChecked({ words: 2, separator: '-', capitalize: false, number: false });
  assert.equal(bad.ok, false);
});

test('PIN: digits only, length, no-repeat uniqueness, errors', () => {
  const pin = generatePin({ length: 6, noRepeat: false });
  assert.match(pin, /^\d{6}$/);
  const pin2 = generatePin({ length: 6, noRepeat: true });
  assert.match(pin2, /^\d{6}$/);
  assert.equal(new Set(pin2).size, 6);
  const bad = generatePinChecked({ length: 11, noRepeat: true });
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.match(bad.error, /at most 10 digits/);
  const short = generatePinChecked({ length: 2, noRepeat: false });
  assert.equal(short.ok, false);
  const bits = entropyBitsForPin({ length: 4, noRepeat: false });
  assert.ok(Math.abs(bits - 4 * Math.log2(10)) < 1e-9);
  const noRep = entropyBitsForPin({ length: 4, noRepeat: true });
  let exp = 0;
  for (let i = 0; i < 4; i++) exp += Math.log2(10 - i);
  assert.ok(Math.abs(noRep - exp) < 1e-9);
});

test('strength thresholds', () => {
  assert.equal(strengthFromBits(20).label, 'Very weak');
  assert.equal(strengthFromBits(39.9).level, 0);
  assert.equal(strengthFromBits(40).label, 'Fair');
  assert.equal(strengthFromBits(60).label, 'Good');
  assert.equal(strengthFromBits(80).label, 'Strong');
  assert.equal(strengthFromBits(100).label, 'Very strong');
  assert.equal(strengthFromBits(104).level, 4);
});

test('crack time formatting and scenarios', () => {
  assert.equal(formatDuration(0), 'instantly');
  assert.equal(formatDuration(0.4), 'under 1 second');
  assert.equal(formatDuration(1), '1 second');
  assert.equal(formatDuration(90), '2 minutes');
  assert.equal(formatDuration(7200), '2 hours');
  assert.equal(formatDuration(86400 * 3), '3 days');
  assert.equal(formatDuration(31_557_600 * 5), '5 years');
  assert.match(formatDuration(31_557_600 * 2500), /2\.5 thousand years/);
  assert.match(formatDuration(31_557_600 * 2_500_000), /2\.5 million years/);
  assert.match(formatDuration(31_557_600 * 2_500_000_000), /2\.5 billion years/);
  assert.equal(formatDuration(31_557_600 * 20_000_000_000), 'longer than the age of the universe');

  assert.equal(crackTimeForBits(0, 100), 'instantly');
  // 2^19 guesses at 100/s = 5242.88 s = 1.456 h -> 1.5 hours
  assert.equal(crackTimeForBits(20, 100), '1.5 hours');
  const rows = crackTimes(100);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r) => r.id), ['online', 'slow', 'fast']);
  for (const r of rows) assert.equal(r.time, 'longer than the age of the universe');
  // 60 bits online: 2^59 / 100 s ≈ 182 million years — still a readable number
  assert.match(crackTimes(60)[0].time, /million years/);
});

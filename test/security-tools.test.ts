import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generatePassword,
  generatePasswords,
  passwordAlphabet,
  passwordEntropyBits,
  passwordStrength,
  aesEncrypt,
  aesDecrypt,
  CHAR_SYMBOLS,
  AMBIGUOUS,
} from '../src/lib/security-tools.ts';

function seededRng(seed: number) {
  let s = seed >>> 0;
  return (max: number) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s % max;
  };
}

test('generatePassword respects length and character classes', () => {
  for (let i = 0; i < 30; i++) {
    const pw = generatePassword({ length: 20, symbols: true, upper: true, lower: true, numbers: true });
    assert.equal(pw.length, 20);
    assert.match(pw, /[a-z]/);
    assert.match(pw, /[A-Z]/);
    assert.match(pw, /[0-9]/);
    assert.ok([...pw].some((c) => CHAR_SYMBOLS.includes(c)));
  }
});

test('generatePassword length is clamped to 6..128', () => {
  assert.equal(generatePassword({ length: 2 }).length, 6);
  assert.equal(generatePassword({ length: 999 }).length, 128);
});

test('generatePassword only uses selected sets', () => {
  for (let i = 0; i < 20; i++) {
    const pw = generatePassword({ length: 24, lower: true, upper: false, numbers: false, symbols: false });
    assert.match(pw, /^[a-z]+$/);
  }
  assert.throws(() => generatePassword({ lower: false, upper: false, numbers: false, symbols: false }), /at least one/);
});

test('generatePassword excludeAmbiguous removes look-alike characters', () => {
  for (let i = 0; i < 30; i++) {
    const pw = generatePassword({ length: 40, symbols: true, excludeAmbiguous: true });
    for (const ch of pw) assert.ok(!AMBIGUOUS.includes(ch), `ambiguous char ${ch} in ${pw}`);
  }
});

test('generatePassword noRepeat has unique characters', () => {
  const pw = generatePassword({ length: 20, symbols: true, noRepeat: true });
  assert.equal(new Set(pw).size, pw.length);
});

test('generatePassword is deterministic with an injected rng', () => {
  const a = generatePassword({ length: 16, symbols: true }, seededRng(42));
  const b = generatePassword({ length: 16, symbols: true }, seededRng(42));
  assert.equal(a, b);
  const c = generatePassword({ length: 16, symbols: true }, seededRng(43));
  assert.notEqual(a, c);
});

test('generatePasswords returns requested count within 1..20', () => {
  const list = generatePasswords(5, { length: 12 });
  assert.equal(list.length, 5);
  assert.equal(new Set(list).size, 5);
  assert.equal(generatePasswords(99).length, 20);
  assert.equal(generatePasswords(0).length, 1);
});

test('passwordAlphabet matches enabled sets', () => {
  assert.equal(passwordAlphabet({ lower: true, upper: false, numbers: false, symbols: false }).length, 26);
  assert.equal(passwordAlphabet({ lower: true, upper: true, numbers: true, symbols: true }).length, 26 + 26 + 10 + CHAR_SYMBOLS.length);
});

test('passwordEntropyBits and strength labels', () => {
  assert.equal(passwordEntropyBits(''), 0);
  const weak = passwordEntropyBits('abcde');
  const strong = passwordEntropyBits('K9#mP2$vL8@qR4!x');
  assert.ok(strong > weak);
  assert.equal(passwordStrength(20).label, 'Weak');
  assert.equal(passwordStrength(50).label, 'Fair');
  assert.equal(passwordStrength(70).label, 'Good');
  assert.equal(passwordStrength(90).label, 'Strong');
  assert.equal(passwordStrength(120).label, 'Excellent');
});

test('AES-GCM encrypt/decrypt roundtrip with unicode text', async () => {
  const text = 'Hello CodeTiny — 你好，世界! 🔐';
  const enc = await aesEncrypt(text, 'correct horse battery staple');
  assert.equal(enc.ok, true);
  if (!enc.ok) return;
  assert.ok(enc.value.startsWith('CT1:'));
  const dec = await aesDecrypt(enc.value, 'correct horse battery staple');
  assert.deepEqual(dec, { ok: true, value: text });
});

test('AES-GCM produces different ciphertext each time (random salt/iv)', async () => {
  const a = await aesEncrypt('same', 'pw');
  const b = await aesEncrypt('same', 'pw');
  assert.ok(a.ok && b.ok);
  if (a.ok && b.ok) assert.notEqual(a.value, b.value);
});

test('AES-GCM decrypt rejects wrong passphrase, tampered payload and bad input', async () => {
  const enc = await aesEncrypt('secret message', 'pw-one');
  assert.ok(enc.ok);
  if (!enc.ok) return;
  const wrong = await aesDecrypt(enc.value, 'pw-two');
  assert.equal(wrong.ok, false);
  const tampered = enc.value.slice(0, -4) + (enc.value.endsWith('AAAA') ? 'BBBB' : 'AAAA');
  const t = await aesDecrypt(tampered, 'pw-one');
  assert.equal(t.ok, false);
  assert.equal((await aesDecrypt('not-a-payload', 'pw')).ok, false);
  assert.equal((await aesDecrypt('CT1:@@@', 'pw')).ok, false);
  assert.equal((await aesEncrypt('x', '')).ok, false);
  assert.equal((await aesDecrypt(enc.value, '')).ok, false);
});
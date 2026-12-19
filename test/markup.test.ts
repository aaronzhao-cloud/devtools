import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatXml, minifyXml, formatSql, minifySql, textStats } from '../src/lib/markup.ts';

test('formatXml pretty prints nested elements', () => {
  const r = formatXml('<root><a>1</a><b><c/></b></root>');
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.value, '<root>\n  <a>1</a>\n  <b>\n    <c/>\n  </b>\n</root>');
});

test('formatXml keeps attributes, declaration, comments, CDATA', () => {
  const xml = `<?xml version="1.0"?><users><user id="1" name="a > b">Ann</user><!-- note --><raw><![CDATA[<x>]]></raw></users>`;
  const r = formatXml(xml);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(
    r.value,
    '<?xml version="1.0"?>\n<users>\n  <user id="1" name="a > b">Ann</user>\n  <!-- note -->\n  <raw>\n    <![CDATA[<x>]]>\n  </raw>\n</users>',
  );
  // minify keeps the '>' inside the attribute value intact
  const m = minifyXml(xml);
  assert.ok(m.ok);
  if (m.ok) assert.ok(m.value.includes('name="a > b"'));
});

test('formatXml custom indent & empty input', () => {
  const r = formatXml('<a><b/></a>', '\t');
  assert.ok(r.ok && r.value === '<a>\n\t<b/>\n</a>');
  assert.equal(formatXml('   ').ok, false);
  assert.equal(minifyXml('').ok, false);
});

test('formatXml reports mismatched/unclosed/unexpected tags', () => {
  const mismatch = formatXml('<a><b></a></b>');
  assert.equal(mismatch.ok, false);
  if (!mismatch.ok) assert.match(mismatch.message, /Mismatched closing tag/);
  const unclosed = formatXml('<a><b>');
  assert.equal(unclosed.ok, false);
  if (!unclosed.ok) assert.match(unclosed.message, /Unclosed tag <b>/);
  const extra = formatXml('<a></a></b>');
  assert.equal(extra.ok, false);
  if (!extra.ok) assert.match(extra.message, /Unexpected closing tag/);
});

test('minifyXml collapses inter-tag whitespace and trims text', () => {
  const m = minifyXml('<a>\n  <b>  hi  </b>\n  <c x="1"/>\n</a>');
  assert.ok(m.ok && m.value === '<a><b>hi</b><c x="1"/></a>');
});

test('formatSql formats SELECT with clauses, lists and AND', () => {
  const r = formatSql('select id, name from users where id = 1 and active = true order by name limit 10');
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(
    r.value,
    'SELECT\n  id,\n  name\nFROM\n  users\nWHERE\n  id = 1\n  AND active = TRUE\nORDER BY\n  name\nLIMIT\n  10',
  );
});

test('formatSql keeps string literals and keywords inside strings untouched', () => {
  const r = formatSql("SELECT 'a  from where' AS x, count(*) FROM t WHERE note = 'select 1'");
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.ok(r.value.includes("'a  from where'"));
  assert.ok(r.value.includes("'select 1'"));
  assert.ok(r.value.includes('count(*)'));
  assert.ok(r.value.includes('SELECT\n  AS x') === false);
});

test('formatSql JOIN + subquery + identifier dot handling', () => {
  const r = formatSql('select u.id from users u left join orders o on o.user_id = u.id where u.id in (select user_id from admins)');
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.ok(r.value.includes('FROM\n  users u'));
  assert.ok(r.value.includes('LEFT JOIN\n  orders o ON o.user_id = u.id'));
  assert.ok(r.value.includes('WHERE\n  u.id IN (SELECT user_id FROM admins)'));
});

test('formatSql INSERT VALUES and UPDATE SET line up under the clause', () => {
  const ins = formatSql("insert into users (id, name) values (1, 'a'), (2, 'b')");
  assert.ok(ins.ok);
  if (ins.ok) assert.equal(ins.value, "INSERT INTO\n  users(id, name)\nVALUES\n  (1, 'a'),\n  (2, 'b')");
  const upd = formatSql("update users set name = 'x', age = 1 where id = 1");
  assert.ok(upd.ok);
  if (upd.ok) assert.equal(upd.value, "UPDATE\n  users\nSET\n  name = 'x',\n  age = 1\nWHERE\n  id = 1");
});

test('formatSql lowercase option and empty input', () => {
  const r = formatSql('SELECT a FROM t', { uppercase: false });
  assert.ok(r.ok && r.value.startsWith('select\n'));
  assert.equal(formatSql('   ').ok, false);
});

test('minifySql collapses whitespace but preserves strings', () => {
  const m = minifySql("select   a ,  b\n from t where x = 'a  from  b'  -- c\n and y = 1;");
  assert.ok(m.ok);
  if (!m.ok) return;
  assert.equal(m.value, "select a, b from t where x = 'a  from  b' and y = 1;");
  assert.equal(minifySql('   ').ok, false);
});

test('minifySql keeps block comments and handles parentheses', () => {
  const m = minifySql('SELECT count( * ) /* c */ FROM t');
  assert.ok(m.ok);
  if (!m.ok) return;
  assert.equal(m.value, 'SELECT count(*) /* c */ FROM t');
});

test('textStats counts words, chars, bytes, sentences, paragraphs, lines', () => {
  const s = textStats('Hello world. This is a test!\n\nSecond paragraph here?');
  assert.equal(s.words, 9);
  assert.equal(s.sentences, 3);
  assert.equal(s.paragraphs, 2);
  assert.equal(s.lines, 3);
  assert.equal(s.chars, 52);
  assert.equal(s.charsNoSpaces, 43);
  assert.equal(s.bytes, 52);
  assert.equal(s.readingMinutes, 1);
});

test('textStats handles empty and multibyte text', () => {
  const e = textStats('');
  assert.equal(e.words, 0);
  assert.equal(e.chars, 0);
  assert.equal(e.lines, 0);
  assert.equal(e.paragraphs, 0);
  assert.equal(e.readingMinutes, 0);
  const cjk = textStats('你好世界');
  assert.equal(cjk.chars, 4);
  assert.equal(cjk.bytes, 12);
  assert.equal(cjk.charsNoSpaces, 4);
  const many = textStats(Array.from({ length: 450 }, () => 'word').join(' '));
  assert.equal(many.readingMinutes, 3);
});
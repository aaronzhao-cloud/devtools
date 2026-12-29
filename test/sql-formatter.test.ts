import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatSql, highlightSqlHtml, minifySql } from '../src/lib/markup.ts';

test('formatSql caseMode preserve keeps keyword case', () => {
  const r = formatSql('select a from t where x = 1', { caseMode: 'preserve' });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.match(r.value, /^select\n {2}a\nfrom\n {2}t\nwhere\n {2}x = 1$/);
});

test('formatSql caseMode lower lowercases keywords', () => {
  const r = formatSql('SELECT a FROM t', { caseMode: 'lower' });
  assert.ok(r.ok && r.value.startsWith('select\n'));
});

test('highlightSqlHtml preserves text and escapes HTML', () => {
  const sql = "SELECT '<b>x</b>' FROM t -- note <script>";
  const html = highlightSqlHtml(sql);
  assert.ok(html.includes("&lt;b&gt;x&lt;/b&gt;"));
  assert.ok(!html.includes('<b>'));
  assert.ok(html.includes('sql-k'));
  assert.ok(html.includes('sql-s'));
  assert.ok(html.includes('sql-c'));
  assert.ok(highlightSqlHtml('SELECT\n  a\nFROM t') === highlightSqlHtml('SELECT\n  a\nFROM t'));
  assert.ok(highlightSqlHtml('SELECT a\nFROM t').includes('\n'));
});

test('minifySql and formatSql round trip tokens', () => {
  const src = "select a, b from t where x = 'a  b'";
  const f = formatSql(src);
  assert.ok(f.ok);
  if (!f.ok) return;
  const m = minifySql(f.value);
  assert.ok(m.ok);
  if (m.ok) assert.equal(m.value, "SELECT a, b FROM t WHERE x = 'a  b'");
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { formatGraphql, minifyGraphql, validateGraphql, tokenizeGraphql } from '../src/lib/graphql-format.ts';

const SAMPLE = `query GetUser($id: ID!, $withPosts: Boolean = false) {
  user(id: $id) @include(if: true) {
    id
    name
    profile { avatarUrl bio }
    posts(first: 10, orderBy: {field: CREATED_AT, direction: DESC}) where: { published: true } {
      edges { node { id title } }
      pageInfo { hasNextPage endCursor }
    }
    ... on Admin { permissions }
    ...UserExtra
  }
}
fragment UserExtra on User { email }`;

test('graphql-format: formats a query with nested selections, args, objects, inline fragments and spreads', () => {
  const r = formatGraphql(`query GetUser($id: ID!, $withPosts: Boolean=false){user(id:$id)@include(if:true){id name profile{avatarUrl bio} posts(first:10 orderBy:{field:CREATED_AT direction:DESC} where:{published:true}){edges{node{id title}} pageInfo{hasNextPage endCursor}} ... on Admin{permissions} ...UserExtra}} fragment UserExtra on User{email}`);
  assert.equal(r.ok, true, r.ok ? '' : r.error);
  if (!r.ok) return;
  assert.equal(r.code, `query GetUser($id: ID!, $withPosts: Boolean = false) {
  user(id: $id) @include(if: true) {
    id
    name
    profile {
      avatarUrl
      bio
    }
    posts(first: 10, orderBy: { field: CREATED_AT, direction: DESC }, where: { published: true }) {
      edges {
        node {
          id
          title
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
    ... on Admin {
      permissions
    }
    ...UserExtra
  }
}

fragment UserExtra on User {
  email
}
`);
});

test('graphql-format: alias keeps alias: field on one line and preserves comments', () => {
  const r = formatGraphql(`# get viewer
query { me { id } viewer: user(id: "1") { displayName } }`);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.startsWith('# get viewer\nquery {'));
  assert.ok(r.code.includes('viewer: user(id: "1") {'));
});

test('graphql-format: long argument lists wrap one per line and lists stay readable', () => {
  const longArgs = Array.from({ length: 8 }, (_, i) => `arg${i}: "value-${i}-padding-padding"`).join(', ');
  const r = formatGraphql(`query Q { search(${longArgs}, ids: [1, 2, 3, 4]) { id } }`);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const lines = r.code.split('\n');
  assert.ok(lines.some((l) => l.trim() === 'search('));
  assert.ok(lines.some((l) => l.trim() === 'arg0: "value-0-padding-padding",'));
  assert.ok(r.code.includes('ids: [1, 2, 3, 4]'));

  const r2 = formatGraphql('mutation { delete(id: 1) }');
  assert.equal(r2.ok, true);
  if (r2.ok) assert.equal(r2.code, 'mutation {\n  delete(id: 1)\n}\n');
});

test('graphql-format: mutation, subscription and anonymous shorthand queries', () => {
  const m = formatGraphql('mutation CreatePost($input: PostInput!){createPost(input:$input){id}}');
  assert.equal(m.ok, true);
  if (m.ok) assert.equal(m.code, 'mutation CreatePost($input: PostInput!) {\n  createPost(input: $input) {\n    id\n  }\n}\n');

  const s = formatGraphql('subscription OnMsg { messageAdded(room: "x") { id text } }');
  assert.equal(s.ok, true);
  if (s.ok) assert.ok(s.code.startsWith('subscription OnMsg {\n  messageAdded(room: "x") {'));

  const anon = formatGraphql('{  users { id }  }');
  assert.equal(anon.ok, true);
  if (anon.ok) assert.equal(anon.code, '{\n  users {\n    id\n  }\n}\n');
});

test('graphql-format: stats count operations, fragments, fields and depth', () => {
  const r = formatGraphql(SAMPLE);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.stats.operations, 1);
  assert.equal(r.stats.fragments, 1);
  assert.ok(r.stats.fields >= 12);
  assert.ok(r.stats.depth >= 4);
});

test('graphql-format: syntax errors return friendly messages with line/column', () => {
  const noSel = formatGraphql('query Foo');
  assert.equal(noSel.ok, false);
  if (!noSel.ok) {
    assert.match(noSel.error, /no selection set/);
    assert.equal(noSel.line, 1);
  }
  const unclosed = formatGraphql('query Foo { user { id }');
  assert.equal(unclosed.ok, false);
  if (!unclosed.ok) assert.match(unclosed.error, /Unclosed/);

  const empty = formatGraphql('query Foo { }');
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.match(empty.error, /Empty selection set/);

  const stray = formatGraphql('query Foo { id } }');
  assert.equal(stray.ok, false);
  if (!stray.ok) assert.match(stray.error, /Unexpected “}”/);

  const badStr = formatGraphql('query { a(x: "oops) }');
  assert.equal(badStr.ok, false);
  if (!badStr.ok) assert.match(badStr.error, /Unterminated string/);

  const badFrag = formatGraphql('query Q { ...Missing }');
  assert.equal(badFrag.ok, false);
  if (!badFrag.ok) assert.match(badFrag.error, /Unknown fragment/);

  const badVar = formatGraphql('query Q($: ID) { id }');
  assert.equal(badVar.ok, false);

  const badColon = formatGraphql('query Q { field(a:) }');
  assert.equal(badColon.ok, false);
  if (!badColon.ok) assert.match(badColon.error, /Missing value/);

  const badChar = formatGraphql('query Q { a; }');
  assert.equal(badChar.ok, false);
  if (!badChar.ok) assert.match(badChar.error, /Unexpected character “;”/);
});

test('graphql-format: validation warnings for duplicate names, mixed anonymous ops and unused fragments', () => {
  const dup = validateGraphql('query A { id } query A { name }');
  assert.equal(dup.ok, true);
  assert.ok(dup.warnings.some((w) => /Duplicate operation name “A”/.test(w.message)));

  const anon = validateGraphql('query A { id } { name }');
  assert.equal(anon.ok, true);
  assert.ok(anon.warnings.some((w) => /Anonymous operation/.test(w.message)));

  const unusedFrag = validateGraphql('query A { id } fragment F on User { id }');
  assert.equal(unusedFrag.ok, true);
});

test('graphql-format: minify strips comments, commas and extra whitespace', () => {
  const m = minifyGraphql(`# comment
    query Q($id: ID!, $n: Int = 10) {
      user(id: $id, first: $n) { id name }   # trailing
    }`);
  assert.equal(m.ok, true);
  if (!m.ok) return;
  assert.equal(m.code, 'query Q($id: ID! $n: Int = 10) { user(id: $id first: $n) { id name } }');
  const bad = minifyGraphql('query {');
  assert.equal(bad.ok, false);
});

test('graphql-format: handles block strings, escaped strings and numbers', () => {
  const r = formatGraphql('query Q { search(q: "he said \\"hi\\"", n: -12.5, ok: true, big: 1000000) { id } }');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.ok(r.code.includes('search(q: "he said \\"hi\\"", n: -12.5, ok: true, big: 1000000) {'));

  const block = formatGraphql('mutation { setBio(bio: """line one\nline two""") { ok } }');
  assert.equal(block.ok, true);

  const tk = tokenizeGraphql('{ a }');
  assert.equal(tk.ok, true);
  if (tk.ok) assert.equal(tk.tokens[tk.tokens.length - 1].type, 'eof');
});
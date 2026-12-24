import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSqlSchema, toMermaid, renderErSvg, layoutEr, stripSqlComments } from '../src/lib/sql-er.ts';

const SHOP_DDL = `
-- A small shop schema
CREATE TABLE users (
  id BIGINT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(120),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE \`products\` (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  sku CHAR(12) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY sku_unique (sku)
);

CREATE TABLE orders (
  id BIGINT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  status VARCHAR(20) DEFAULT 'pending',
  total DECIMAL(10, 2),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE order_items (
  order_id BIGINT NOT NULL,
  product_id INT NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  PRIMARY KEY (order_id, product_id),
  FOREIGN KEY (order_id) REFERENCES orders (id),
  FOREIGN KEY (product_id) REFERENCES products (id)
);

CREATE INDEX idx_orders_user ON orders (user_id);
`;

test('sql-er: parses tables, columns, primary keys and foreign keys', () => {
  const s = parseSqlSchema(SHOP_DDL);
  assert.equal(s.ok, true);
  assert.deepEqual(s.errors, []);
  assert.deepEqual(s.warnings, []);
  assert.deepEqual(s.tables.map((t) => t.name), ['users', 'products', 'orders', 'order_items']);

  const users = s.tables[0];
  assert.deepEqual(users.primaryKey, ['id']);
  assert.deepEqual(users.columns.map((c) => c.name), ['id', 'email', 'name', 'created_at']);
  assert.equal(users.columns[0].pk, true);
  assert.equal(users.columns[0].nullable, false);
  assert.equal(users.columns[1].unique, true);
  assert.equal(users.columns[1].nullable, false);
  assert.equal(users.columns[2].nullable, true);
  assert.equal(users.columns[2].type, 'varchar(120)');
  assert.equal(users.columns[3].type, 'timestamp');

  const products = s.tables[1];
  assert.equal(products.name, 'products');
  assert.equal(products.columns[2].type, 'decimal(10,2)');
  assert.equal(products.columns[1].unique, true);
  assert.equal(products.primaryKey[0], 'id');

  const orders = s.tables[2];
  const userId = orders.columns.find((c) => c.name === 'user_id')!;
  assert.deepEqual(userId.references, { table: 'users', column: 'id', inferred: false });

  const items = s.tables[3];
  assert.deepEqual(items.primaryKey, ['order_id', 'product_id']);
  assert.equal(items.columns[0].references?.table, 'orders');
  assert.equal(items.columns[1].references?.table, 'products');

  const confirmed = s.relations.filter((r) => !r.inferred);
  assert.equal(confirmed.length, 3);
  assert.deepEqual(
    confirmed.map((r) => `${r.from}.${r.fromColumns.join(',')}->${r.to}.${r.toColumns.join(',')}`),
    ['orders.user_id->users.id', 'order_items.order_id->orders.id', 'order_items.product_id->products.id']
  );
  assert.ok(confirmed.some((r) => r.name === 'fk_orders_user'));
});

test('sql-er: guesses *_id links when no FK constraint exists, and can be turned off', () => {
  const ddl = `
    CREATE TABLE users (id INT PRIMARY KEY, email VARCHAR(255));
    CREATE TABLE categories (id INT PRIMARY KEY, name VARCHAR(60));
    CREATE TABLE posts (id INT PRIMARY KEY, user_id INT NOT NULL, category_id INT, external_id VARCHAR(40));
  `;
  const s = parseSqlSchema(ddl);
  assert.equal(s.ok, true);
  const inferred = s.relations.filter((r) => r.inferred);
  assert.equal(inferred.length, 2);
  assert.deepEqual(inferred.map((r) => `${r.from}.${r.fromColumns[0]}->${r.to}.${r.toColumns[0]}`), ['posts.user_id->users.id', 'posts.category_id->categories.id']);
  assert.equal(s.tables[2].columns.find((c) => c.name === 'category_id')!.references?.inferred, true);
  assert.equal(s.warnings.length, 2);
  assert.ok(s.warnings[0].includes('posts.user_id'));

  const off = parseSqlSchema(ddl, { infer: false });
  assert.equal(off.relations.length, 0);
  assert.equal(off.warnings.length, 0);
});

test('sql-er: ALTER TABLE adds keys and warns about unknown targets', () => {
  const ddl = `
    CREATE TABLE teams (id INT PRIMARY KEY, name VARCHAR(80));
    CREATE TABLE members (id INT PRIMARY KEY, team_id INT, user_id INT);
    ALTER TABLE members ADD CONSTRAINT fk_team FOREIGN KEY (team_id) REFERENCES teams (id);
    ALTER TABLE members ADD FOREIGN KEY (user_id) REFERENCES accounts (id);
    ALTER TABLE members ADD UNIQUE (user_id);
    ALTER TABLE ghost ADD FOREIGN KEY (x) REFERENCES teams (id);
  `;
  const s = parseSqlSchema(ddl);
  assert.equal(s.ok, true);
  const r = s.relations.filter((x) => !x.inferred);
  assert.equal(r.length, 2);
  assert.ok(r.some((x) => x.from === 'members' && x.to === 'teams' && x.name === 'fk_team'));
  assert.ok(r.some((x) => x.from === 'members' && x.to === 'accounts'));
  assert.equal(s.tables[1].columns.find((c) => c.name === 'user_id')!.unique, true);
  assert.ok(s.warnings.some((w) => /accounts/.test(w) && /not defined/.test(w)));
  assert.ok(s.warnings.some((w) => /ghost/.test(w)));
});

test('sql-er: syntax and empty input errors', () => {
  assert.equal(parseSqlSchema('').ok, false);
  assert.match(parseSqlSchema('').errors[0], /CREATE TABLE/);
  const noCreate = parseSqlSchema('SELECT * FROM users;');
  assert.equal(noCreate.ok, false);
  assert.match(noCreate.errors[0], /No CREATE TABLE/);
  const unclosed = parseSqlSchema('CREATE TABLE users (id INT PRIMARY KEY, name VARCHAR(20);');
  assert.equal(unclosed.ok, false);
  assert.match(unclosed.errors[0], /Unclosed parenthesis/);
  const emptyBody = parseSqlSchema('CREATE TABLE t ();');
  assert.equal(emptyBody.ok, false);
  const commentsOnly = parseSqlSchema('-- nothing here\n/* block */');
  assert.equal(commentsOnly.ok, false);
});

test('sql-er: comments, strings and quoted identifiers survive tokenization', () => {
  const sql = `CREATE TABLE "weird table" (
    "id" INT PRIMARY KEY, -- trailing comment
    note TEXT DEFAULT 'semi;colon -- not a comment # nope',
    # hash comment
    value INT /* inline */ NOT NULL
  );`;
  const s = parseSqlSchema(sql);
  assert.equal(s.ok, true);
  assert.equal(s.tables[0].name, 'weird table');
  assert.deepEqual(s.tables[0].columns.map((c) => c.name), ['id', 'note', 'value']);
  assert.equal(s.tables[0].columns[2].nullable, false);
  assert.equal(s.tables[0].columns[0].pk, true);
  assert.equal(stripSqlComments('a -- b\nc # d\n/* e */f').replace(/\s+/g, ' ').trim(), 'a c f');
});

test('sql-er: mermaid erDiagram text is valid and includes keys and relations', () => {
  const s = parseSqlSchema(SHOP_DDL);
  const mmd = toMermaid(s);
  assert.match(mmd, /^erDiagram\n/);
  assert.match(mmd, /  users \{\n    bigint id PK\n/);
  assert.match(mmd, /varchar email UK/);
  assert.match(mmd, /bigint user_id FK "refs users\.id"/);
  assert.match(mmd, /users \|\|--o\{ orders : "user_id"/);
  assert.match(mmd, /orders \|\|--o\{ order_items : "order_id"/);
  assert.ok(!mmd.includes('CREATE TABLE'));
  // composite PK produces two PK columns and both are marked
  assert.equal((mmd.match(/bigint order_id PK, FK/g) || []).length, 1);

  const guessSchema = parseSqlSchema('CREATE TABLE users (id INT PRIMARY KEY); CREATE TABLE notes (id INT PRIMARY KEY, user_id INT UNIQUE);');
  const guessed = toMermaid(guessSchema);
  assert.match(guessed, /users \|\|--o\| notes : "user_id"/);
  const noGuess = toMermaid(guessSchema, { includeInferred: false });
  assert.ok(!noGuess.includes('--'));
});

test('sql-er: layout puts parents left of children and does not overlap tables', () => {
  const s = parseSqlSchema(SHOP_DDL);
  const layout = layoutEr(s);
  assert.equal(layout.nodes.length, 4);
  const by = Object.fromEntries(layout.nodes.map((n) => [n.table.name, n]));
  assert.ok(by.users.x < by.orders.x);
  assert.ok(by.orders.x < by.order_items.x);
  for (const a of layout.nodes) {
    for (const b of layout.nodes) {
      if (a === b) continue;
      const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      assert.equal(overlap, false, `${a.table.name} overlaps ${b.table.name}`);
    }
  }
  assert.equal(layout.edges.length, 3);
  assert.ok(layout.width > 0 && layout.height > 0);
});

test('sql-er: renders standalone SVG with tables, edges and inferred styling', () => {
  const s = parseSqlSchema(SHOP_DDL);
  const svg = renderErSvg(s);
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg.trim().endsWith('</svg>'));
  assert.match(svg, /viewBox="0 0 \d+ \d+"/);
  assert.ok(svg.includes('>users<'));
  assert.ok(svg.includes('>order_items<'));
  assert.ok(svg.includes('user_id'));
  assert.ok(svg.includes('marker-end="url(#er-arrow)"'));
  assert.ok(!svg.includes('marker-end="url(#er-arrow-guess)"'));
  assert.ok(!svg.includes('stroke-dasharray'));
  assert.equal((svg.match(/marker-end="url\(#er-arrow\)"/g) || []).length, 3);
  assert.ok(svg.includes('fill="#ffffff"'));

  const guess = parseSqlSchema('CREATE TABLE users (id INT PRIMARY KEY); CREATE TABLE notes (id INT PRIMARY KEY, user_id INT);');
  const svgGuess = renderErSvg(guess);
  assert.ok(svgGuess.includes('stroke-dasharray="5 4"'));
  assert.ok(svgGuess.includes('er-arrow-guess'));
  assert.ok(svgGuess.includes('suggested, no FK declared'));
  const svgNoGuess = renderErSvg(guess, { includeInferred: false });
  assert.ok(!svgNoGuess.includes('marker-end="url(#er-arrow-guess)"'));
  assert.equal(renderErSvg({ tables: [], relations: [] }), '');
});

test('sql-er: svg escapes XML in names and title', () => {
  const s = parseSqlSchema('CREATE TABLE `a<b` (id INT PRIMARY KEY, `c&d` VARCHAR(10));');
  const svg = renderErSvg(s, { title: 'ER "test" & <diagram>' });
  assert.ok(svg.includes('ER &quot;test&quot; &amp; &lt;diagram&gt;'));
  assert.ok(svg.includes('a&lt;b'));
  assert.ok(svg.includes('c&amp;d'));
  assert.ok(!svg.includes('<b>'));
});

test('sql-er: draws self-referencing foreign keys as a loop without changing layers', () => {
  const ddl = `
    CREATE TABLE categories (id INT PRIMARY KEY, name VARCHAR(80), parent_id INT, FOREIGN KEY (parent_id) REFERENCES categories (id));
    CREATE TABLE products (id INT PRIMARY KEY, category_id INT, FOREIGN KEY (category_id) REFERENCES categories (id));
  `;
  const s = parseSqlSchema(ddl);
  assert.equal(s.ok, true);
  assert.equal(s.warnings.length, 0);
  const layout = layoutEr(s);
  assert.equal(layout.edges.length, 2);
  const cat = layout.nodes.find((n) => n.table.name === 'categories')!;
  const prod = layout.nodes.find((n) => n.table.name === 'products')!;
  assert.equal(cat.layer, 0);
  assert.equal(prod.layer, 1);
  const selfEdge = layout.edges.find((e) => e.relation.from === 'categories' && e.relation.to === 'categories')!;
  assert.equal(selfEdge.x1, cat.x + cat.w);
  assert.equal(selfEdge.x2, cat.x + cat.w);
  assert.ok(selfEdge.path.includes('C '));
  const svg = renderErSvg(s);
  assert.equal((svg.match(/marker-end="url\(#er-arrow\)"/g) || []).length, 2);
  assert.ok(svg.includes('categories.parent_id → categories.id'));
});

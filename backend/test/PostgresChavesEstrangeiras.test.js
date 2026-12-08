import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { createPool, initSchema } from '../src/infrastructure/postgres/db.js';
import { PostgresFeatureRepository } from '../src/infrastructure/postgres/PostgresFeatureRepository.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { createTestUsers, deleteTestUsers } from './postgresTestUsers.js';

// I-13: os ids de utilizador são UUID com chave estrangeira para users(id), e a migração no arranque é segura numa
// base de dados que já tinha dados. Só corre com uma base de dados real (TEST_DATABASE_URL); no CI corre sempre.
const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'defina TEST_DATABASE_URL (docker compose up -d)';
const TAG = 'it-test-fk';
// Um schema PostgreSQL só deste teste, para simular uma base antiga sem mexer nas tabelas dos outros testes (que correm em paralelo).
const OLD_DB = 'it_test_fk_antiga';

const USER_COLUMNS = [
  ['features', 'submitter_id'],
  ['features', 'assignee_id'],
  ['votes', 'user_id'],
  ['team_members', 'user_id'],
  ['comments', 'author_id'],
  ['priority_adjustments', 'user_id'],
  ['notifications', 'user_id'],
  ['feature_versions', 'edited_by'],
];

let pool;
let users = {};

before(async () => {
  if (!url) return;
  pool = createPool(url);
  await initSchema(pool);
  await deleteTestUsers(pool, TAG); // restos de uma execução interrompida
  users = await createTestUsers(pool, TAG, ['owner']);
});

after(async () => {
  if (!pool) return;
  await deleteTestUsers(pool, TAG);
  await pool.query(`DROP SCHEMA IF EXISTS ${OLD_DB} CASCADE`);
  await pool.end();
});

// O tipo de cada coluna de utilizador e se tem a chave estrangeira, no schema indicado.
async function columnState(db, schema) {
  const state = {};
  for (const [table, column] of USER_COLUMNS) {
    const type = await db.query('SELECT data_type FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2 AND column_name = $3', [schema, table, column]);
    const fk = await db.query(
      `SELECT 1 FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
       WHERE n.nspname = $1 AND c.conname = $2 AND c.contype = 'f' AND c.confrelid = (quote_ident($1) || '.users')::regclass`,
      [schema, `${table}_${column}_users_fk`],
    );
    state[`${table}.${column}`] = `${type.rows[0]?.data_type}${fk.rowCount ? ' + FK' : ''}`;
  }
  return state;
}

const allLinked = Object.fromEntries(USER_COLUMNS.map(([t, c]) => [`${t}.${c}`, 'uuid + FK']));

test('I-13: as 8 colunas de utilizador são UUID com chave estrangeira para users(id)', { skip }, async () => {
  assert.deepEqual(await columnState(pool, 'public'), allLinked);
});

test('as consultas por utilizador (votos e recuperação da palavra-passe) têm um índice na coluna do utilizador', { skip }, async () => {
  const { rows } = await pool.query(
    "SELECT tablename, indexdef FROM pg_indexes WHERE schemaname = 'public' AND indexname IN ('votes_user_idx', 'password_resets_user_idx') ORDER BY tablename",
  );
  assert.deepEqual(
    rows.map((r) => [r.tablename, r.indexdef.replace(/^.* USING btree /, '')]),
    [
      ['password_resets', '(user_id)'],
      ['votes', '(user_id)'],
    ],
  );
});

test('I-13: a base de dados recusa um pedido cujo autor não é uma conta, e aceita o de uma conta', { skip }, async () => {
  const repo = new PostgresFeatureRepository(pool);
  const orphan = createFeatureRequest({ title: `${TAG} sem conta`, description: 'Teste', submitterId: randomUUID() });
  await assert.rejects(repo.add(orphan), (err) => err.code === '23503'); // foreign_key_violation
  assert.equal(await repo.findById(orphan.id), null);

  const ok = createFeatureRequest({ title: `${TAG} com conta`, description: 'Teste', submitterId: users.owner });
  await repo.add(ok);
  assert.equal((await repo.findById(ok.id)).submitterId, users.owner);
});

test('I-13: numa base antiga, dados que não são contas deixam a coluna como está e avisam; depois de limpos, a coluna é convertida', { skip }, async () => {
  await pool.query(`DROP SCHEMA IF EXISTS ${OLD_DB} CASCADE`);
  await pool.query(`CREATE SCHEMA ${OLD_DB}`);
  // Uma ligação que vê só este schema: o schema.sql cria lá as tabelas, como numa base de dados nova.
  const old = new pg.Pool({ connectionString: url, options: `-c search_path=${OLD_DB}` });
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (msg) => warnings.push(String(msg));
  try {
    await initSchema(old);
    assert.deepEqual(await columnState(old, OLD_DB), allLinked);

    // Volta a como era antes do I-13 (submitter_id TEXT, sem chave) e põe lá um pedido de um utilizador que não existe.
    await old.query('ALTER TABLE features DROP CONSTRAINT features_submitter_id_users_fk');
    await old.query('ALTER TABLE features ALTER COLUMN submitter_id TYPE TEXT');
    await old.query("INSERT INTO features (id, title, description, category, submitter_id) VALUES ($1, 'Antigo', 'Teste', 'INTERFACE', 'it-test-antigo')", [randomUUID()]);

    await initSchema(old); // o arranque não falha
    assert.equal((await columnState(old, OLD_DB))['features.submitter_id'], 'text');
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /I-13: 1 linha\(s\) de features\.submitter_id não apontam para uma conta/);

    await old.query("DELETE FROM features WHERE submitter_id = 'it-test-antigo'");
    await initSchema(old);
    assert.deepEqual(await columnState(old, OLD_DB), allLinked);
    assert.equal(warnings.length, 1, 'sem dados inválidos não há aviso');

    await initSchema(old); // correr outra vez não muda nada (idempotente)
    assert.deepEqual(await columnState(old, OLD_DB), allLinked);
  } finally {
    console.warn = originalWarn;
    await old.end();
  }
});

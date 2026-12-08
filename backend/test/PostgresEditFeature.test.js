import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPool, initSchema } from '../src/infrastructure/postgres/db.js';
import { PostgresFeatureRepository } from '../src/infrastructure/postgres/PostgresFeatureRepository.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { createTestUsers, deleteTestUsers } from './postgresTestUsers.js';

// Só corre com uma base de dados real: docker compose up -d e TEST_DATABASE_URL definido.
const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'defina TEST_DATABASE_URL (docker compose up -d)';
const TAG = 'it-test-edit-feature';
let users = {}; // contas reais (I-13): os ids de utilizador têm chave estrangeira para users(id)
let OWNER;

let pool;
let repo;

before(async () => {
  if (!url) return;
  pool = createPool(url);
  await initSchema(pool);
  await deleteTestUsers(pool, TAG); // restos de uma execução interrompida
  users = await createTestUsers(pool, TAG, ['owner', 'sofia', 'ua', 'ub']);
  OWNER = users.owner;
  repo = new PostgresFeatureRepository(pool);
});

after(async () => {
  if (!pool) return;
  await deleteTestUsers(pool, TAG); // os pedidos (e o que depende deles) vão com as contas
  await pool.end();
});

test('I-04: updateFeature guarda a versão anterior numa transação e aplica as alterações no Postgres', { skip }, async () => {
  const f = createFeatureRequest({ title: 'Título original', description: 'Descrição original', category: 'INTERFACE', tags: ['UI'], submitterId: OWNER });
  await repo.add(f);

  const v2 = await repo.updateFeature(
    f.id,
    { title: 'Título v2', description: 'Descrição v2', category: 'SECURITY', tags: ['UI', 'MOBILE'] },
    OWNER,
  );
  assert.equal(v2.title, 'Título v2');
  assert.equal(v2.category, 'SECURITY');
  assert.deepEqual(v2.tags, ['UI', 'MOBILE']);

  await repo.updateFeature(
    f.id,
    { title: 'Título v3', description: 'Descrição v3', category: 'REPORTS', tags: [] },
    users.sofia,
  );

  const stored = await repo.findById(f.id);
  assert.equal(stored.title, 'Título v3');
  assert.equal(stored.description, 'Descrição v3');
  assert.equal(stored.category, 'REPORTS');
  assert.deepEqual(stored.tags, []);

  const versions = await repo.listVersions(f.id);
  assert.equal(versions.length, 2);
  assert.deepEqual(
    versions.map(({ version, title, description, category, tags, editedBy }) => ({ version, title, description, category, tags, editedBy })),
    [
      { version: 1, title: 'Título original', description: 'Descrição original', category: 'INTERFACE', tags: ['UI'], editedBy: OWNER },
      { version: 2, title: 'Título v2', description: 'Descrição v2', category: 'SECURITY', tags: ['UI', 'MOBILE'], editedBy: users.sofia },
    ],
  );
  assert.ok(versions.every((v) => v.editedAt instanceof Date));
});

test('I-04: updateFeature devolve null quando o pedido não existe e listVoterIds devolve os votantes', { skip }, async () => {
  const missing = await repo.updateFeature(
    '00000000-0000-4000-8000-000000000000',
    { title: 'X', description: 'Y', category: 'INTERFACE', tags: [] },
    OWNER,
  );
  assert.equal(missing, null);

  const f = createFeatureRequest({ title: 'Com votos para notificar', description: 'Desc', submitterId: OWNER });
  await repo.add(f);
  await repo.addVote(f.id, users.ub);
  await repo.addVote(f.id, users.ua);
  assert.deepEqual(await repo.listVoterIds(f.id), [users.ua, users.ub].sort()); // pela ordem do id
});

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPool, initSchema } from '../src/infrastructure/postgres/db.js';
import { PostgresFeatureRepository } from '../src/infrastructure/postgres/PostgresFeatureRepository.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { createTestUsers, deleteTestUsers } from './postgresTestUsers.js';

// Só corre com uma base de dados real (ver PostgresPlanning.test.js).
const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'defina TEST_DATABASE_URL (docker compose up -d)';
const TAG = 'it-test-detalhes';
let users = {}; // contas reais (I-13): os ids de utilizador têm chave estrangeira para users(id)
let OWNER;
let pool;
let features;

before(async () => {
  if (!url) return;
  pool = createPool(url);
  await initSchema(pool);
  await deleteTestUsers(pool, TAG); // restos de uma execução interrompida
  users = await createTestUsers(pool, TAG, ['owner']);
  OWNER = users.owner;
  features = new PostgresFeatureRepository(pool);
});
after(async () => {
  if (!pool) return;
  await deleteTestUsers(pool, TAG); // os pedidos (e o que depende deles) vão com as contas
  await pool.end();
});

test('história, critérios e ligações guardam-se e leem-se; um pedido novo vem sem eles', { skip }, async () => {
  const f = createFeatureRequest({ title: 'it-detalhes', description: 'Teste', submitterId: OWNER });
  await features.add(f);
  const novo = await features.findById(f.id);
  assert.deepEqual([novo.story, novo.criteria, novo.links], [null, [], []]);

  await features.setDetails(f.id, { story: 'Como X quero Y', criteria: ['a', 'b'], links: ['https://exemplo.pt/pr/1'] });
  const lido = await features.findById(f.id);
  assert.deepEqual([lido.story, lido.criteria, lido.links], ['Como X quero Y', ['a', 'b'], ['https://exemplo.pt/pr/1']]);
});

test('desatribuir só funciona em desenvolvimento: limpa equipa, sprint, developer e início, e regista a transição', { skip }, async () => {
  const f = createFeatureRequest({ title: 'it-desatribuir', description: 'Teste', submitterId: OWNER });
  await features.add(f);
  assert.equal(await features.unassignFeature(f.id, 'EM_DESENVOLVIMENTO'), false); // ainda em análise
  await features.updateStatus(f.id, 'APROVADO', null, 'EM_ANALISE');
  await features.updateStatus(f.id, 'EM_DESENVOLVIMENTO', null, 'APROVADO');
  assert.ok((await features.findById(f.id)).startedAt);

  assert.equal(await features.unassignFeature(f.id, 'EM_DESENVOLVIMENTO'), true);
  const after = await features.findById(f.id);
  assert.deepEqual([after.status, after.teamId, after.sprintId, after.assigneeId, after.startedAt], ['APROVADO', null, null, null, null]);
  assert.equal(await features.unassignFeature(f.id, 'EM_DESENVOLVIMENTO'), false); // já não está
  const { rows } = await pool.query("SELECT count(*)::int AS n FROM state_transition_logs WHERE feature_id = $1 AND from_state = 'EM_DESENVOLVIMENTO' AND to_state = 'APROVADO'", [f.id]);
  assert.equal(rows[0].n, 1);
});

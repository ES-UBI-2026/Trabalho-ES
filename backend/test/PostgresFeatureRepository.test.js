import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPool, initSchema } from '../src/infrastructure/postgres/db.js';
import { PostgresFeatureRepository } from '../src/infrastructure/postgres/PostgresFeatureRepository.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';

// Só corre com uma base de dados real: docker compose up -d e
// TEST_DATABASE_URL=postgres://roadflow_user:roadflow_password@localhost:5432/roadflow_db
const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'defina TEST_DATABASE_URL (docker compose up -d)';
const OWNER = 'it-test';

let pool;
let repo;
const newFeature = (title) => createFeatureRequest({ title, description: 'Teste de integração', submitterId: OWNER });

before(async () => {
  if (!url) return;
  pool = createPool(url);
  await initSchema(pool);
  repo = new PostgresFeatureRepository(pool);
});

after(async () => {
  if (!pool) return;
  await pool.query('DELETE FROM features WHERE submitter_id = $1', [OWNER]);
  await pool.end();
});

test('add guarda o pedido e regista a transição inicial de estado', { skip }, async () => {
  const f = newFeature('Guardar no Postgres');
  await repo.add(f);

  const stored = await repo.findById(f.id);
  assert.equal(stored.title, 'Guardar no Postgres');
  assert.equal(stored.status, 'EM_ANALISE');
  assert.equal(stored.submitterId, OWNER);

  const { rows } = await pool.query('SELECT from_state, to_state FROM state_transition_logs WHERE feature_id = $1', [f.id]);
  assert.deepEqual(rows, [{ from_state: null, to_state: 'EM_ANALISE' }]);
  assert.ok((await repo.list()).some((x) => x.id === f.id));
});

test('findById devolve null quando não existe', { skip }, async () => {
  assert.equal(await repo.findById('00000000-0000-4000-8000-000000000000'), null);
});

test('votos: um por utilizador, contagem e remoção', { skip }, async () => {
  const f = newFeature('Votos no Postgres');
  await repo.add(f);

  await repo.addVote(f.id, 'ana');
  await repo.addVote(f.id, 'ana'); // duplicado: ignorado
  await repo.addVote(f.id, 'rui');
  assert.equal(await repo.countVotes(f.id), 2);
  assert.equal(await repo.hasVoted(f.id, 'ana'), true);
  assert.equal((await repo.countVotesByFeature()).get(f.id), 2);
  assert.ok((await repo.votedFeatureIds('ana')).has(f.id));

  await repo.removeVote(f.id, 'ana');
  assert.equal(await repo.hasVoted(f.id, 'ana'), false);
  assert.equal(await repo.countVotes(f.id), 1);
});

test('updateScores guarda impacto, esforço e pontuação', { skip }, async () => {
  const f = newFeature('Pontuações no Postgres');
  await repo.add(f);
  await repo.updateScores([{ id: f.id, effort: 3, impact: 80, priorityScore: 50 }]);

  const stored = await repo.findById(f.id);
  assert.equal(stored.effort, 3);
  assert.equal(stored.impact, 80);
  assert.equal(stored.priorityScore, 50);
});

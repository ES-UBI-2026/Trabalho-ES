import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPool, initSchema } from '../src/infrastructure/postgres/db.js';
import { PostgresFeatureRepository } from '../src/infrastructure/postgres/PostgresFeatureRepository.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { createTestUsers, deleteTestUsers } from './postgresTestUsers.js';

// Só corre com uma base de dados real: docker compose up -d e
// TEST_DATABASE_URL=postgres://roadflow_user:roadflow_password@localhost:5432/roadflow_test
const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'defina TEST_DATABASE_URL (docker compose up -d)';
const TAG = 'it-test-feature-repo';
let users = {}; // contas reais (I-13): o autor dos pedidos, quem vota e a PO
let OWNER;

let pool;
let repo;
const newFeature = (title) => createFeatureRequest({ title, description: 'Teste de integração', submitterId: OWNER });

before(async () => {
  if (!url) return;
  pool = createPool(url);
  await initSchema(pool);
  await deleteTestUsers(pool, TAG); // restos de uma execução interrompida
  users = await createTestUsers(pool, TAG, ['owner', 'ana', 'rui', 'sofia']);
  OWNER = users.owner;
  repo = new PostgresFeatureRepository(pool);
});

after(async () => {
  if (!pool) return;
  await deleteTestUsers(pool, TAG); // os pedidos dele vão com ele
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

  await repo.addVote(f.id, users.ana);
  await repo.addVote(f.id, users.ana); // duplicado: ignorado
  await repo.addVote(f.id, users.rui);
  assert.equal(await repo.countVotes(f.id), 2);
  assert.equal(await repo.hasVoted(f.id, users.ana), true);
  assert.equal((await repo.countVotesByFeature()).get(f.id), 2);
  assert.ok((await repo.votedFeatureIds(users.ana)).has(f.id));

  await repo.removeVote(f.id, users.ana);
  assert.equal(await repo.hasVoted(f.id, users.ana), false);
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

test('começar e concluir guardam as datas de início e de fim (base do Lead Time e do Cycle Time)', { skip }, async () => {
  const f = newFeature('Datas no Postgres');
  await repo.add(f);
  assert.equal((await repo.findById(f.id)).startedAt, null);

  await repo.updateStatus(f.id, 'EM_DESENVOLVIMENTO', null);
  const started = await repo.findById(f.id);
  assert.ok(started.startedAt);
  assert.equal(started.completedAt, null);

  await repo.updateStatus(f.id, 'CONCLUIDA', null);
  const done = await repo.findById(f.id);
  assert.deepEqual(done.startedAt, started.startedAt); // o início não muda ao concluir
  assert.ok(done.completedAt >= done.startedAt);
});

test('o ajuste manual guarda a prioridade, marca-a como manual e regista o ajuste', { skip }, async () => {
  const f = newFeature('Prioridade manual no Postgres');
  await repo.add(f);
  assert.equal((await repo.findById(f.id)).manualPriority, false);

  await repo.setManualPriority(f.id, 88, users.sofia);
  const stored = await repo.findById(f.id);
  assert.equal(stored.priorityScore, 88);
  assert.equal(stored.manualPriority, true);

  await repo.setManualPriority(f.id, 30, users.sofia);
  const log = await repo.listPriorityAdjustments(f.id);
  assert.deepEqual(log.map(({ userId, previousScore, newScore }) => ({ userId, previousScore, newScore })), [
    { userId: users.sofia, previousScore: 0, newScore: 88 },
    { userId: users.sofia, previousScore: 88, newScore: 30 },
  ]);
});

test('updateStatus com "from" só muda se o estado ainda for esse (dois pedidos em simultâneo)', { skip }, async () => {
  const f = newFeature('Estado esperado no Postgres');
  await repo.add(f);
  assert.equal(await repo.updateStatus(f.id, 'APROVADO', null, 'REJEITADO'), false);
  assert.equal((await repo.findById(f.id)).status, 'EM_ANALISE');
  assert.equal(await repo.updateStatus(f.id, 'APROVADO', null, 'EM_ANALISE'), true);
  assert.equal((await repo.findById(f.id)).status, 'APROVADO');
});

test('I-12: listTransitions devolve o histórico de estados, pela ordem e no mesmo formato da memória', { skip }, async () => {
  const f = newFeature('Histórico no Postgres');
  await repo.add(f);
  await repo.updateStatus(f.id, 'APROVADO', null, 'EM_ANALISE');
  await repo.assignFeature(f.id, { teamId: null, sprintId: null, assigneeId: null }, 'APROVADO');
  await repo.updateStatus(f.id, 'CONCLUIDA', null, 'EM_DESENVOLVIMENTO');
  const mine = (await repo.listTransitions()).filter((t) => t.featureId === f.id);
  assert.deepEqual(
    mine.map((t) => [t.fromState, t.toState]),
    [[null, 'EM_ANALISE'], ['EM_ANALISE', 'APROVADO'], ['APROVADO', 'EM_DESENVOLVIMENTO'], ['EM_DESENVOLVIMENTO', 'CONCLUIDA']],
  );
  assert.ok(mine.every((t) => t.changedAt instanceof Date));
});

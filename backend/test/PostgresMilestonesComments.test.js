import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPool, initSchema } from '../src/infrastructure/postgres/db.js';
import { PostgresFeatureRepository } from '../src/infrastructure/postgres/PostgresFeatureRepository.js';
import { PostgresMilestoneRepository } from '../src/infrastructure/postgres/PostgresMilestoneRepository.js';
import { PostgresCommentRepository } from '../src/infrastructure/postgres/PostgresCommentRepository.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { createMilestone } from '../src/domain/Milestone.js';
import { createComment } from '../src/domain/Comment.js';
import { createTestUsers, deleteTestUsers } from './postgresTestUsers.js';

// Só corre com uma base de dados real: docker compose up -d e
// TEST_DATABASE_URL=postgres://roadflow_user:roadflow_password@localhost:5432/roadflow_test
const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'defina TEST_DATABASE_URL (docker compose up -d)';
// Dono e prefixo próprios: os ficheiros de teste correm em paralelo e a limpeza de um não pode apagar os dados do outro.
const TAG = 'it-test-milestones';
let users = {}; // contas reais (I-13): o autor dos pedidos e os dos comentários
let OWNER;
const PREFIX = 'it-test-milestones';

let pool;
let features;
let milestones;
let comments;
const newFeature = (title) => createFeatureRequest({ title, description: 'Teste de integração', submitterId: OWNER });

before(async () => {
  if (!url) return;
  pool = createPool(url);
  await initSchema(pool);
  await deleteTestUsers(pool, TAG); // restos de uma execução interrompida
  await pool.query('DELETE FROM milestones WHERE title LIKE $1', [`${PREFIX}%`]);
  users = await createTestUsers(pool, TAG, ['owner', 'sofia', 'tiago']);
  OWNER = users.owner;
  features = new PostgresFeatureRepository(pool);
  milestones = new PostgresMilestoneRepository(pool);
  comments = new PostgresCommentRepository(pool);
});

after(async () => {
  if (!pool) return;
  await deleteTestUsers(pool, TAG); // os pedidos e os comentários vão com as contas
  await pool.query('DELETE FROM milestones WHERE title LIKE $1', [`${PREFIX}%`]);
  await pool.end();
});

test('updateStatus muda o estado e regista a transição', { skip }, async () => {
  const f = newFeature('Estado no Postgres');
  await features.add(f);

  await features.updateStatus(f.id, 'APROVADO');

  assert.equal((await features.findById(f.id)).status, 'APROVADO');
  const { rows } = await pool.query('SELECT from_state, to_state FROM state_transition_logs WHERE feature_id = $1 ORDER BY id', [f.id]);
  assert.deepEqual(rows, [
    { from_state: null, to_state: 'EM_ANALISE' },
    { from_state: 'EM_ANALISE', to_state: 'APROVADO' },
  ]);
});

test('milestones: guarda, devolve a data como AAAA-MM-DD e ordena por data', { skip }, async () => {
  const later = createMilestone({ title: `${PREFIX} Depois`, releaseDate: '2027-04-30' });
  const sooner = createMilestone({ title: `${PREFIX} Antes`, releaseDate: '2026-12-15' });
  await milestones.add(later);
  await milestones.add(sooner);

  assert.equal((await milestones.findById(sooner.id)).releaseDate, '2026-12-15');
  assert.equal(await milestones.findById('00000000-0000-4000-8000-000000000000'), null);

  const mine = (await milestones.list()).filter((m) => m.title.startsWith(PREFIX));
  assert.deepEqual(mine.map((m) => m.title), [`${PREFIX} Antes`, `${PREFIX} Depois`]);
});

test('I-32: milestones no Postgres: editar atualiza título e data, apagar remove', { skip }, async () => {
  const m = createMilestone({ title: `${PREFIX} Editavel`, releaseDate: '2026-12-15' });
  await milestones.add(m);

  const updated = await milestones.update(m.id, { title: `${PREFIX} Editada`, releaseDate: '2027-03-10' });
  assert.equal(updated.title, `${PREFIX} Editada`);
  assert.equal(updated.releaseDate, '2027-03-10');
  assert.equal((await milestones.findById(m.id)).title, `${PREFIX} Editada`);

  await milestones.remove(m.id);
  assert.equal(await milestones.findById(m.id), null);
});

test('setMilestone liga a funcionalidade à milestone', { skip }, async () => {
  const m = createMilestone({ title: `${PREFIX} Ligada`, releaseDate: '2026-12-15' });
  const f = newFeature('Ligada à milestone');
  await milestones.add(m);
  await features.add(f);

  await features.setMilestone(f.id, m.id);

  assert.equal((await features.findById(f.id)).milestoneId, m.id);
});

test('comentários: guarda, ordena por data e separa por funcionalidade', { skip }, async () => {
  const f = newFeature('Comentários no Postgres');
  const other = newFeature('Outra com comentários');
  await features.add(f);
  await features.add(other);
  await comments.add(createComment({ featureId: f.id, authorId: users.sofia, text: 'Segundo' }, new Date('2026-11-10T10:05:00Z')));
  await comments.add(createComment({ featureId: f.id, authorId: users.tiago, text: 'Primeiro' }, new Date('2026-11-10T10:00:00Z')));
  await comments.add(createComment({ featureId: other.id, authorId: users.tiago, text: 'Noutra' }, new Date('2026-11-10T10:02:00Z')));

  const list = await comments.listByFeature(f.id);

  assert.deepEqual(list.map((c) => [c.authorId, c.text]), [
    [users.tiago, 'Primeiro'],
    [users.sofia, 'Segundo'],
  ]);
});

test('o comentário guarda as menções com o id e o nome', { skip }, async () => {
  const f = createFeatureRequest({ title: 'Menções no Postgres', description: 'Teste', submitterId: OWNER });
  await features.add(f);
  const mentions = [{ id: 'a-user', name: 'Tiago Silva' }];
  await comments.add(createComment({ featureId: f.id, authorId: users.sofia, authorName: 'Sofia', text: 'Vê isto, @Tiago Silva', mentions }, new Date('2026-11-10T10:00:00Z')));
  await comments.add(createComment({ featureId: f.id, authorId: users.sofia, authorName: 'Sofia', text: 'Sem menções' }, new Date('2026-11-10T10:01:00Z')));

  // Datas fixas: criados no mesmo milissegundo, a ordem (created_at, id) ficava ao acaso e o teste falhava às vezes.
  const [first, second] = await comments.listByFeature(f.id);
  assert.deepEqual(first.mentions, mentions);
  assert.deepEqual(second.mentions, []);
});

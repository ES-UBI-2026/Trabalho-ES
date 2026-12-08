import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPool, initSchema } from '../src/infrastructure/postgres/db.js';
import { PostgresFeatureRepository } from '../src/infrastructure/postgres/PostgresFeatureRepository.js';
import { PostgresTeamRepository } from '../src/infrastructure/postgres/PostgresTeamRepository.js';
import { PostgresSprintRepository } from '../src/infrastructure/postgres/PostgresSprintRepository.js';
import { PostgresNotificationRepository } from '../src/infrastructure/postgres/PostgresNotificationRepository.js';
import { PostgresUserRepository } from '../src/infrastructure/postgres/PostgresUserRepository.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { createNotification, createSprint, createTeam } from '../src/domain/Planning.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';
import { createTestUsers, deleteTestUsers } from './postgresTestUsers.js';

// Só corre com uma base de dados real: docker compose up -d e
// TEST_DATABASE_URL=postgres://roadflow_user:roadflow_password@localhost:5432/roadflow_test
const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'defina TEST_DATABASE_URL (docker compose up -d)';
// Dono e prefixos próprios: os ficheiros de teste correm em paralelo e a limpeza de um não pode apagar os dados do outro.
const TAG = 'it-test-planning';
const NAME = 'it-test-planning';
let accounts = {}; // contas reais (I-13): o autor dos pedidos, os membros das equipas e os donos das notificações
let OWNER;

async function cleanUp() {
  await deleteTestUsers(pool, TAG); // os pedidos, os membros e as notificações vão com as contas
  await pool.query('DELETE FROM teams WHERE name LIKE $1', [`${NAME}%`]);
  await pool.query('DELETE FROM sprints WHERE name LIKE $1', [`${NAME}%`]);
  await pool.query('DELETE FROM users WHERE email LIKE $1', [`${NAME}%`]);
}

let pool;
let features;
let teams;
let sprints;
let notifications;
let users;
const newFeature = (title) => createFeatureRequest({ title, description: 'Teste de integração', submitterId: OWNER });

before(async () => {
  if (!url) return;
  pool = createPool(url);
  await initSchema(pool);
  features = new PostgresFeatureRepository(pool);
  teams = new PostgresTeamRepository(pool);
  sprints = new PostgresSprintRepository(pool);
  notifications = new PostgresNotificationRepository(pool);
  users = new PostgresUserRepository(pool);
  await cleanUp(); // restos de uma execução interrompida
  accounts = await createTestUsers(pool, TAG, ['owner', 'a', 'b', 'dev', 'user', 'outro']);
  OWNER = accounts.owner;
});

after(async () => {
  if (!pool) return;
  await cleanUp();
  await pool.end();
});

test('equipas: guarda com os membros, lê, lista por nome e devolve null quando não existe', { skip }, async () => {
  const t = createTeam({ name: `${NAME}-equipa`, capacityPoints: 12, memberIds: [accounts.b, accounts.a] });
  await teams.add(t);
  const stored = await teams.findById(t.id);
  assert.deepEqual([stored.name, stored.capacityPoints, stored.memberIds], [t.name, 12, [accounts.a, accounts.b].sort()]); // pela ordem do id
  assert.ok((await teams.list()).some((x) => x.id === t.id));
  assert.equal(await teams.findById('3b241101-e2bb-4255-8caf-4136c566a962'), null);
});

test('sprints: guardam as datas como AAAA-MM-DD e ordenam por início', { skip }, async () => {
  const late = createSprint({ name: `${NAME}-tarde`, startsOn: '2030-02-01', endsOn: '2030-02-14' });
  const early = createSprint({ name: `${NAME}-cedo`, startsOn: '2030-01-01', endsOn: '2030-01-14' });
  await sprints.add(late);
  await sprints.add(early);
  assert.deepEqual([(await sprints.findById(early.id)).startsOn, (await sprints.findById(early.id)).endsOn], ['2030-01-01', '2030-01-14']);
  const mine = (await sprints.list()).filter((s) => s.name.startsWith(NAME));
  assert.deepEqual(mine.map((s) => s.name), [`${NAME}-cedo`, `${NAME}-tarde`]);
});

test('atribuir guarda equipa, sprint, developer e esforço, começa o pedido e só o faz uma vez', { skip }, async () => {
  const t = createTeam({ name: `${NAME}-atribuir`, capacityPoints: 10, memberIds: [accounts.dev] });
  const s = createSprint({ name: `${NAME}-sprint`, startsOn: '2030-03-01', endsOn: '2030-03-14' });
  await teams.add(t);
  await sprints.add(s);
  const f = newFeature('Atribuir no Postgres');
  await features.add(f);
  await features.updateStatus(f.id, 'APROVADO', null);

  const target = { teamId: t.id, sprintId: s.id, assigneeId: accounts.dev, effort: 5, impact: 80 };
  assert.equal(await features.assignFeature(f.id, target, 'APROVADO'), true);
  const stored = await features.findById(f.id);
  assert.deepEqual([stored.status, stored.teamId, stored.sprintId, stored.assigneeId, stored.effort, stored.impact], ['EM_DESENVOLVIMENTO', t.id, s.id, accounts.dev, 5, 80]);
  assert.ok(stored.startedAt);
  assert.equal(await features.assignFeature(f.id, { ...target, assigneeId: null }, 'APROVADO'), false); // já não está aprovado
  assert.equal((await features.findById(f.id)).assigneeId, accounts.dev);
});

test('dependências: guardam-se uma vez, listam-se, removem-se e apagam-se com o pedido', { skip }, async () => {
  const [a, b] = [newFeature('Dependência A'), newFeature('Dependência B')];
  await features.add(a);
  await features.add(b);
  await features.addDependency(b.id, a.id);
  await features.addDependency(b.id, a.id); // repetir não falha nem duplica
  const mine = (await features.listDependencies()).filter((d) => d.featureId === b.id);
  assert.deepEqual(mine, [{ featureId: b.id, dependsOnId: a.id }]);

  await features.removeDependency(b.id, a.id);
  assert.equal((await features.listDependencies()).some((d) => d.featureId === b.id), false);
  await features.addDependency(b.id, a.id);
  await pool.query('DELETE FROM features WHERE id = $1', [a.id]);
  assert.equal((await features.listDependencies()).some((d) => d.featureId === b.id), false);
});

test('notificações: guardam-se, listam-se do mais novo para o mais antigo e só o dono as marca como lidas', { skip }, async () => {
  const user = accounts.user;
  const first = createNotification({ userId: user, message: 'Primeira' }, new Date('2030-01-01T10:00:00Z'));
  const second = createNotification({ userId: user, message: 'Segunda' }, new Date('2030-01-01T11:00:00Z'));
  await notifications.add(first);
  await notifications.add(second);
  assert.deepEqual((await notifications.listByUser(user)).map((n) => n.message), ['Segunda', 'Primeira']);

  assert.equal(await notifications.markRead(first.id, accounts.outro), false);
  assert.equal(await notifications.markRead(first.id, user), true);
  const [, read] = await notifications.listByUser(user);
  assert.ok(read.readAt);
});

test('utilizadores: lista por perfil, por ordem de nome', { skip }, async () => {
  const register = new RegisterUser(users, passwordHasher);
  await register.execute({ name: 'Zé Developer', email: `${NAME}-z@roadflow.pt`, password: 'umaPalavraPasse', role: 'SOFTWARE_DEVELOPER' });
  await register.execute({ name: 'Ana Developer', email: `${NAME}-a@roadflow.pt`, password: 'umaPalavraPasse', role: 'SOFTWARE_DEVELOPER' });
  const mine = (await users.listByRole('SOFTWARE_DEVELOPER')).filter((u) => u.email.startsWith(NAME));
  assert.deepEqual(mine.map((u) => u.name), ['Ana Developer', 'Zé Developer']);
});

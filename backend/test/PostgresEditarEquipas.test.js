import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPool, initSchema } from '../src/infrastructure/postgres/db.js';
import { PostgresTeamRepository } from '../src/infrastructure/postgres/PostgresTeamRepository.js';
import { PostgresSprintRepository } from '../src/infrastructure/postgres/PostgresSprintRepository.js';
import { createSprint, createTeam } from '../src/domain/Planning.js';
import { createTestUsers, deleteTestUsers } from './postgresTestUsers.js';

// Só corre com uma base de dados real (ver PostgresPlanning.test.js).
const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'defina TEST_DATABASE_URL (docker compose up -d)';
const NAME = 'it-test-editar';
let members = {}; // contas reais (I-13): team_members.user_id tem chave estrangeira para users(id)
let pool;
let teams;
let sprints;

before(async () => {
  if (!url) return;
  pool = createPool(url);
  await initSchema(pool);
  teams = new PostgresTeamRepository(pool);
  sprints = new PostgresSprintRepository(pool);
  await deleteTestUsers(pool, NAME); // restos de uma execução interrompida
  members = await createTestUsers(pool, NAME, ['a', 'b', 'c'], 'SOFTWARE_DEVELOPER');
});
after(async () => {
  if (!pool) return;
  await pool.query('DELETE FROM teams WHERE name LIKE $1', [`${NAME}%`]);
  await pool.query('DELETE FROM sprints WHERE name LIKE $1', [`${NAME}%`]);
  await deleteTestUsers(pool, NAME);
  await pool.end();
});

test('equipa: editar troca o nome, a capacidade e os membros; apagar remove-a e os membros', { skip }, async () => {
  const t = createTeam({ name: `${NAME}-equipa`, capacityPoints: 10, memberIds: [members.a, members.b] });
  await teams.add(t);
  await teams.update({ ...t, name: `${NAME}-equipa-2`, capacityPoints: 15, memberIds: [members.b, members.c] });
  const read = await teams.findById(t.id);
  assert.deepEqual([read.name, read.capacityPoints, read.memberIds], [`${NAME}-equipa-2`, 15, [members.b, members.c].sort()]);

  await teams.remove(t.id);
  assert.equal(await teams.findById(t.id), null);
  const { rowCount } = await pool.query('SELECT 1 FROM team_members WHERE team_id = $1', [t.id]);
  assert.equal(rowCount, 0);
});

test('sprint: editar troca o nome e as datas; apagar remove-o', { skip }, async () => {
  const s = createSprint({ name: `${NAME}-sprint`, startsOn: '2026-12-01', endsOn: '2026-12-14' });
  await sprints.add(s);
  await sprints.update({ ...s, name: `${NAME}-sprint-2`, startsOn: '2026-12-15', endsOn: '2026-12-28' });
  const read = await sprints.findById(s.id);
  assert.deepEqual([read.name, read.startsOn, read.endsOn], [`${NAME}-sprint-2`, '2026-12-15', '2026-12-28']);

  await sprints.remove(s.id);
  assert.equal(await sprints.findById(s.id), null);
});

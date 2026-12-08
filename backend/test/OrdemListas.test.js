import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPool, initSchema } from '../src/infrastructure/postgres/db.js';
import { PostgresFeatureRepository } from '../src/infrastructure/postgres/PostgresFeatureRepository.js';
import { PostgresTeamRepository } from '../src/infrastructure/postgres/PostgresTeamRepository.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { InMemoryTeamRepository } from '../src/infrastructure/InMemoryTeamRepository.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { createTeam } from '../src/domain/Planning.js';
import { randomUUID } from 'node:crypto';
import { createTestUsers, deleteTestUsers } from './postgresTestUsers.js';

// I-21: a memória e o PostgreSQL devolvem as listas pela mesma ordem.
// Os testes de memória correm sempre; os de Postgres só com TEST_DATABASE_URL (no CI correm sempre).
const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'defina TEST_DATABASE_URL (docker compose up -d)';
const TAG = 'it-test-ordem';
const MEMBER_KEYS = ['m1', 'm2', 'm3', 'm4'];

let pool;
// Em memória os ids podem ser quaisquer; no PostgreSQL são contas reais (I-13: chave estrangeira para users(id)).
const modes = [
  {
    name: 'memória',
    features: () => new InMemoryFeatureRepository(),
    teams: () => new InMemoryTeamRepository(),
    owner: randomUUID(),
    members: MEMBER_KEYS.map(() => randomUUID()),
  },
];

before(async () => {
  if (!url) return;
  pool = createPool(url);
  await initSchema(pool);
  await deleteTestUsers(pool, TAG); // restos de uma execução interrompida
  await pool.query('DELETE FROM teams WHERE name LIKE $1', [`${TAG}%`]);
  const accounts = await createTestUsers(pool, TAG, ['owner', ...MEMBER_KEYS]);
  modes.push({
    name: 'PostgreSQL',
    features: () => new PostgresFeatureRepository(pool),
    teams: () => new PostgresTeamRepository(pool),
    owner: accounts.owner,
    members: MEMBER_KEYS.map((k) => accounts[k]),
  });
});

after(async () => {
  if (!pool) return;
  await deleteTestUsers(pool, TAG); // os pedidos e os membros das equipas vão com as contas
  await pool.query('DELETE FROM teams WHERE name LIKE $1', [`${TAG}%`]);
  await pool.end();
});

const feature = (owner, title, date) => createFeatureRequest({ title, description: 'Ordem das listas', submitterId: owner }, new Date(date));

// Quatro pedidos inseridos fora de ordem, dois deles com a mesma data (o id desempata).
function scenario(owner) {
  const old = feature(owner, 'Antigo', '2026-01-01T10:00:00Z');
  const tieA = feature(owner, 'Empate A', '2026-02-01T10:00:00Z');
  const tieB = feature(owner, 'Empate B', '2026-02-01T10:00:00Z');
  const recent = feature(owner, 'Recente', '2026-03-01T10:00:00Z');
  const ties = [tieA, tieB].sort((a, b) => (a.id < b.id ? -1 : 1));
  return { inserted: [tieB, old, recent, tieA], expected: [recent, ...ties, old].map((f) => f.id) };
}

async function listedOrder(repo, ids) {
  return (await repo.list()).map((f) => f.id).filter((id) => ids.includes(id)); // o Postgres pode ter pedidos de outros testes
}

async function featureOrder(mode) {
  const repo = mode.features();
  const { inserted, expected } = scenario(mode.owner);
  for (const f of inserted) await repo.add(f);
  return { got: await listedOrder(repo, expected), expected };
}

// Os membros entram por uma ordem que não é a do id (ao contrário e depois baralhados) e têm de vir sempre ordenados.
async function memberOrder(mode) {
  const sorted = [...mode.members].sort();
  const repo = mode.teams();
  const team = createTeam({ name: `${TAG}-${mode.name}`, capacityPoints: 10, memberIds: [...sorted].reverse() });
  await repo.add(team);
  const afterAdd = (await repo.findById(team.id)).memberIds;
  await repo.update({ ...team, memberIds: [sorted[2], sorted[0], sorted[3], sorted[1]] });
  const afterUpdate = (await repo.findById(team.id)).memberIds;
  const listed = (await repo.list()).find((t) => t.id === team.id).memberIds;
  return { got: { afterAdd, afterUpdate, listed }, expected: { afterAdd: sorted, afterUpdate: sorted, listed: sorted } };
}

test('I-21 memória: os pedidos vêm do mais recente para o mais antigo e, na mesma data, pelo id', async () => {
  const { got, expected } = await featureOrder(modes[0]);
  assert.deepEqual(got, expected);
});

test('I-21 PostgreSQL: os pedidos vêm pela mesma ordem que na memória', { skip }, async () => {
  const { got, expected } = await featureOrder(modes[1]);
  assert.deepEqual(got, expected);
});

test('I-21 memória: os membros de uma equipa vêm ordenados pelo id', async () => {
  const { got, expected } = await memberOrder(modes[0]);
  assert.deepEqual(got, expected);
});

test('I-21 PostgreSQL: os membros de uma equipa vêm pela mesma ordem que na memória', { skip }, async () => {
  const { got, expected } = await memberOrder(modes[1]);
  assert.deepEqual(got, expected);
});

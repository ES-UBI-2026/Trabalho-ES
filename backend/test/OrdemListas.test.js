import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPool, initSchema } from '../src/infrastructure/postgres/db.js';
import { PostgresFeatureRepository } from '../src/infrastructure/postgres/PostgresFeatureRepository.js';
import { PostgresTeamRepository } from '../src/infrastructure/postgres/PostgresTeamRepository.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { InMemoryTeamRepository } from '../src/infrastructure/InMemoryTeamRepository.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { createTeam } from '../src/domain/Planning.js';

// I-21: a memória e o PostgreSQL devolvem as listas pela mesma ordem.
// Os testes de memória correm sempre; os de Postgres só com TEST_DATABASE_URL (no CI correm sempre).
const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'defina TEST_DATABASE_URL (docker compose up -d)';
const OWNER = 'it-test-ordem';

let pool;
const modes = [{ name: 'memória', features: () => new InMemoryFeatureRepository(), teams: () => new InMemoryTeamRepository() }];

before(async () => {
  if (!url) return;
  pool = createPool(url);
  await initSchema(pool);
  modes.push({ name: 'PostgreSQL', features: () => new PostgresFeatureRepository(pool), teams: () => new PostgresTeamRepository(pool) });
});

after(async () => {
  if (!pool) return;
  await pool.query('DELETE FROM features WHERE submitter_id = $1', [OWNER]);
  await pool.query('DELETE FROM teams WHERE name LIKE $1', [`${OWNER}%`]);
  await pool.end();
});

const feature = (title, date) => createFeatureRequest({ title, description: 'Ordem das listas', submitterId: OWNER }, new Date(date));

// Quatro pedidos inseridos fora de ordem, dois deles com a mesma data (o id desempata).
function scenario() {
  const old = feature('Antigo', '2026-01-01T10:00:00Z');
  const tieA = feature('Empate A', '2026-02-01T10:00:00Z');
  const tieB = feature('Empate B', '2026-02-01T10:00:00Z');
  const recent = feature('Recente', '2026-03-01T10:00:00Z');
  const ties = [tieA, tieB].sort((a, b) => (a.id < b.id ? -1 : 1));
  return { inserted: [tieB, old, recent, tieA], expected: [recent, ...ties, old].map((f) => f.id) };
}

async function listedOrder(repo, ids) {
  return (await repo.list()).map((f) => f.id).filter((id) => ids.includes(id)); // o Postgres pode ter pedidos de outros testes
}

async function featureOrder(mode) {
  const repo = mode.features();
  const { inserted, expected } = scenario();
  for (const f of inserted) await repo.add(f);
  return { got: await listedOrder(repo, expected), expected };
}

// Ids que a ordenação byte a byte (C) e a de uma língua (en_US) põem por ordens diferentes.
const MEMBERS = ['b1', 'B', 'b-2', 'a'];
const MEMBERS_SORTED = ['B', 'a', 'b-2', 'b1'];

async function memberOrder(mode) {
  const repo = mode.teams();
  const team = createTeam({ name: `${OWNER}-${mode.name}`, capacityPoints: 10, memberIds: MEMBERS });
  await repo.add(team);
  const afterAdd = (await repo.findById(team.id)).memberIds;
  await repo.update({ ...team, memberIds: [...MEMBERS].reverse() });
  const afterUpdate = (await repo.findById(team.id)).memberIds;
  const listed = (await repo.list()).find((t) => t.id === team.id).memberIds;
  return { afterAdd, afterUpdate, listed };
}

test('I-21 memória: os pedidos vêm do mais recente para o mais antigo e, na mesma data, pelo id', async () => {
  const { got, expected } = await featureOrder(modes[0]);
  assert.deepEqual(got, expected);
});

test('I-21 PostgreSQL: os pedidos vêm pela mesma ordem que na memória', { skip }, async () => {
  const { got, expected } = await featureOrder(modes[1]);
  assert.deepEqual(got, expected);
});

test('I-21 memória: os membros de uma equipa vêm ordenados pelo id, byte a byte', async () => {
  assert.deepEqual(await memberOrder(modes[0]), { afterAdd: MEMBERS_SORTED, afterUpdate: MEMBERS_SORTED, listed: MEMBERS_SORTED });
});

test('I-21 PostgreSQL: os membros de uma equipa vêm pela mesma ordem que na memória', { skip }, async () => {
  assert.deepEqual(await memberOrder(modes[1]), { afterAdd: MEMBERS_SORTED, afterUpdate: MEMBERS_SORTED, listed: MEMBERS_SORTED });
});

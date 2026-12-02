import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GetMetrics } from '../src/usecases/GetMetrics.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';

const at = (iso) => new Date(iso);

async function repoWith(...entries) {
  const repo = new InMemoryFeatureRepository();
  for (const { title, status = 'CONCLUIDA', created, started, completed } of entries) {
    const f = createFeatureRequest({ title, description: 'Descrição', submitterId: 'helena' }, at(created));
    await repo.add({ ...f, status, startedAt: started ? at(started) : null, completedAt: completed ? at(completed) : null });
  }
  return repo;
}

test('US6 CA1: o Lead Time conta desde a submissão e o Cycle Time desde o início do desenvolvimento, em horas', async () => {
  const repo = await repoWith({ title: 'A', created: '2026-11-02T00:00:00Z', started: '2026-11-03T00:00:00Z', completed: '2026-11-04T12:00:00Z' });
  const m = await new GetMetrics(repo).execute();
  assert.equal(m.completed, 1);
  assert.equal(m.features[0].leadTimeHours, 60);
  assert.equal(m.features[0].cycleTimeHours, 36);
});

test('as médias só contam os pedidos concluídos', async () => {
  const repo = await repoWith(
    { title: 'A', created: '2026-11-02T00:00:00Z', started: '2026-11-02T12:00:00Z', completed: '2026-11-03T00:00:00Z' }, // lead 24, cycle 12
    { title: 'B', created: '2026-11-02T00:00:00Z', started: '2026-11-03T00:00:00Z', completed: '2026-11-05T00:00:00Z' }, // lead 72, cycle 48
    { title: 'Ainda a meio', status: 'EM_DESENVOLVIMENTO', created: '2026-11-02T00:00:00Z', started: '2026-11-03T00:00:00Z' },
    { title: 'Só aprovado', status: 'APROVADO', created: '2026-11-02T00:00:00Z' },
  );
  const m = await new GetMetrics(repo).execute();
  assert.equal(m.completed, 2);
  assert.equal(m.averageLeadTimeHours, 48);
  assert.equal(m.averageCycleTimeHours, 30);
});

test('os concluídos mais recentes aparecem primeiro', async () => {
  const repo = await repoWith(
    { title: 'Antigo', created: '2026-11-01T00:00:00Z', started: '2026-11-01T01:00:00Z', completed: '2026-11-02T00:00:00Z' },
    { title: 'Recente', created: '2026-11-01T00:00:00Z', started: '2026-11-01T01:00:00Z', completed: '2026-11-09T00:00:00Z' },
  );
  assert.deepEqual((await new GetMetrics(repo).execute()).features.map((f) => f.title), ['Recente', 'Antigo']);
});

test('sem pedidos concluídos não há médias', async () => {
  const m = await new GetMetrics(await repoWith({ title: 'A', status: 'APROVADO', created: '2026-11-02T00:00:00Z' })).execute();
  assert.deepEqual(m, { teams: [], completed: 0, averageLeadTimeHours: null, averageCycleTimeHours: null, features: [] });
});

test('US6 CA3: filtra por equipa e por sprint, juntos ou separados', async () => {
  const repo = new InMemoryFeatureRepository();
  const add = async (title, teamId, sprintId) => {
    const f = createFeatureRequest({ title, description: 'D', submitterId: 'h' }, at('2026-11-01T00:00:00Z'));
    await repo.add({ ...f, status: 'CONCLUIDA', teamId, sprintId, startedAt: at('2026-11-02T00:00:00Z'), completedAt: at('2026-11-03T00:00:00Z') });
  };
  await add('Alfa S1', 'alfa', 's1');
  await add('Alfa S2', 'alfa', 's2');
  await add('Beta S1', 'beta', 's1');
  await add('Antigo sem equipa', null, null);
  const titles = async (filters) => (await new GetMetrics(repo).execute(filters)).features.map((f) => f.title).sort();

  assert.equal((await titles()).length, 4);
  assert.deepEqual(await titles({ teamId: 'alfa' }), ['Alfa S1', 'Alfa S2']);
  assert.deepEqual(await titles({ sprintId: 's1' }), ['Alfa S1', 'Beta S1']);
  assert.deepEqual(await titles({ teamId: 'alfa', sprintId: 's1' }), ['Alfa S1']);
  assert.deepEqual(await titles({ teamId: 'ninguem' }), []);
  const empty = await new GetMetrics(repo).execute({ teamId: 'ninguem' });
  assert.deepEqual([empty.completed, empty.averageLeadTimeHours], [0, null]); // sem resultados não há médias
});

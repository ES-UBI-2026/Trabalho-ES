import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PrioritizeBacklogAI } from '../src/usecases/PrioritizeBacklogAI.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { HeuristicEstimator } from '../src/infrastructure/ai/HeuristicEstimator.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { FeatureStatus } from '../src/domain/enums.js';

const base = { description: 'Descrição', submitterId: 'u0' };

async function setup(features = []) {
  const repo = new InMemoryFeatureRepository();
  for (const f of features) await repo.add({ ...createFeatureRequest({ ...base, ...f }), ...f.override });
  return { repo, prioritize: new PrioritizeBacklogAI(repo, new HeuristicEstimator()) };
}

test('US1 CA2: sem pedidos pendentes devolve a mensagem informativa', async () => {
  const { prioritize } = await setup();
  assert.deepEqual(await prioritize.execute(), { message: 'Sem dados suficientes para análise', applied: false, features: [] });
});

test('US1 CA1: ordena do mais para o menos prioritário', async () => {
  const { prioritize } = await setup([
    { title: 'Relatório', category: 'REPORTS' },
    { title: 'Interface', category: 'INTERFACE' },
    { title: 'Segurança', category: 'SECURITY' },
  ]);
  const { features } = await prioritize.execute();
  assert.deepEqual(features.map((f) => f.title), ['Segurança', 'Interface', 'Relatório']);
});

test('mais votos fazem o pedido subir na lista', async () => {
  const { repo, prioritize } = await setup([
    { title: 'A', category: 'INTERFACE' },
    { title: 'B', category: 'INTERFACE' },
  ]);
  const b = (await repo.list()).find((f) => f.title === 'B');
  for (const user of ['u1', 'u2', 'u3', 'u4']) await repo.addVote(b.id, user);

  const { features } = await prioritize.execute();
  assert.equal(features[0].title, 'B');
  assert.equal(features[0].votes, 4);
});

test('respeita o impacto e o esforço já definidos pela PO', async () => {
  const { prioritize } = await setup([{ title: 'Definido pela PO', category: 'REPORTS', override: { impact: 100, effort: 1 } }]);
  const { features } = await prioritize.execute();
  assert.equal(features[0].priorityScore, 64); // 65 - 1,2 (a estimativa de REPORTS daria 27)
});

test('ignora pedidos que já não estão pendentes', async () => {
  const { prioritize } = await setup([
    { title: 'Em curso', category: 'INTERFACE', override: { status: FeatureStatus.EM_DESENVOLVIMENTO } },
  ]);
  assert.deepEqual((await prioritize.execute()).features, []);
});

test('guarda as pontuações no repositório', async () => {
  const { repo, prioritize } = await setup([{ title: 'Interface', category: 'INTERFACE' }]);
  await prioritize.execute();
  const [stored] = await repo.list();
  assert.equal(stored.priorityScore, 42); // 45,5 - 3,6
  assert.equal(stored.impact, 70);
  assert.equal(stored.effort, 3);
});

test('Sugerir ordem: com apply false devolve a ordem mas não grava nada', async () => {
  const { repo, prioritize } = await setup([
    { title: 'Relatório', category: 'REPORTS' },
    { title: 'Segurança', category: 'SECURITY' },
  ]);
  const res = await prioritize.execute({ apply: false });

  assert.equal(res.applied, false);
  assert.deepEqual(res.features.map((f) => f.title), ['Segurança', 'Relatório']);
  assert.ok((await repo.list()).every((f) => f.priorityScore === 0 && f.impact === null && f.effort === null));
});

test('Aplicar: com apply true (o valor por omissão) grava a ordem sugerida', async () => {
  const { repo, prioritize } = await setup([{ title: 'Segurança', category: 'SECURITY' }]);
  const res = await prioritize.execute({ apply: true });

  assert.equal(res.applied, true);
  assert.equal((await repo.list())[0].priorityScore, 46); // 52 - 6
});

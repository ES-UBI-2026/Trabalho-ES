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
  assert.deepEqual(await prioritize.execute(), { message: 'Sem dados suficientes para análise', features: [] });
});

test('US1 CA1: ordena do mais para o menos prioritário', async () => {
  const { prioritize } = await setup([
    { title: 'Bug', category: 'BUG' },
    { title: 'Melhoria', category: 'ENHANCEMENT' },
    { title: 'Ideia', category: 'IDEA' },
  ]);
  const { features } = await prioritize.execute();
  assert.deepEqual(features.map((f) => f.title), ['Melhoria', 'Ideia', 'Bug']);
});

test('mais votos fazem o pedido subir na lista', async () => {
  const { repo, prioritize } = await setup([
    { title: 'A', category: 'IDEA' },
    { title: 'B', category: 'IDEA' },
  ]);
  const b = (await repo.list()).find((f) => f.title === 'B');
  for (const user of ['u1', 'u2', 'u3', 'u4']) await repo.addVote(b.id, user);

  const { features } = await prioritize.execute();
  assert.equal(features[0].title, 'B');
  assert.equal(features[0].votes, 4);
});

test('respeita o impacto e o esforço já definidos pela PO', async () => {
  const { prioritize } = await setup([{ title: 'Definido pela PO', category: 'BUG', override: { impact: 100, effort: 1 } }]);
  const { features } = await prioritize.execute();
  assert.equal(features[0].priorityScore, 64); // 65 - 1,2 (a estimativa de BUG daria 24)
});

test('ignora pedidos que já não estão pendentes', async () => {
  const { prioritize } = await setup([
    { title: 'Em curso', category: 'IDEA', override: { status: FeatureStatus.EM_DESENVOLVIMENTO } },
  ]);
  assert.deepEqual((await prioritize.execute()).features, []);
});

test('guarda as pontuações no repositório', async () => {
  const { repo, prioritize } = await setup([{ title: 'Ideia', category: 'IDEA' }]);
  await prioritize.execute();
  const [stored] = await repo.list();
  assert.equal(stored.priorityScore, 33); // 39 - 6
  assert.equal(stored.impact, 60);
  assert.equal(stored.effort, 5);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SetManualPriority } from '../src/usecases/SetManualPriority.js';
import { PrioritizeBacklogAI } from '../src/usecases/PrioritizeBacklogAI.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { HeuristicEstimator } from '../src/infrastructure/ai/HeuristicEstimator.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { InvalidStateError, NotFoundError, ValidationError } from '../src/domain/errors.js';

async function setup(...specs) {
  const repo = new InMemoryFeatureRepository();
  const ids = [];
  for (const { title, category, status = 'EM_ANALISE' } of specs) {
    const f = createFeatureRequest({ title, description: 'Descrição', category, submitterId: 'helena' });
    await repo.add({ ...f, status });
    ids.push(f.id);
  }
  return { repo, ids, uc: new SetManualPriority(repo) };
}

test('US1 CA3: a PO fixa a prioridade, que fica gravada e marcada como manual', async () => {
  const { uc, ids } = await setup({ title: 'A' });
  const f = await uc.execute({ featureId: ids[0], priorityScore: 90, userId: 'sofia' });
  assert.equal(f.priorityScore, 90);
  assert.equal(f.manualPriority, true);
});

test('US1 CA3: o ajuste fica registado com quem o fez, o valor anterior e o novo', async () => {
  const { repo, uc, ids } = await setup({ title: 'A' });
  await uc.execute({ featureId: ids[0], priorityScore: 90, userId: 'sofia' });
  await uc.execute({ featureId: ids[0], priorityScore: 40, userId: 'sofia' });
  const log = await repo.listPriorityAdjustments(ids[0]);
  assert.deepEqual(log.map(({ userId, previousScore, newScore }) => ({ userId, previousScore, newScore })), [
    { userId: 'sofia', previousScore: 0, newScore: 90 },
    { userId: 'sofia', previousScore: 90, newScore: 40 },
  ]);
});

test('a IA não recalcula a prioridade que a PO fixou, mas reordena os outros pedidos', async () => {
  const { repo, uc, ids } = await setup({ title: 'Segurança', category: 'SECURITY' }, { title: 'Relatório', category: 'REPORTS' });
  await uc.execute({ featureId: ids[1], priorityScore: 99, userId: 'sofia' }); // a PO põe o relatório acima da segurança
  const { features } = await new PrioritizeBacklogAI(repo, new HeuristicEstimator()).execute();
  assert.deepEqual(features.map((f) => [f.title, f.priorityScore]), [['Relatório', 99], ['Segurança', features[1].priorityScore]]);
  assert.equal((await repo.findById(ids[1])).priorityScore, 99); // e continua gravada depois de aplicar
});

test('só aceita números inteiros de 1 a 100', async () => {
  const { uc, ids } = await setup({ title: 'A' });
  for (const priorityScore of [0, 101, -5, 4.5, '50', null, undefined]) {
    await assert.rejects(uc.execute({ featureId: ids[0], priorityScore, userId: 'sofia' }), ValidationError, String(priorityScore));
  }
});

test('só se prioriza pedidos pendentes e existentes', async () => {
  const { uc, ids } = await setup({ title: 'Rejeitado', status: 'REJEITADO' }, { title: 'Concluído', status: 'CONCLUIDA' }, { title: 'Aprovado', status: 'APROVADO' });
  await assert.rejects(uc.execute({ featureId: ids[0], priorityScore: 50, userId: 'sofia' }), InvalidStateError);
  await assert.rejects(uc.execute({ featureId: ids[1], priorityScore: 50, userId: 'sofia' }), InvalidStateError);
  assert.equal((await uc.execute({ featureId: ids[2], priorityScore: 50, userId: 'sofia' })).priorityScore, 50);
  await assert.rejects(uc.execute({ featureId: 'nao-existe', priorityScore: 50, userId: 'sofia' }), NotFoundError);
});

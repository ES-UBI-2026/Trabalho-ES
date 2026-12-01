import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AddDependency, GetRoadmap, RemoveDependency } from '../src/usecases/Roadmap.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { InMemorySprintRepository } from '../src/infrastructure/InMemorySprintRepository.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { InvalidStateError, NotFoundError, ValidationError } from '../src/domain/errors.js';

async function setup(...specs) {
  const repo = new InMemoryFeatureRepository();
  const ids = {};
  for (const { title, status = 'APROVADO', sprintId = null } of specs) {
    const f = createFeatureRequest({ title, description: 'Descrição', submitterId: 'helena' });
    await repo.add({ ...f, status, sprintId });
    ids[title] = f.id;
  }
  return { repo, ids, add: new AddDependency(repo), remove: new RemoveDependency(repo), roadmap: new GetRoadmap(repo, new InMemorySprintRepository()) };
}
const node = (r, id) => r.features.find((f) => f.id === id);

test('US4 CA1: B depende de A: A bloqueia e B fica bloqueada; C, sem ligações, não', async () => {
  const { ids, add, roadmap } = await setup({ title: 'A' }, { title: 'B' }, { title: 'C' });
  await add.execute({ featureId: ids.B, dependsOnId: ids.A });
  const r = await roadmap.execute();
  assert.deepEqual([node(r, ids.A).blocking, node(r, ids.A).blocked], [true, false]);
  assert.deepEqual([node(r, ids.B).blocking, node(r, ids.B).blocked], [false, true]);
  assert.deepEqual([node(r, ids.C).blocking, node(r, ids.C).blocked], [false, false]);
  assert.deepEqual(node(r, ids.B).blockedBy, [ids.A]);
  assert.deepEqual(r.dependencies, [{ featureId: ids.B, dependsOnId: ids.A }]);
});

test('quando A fica concluída deixa de bloquear B', async () => {
  const { repo, ids, add, roadmap } = await setup({ title: 'A' }, { title: 'B' });
  await add.execute({ featureId: ids.B, dependsOnId: ids.A });
  await repo.updateStatus(ids.A, 'CONCLUIDA', null);
  const r = await roadmap.execute();
  assert.deepEqual([node(r, ids.A).blocking, node(r, ids.B).blocked], [false, false]);
});

test('as cadeias contam: se C depende de B e B de A, A e B bloqueiam', async () => {
  const { ids, add, roadmap } = await setup({ title: 'A' }, { title: 'B' }, { title: 'C' });
  await add.execute({ featureId: ids.B, dependsOnId: ids.A });
  await add.execute({ featureId: ids.C, dependsOnId: ids.B });
  const r = await roadmap.execute();
  assert.deepEqual([ids.A, ids.B, ids.C].map((id) => node(r, id).blocking), [true, true, false]);
});

test('não se criam ciclos, nem dependências de si próprio, repetidas, com rejeitados ou inexistentes', async () => {
  const { ids, add } = await setup({ title: 'A' }, { title: 'B' }, { title: 'C' }, { title: 'R', status: 'REJEITADO' });
  await add.execute({ featureId: ids.B, dependsOnId: ids.A });
  await add.execute({ featureId: ids.C, dependsOnId: ids.B });
  await assert.rejects(add.execute({ featureId: ids.A, dependsOnId: ids.C }), InvalidStateError); // A → C → B → A
  await assert.rejects(add.execute({ featureId: ids.A, dependsOnId: ids.A }), ValidationError);
  await assert.rejects(add.execute({ featureId: ids.A, dependsOnId: ids.R }), InvalidStateError);
  await assert.rejects(add.execute({ featureId: ids.A, dependsOnId: 'x' }), NotFoundError);
  await add.execute({ featureId: ids.B, dependsOnId: ids.A }); // repetir não duplica
});

test('remover a dependência liberta o pedido', async () => {
  const { ids, add, remove, roadmap } = await setup({ title: 'A' }, { title: 'B' });
  await add.execute({ featureId: ids.B, dependsOnId: ids.A });
  await remove.execute({ featureId: ids.B, dependsOnId: ids.A });
  const r = await roadmap.execute();
  assert.deepEqual(r.dependencies, []);
  assert.equal(node(r, ids.B).blocked, false);
});

test('só entram no Roadmap os pedidos aprovados, em desenvolvimento e concluídos', async () => {
  const { ids, roadmap } = await setup({ title: 'A' }, { title: 'Em análise', status: 'EM_ANALISE' }, { title: 'Rejeitado', status: 'REJEITADO' }, { title: 'Feito', status: 'CONCLUIDA' });
  assert.deepEqual((await roadmap.execute()).features.map((f) => f.id).sort(), [ids.A, ids.Feito].sort());
});

test('US4 CA2: com um sprint só ficam os pedidos desse sprint e o que os bloqueia', async () => {
  const { ids, add, roadmap } = await setup({ title: 'A' }, { title: 'B', sprintId: 's1' }, { title: 'C', sprintId: 's2' }, { title: 'D', sprintId: 's2' });
  await add.execute({ featureId: ids.B, dependsOnId: ids.A }); // A está fora do sprint s1, mas bloqueia B
  await add.execute({ featureId: ids.D, dependsOnId: ids.C });
  const r = await roadmap.execute({ sprintId: 's1' });
  assert.deepEqual(r.features.map((f) => f.id).sort(), [ids.A, ids.B].sort());
  assert.deepEqual(r.dependencies, [{ featureId: ids.B, dependsOnId: ids.A }]);
});

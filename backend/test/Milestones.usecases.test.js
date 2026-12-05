import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CreateMilestone } from '../src/usecases/CreateMilestone.js';
import { ListMilestones } from '../src/usecases/ListMilestones.js';
import { AssignFeatureToMilestone } from '../src/usecases/AssignFeatureToMilestone.js';
import { SubmitFeature } from '../src/usecases/SubmitFeature.js';
import { ReviewFeature } from '../src/usecases/ReviewFeature.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { InMemoryMilestoneRepository } from '../src/infrastructure/InMemoryMilestoneRepository.js';
import { FeatureStatus } from '../src/domain/enums.js';
import { InvalidStateError, NotFoundError, ValidationError } from '../src/domain/errors.js';

function setup() {
  const features = new InMemoryFeatureRepository();
  const milestones = new InMemoryMilestoneRepository();
  const submit = new SubmitFeature(features);
  const review = new ReviewFeature(features);
  return {
    features,
    milestones,
    create: new CreateMilestone(milestones),
    list: new ListMilestones(milestones, features),
    assign: new AssignFeatureToMilestone(milestones, features),
    pending: (title) => submit.execute({ title, description: 'Descrição', submitterId: 'u1' }),
    approved: async (title) => {
      const f = await submit.execute({ title, description: 'Descrição', submitterId: 'u1' });
      await review.execute({ featureId: f.id, status: FeatureStatus.APROVADO });
      return f;
    },
  };
}

test('US8 CA1: criar uma milestone com título e data guarda-a', async () => {
  const { create, milestones } = setup();
  const m = await create.execute({ title: 'Release 1.2', releaseDate: '2026-12-15' });
  assert.equal((await milestones.findById(m.id)).title, 'Release 1.2');
});

test('US8 CA1: sem data a milestone não é criada', async () => {
  const { create, milestones } = setup();
  await assert.rejects(create.execute({ title: 'Release 1.2' }), ValidationError);
  assert.equal((await milestones.list()).length, 0);
});

test('US8 CA2: uma funcionalidade aprovada fica agrupada na milestone', async () => {
  const { create, assign, approved, features } = setup();
  const m = await create.execute({ title: 'Release 1.2', releaseDate: '2026-12-15' });
  const f = await approved('Modo escuro');

  await assign.execute({ milestoneId: m.id, featureId: f.id });

  assert.equal((await features.findById(f.id)).milestoneId, m.id);
});

test('US8 CA2: só se associam funcionalidades aprovadas', async () => {
  const { create, assign, pending, features } = setup();
  const m = await create.execute({ title: 'Release 1.2', releaseDate: '2026-12-15' });
  const f = await pending('Ainda em análise');

  await assert.rejects(assign.execute({ milestoneId: m.id, featureId: f.id }), InvalidStateError);
  assert.equal((await features.findById(f.id)).milestoneId, null);
});

test('um pedido já atribuído a um sprint (em desenvolvimento) ou concluído também entra numa milestone', async () => {
  const { create, assign, approved, features } = setup();
  const m = await create.execute({ title: 'Release 1.2', releaseDate: '2026-12-15' });
  const emCurso = await approved('Em curso');
  await features.updateStatus(emCurso.id, FeatureStatus.EM_DESENVOLVIMENTO);
  const feito = await approved('Feito');
  await features.updateStatus(feito.id, FeatureStatus.CONCLUIDA);

  await assign.execute({ milestoneId: m.id, featureId: emCurso.id });
  await assign.execute({ milestoneId: m.id, featureId: feito.id });

  assert.equal((await features.findById(emCurso.id)).milestoneId, m.id);
  assert.equal((await features.findById(feito.id)).milestoneId, m.id);
});

test('um pedido rejeitado não entra numa milestone', async () => {
  const { create, assign, pending, features } = setup();
  const m = await create.execute({ title: 'Release 1.2', releaseDate: '2026-12-15' });
  const f = await pending('Rejeitado');
  await features.updateStatus(f.id, FeatureStatus.REJEITADO);

  await assert.rejects(assign.execute({ milestoneId: m.id, featureId: f.id }), InvalidStateError);
});

test('milestone ou funcionalidade inexistentes lançam NotFoundError', async () => {
  const { create, assign, approved } = setup();
  const m = await create.execute({ title: 'Release 1.2', releaseDate: '2026-12-15' });
  const f = await approved('Modo escuro');
  await assert.rejects(assign.execute({ milestoneId: 'x', featureId: f.id }), NotFoundError);
  await assert.rejects(assign.execute({ milestoneId: m.id, featureId: 'x' }), NotFoundError);
});

test('associar a outra milestone move a funcionalidade (no máximo uma)', async () => {
  const { create, assign, approved, list } = setup();
  const a = await create.execute({ title: 'A', releaseDate: '2026-12-15' });
  const b = await create.execute({ title: 'B', releaseDate: '2027-02-20' });
  const f = await approved('Modo escuro');

  await assign.execute({ milestoneId: a.id, featureId: f.id });
  await assign.execute({ milestoneId: b.id, featureId: f.id });

  const [first, second] = await list.execute();
  assert.deepEqual(first.features, []);
  assert.deepEqual(second.features.map((x) => x.title), ['Modo escuro']);
});

test('a lista traz as funcionalidades e o progresso (percentagem de concluídas)', async () => {
  const { create, assign, approved, list, features } = setup();
  const m = await create.execute({ title: 'Release 1.2', releaseDate: '2026-12-15' });
  const done = await approved('Concluída');
  const open = await approved('Em aberto');
  await assign.execute({ milestoneId: m.id, featureId: done.id });
  await assign.execute({ milestoneId: m.id, featureId: open.id });
  await features.updateStatus(done.id, FeatureStatus.CONCLUIDA);

  const [milestone] = await list.execute();

  assert.equal(milestone.progress, 50);
  assert.equal(milestone.features.length, 2);
});

test('uma milestone sem funcionalidades tem progresso 0 e a lista vem por data de release', async () => {
  const { create, list } = setup();
  await create.execute({ title: 'Depois', releaseDate: '2027-04-30' });
  await create.execute({ title: 'Antes', releaseDate: '2026-12-15' });

  const result = await list.execute();

  assert.deepEqual(result.map((m) => m.title), ['Antes', 'Depois']);
  assert.ok(result.every((m) => m.progress === 0));
});

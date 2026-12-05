import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GetMetrics } from '../src/usecases/GetMetrics.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { InMemoryMilestoneRepository } from '../src/infrastructure/InMemoryMilestoneRepository.js';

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
  assert.deepEqual([m.completed, m.averageLeadTimeHours, m.averageCycleTimeHours, m.features], [0, null, null, []]);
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

// Um pedido real: submeter, decidir e (se aprovado) atribuir e concluir, pelo repositório, para ficar no histórico.
async function flow(repo, title, steps, extra = {}) {
  const f = createFeatureRequest({ title, description: 'Descrição', submitterId: 'helena' });
  await repo.add({ ...f, ...extra });
  for (const s of steps) {
    if (s === 'ATRIBUIR') await repo.assignFeature(f.id, { teamId: extra.teamId ?? null, sprintId: extra.sprintId ?? null }, 'APROVADO');
    else if (s === 'DESATRIBUIR') await repo.unassignFeature(f.id, 'EM_DESENVOLVIMENTO');
    else await repo.updateStatus(f.id, s);
  }
  return f.id;
}

test('I-12: o repositório em memória guarda o histórico de estados, pela ordem', async () => {
  const repo = new InMemoryFeatureRepository();
  const id = await flow(repo, 'A', ['APROVADO', 'ATRIBUIR', 'CONCLUIDA']);
  const mine = (await repo.listTransitions()).filter((t) => t.featureId === id);
  assert.deepEqual(
    mine.map((t) => [t.fromState, t.toState]),
    [[null, 'EM_ANALISE'], ['EM_ANALISE', 'APROVADO'], ['APROVADO', 'EM_DESENVOLVIMENTO'], ['EM_DESENVOLVIMENTO', 'CONCLUIDA']],
  );
  assert.ok(mine.every((t) => t.changedAt instanceof Date));
});

test('US6: pedidos submetidos, no total e por estado', async () => {
  const repo = new InMemoryFeatureRepository();
  await flow(repo, 'Em análise', []);
  await flow(repo, 'Aprovado', ['APROVADO']);
  await flow(repo, 'Rejeitado', ['REJEITADO']);
  await flow(repo, 'Concluído', ['APROVADO', 'ATRIBUIR', 'CONCLUIDA']);
  const { submitted } = await new GetMetrics(repo).execute();
  assert.deepEqual(submitted, { total: 4, byStatus: { EM_ANALISE: 1, APROVADO: 1, REJEITADO: 1, EM_DESENVOLVIMENTO: 0, CONCLUIDA: 1 } });
});

test('US6: aprovados vs rejeitados contam as decisões do histórico, mesmo dos pedidos que já avançaram', async () => {
  const repo = new InMemoryFeatureRepository();
  await flow(repo, 'A', ['APROVADO', 'ATRIBUIR', 'CONCLUIDA']);
  await flow(repo, 'B', ['APROVADO']);
  await flow(repo, 'C', ['REJEITADO']);
  await flow(repo, 'D', []);
  assert.deepEqual((await new GetMetrics(repo).execute()).decisions, { approved: 2, rejected: 1 });
});

test('US6: features por release (uma linha por milestone) e progresso do roadmap', async () => {
  const repo = new InMemoryFeatureRepository();
  const milestones = new InMemoryMilestoneRepository();
  const v1 = { id: 'm1', title: 'Release 1', releaseDate: '2027-01-15' };
  const v2 = { id: 'm2', title: 'Release 2', releaseDate: '2027-03-01' };
  await milestones.add(v1);
  await milestones.add(v2);
  await flow(repo, 'Feito', ['APROVADO', 'ATRIBUIR', 'CONCLUIDA'], { milestoneId: 'm1' });
  await flow(repo, 'A meio', ['APROVADO', 'ATRIBUIR'], { milestoneId: 'm1', sprintId: 's1' });
  await flow(repo, 'Só no sprint', ['APROVADO', 'ATRIBUIR', 'CONCLUIDA'], { sprintId: 's1' });
  await flow(repo, 'Fora do roadmap', ['APROVADO']);
  const m = await new GetMetrics(repo, undefined, milestones).execute();
  assert.deepEqual(m.releases, [
    { ...v1, total: 2, completed: 1, percent: 50 },
    { ...v2, total: 0, completed: 0, percent: 0 },
  ]);
  assert.deepEqual(m.roadmapProgress, { total: 3, completed: 2, percent: 67 });
});

test('US6 CA3: as métricas novas também respeitam o filtro de equipa e sprint', async () => {
  const repo = new InMemoryFeatureRepository();
  const milestones = new InMemoryMilestoneRepository();
  await milestones.add({ id: 'm1', title: 'R1', releaseDate: '2027-01-15' });
  await flow(repo, 'Alfa', ['APROVADO', 'ATRIBUIR', 'CONCLUIDA'], { teamId: 'alfa', sprintId: 's1', milestoneId: 'm1' });
  await flow(repo, 'Beta', ['APROVADO', 'ATRIBUIR'], { teamId: 'beta', sprintId: 's1', milestoneId: 'm1' });
  await flow(repo, 'Sem equipa', ['REJEITADO']);
  const m = await new GetMetrics(repo, undefined, milestones).execute({ teamId: 'alfa' });
  assert.equal(m.submitted.total, 1);
  assert.deepEqual(m.decisions, { approved: 1, rejected: 0 });
  assert.deepEqual([m.releases[0].total, m.releases[0].completed], [1, 1]);
  assert.deepEqual(m.roadmapProgress, { total: 1, completed: 1, percent: 100 });
  const empty = await new GetMetrics(repo, undefined, milestones).execute({ teamId: 'ninguem' });
  assert.deepEqual([empty.submitted.total, empty.decisions.approved, empty.releases[0].total, empty.roadmapProgress.percent], [0, 0, 0, 0]);
});

test('I-12: desatribuir e voltar a atribuir não recomeça o Cycle Time (conta desde a primeira vez em desenvolvimento)', async () => {
  const feature = { id: 'f1', title: 'Vai e volta', status: 'CONCLUIDA', createdAt: at('2026-11-01T00:00:00Z'), startedAt: at('2026-11-03T00:00:00Z'), completedAt: at('2026-11-04T00:00:00Z') };
  const log = (fromState, toState, iso) => ({ featureId: 'f1', fromState, toState, changedAt: at(iso) });
  const repo = {
    list: async () => [feature],
    listTransitions: async () => [
      log(null, 'EM_ANALISE', '2026-11-01T00:00:00Z'),
      log('EM_ANALISE', 'APROVADO', '2026-11-01T12:00:00Z'),
      log('APROVADO', 'EM_DESENVOLVIMENTO', '2026-11-02T00:00:00Z'), // primeira vez
      log('EM_DESENVOLVIMENTO', 'APROVADO', '2026-11-02T12:00:00Z'), // desatribuído
      log('APROVADO', 'EM_DESENVOLVIMENTO', '2026-11-03T00:00:00Z'),
      log('EM_DESENVOLVIMENTO', 'CONCLUIDA', '2026-11-04T00:00:00Z'),
    ],
  };
  const [f] = (await new GetMetrics(repo).execute()).features;
  assert.equal(f.cycleTimeHours, 48); // desde 2/11, e não 24 (desde 3/11)
  assert.equal(f.leadTimeHours, 72);
});

test('se o startedAt do pedido for anterior ao histórico (datas acertadas à mão), conta o mais antigo e nunca dá negativo', async () => {
  const feature = { id: 'f1', title: 'Acertado', status: 'CONCLUIDA', createdAt: at('2026-11-24T00:00:00Z'), startedAt: at('2026-11-26T00:00:00Z'), completedAt: at('2026-11-30T00:00:00Z') };
  const repo = { list: async () => [feature], listTransitions: async () => [{ featureId: 'f1', fromState: 'APROVADO', toState: 'EM_DESENVOLVIMENTO', changedAt: at('2026-12-01T00:00:00Z') }] };
  assert.equal((await new GetMetrics(repo).execute()).features[0].cycleTimeHours, 96);
});

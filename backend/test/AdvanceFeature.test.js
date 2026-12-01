import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AdvanceFeature } from '../src/usecases/AdvanceFeature.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { InMemoryTeamRepository } from '../src/infrastructure/InMemoryTeamRepository.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { createTeam } from '../src/domain/Planning.js';
import { ForbiddenError, InvalidStateError, NotFoundError, ValidationError } from '../src/domain/errors.js';

async function setup(status, extra = {}) {
  const features = new InMemoryFeatureRepository();
  const teams = new InMemoryTeamRepository();
  const team = createTeam({ name: 'Alfa', capacityPoints: 20, memberIds: ['tiago', 'rita'] });
  await teams.add(team);
  const f = createFeatureRequest({ title: 'Modo escuro', description: 'Tema', submitterId: 'helena' });
  await features.add({ ...f, status, ...extra(team) });
  return { features, uc: new AdvanceFeature(features, teams), id: f.id };
}
const assigned = (assigneeId) => (team) => ({ teamId: team.id, sprintId: 'sprint-1', assigneeId, startedAt: new Date() });

test('o developer atribuído conclui o pedido e fica com a data de fim', async () => {
  const { uc, id } = await setup('EM_DESENVOLVIMENTO', assigned('tiago'));
  const f = await uc.execute({ featureId: id, status: 'CONCLUIDA', userId: 'tiago' });
  assert.equal(f.status, 'CONCLUIDA');
  assert.ok(f.completedAt);
});

test('com developer atribuído, só ele conclui; outro, mesmo da equipa, recebe "sem permissão"', async () => {
  const { uc, id } = await setup('EM_DESENVOLVIMENTO', assigned('tiago'));
  await assert.rejects(uc.execute({ featureId: id, status: 'CONCLUIDA', userId: 'rita' }), ForbiddenError);
});

test('sem developer atribuído, qualquer membro da equipa conclui, e quem não é da equipa não', async () => {
  const { uc, id } = await setup('EM_DESENVOLVIMENTO', assigned(null));
  await assert.rejects(uc.execute({ featureId: id, status: 'CONCLUIDA', userId: 'intruso' }), ForbiddenError);
  assert.equal((await uc.execute({ featureId: id, status: 'CONCLUIDA', userId: 'rita' })).status, 'CONCLUIDA');
});

test('um pedido em desenvolvimento sem equipa (anterior às equipas) pode ser concluído por qualquer developer', async () => {
  const { uc, id } = await setup('EM_DESENVOLVIMENTO', () => ({ startedAt: new Date() }));
  assert.equal((await uc.execute({ featureId: id, status: 'CONCLUIDA', userId: 'qualquer' })).status, 'CONCLUIDA');
});

test('só se conclui o que está em desenvolvimento: começar é a PO atribuir o pedido a uma equipa', async () => {
  for (const status of ['EM_ANALISE', 'APROVADO', 'REJEITADO', 'CONCLUIDA']) {
    const { uc, id } = await setup(status, () => ({}));
    await assert.rejects(uc.execute({ featureId: id, status: 'CONCLUIDA', userId: 'tiago' }), InvalidStateError, status);
  }
});

test('o único estado aceite é CONCLUIDA, e um pedido inexistente dá não encontrado', async () => {
  const { uc, id } = await setup('EM_DESENVOLVIMENTO', assigned('tiago'));
  for (const status of ['EM_DESENVOLVIMENTO', 'APROVADO', undefined]) {
    await assert.rejects(uc.execute({ featureId: id, status, userId: 'tiago' }), ValidationError, String(status));
  }
  await assert.rejects(uc.execute({ featureId: 'nao-existe', status: 'CONCLUIDA', userId: 'tiago' }), NotFoundError);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ReviewFeature } from '../src/usecases/ReviewFeature.js';
import { AdvanceFeature } from '../src/usecases/AdvanceFeature.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { InMemoryTeamRepository } from '../src/infrastructure/InMemoryTeamRepository.js';
import { InvalidStateError } from '../src/domain/errors.js';

// Um repositório em que a leitura fica para trás: o pedido já mudou, mas este caso de uso ainda o vê no estado antigo
// (é o que acontece quando dois pedidos chegam ao mesmo tempo).
class StaleReads extends InMemoryFeatureRepository {
  constructor(staleStatus) {
    super();
    this.staleStatus = staleStatus;
  }

  async findById(id) {
    const f = await super.findById(id);
    return f && { ...f, status: this.staleStatus };
  }

  async realStatus(id) {
    return (await super.findById(id)).status;
  }
}

async function setup(realStatus, staleStatus) {
  const repo = new StaleReads(staleStatus);
  const f = createFeatureRequest({ title: 'Modo escuro', description: 'Tema', submitterId: 'helena' });
  await repo.add({ ...f, status: realStatus });
  return { repo, id: f.id };
}

test('updateStatus só muda se o pedido ainda estiver no estado esperado', async () => {
  const repo = new InMemoryFeatureRepository();
  const f = createFeatureRequest({ title: 'A', description: 'D', submitterId: 'h' });
  await repo.add(f);
  assert.equal(await repo.updateStatus(f.id, 'APROVADO', null, 'REJEITADO'), false);
  assert.equal((await repo.findById(f.id)).status, 'EM_ANALISE');
  assert.equal(await repo.updateStatus(f.id, 'APROVADO', null, 'EM_ANALISE'), true);
  assert.equal((await repo.findById(f.id)).status, 'APROVADO');
});

test('dois pedidos a decidir o mesmo pedido: o segundo recebe "já foi decidido" e a primeira decisão fica', async () => {
  const { repo, id } = await setup('APROVADO', 'EM_ANALISE'); // outra decisão já passou; esta ainda o via em análise
  await assert.rejects(new ReviewFeature(repo).execute({ featureId: id, status: 'REJEITADO', reason: 'Tarde' }), InvalidStateError);
  assert.equal(await repo.realStatus(id), 'APROVADO');
});

test('dois pedidos a concluir o mesmo pedido: o segundo é recusado', async () => {
  const { repo, id } = await setup('CONCLUIDA', 'EM_DESENVOLVIMENTO'); // já foi concluído; este ainda o via em desenvolvimento
  await assert.rejects(new AdvanceFeature(repo, new InMemoryTeamRepository()).execute({ featureId: id, status: 'CONCLUIDA', userId: 'tiago' }), InvalidStateError);
  assert.equal(await repo.realStatus(id), 'CONCLUIDA');
});

test('duas atribuições do mesmo pedido: só a primeira entra', async () => {
  const repo = new InMemoryFeatureRepository();
  const f = createFeatureRequest({ title: 'A', description: 'D', submitterId: 'h' });
  await repo.add({ ...f, status: 'APROVADO' });
  const target = { teamId: 't1', sprintId: 's1', assigneeId: null, effort: 3, impact: 70 };
  assert.equal(await repo.assignFeature(f.id, target, 'APROVADO'), true);
  assert.equal(await repo.assignFeature(f.id, { ...target, teamId: 't2' }, 'APROVADO'), false);
  assert.equal((await repo.findById(f.id)).teamId, 't1');
});

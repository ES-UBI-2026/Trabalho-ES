import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VoteFeature } from '../src/usecases/VoteFeature.js';
import { SubmitFeature } from '../src/usecases/SubmitFeature.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { InvalidStateError, NotFoundError } from '../src/domain/errors.js';
import { FeatureStatus } from '../src/domain/enums.js';

async function setup() {
  const repo = new InMemoryFeatureRepository();
  const feature = await new SubmitFeature(repo).execute({ title: 'Modo Escuro', description: 'Tema', submitterId: 'u0' });
  return { repo, feature, vote: new VoteFeature(repo) };
}

test('US5 CA1: o primeiro voto é registado', async () => {
  const { feature, vote } = await setup();
  assert.deepEqual(await vote.execute({ featureId: feature.id, userId: 'ana' }), { featureId: feature.id, votes: 1, voted: true });
});

test('US5 CA1: utilizadores diferentes somam votos', async () => {
  const { feature, vote } = await setup();
  await vote.execute({ featureId: feature.id, userId: 'ana' });
  assert.equal((await vote.execute({ featureId: feature.id, userId: 'rui' })).votes, 2);
});

test('US5 CA2: o mesmo utilizador votar de novo retira o voto', async () => {
  const { repo, feature, vote } = await setup();
  await vote.execute({ featureId: feature.id, userId: 'ana' });
  const res = await vote.execute({ featureId: feature.id, userId: 'ana' });
  assert.deepEqual(res, { featureId: feature.id, votes: 0, voted: false });
  assert.equal(await repo.hasVoted(feature.id, 'ana'), false);
});

test('um pedido rejeitado não aceita votos nem a retirada deles', async () => {
  const { repo, feature, vote } = await setup();
  await vote.execute({ featureId: feature.id, userId: 'ana' });
  await repo.updateStatus(feature.id, FeatureStatus.REJEITADO);

  await assert.rejects(vote.execute({ featureId: feature.id, userId: 'rui' }), InvalidStateError);
  await assert.rejects(vote.execute({ featureId: feature.id, userId: 'ana' }), InvalidStateError);
  assert.equal(await repo.countVotes(feature.id), 1);
});

test('pedidos aprovados continuam a aceitar votos', async () => {
  const { repo, feature, vote } = await setup();
  await repo.updateStatus(feature.id, FeatureStatus.APROVADO);
  assert.equal((await vote.execute({ featureId: feature.id, userId: 'ana' })).votes, 1);
});

test('votar numa funcionalidade inexistente lança NotFoundError', async () => {
  const { vote } = await setup();
  await assert.rejects(vote.execute({ featureId: 'nao-existe', userId: 'ana' }), NotFoundError);
});

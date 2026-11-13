import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ReviewFeature } from '../src/usecases/ReviewFeature.js';
import { SubmitFeature } from '../src/usecases/SubmitFeature.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { FeatureStatus } from '../src/domain/enums.js';
import { InvalidStateError, NotFoundError, ValidationError } from '../src/domain/errors.js';

async function setup() {
  const repo = new InMemoryFeatureRepository();
  const feature = await new SubmitFeature(repo).execute({ title: 'Modo escuro', description: 'Tema', submitterId: 'u1' });
  return { repo, feature, review: new ReviewFeature(repo) };
}

test('aprovar um pedido em análise muda o estado para APROVADO', async () => {
  const { repo, feature, review } = await setup();
  const result = await review.execute({ featureId: feature.id, status: FeatureStatus.APROVADO });
  assert.equal(result.status, FeatureStatus.APROVADO);
  assert.equal((await repo.findById(feature.id)).status, FeatureStatus.APROVADO);
});

test('rejeitar um pedido em análise muda o estado para REJEITADO', async () => {
  const { repo, feature, review } = await setup();
  await review.execute({ featureId: feature.id, status: FeatureStatus.REJEITADO });
  assert.equal((await repo.findById(feature.id)).status, FeatureStatus.REJEITADO);
});

test('só se pode decidir APROVADO ou REJEITADO', async () => {
  const { repo, feature, review } = await setup();
  await assert.rejects(review.execute({ featureId: feature.id, status: FeatureStatus.CONCLUIDA }), ValidationError);
  assert.equal((await repo.findById(feature.id)).status, FeatureStatus.EM_ANALISE);
});

test('um pedido que já foi decidido não pode ser decidido outra vez', async () => {
  const { feature, review } = await setup();
  await review.execute({ featureId: feature.id, status: FeatureStatus.APROVADO });
  await assert.rejects(review.execute({ featureId: feature.id, status: FeatureStatus.REJEITADO }), InvalidStateError);
});

test('pedido inexistente lança NotFoundError', async () => {
  const { review } = await setup();
  await assert.rejects(review.execute({ featureId: 'nao-existe', status: FeatureStatus.APROVADO }), NotFoundError);
});

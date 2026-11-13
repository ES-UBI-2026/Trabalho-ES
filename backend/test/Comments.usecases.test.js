import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AddComment } from '../src/usecases/AddComment.js';
import { ListComments } from '../src/usecases/ListComments.js';
import { SubmitFeature } from '../src/usecases/SubmitFeature.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { InMemoryCommentRepository } from '../src/infrastructure/InMemoryCommentRepository.js';
import { NotFoundError, ValidationError } from '../src/domain/errors.js';

async function setup() {
  const features = new InMemoryFeatureRepository();
  const comments = new InMemoryCommentRepository();
  const submit = new SubmitFeature(features);
  const feature = await submit.execute({ title: 'Modo escuro', description: 'Tema', submitterId: 'u1' });
  const other = await submit.execute({ title: 'Webhooks', description: 'API', submitterId: 'u1' });
  return { feature, other, add: new AddComment(comments, features), list: new ListComments(comments, features) };
}

test('US7 CA1: o comentário fica guardado com texto, autor e data', async () => {
  const { feature, add, list } = await setup();
  await add.execute({ featureId: feature.id, authorId: 'dev-tiago', text: 'Qual é o limite da API?' });

  const [c] = await list.execute({ featureId: feature.id });
  assert.equal(c.text, 'Qual é o limite da API?');
  assert.equal(c.authorId, 'dev-tiago');
  assert.ok(c.createdAt instanceof Date);
});

test('um comentário vazio não é guardado', async () => {
  const { feature, add, list } = await setup();
  await assert.rejects(add.execute({ featureId: feature.id, authorId: 'dev-tiago', text: '  ' }), ValidationError);
  assert.deepEqual(await list.execute({ featureId: feature.id }), []);
});

test('a lista traz só os comentários dessa funcionalidade, pela ordem em que foram escritos', async () => {
  const { feature, other, add, list } = await setup();
  await add.execute({ featureId: feature.id, authorId: 'dev-tiago', text: 'Primeiro' });
  await add.execute({ featureId: other.id, authorId: 'dev-tiago', text: 'Noutra funcionalidade' });
  await add.execute({ featureId: feature.id, authorId: 'dev-sofia', text: 'Segundo' });

  assert.deepEqual((await list.execute({ featureId: feature.id })).map((c) => c.text), ['Primeiro', 'Segundo']);
});

test('comentar ou listar numa funcionalidade inexistente lança NotFoundError', async () => {
  const { add, list } = await setup();
  await assert.rejects(add.execute({ featureId: 'x', authorId: 'a', text: 'olá' }), NotFoundError);
  await assert.rejects(list.execute({ featureId: 'x' }), NotFoundError);
});

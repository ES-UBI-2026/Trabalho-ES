import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SubmitFeature } from '../src/usecases/SubmitFeature.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { ValidationError, DuplicateError } from '../src/domain/errors.js';
import { FeatureStatus } from '../src/domain/enums.js';

const valid = { title: 'Modo Escuro', description: 'Tema escuro para uso noturno', submitterId: 'u1' };

function setup() {
  const repo = new InMemoryFeatureRepository();
  return { repo, submit: new SubmitFeature(repo) };
}

test('US2 CA1: submissão válida regista o pedido como EM_ANALISE', async () => {
  const { repo, submit } = setup();
  const feature = await submit.execute(valid);
  assert.equal(feature.status, FeatureStatus.EM_ANALISE);
  assert.equal(feature.title, 'Modo Escuro');
  assert.equal((await repo.list()).length, 1);
});

test('US2 CA2: título em falta não regista o pedido', async () => {
  const { repo, submit } = setup();
  await assert.rejects(submit.execute({ ...valid, title: '  ' }), ValidationError);
  assert.equal((await repo.list()).length, 0);
});

test('US2 CA2: descrição em falta não regista o pedido', async () => {
  const { repo, submit } = setup();
  await assert.rejects(submit.execute({ ...valid, description: undefined }), (err) => {
    assert.ok(err instanceof ValidationError);
    assert.deepEqual(Object.keys(err.fields), ['description']);
    return true;
  });
  assert.equal((await repo.list()).length, 0);
});

test('US2 CA3: título duplicado devolve aviso e não regista', async () => {
  const { repo, submit } = setup();
  await submit.execute(valid);
  await assert.rejects(submit.execute({ ...valid, submitterId: 'u2' }), DuplicateError);
  assert.equal((await repo.list()).length, 1);
});

test('US2 CA3: o utilizador pode avançar mesmo com aviso de duplicado', async () => {
  const { repo, submit } = setup();
  await submit.execute(valid);
  await submit.execute({ ...valid, submitterId: 'u2' }, { confirmDuplicate: true });
  assert.equal((await repo.list()).length, 2);
});

test('US2 CA3: ao comparar títulos ignora maiúsculas, acentos e espaços', async () => {
  const { submit } = setup();
  await submit.execute({ ...valid, title: 'Autenticação  por 2FA' });
  await assert.rejects(submit.execute({ ...valid, title: ' autenticacao por 2fa ' }), DuplicateError);
});

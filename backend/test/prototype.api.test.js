import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { ReviewFeature } from '../src/usecases/ReviewFeature.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';

let app;
const helena = () => token(Role.CUSTOMER, 'helena');
const rui = () => token(Role.CUSTOMER, 'rui');
const po = () => token(Role.PRODUCT_OWNER, 'sofia');
const submit = (body, tk = helena()) => app.call('POST', '/api/features', { tk, body: { description: 'Descrição', ...body } });
const list = async (tk) => (await app.call('GET', '/api/features', { tk })).json();

before(async () => {
  app = await startApp();
});
after(() => app.close());

test('M2: o pedido guarda a categoria e as tags escolhidas', async () => {
  const res = await submit({ title: 'Autenticação 2FA', category: 'SECURITY', tags: ['UI', 'MOBILE'] });
  assert.equal(res.status, 201);
  const feature = await res.json();
  assert.equal(feature.category, 'SECURITY');
  assert.deepEqual(feature.tags, ['UI', 'MOBILE']);
});

test('M2: sem categoria fica "Interface" e sem tags', async () => {
  const feature = await (await submit({ title: 'Modo escuro' })).json();
  assert.equal(feature.category, 'INTERFACE');
  assert.deepEqual(feature.tags, []);
});

test('M2: categoria ou tags inválidas devolvem 400', async () => {
  for (const bad of [{ category: 'BUG' }, { tags: ['INEXISTENTE'] }, { tags: ['UI', 'UI'] }, { tags: 'UI' }]) {
    const res = await submit({ title: `Inválido ${JSON.stringify(bad)}`, ...bad });
    assert.equal(res.status, 400, JSON.stringify(bad));
  }
});

test('M11: cada utilizador vê quais são os seus pedidos', async () => {
  await submit({ title: 'Atalhos de teclado' }, rui());
  const asHelena = await list(helena());
  const asRui = await list(rui());
  assert.equal(asHelena.find((f) => f.title === 'Atalhos de teclado').mine, false);
  assert.equal(asRui.find((f) => f.title === 'Atalhos de teclado').mine, true);
  assert.equal(asRui.find((f) => f.title === 'Modo escuro').mine, false);
});

test('M11: ao rejeitar, a Product Owner deixa o motivo, que o cliente vê', async () => {
  const { id } = await (await submit({ title: 'Exportar para Excel' })).json();
  const res = await app.call('PATCH', `/api/features/${id}/status`, { tk: po(), body: { status: 'REJEITADO', reason: '  Fora do âmbito desta versão  ' } });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).decisionNote, 'Fora do âmbito desta versão');
  assert.equal((await list(helena())).find((f) => f.id === id).decisionNote, 'Fora do âmbito desta versão');
});

test('M11: o motivo é opcional e só conta ao rejeitar', async () => {
  const rejected = await (await submit({ title: 'Sem motivo' })).json();
  const noReason = await app.call('PATCH', `/api/features/${rejected.id}/status`, { tk: po(), body: { status: 'REJEITADO' } });
  assert.equal((await noReason.json()).decisionNote, null);

  const approved = await (await submit({ title: 'Aprovado com motivo' })).json();
  const res = await app.call('PATCH', `/api/features/${approved.id}/status`, { tk: po(), body: { status: 'APROVADO', reason: 'ignorado' } });
  assert.equal((await res.json()).decisionNote, null);
});

test('M11: um motivo com mais de 200 caracteres devolve 400 e não decide o pedido', async () => {
  const { id } = await (await submit({ title: 'Motivo enorme' })).json();
  const res = await app.call('PATCH', `/api/features/${id}/status`, { tk: po(), body: { status: 'REJEITADO', reason: 'x'.repeat(201) } });
  assert.equal(res.status, 400);
  assert.equal((await list(po())).find((f) => f.id === id).status, 'EM_ANALISE');
});

test('ReviewFeature grava o motivo no repositório', async () => {
  const repo = new InMemoryFeatureRepository();
  const feature = createFeatureRequest({ title: 'T', description: 'D', submitterId: 'u0' });
  await repo.add(feature);
  await new ReviewFeature(repo).execute({ featureId: feature.id, status: 'REJEITADO', reason: 'Duplicado' });
  assert.equal((await repo.findById(feature.id)).decisionNote, 'Duplicado');
});

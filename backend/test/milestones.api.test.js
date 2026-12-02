import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';

let app;
const po = () => token(Role.PRODUCT_OWNER, 'sofia');
const customer = () => token(Role.CUSTOMER, 'helena');
const createFeature = async (title, approve) => {
  const id = (await (await app.call('POST', '/api/features', { tk: customer(), body: { title, description: 'Descrição' } })).json()).id;
  if (approve) await app.call('PATCH', `/api/features/${id}/status`, { tk: po(), body: { status: 'APROVADO' } });
  return id;
};
const createMilestone = async (body = { title: 'Release 1.2', releaseDate: '2026-12-15' }) =>
  (await (await app.call('POST', '/api/milestones', { tk: po(), body })).json()).id;

before(async () => {
  app = await startApp();
});
after(() => app.close());

test('listar milestones exige token, mas qualquer perfil as vê', async () => {
  assert.equal((await app.call('GET', '/api/milestones')).status, 401);
  const res = await app.call('GET', '/api/milestones', { tk: customer() });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), []);
});

test('só a Product Owner cria milestones: o Customer recebe 403', async () => {
  const res = await app.call('POST', '/api/milestones', { tk: customer(), body: { title: 'X', releaseDate: '2026-12-15' } });
  assert.equal(res.status, 403);
});

test('US8 CA1: sem título e data devolve 400 com os campos em falta', async () => {
  const res = await app.call('POST', '/api/milestones', { tk: po(), body: {} });
  assert.equal(res.status, 400);
  assert.deepEqual((await res.json()).fields, { title: 'obrigatório', releaseDate: 'obrigatória' });
});

test('US8 CA1: com título e data devolve 201 e aparece na lista', async () => {
  const id = await createMilestone();
  const list = await (await app.call('GET', '/api/milestones', { tk: customer() })).json();
  const m = list.find((x) => x.id === id);
  assert.equal(m.title, 'Release 1.2');
  assert.equal(m.releaseDate, '2026-12-15');
  assert.equal(m.progress, 0);
});

test('US8 CA2: associar uma funcionalidade aprovada mostra-a na milestone', async () => {
  const milestoneId = await createMilestone({ title: 'Release 1.3', releaseDate: '2027-02-28' });
  const featureId = await createFeature('Modo escuro', true);

  const res = await app.call('POST', `/api/milestones/${milestoneId}/features`, { tk: po(), body: { featureId } });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).milestoneId, milestoneId);

  const list = await (await app.call('GET', '/api/milestones', { tk: po() })).json();
  assert.deepEqual(list.find((m) => m.id === milestoneId).features.map((f) => f.title), ['Modo escuro']);
});

test('associar uma funcionalidade que não está aprovada devolve 409', async () => {
  const milestoneId = await createMilestone({ title: 'Release 1.4', releaseDate: '2027-04-30' });
  const featureId = await createFeature('Ainda em análise', false);
  const res = await app.call('POST', `/api/milestones/${milestoneId}/features`, { tk: po(), body: { featureId } });
  assert.equal(res.status, 409);
  assert.equal((await res.json()).error, 'INVALID_STATE');
});

test('associar: o Customer recebe 403, featureId inválido 400 e milestone inexistente 404', async () => {
  const milestoneId = await createMilestone({ title: 'Release 1.5', releaseDate: '2027-06-30' });
  const featureId = await createFeature('Outra funcionalidade', true);

  assert.equal((await app.call('POST', `/api/milestones/${milestoneId}/features`, { tk: customer(), body: { featureId } })).status, 403);
  assert.equal((await app.call('POST', `/api/milestones/${milestoneId}/features`, { tk: po(), body: { featureId: 'abc' } })).status, 400);
  assert.equal((await app.call('POST', '/api/milestones/00000000-0000-4000-8000-000000000000/features', { tk: po(), body: { featureId } })).status, 404);
});

test('tirar um pedido da milestone: só a PO, e só se ele estiver nessa milestone', async () => {
  const app = await startApp();
  try {
    const po = token('PRODUCT_OWNER', 'sofia');
    const { id } = await (await app.call('POST', '/api/features', { tk: token('CUSTOMER'), body: { title: 'Para a milestone', description: 'D' } })).json();
    await app.call('PATCH', `/api/features/${id}/status`, { tk: po, body: { status: 'APROVADO' } });
    const m = await (await app.call('POST', '/api/milestones', { tk: po, body: { title: 'Release 9', releaseDate: '2027-03-01' } })).json();
    await app.call('POST', `/api/milestones/${m.id}/features`, { tk: po, body: { featureId: id } });

    assert.equal((await app.call('DELETE', `/api/milestones/${m.id}/features/${id}`, { tk: token('SOFTWARE_DEVELOPER') })).status, 403);
    assert.equal((await app.call('DELETE', `/api/milestones/${crypto.randomUUID()}/features/${id}`, { tk: po })).status, 404); // não está nessa milestone
    assert.equal((await app.call('DELETE', `/api/milestones/${m.id}/features/${id}`, { tk: po })).status, 204);
    const list = await (await app.call('GET', '/api/features', { tk: po })).json();
    assert.equal(list.find((f) => f.id === id).milestoneId, null);
    assert.equal((await app.call('DELETE', `/api/milestones/${m.id}/features/${id}`, { tk: po })).status, 404); // já saiu
  } finally {
    app.close();
  }
});

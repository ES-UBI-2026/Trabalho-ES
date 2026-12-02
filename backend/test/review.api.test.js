import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';

let app;
let ids;
const po = () => token(Role.PRODUCT_OWNER, 'sofia');
const customer = () => token(Role.CUSTOMER, 'helena');
const decide = (id, status, tk = po()) => app.call('PATCH', `/api/features/${id}/status`, { tk, body: { status } });
const submit = async (title) => (await (await app.call('POST', '/api/features', { tk: customer(), body: { title, description: 'Descrição' } })).json()).id;

before(async () => {
  app = await startApp();
  ids = { approve: await submit('Para aprovar'), reject: await submit('Para rejeitar') };
});
after(() => app.close());

test('decidir sem token devolve 401', async () => {
  assert.equal((await decide(ids.approve, 'APROVADO', null)).status, 401);
});

test('só a Product Owner decide: o Customer recebe 403', async () => {
  assert.equal((await decide(ids.approve, 'APROVADO', customer())).status, 403);
});

test('um estado que não é APROVADO nem REJEITADO devolve 400', async () => {
  const res = await decide(ids.approve, 'CONCLUIDA');
  assert.equal(res.status, 400);
  assert.deepEqual((await res.json()).fields, { status: 'inválido' });
});

test('a PO aprova um pedido em análise', async () => {
  const res = await decide(ids.approve, 'APROVADO');
  assert.equal(res.status, 200);
  assert.equal((await res.json()).status, 'APROVADO');

  const list = await (await app.call('GET', '/api/features', { tk: customer() })).json();
  assert.equal(list.find((f) => f.id === ids.approve).status, 'APROVADO');
});

test('a PO rejeita um pedido em análise', async () => {
  const res = await decide(ids.reject, 'REJEITADO');
  assert.equal(res.status, 200);
  assert.equal((await res.json()).status, 'REJEITADO');
});

test('decidir outra vez o mesmo pedido devolve 409', async () => {
  const res = await decide(ids.approve, 'REJEITADO');
  assert.equal(res.status, 409);
  assert.equal((await res.json()).error, 'INVALID_STATE');
});

test('pedido que não existe ou id inválido devolvem 404', async () => {
  assert.equal((await decide('00000000-0000-4000-8000-000000000000', 'APROVADO')).status, 404);
  assert.equal((await decide('abc', 'APROVADO')).status, 404);
});

test('o Scrum Master também aprova e rejeita; o developer continua sem poder', async () => {
  const sm = token(Role.SCRUM_MASTER, 'ricardo');
  const dev = token(Role.SOFTWARE_DEVELOPER, 'tiago');
  const a = await submit('O Scrum Master aprova');
  const b = await submit('O Scrum Master rejeita');
  assert.equal((await decide(a, 'APROVADO', dev)).status, 403);
  assert.equal((await decide(a, 'APROVADO', sm)).status, 200);
  const rejected = await app.call('PATCH', `/api/features/${b}/status`, { tk: sm, body: { status: 'REJEITADO', reason: 'Fora do âmbito' } });
  assert.equal(rejected.status, 200);
  assert.equal((await rejected.json()).decisionNote, 'Fora do âmbito');
});

test('aprovar ou rejeitar avisa o Cliente que submeteu o pedido, que vê o aviso nas suas notificações', async () => {
  const a = await submit('Aviso aprovado');
  const b = await submit('Aviso rejeitado');
  await decide(a, 'APROVADO');
  await app.call('PATCH', `/api/features/${b}/status`, { tk: po(), body: { status: 'REJEITADO', reason: 'fora do âmbito' } });

  const res = await app.call('GET', '/api/notifications', { tk: customer() });
  assert.equal(res.status, 200);
  const messages = (await res.json()).items.map((n) => n.message);
  assert.ok(messages.some((m) => /Aviso aprovado.*aprovado/.test(m)));
  assert.ok(messages.some((m) => /Aviso rejeitado.*rejeitado: fora do âmbito/.test(m)));
});

const estimate = (id, body, tk = po()) => app.call('PATCH', `/api/features/${id}/estimate`, { tk, body });

test('a Product Owner corrige o esforço e o impacto, e a prioridade é recalculada; os valores inválidos e outros perfis são recusados', async () => {
  const id = await submit('Estimativa manual');

  const ok = await estimate(id, { effort: 8, impact: 'ALTO' });
  assert.equal(ok.status, 200);
  const f = await ok.json();
  assert.deepEqual([f.effort, f.impact], [8, 85]);
  assert.equal(f.priorityScore, Math.round(85 * 0.65 - 8 * 1.2)); // sem votos

  assert.equal((await estimate(id, { effort: 0, impact: 'ALTO' })).status, 400);
  assert.equal((await estimate(id, { effort: 20, impact: 'ALTO' })).status, 400);
  assert.equal((await estimate(id, { effort: 3, impact: 'ENORME' })).status, 400);
  assert.equal((await estimate(id, { effort: 3, impact: 'BAIXO' }, customer())).status, 403);
  assert.equal((await estimate(id, { effort: 3, impact: 'BAIXO' }, token(Role.SCRUM_MASTER, 'ricardo'))).status, 403);
  assert.equal((await estimate(id, { effort: 3, impact: 'BAIXO' }, token(Role.ADMIN, 'admin'))).status, 200);
});

test('um pedido já decidido ou em desenvolvimento não se volta a estimar', async () => {
  const id = await submit('Estimativa depois de rejeitado');
  await decide(id, 'REJEITADO');
  assert.equal((await estimate(id, { effort: 3, impact: 'BAIXO' })).status, 409);
});

test('as respostas da API levam os cabeçalhos de segurança', async () => {
  const res = await app.call('GET', '/api/features', { tk: customer() });
  assert.match(res.headers.get('content-security-policy'), /default-src 'none'/);
  assert.match(res.headers.get('permissions-policy'), /camera=\(\)/);
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
});

test('um Cliente não vê nas milestones os pedidos rejeitados de outros', async () => {
  const { ListMilestones } = await import('../src/usecases/ListMilestones.js');
  const milestones = { list: async () => [{ id: 'm', title: 'R1', releaseDate: '2027-01-01' }] };
  const features = { list: async () => [
    { id: 'a', title: 'Aprovado', status: 'APROVADO', milestoneId: 'm', submitterId: 'x' },
    { id: 'r', title: 'Rejeitado de outro', status: 'REJEITADO', milestoneId: 'm', submitterId: 'x' },
    { id: 'p', title: 'Rejeitado meu', status: 'REJEITADO', milestoneId: 'm', submitterId: 'eu' },
  ] };
  const titles = async (args) => (await new ListMilestones(milestones, features).execute(args))[0].features.map((f) => f.title);
  assert.deepEqual(await titles({ role: 'CUSTOMER', userId: 'eu' }), ['Aprovado', 'Rejeitado meu']);
  assert.equal((await titles({ role: 'PRODUCT_OWNER', userId: 'p' })).length, 3);
});

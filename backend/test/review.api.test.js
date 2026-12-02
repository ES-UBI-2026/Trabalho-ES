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

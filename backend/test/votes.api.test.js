import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';

let app;
let featureId;
const ana = () => token(Role.CUSTOMER, 'ana');
const rui = () => token(Role.CUSTOMER, 'rui');
const vote = (id, tk) => app.call('POST', `/api/features/${id}/votes`, { tk });

before(async () => {
  app = await startApp();
  const res = await app.call('POST', '/api/features', { tk: token(Role.CUSTOMER, 'bia'), body: { title: 'Modo Escuro', description: 'Tema escuro' } });
  featureId = (await res.json()).id;
});
after(() => app.close());

test('votar sem token devolve 401', async () => {
  assert.equal((await vote(featureId)).status, 401);
});

test('só o Customer vota: a Product Owner recebe 403', async () => {
  assert.equal((await vote(featureId, token(Role.PRODUCT_OWNER))).status, 403);
});

test('votar numa funcionalidade que não existe devolve 404', async () => {
  assert.equal((await vote('00000000-0000-4000-8000-000000000000', ana())).status, 404);
  assert.equal((await vote('abc', ana())).status, 404);
});

test('US5 CA1: o voto é registado e cada utilizador conta uma vez', async () => {
  const first = await (await vote(featureId, ana())).json();
  assert.deepEqual(first, { featureId, votes: 1, voted: true });

  const second = await (await vote(featureId, rui())).json();
  assert.equal(second.votes, 2);
});

test('US5 CA2: votar de novo retira o voto', async () => {
  const res = await (await vote(featureId, ana())).json();
  assert.deepEqual(res, { featureId, votes: 1, voted: false });
});

test('a lista indica se o utilizador já votou', async () => {
  const asRui = await (await app.call('GET', '/api/features', { tk: rui() })).json();
  assert.equal(asRui[0].votedByMe, true);
  assert.equal(asRui[0].votes, 1);

  const asAna = await (await app.call('GET', '/api/features', { tk: ana() })).json();
  assert.equal(asAna[0].votedByMe, false);
});

test('depois de rejeitado, votar devolve 409 e o contador não muda', async () => {
  const created = await app.call('POST', '/api/features', { tk: ana(), body: { title: 'Ideia fraca', description: 'Vai ser rejeitada' } });
  const { id } = await created.json();
  const rejected = await app.call('PATCH', `/api/features/${id}/status`, { tk: token(Role.PRODUCT_OWNER), body: { status: 'REJEITADO' } });
  assert.equal(rejected.status, 200);

  const res = await vote(id, rui());
  assert.equal(res.status, 409);
  assert.equal((await res.json()).error, 'INVALID_STATE');

  const list = await (await app.call('GET', '/api/features', { tk: token(Role.PRODUCT_OWNER) })).json();
  assert.equal(list.find((f) => f.id === id).votes, 0);
  assert.equal((await (await app.call('GET', '/api/features', { tk: rui() })).json()).some((f) => f.id === id), false); // o rejeitado já não aparece aos clientes
});

test('não se vota no próprio pedido', async () => {
  const created = await app.call('POST', '/api/features', { tk: ana(), body: { title: 'Pedido da Ana', description: 'Ela não vota nele' } });
  const { id } = await created.json();
  const res = await vote(id, ana());
  assert.equal(res.status, 409);
  assert.match((await res.json()).message, /próprio pedido/);
  assert.equal((await vote(id, rui())).status, 200);
});

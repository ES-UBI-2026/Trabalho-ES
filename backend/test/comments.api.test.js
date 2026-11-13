import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';

let app;
let featureId;
const dev = () => token(Role.SOFTWARE_DEVELOPER, 'tiago');
const po = () => token(Role.PRODUCT_OWNER, 'sofia');
const customer = () => token(Role.CUSTOMER, 'helena');
const post = (text, tk = dev(), id = featureId) => app.call('POST', `/api/features/${id}/comments`, { tk, body: { text } });
const get = (tk = dev(), id = featureId) => app.call('GET', `/api/features/${id}/comments`, { tk });

before(async () => {
  app = await startApp();
  featureId = (await (await app.call('POST', '/api/features', { tk: customer(), body: { title: 'Modo escuro', description: 'Tema' } })).json()).id;
});
after(() => app.close());

test('comentar e listar sem token devolve 401', async () => {
  assert.equal((await post('olá', null)).status, 401);
  assert.equal((await get(null)).status, 401);
});

test('o Customer não comenta nem lê os comentários: recebe 403', async () => {
  assert.equal((await post('olá', customer())).status, 403);
  assert.equal((await get(customer())).status, 403);
});

test('US7 CA1: o developer comenta e o comentário fica com o autor e a data', async () => {
  const res = await post('  Qual é o limite da API?  ');
  assert.equal(res.status, 201);
  const c = await res.json();
  assert.equal(c.text, 'Qual é o limite da API?');
  assert.equal(c.authorId, 'tiago');
  assert.ok(!Number.isNaN(Date.parse(c.createdAt)));
});

test('um comentário vazio devolve 400', async () => {
  const res = await post('   ');
  assert.equal(res.status, 400);
  assert.deepEqual((await res.json()).fields, { text: 'obrigatório' });
});

test('a Product Owner responde e a lista mostra os dois, pela ordem em que foram escritos', async () => {
  assert.equal((await post('100 pedidos por minuto.', po())).status, 201);

  const list = await (await get(po())).json();
  assert.deepEqual(list.map((c) => [c.authorId, c.text]), [
    ['tiago', 'Qual é o limite da API?'],
    ['sofia', '100 pedidos por minuto.'],
  ]);
});

test('funcionalidade inexistente ou id inválido devolvem 404', async () => {
  assert.equal((await post('olá', dev(), '00000000-0000-4000-8000-000000000000')).status, 404);
  assert.equal((await get(dev(), 'abc')).status, 404);
});

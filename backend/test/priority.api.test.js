import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';

let app;
let id;
const po = () => token(Role.PRODUCT_OWNER, 'sofia');
const set = (value, tk = po(), featureId = id) => app.call('PATCH', `/api/features/${featureId}/priority`, { tk, body: { priorityScore: value } });

before(async () => {
  app = await startApp();
  id = (await (await app.call('POST', '/api/features', { tk: token(Role.CUSTOMER, 'helena'), body: { title: 'Modo escuro', description: 'Tema' } })).json()).id;
});
after(() => app.close());

test('só a Product Owner fixa a prioridade: sem token 401, os outros perfis 403', async () => {
  assert.equal((await set(50, null)).status, 401);
  for (const role of [Role.CUSTOMER, Role.SOFTWARE_DEVELOPER, Role.SCRUM_MASTER]) assert.equal((await set(50, token(role))).status, 403);
});

test('US1 CA3: a prioridade fixada fica na lista e continua depois de "Aplicar"', async () => {
  const res = await set(77);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).manualPriority, true);

  await app.call('POST', '/api/backlog/ai-prioritize', { tk: po() });
  const list = await (await app.call('GET', '/api/features', { tk: po() })).json();
  assert.equal(list.find((f) => f.id === id).priorityScore, 77);
});

test('um valor fora de 1 a 100 devolve 400 e um pedido inexistente 404', async () => {
  const res = await set(500);
  assert.equal(res.status, 400);
  assert.ok((await res.json()).fields.priorityScore);
  assert.equal((await set(50, po(), '3b241101-e2bb-4255-8caf-4136c566a962')).status, 404);
});

test('um pedido rejeitado não se prioriza (409)', async () => {
  const rejected = (await (await app.call('POST', '/api/features', { tk: token(Role.CUSTOMER, 'helena'), body: { title: 'Outro', description: 'Tema' } })).json()).id;
  await app.call('PATCH', `/api/features/${rejected}/status`, { tk: po(), body: { status: 'REJEITADO' } });
  assert.equal((await set(50, po(), rejected)).status, 409);
});

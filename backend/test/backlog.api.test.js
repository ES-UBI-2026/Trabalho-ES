import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';

let app;
const po = () => token(Role.PRODUCT_OWNER, 'sofia');
const customer = () => token(Role.CUSTOMER, 'helena');
const prioritize = (tk) => app.call('POST', '/api/backlog/ai-prioritize', { tk });
const submit = (title, category) =>
  app.call('POST', '/api/features', { tk: customer(), body: { title, description: `Descrição de ${title}`, category } });

before(async () => {
  app = await startApp();
});
after(() => app.close());

test('priorizar sem token devolve 401', async () => {
  assert.equal((await prioritize()).status, 401);
});

test('só a Product Owner prioriza: o Customer recebe 403', async () => {
  assert.equal((await prioritize(customer())).status, 403);
});

test('US1 CA2: backlog vazio devolve mensagem informativa', async () => {
  const res = await prioritize(po());
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { message: 'Sem dados suficientes para análise', applied: false, features: [] });
});

test('US1 CA1: reordena o backlog por prioridade e guarda as pontuações', async () => {
  await submit('Exportar relatório PDF', 'REPORTS');
  await submit('Modo Escuro', 'INTERFACE');
  await submit('Autenticação 2FA', 'SECURITY');

  const res = await prioritize(po());
  assert.equal(res.status, 200);
  const { features } = await res.json();
  assert.deepEqual(
    features.map((f) => f.title),
    ['Autenticação 2FA', 'Modo Escuro', 'Exportar relatório PDF'],
  );
  assert.ok(features.every((f) => f.priorityScore > 0 && f.effort > 0 && f.impact > 0));

  // As pontuações ficam guardadas: a lista seguinte já as traz.
  const stored = await (await app.call('GET', '/api/features', { tk: po() })).json(); // a pontuação só é visível para a equipa
  assert.ok(stored.every((f) => f.priorityScore > 0));
});

test('Sugerir ordem: apply false devolve a sugestão e não grava as pontuações', async () => {
  await submit('Integração Slack', 'INTEGRATIONS');
  const res = await app.call('POST', '/api/backlog/ai-prioritize', { tk: po(), body: { apply: false } });
  const body = await res.json();
  assert.equal(body.applied, false);
  assert.ok(body.features.some((f) => f.title === 'Integração Slack' && f.priorityScore > 0));

  const list = await (await app.call('GET', '/api/features', { tk: po() })).json();
  assert.equal(list.find((f) => f.title === 'Integração Slack').priorityScore, 0);
});

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import { InMemoryUserRepository } from '../src/infrastructure/InMemoryUserRepository.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';

let app;
let tiago;
const po = () => token(Role.PRODUCT_OWNER, 'sofia');
const customer = () => token(Role.CUSTOMER, 'helena');
const dev = () => token(Role.SOFTWARE_DEVELOPER, tiago.id);
const sm = () => token(Role.SCRUM_MASTER, 'ricardo');
const json = (res) => res.json();

const sprint = async () => json(await app.call('POST', '/api/sprints', { tk: po(), body: { name: 'S', startsOn: '2026-12-01', endsOn: '2026-12-14' } }));
const team = async (capacityPoints = 10) => json(await app.call('POST', '/api/teams', { tk: po(), body: { name: 'Alfa', capacityPoints, memberIds: [tiago.id] } }));
const approved = async (title) => {
  const { id } = await json(await app.call('POST', '/api/features', { tk: customer(), body: { title, description: 'D' } }));
  await app.call('PATCH', `/api/features/${id}/status`, { tk: po(), body: { status: 'APROVADO' } });
  return id;
};
const started = async (title, t, s) => {
  const id = await approved(title);
  assert.equal((await app.call('POST', `/api/features/${id}/assignment`, { tk: po(), body: { teamId: t.id, sprintId: s.id, assigneeId: tiago.id } })).status, 200);
  return id;
};
const feature = async (id) => (await json(await app.call('GET', '/api/features', { tk: po() }))).find((f) => f.id === id);

before(async () => {
  const users = new InMemoryUserRepository();
  tiago = await new RegisterUser(users, passwordHasher).execute({ name: 'Tiago Silva', email: 'tiago@roadflow.pt', password: 'umaPalavraPasse', role: Role.SOFTWARE_DEVELOPER });
  app = await startApp({ userRepository: users, emailSender: { send: async () => {} } });
});
after(() => app.close());

// ---------- desatribuir ----------
test('desatribuir: o pedido volta a Aprovado, liberta a capacidade e avisa o developer', async () => {
  const [t, s] = [await team(5), await sprint()];
  const id = await started('Interface cheia', t, s); // INTERFACE = 3 pontos
  assert.equal((await json(await app.call('GET', `/api/teams?sprintId=${s.id}`, { tk: po() })))[0].usedPoints, 3);

  const res = await app.call('DELETE', `/api/features/${id}/assignment`, { tk: po() });
  assert.equal(res.status, 200);
  const f = await json(res);
  assert.equal(f.status, 'APROVADO');
  assert.deepEqual([f.teamId, f.sprintId, f.assigneeId, f.startedAt], [null, null, null, null]);
  assert.equal((await json(await app.call('GET', `/api/teams?sprintId=${s.id}`, { tk: po() })))[0].usedPoints, 0);

  const { items: notes } = await json(await app.call('GET', '/api/notifications', { tk: dev() }));
  assert.ok(notes.some((n) => /deixou de lhe estar atribuído/.test(n.message)));
  // pode atribuir-se de novo
  assert.equal((await app.call('POST', `/api/features/${id}/assignment`, { tk: po(), body: { teamId: t.id, sprintId: s.id } })).status, 200);
});

test('desatribuir: só a PO; um pedido aprovado, concluído ou inexistente dá 409 ou 404', async () => {
  const [t, s] = [await team(), await sprint()];
  const id = await started('A', t, s);
  for (const tk of [customer(), dev(), sm()]) assert.equal((await app.call('DELETE', `/api/features/${id}/assignment`, { tk })).status, 403);
  assert.equal((await app.call('DELETE', `/api/features/${id}/assignment`)).status, 401);

  await app.call('PATCH', `/api/features/${id}/progress`, { tk: dev(), body: { status: 'CONCLUIDA' } });
  assert.equal((await app.call('DELETE', `/api/features/${id}/assignment`, { tk: po() })).status, 409); // concluído
  assert.equal((await app.call('DELETE', `/api/features/${await approved('B')}/assignment`, { tk: po() })).status, 409); // nunca atribuído
  assert.equal((await app.call('DELETE', '/api/features/nao-existe/assignment', { tk: po() })).status, 404);
});

// ---------- M7 ----------
test('M7: a PO e os developers escrevem a história, os critérios e as ligações; a equipa vê, o Cliente não', async () => {
  const id = await approved('Com detalhe');
  const body = { story: 'Como cliente quero X', criteria: ['Dado A, quando B, então C', ' Segundo critério '], links: ['https://github.com/SOpas-pt/Trabalho-ES/pull/9'] };
  for (const tk of [po(), dev()]) {
    const res = await app.call('PUT', `/api/features/${id}/details`, { tk, body });
    assert.equal(res.status, 200);
  }
  const f = await feature(id);
  assert.equal(f.story, 'Como cliente quero X');
  assert.deepEqual(f.criteria, ['Dado A, quando B, então C', 'Segundo critério']);
  assert.deepEqual(f.links, body.links);

  const asCustomer = (await json(await app.call('GET', '/api/features', { tk: customer() }))).find((x) => x.id === id);
  assert.equal('story' in asCustomer || 'criteria' in asCustomer || 'links' in asCustomer, false);
  for (const tk of [customer(), sm()]) assert.equal((await app.call('PUT', `/api/features/${id}/details`, { tk, body })).status, 403);
});

test('M7: dados inválidos dão 400 (ligações que não são http(s), demasiados critérios, texto longo) e o pedido fica como estava', async () => {
  const id = await approved('Inválido');
  const bad = [
    { links: ['javascript:alert(1)'] },
    { links: ['isto não é um link'] },
    { criteria: Array(11).fill('x') },
    { criteria: [''] },
    { story: 'x'.repeat(501) },
    { story: 42 },
  ];
  for (const body of bad) assert.equal((await app.call('PUT', `/api/features/${id}/details`, { tk: po(), body })).status, 400, JSON.stringify(body).slice(0, 40));
  assert.equal((await feature(id)).story, null);
  assert.equal((await app.call('PUT', '/api/features/nao-existe/details', { tk: po(), body: {} })).status, 404);
  // vazio limpa tudo
  assert.equal((await app.call('PUT', `/api/features/${id}/details`, { tk: po(), body: {} })).status, 200);
});

// ---------- carga por equipa ----------
test('Dashboard: a carga por equipa conta o que está em desenvolvimento e concluído, os pontos e a capacidade; filtra por sprint', async () => {
  const [t, s1, s2] = [await team(8), await sprint(), await sprint()];
  await started('Em curso', t, s1); // 3 pontos
  const done = await started('Feito', t, s1); // 3 pontos
  await app.call('PATCH', `/api/features/${done}/progress`, { tk: dev(), body: { status: 'CONCLUIDA' } });
  await started('Outro sprint', t, s2); // 3 pontos

  const load = async (query = '') => (await json(await app.call('GET', `/api/metrics${query}`, { tk: sm() }))).teams.find((x) => x.id === t.id);
  assert.deepEqual(await load(), { id: t.id, name: 'Alfa', capacityPoints: 8, inProgress: 2, completed: 1, points: 9 });
  assert.deepEqual(await load(`?sprintId=${s1.id}`), { id: t.id, name: 'Alfa', capacityPoints: 8, inProgress: 1, completed: 1, points: 6 });
  const only = await json(await app.call('GET', `/api/metrics?teamId=${t.id}`, { tk: sm() }));
  assert.deepEqual(only.teams.map((x) => x.id), [t.id]);
});

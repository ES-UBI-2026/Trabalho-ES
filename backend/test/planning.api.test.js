import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import { InMemoryUserRepository } from '../src/infrastructure/InMemoryUserRepository.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';

let app;
let tiago;
let rita;
const sent = [];
const po = () => token(Role.PRODUCT_OWNER, 'sofia');
const customer = () => token(Role.CUSTOMER, 'helena');
const devToken = (u) => token(Role.SOFTWARE_DEVELOPER, u.id);
const sm = () => token(Role.SCRUM_MASTER, 'ricardo');

const json = async (res) => res.json();
const sprint = async (name = 'Sprint 5') => json(await app.call('POST', '/api/sprints', { tk: po(), body: { name, startsOn: '2026-12-01', endsOn: '2026-12-14' } }));
const team = async (capacityPoints, members = [tiago.id], name = 'Alfa') => json(await app.call('POST', '/api/teams', { tk: po(), body: { name, capacityPoints, memberIds: members } }));
const approved = async (title, category = 'INTERFACE') => {
  const { id } = await json(await app.call('POST', '/api/features', { tk: customer(), body: { title, description: 'Descrição', category } }));
  await app.call('PATCH', `/api/features/${id}/status`, { tk: po(), body: { status: 'APROVADO' } });
  return id;
};
const assign = (id, body, tk = po()) => app.call('POST', `/api/features/${id}/assignment`, { tk, body });

before(async () => {
  const users = new InMemoryUserRepository();
  const register = new RegisterUser(users, passwordHasher);
  const dev = (name, email) => register.execute({ name, email, password: 'umaPalavraPasse', role: Role.SOFTWARE_DEVELOPER });
  tiago = await dev('Tiago Silva', 'tiago@roadflow.pt');
  rita = await dev('Rita Dias', 'rita@roadflow.pt');
  app = await startApp({ userRepository: users, emailSender: { send: async (m) => sent.push(m) } });
});
after(() => app.close());

test('só a Product Owner cria sprints e equipas; a equipa consulta; o Cliente não vê o planeamento', async () => {
  const body = { name: 'X', startsOn: '2026-12-01', endsOn: '2026-12-14' };
  assert.equal((await app.call('POST', '/api/sprints', { body })).status, 401);
  for (const tk of [customer(), devToken(tiago), sm()]) assert.equal((await app.call('POST', '/api/sprints', { tk, body })).status, 403);
  for (const tk of [customer(), devToken(tiago), sm()]) assert.equal((await app.call('POST', '/api/teams', { tk, body: { name: 'X', capacityPoints: 5, memberIds: [tiago.id] } })).status, 403);
  for (const path of ['/api/sprints', '/api/teams']) {
    assert.equal((await app.call('GET', path, { tk: customer() })).status, 403);
    for (const tk of [po(), devToken(tiago), sm()]) assert.equal((await app.call('GET', path, { tk })).status, 200);
  }
  assert.equal((await app.call('GET', '/api/developers', { tk: devToken(tiago) })).status, 403);
  const devs = await json(await app.call('GET', '/api/developers', { tk: po() }));
  assert.deepEqual(devs.map((d) => d.name), ['Rita Dias', 'Tiago Silva']);
});

test('um sprint ou uma equipa inválidos devolvem 400 e dizem que campos; os membros têm de ser developers', async () => {
  const badSprint = await app.call('POST', '/api/sprints', { tk: po(), body: { name: '', startsOn: '2026-02-30', endsOn: '2026-01-01' } });
  assert.equal(badSprint.status, 400);
  assert.deepEqual(Object.keys((await json(badSprint)).fields).sort(), ['name', 'startsOn']);
  const badTeam = await app.call('POST', '/api/teams', { tk: po(), body: { name: 'X', capacityPoints: 5, memberIds: ['nao-e-developer'] } });
  assert.equal(badTeam.status, 400);
  assert.deepEqual((await json(badTeam)).fields, { memberIds: 'só developers' });
});

test('US3: a PO atribui, o pedido começa, o developer é notificado e conclui; só ele conclui', async () => {
  const s = await sprint();
  const t = await team(8);
  const id = await approved('Modo escuro');

  const res = await assign(id, { teamId: t.id, sprintId: s.id, assigneeId: tiago.id });
  assert.equal(res.status, 200);
  const f = await json(res);
  assert.deepEqual([f.status, f.teamId, f.assigneeId, f.effort], ['EM_DESENVOLVIMENTO', t.id, tiago.id, 3]);

  // CA3: notificação e email
  const inbox = await json(await app.call('GET', '/api/notifications', { tk: devToken(tiago) }));
  assert.equal(inbox.unread, 1);
  assert.match(inbox.items[0].message, /Modo escuro/);
  assert.equal(sent.at(-1).to, 'tiago@roadflow.pt');
  assert.equal((await json(await app.call('GET', '/api/notifications', { tk: devToken(rita) }))).unread, 0); // a Rita não recebe

  // só o developer atribuído conclui
  const conclude = (u) => app.call('PATCH', `/api/features/${id}/progress`, { tk: devToken(u), body: { status: 'CONCLUIDA' } });
  assert.equal((await conclude(rita)).status, 403);
  assert.equal((await conclude(tiago)).status, 200);
  assert.equal((await json(await app.call('GET', '/api/metrics', { tk: sm() }))).completed, 1);

  // ler a notificação
  const [n] = inbox.items;
  assert.equal((await app.call('POST', `/api/notifications/${n.id}/read`, { tk: devToken(rita) })).status, 404); // não é da Rita
  assert.equal((await app.call('POST', `/api/notifications/${n.id}/read`, { tk: devToken(tiago) })).status, 204);
  assert.equal((await json(await app.call('GET', '/api/notifications', { tk: devToken(tiago) }))).unread, 0);
});

test('US3 CA2: acima da capacidade dá 409 CAPACITY_EXCEEDED, e as equipas mostram os pontos ocupados', async () => {
  const s = await sprint('Sprint capacidade');
  const t = await team(7, [tiago.id], 'Beta');
  const a = await approved('A pequena', 'INTERFACE'); // 3
  const b = await approved('B grande', 'SECURITY'); // 5
  assert.equal((await assign(a, { teamId: t.id, sprintId: s.id })).status, 200);

  const res = await assign(b, { teamId: t.id, sprintId: s.id });
  assert.equal(res.status, 409);
  const body = await json(res);
  assert.deepEqual([body.error, body.used, body.needed, body.capacity], ['CAPACITY_EXCEEDED', 3, 5, 7]);
  assert.match(body.message, /Beta/);

  const teams = await json(await app.call('GET', `/api/teams?sprintId=${s.id}`, { tk: po() }));
  const beta = teams.find((x) => x.id === t.id);
  assert.equal(beta.usedPoints, 3);
  assert.deepEqual(beta.members.map((m) => m.name), ['Tiago Silva']);
  const features = await json(await app.call('GET', '/api/features', { tk: po() }));
  assert.equal(features.find((f) => f.id === b).status, 'APROVADO'); // o recusado continua aprovado
});

test('uma atribuição inválida: sem equipa, developer de fora, pedido não aprovado, só a PO', async () => {
  const s = await sprint('Sprint validações');
  const t = await team(20, [tiago.id], 'Gama');
  const id = await approved('Validações');
  assert.equal((await assign(id, { sprintId: s.id })).status, 400);
  assert.equal((await assign(id, { teamId: t.id, sprintId: s.id, assigneeId: rita.id })).status, 400); // a Rita não é da Gama
  assert.equal((await assign(id, { teamId: t.id, sprintId: s.id }, devToken(tiago))).status, 403);
  assert.equal((await assign(id, { teamId: '3b241101-e2bb-4255-8caf-4136c566a962', sprintId: s.id })).status, 404);
  const draft = (await json(await app.call('POST', '/api/features', { tk: customer(), body: { title: 'Em análise', description: 'D' } }))).id;
  assert.equal((await assign(draft, { teamId: t.id, sprintId: s.id })).status, 409);
});

test('US6 CA3: as métricas filtram por equipa e sprint, e um filtro inválido dá 400', async () => {
  const s = await sprint('Sprint métricas');
  const t = await team(20, [tiago.id], 'Métricas');
  const id = await approved('Para métricas');
  await assign(id, { teamId: t.id, sprintId: s.id, assigneeId: tiago.id });
  await app.call('PATCH', `/api/features/${id}/progress`, { tk: devToken(tiago), body: { status: 'CONCLUIDA' } });

  const metrics = async (query) => json(await app.call('GET', `/api/metrics${query}`, { tk: sm() }));
  assert.equal((await metrics(`?teamId=${t.id}`)).completed, 1);
  assert.equal((await metrics(`?teamId=${t.id}&sprintId=${s.id}`)).features[0].title, 'Para métricas');
  assert.equal((await metrics('?teamId=3b241101-e2bb-4255-8caf-4136c566a962')).completed, 0); // outra equipa
  assert.equal((await app.call('GET', '/api/metrics?teamId=nao-e-um-id', { tk: sm() })).status, 400);
  assert.equal((await app.call('GET', '/api/metrics?sprintId=x', { tk: sm() })).status, 400);
});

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
const po = () => token(Role.PRODUCT_OWNER, 'sofia');
const customer = () => token(Role.CUSTOMER, 'helena');
const dev = () => token(Role.SOFTWARE_DEVELOPER, tiago.id);
const json = (res) => res.json();

const sprint = async (name = 'Sprint 5') => json(await app.call('POST', '/api/sprints', { tk: po(), body: { name, startsOn: '2026-12-01', endsOn: '2026-12-14' } }));
const team = async (capacityPoints = 10, memberIds = [tiago.id], name = 'Alfa') => json(await app.call('POST', '/api/teams', { tk: po(), body: { name, capacityPoints, memberIds } }));
const assigned = async (title, t, s, assigneeId = tiago.id) => {
  const { id } = await json(await app.call('POST', '/api/features', { tk: customer(), body: { title, description: 'D' } }));
  await app.call('PATCH', `/api/features/${id}/status`, { tk: po(), body: { status: 'APROVADO' } });
  const r = await app.call('POST', `/api/features/${id}/assignment`, { tk: po(), body: { teamId: t.id, sprintId: s.id, assigneeId } });
  assert.equal(r.status, 200, JSON.stringify([await r.clone().text(), t, s]));
  return id;
};
const list = async (path) => json(await app.call('GET', path, { tk: po() }));

before(async () => {
  const users = new InMemoryUserRepository();
  const register = new RegisterUser(users, passwordHasher);
  const dv = (name, email) => register.execute({ name, email, password: 'umaPalavraPasse', role: Role.SOFTWARE_DEVELOPER });
  tiago = await dv('Tiago Silva', 'tiago@roadflow.pt');
  rita = await dv('Rita Dias', 'rita@roadflow.pt');
  app = await startApp({ userRepository: users, emailSender: { send: async () => {} } });
});
after(() => app.close());

test('só a Product Owner edita e apaga sprints e equipas', async () => {
  const [s, t] = [await sprint(), await team()];
  const calls = [
    ['PUT', `/api/sprints/${s.id}`, { name: 'X', startsOn: '2026-12-01', endsOn: '2026-12-14' }],
    ['DELETE', `/api/sprints/${s.id}`],
    ['PUT', `/api/teams/${t.id}`, { name: 'X', capacityPoints: 5, memberIds: [tiago.id] }],
    ['DELETE', `/api/teams/${t.id}`],
  ];
  for (const [method, path, body] of calls) {
    assert.equal((await app.call(method, path, { body })).status, 401);
    for (const tk of [customer(), dev()]) assert.equal((await app.call(method, path, { tk, body })).status, 403);
  }
});

test('editar um sprint muda o nome e as datas, com a mesma validação de criar', async () => {
  const s = await sprint();
  const ok = await app.call('PUT', `/api/sprints/${s.id}`, { tk: po(), body: { name: ' Sprint 6 ', startsOn: '2026-12-15', endsOn: '2026-12-28' } });
  assert.equal(ok.status, 200);
  assert.deepEqual(await json(ok), { ...s, name: 'Sprint 6', startsOn: '2026-12-15', endsOn: '2026-12-28' });
  assert.equal((await list('/api/sprints')).find((x) => x.id === s.id).name, 'Sprint 6');

  const bad = await app.call('PUT', `/api/sprints/${s.id}`, { tk: po(), body: { name: '', startsOn: '2026-02-30', endsOn: '2026-01-01' } });
  assert.equal(bad.status, 400);
  assert.deepEqual(Object.keys((await json(bad)).fields).sort(), ['name', 'startsOn']);
  assert.equal((await app.call('PUT', '/api/sprints/nao-existe', { tk: po(), body: {} })).status, 404);
  assert.equal((await app.call('PUT', `/api/sprints/${crypto.randomUUID()}`, { tk: po(), body: { name: 'A', startsOn: '2026-12-01', endsOn: '2026-12-02' } })).status, 404);
});

test('apagar um sprint vazio funciona; com pedidos atribuídos dá 409 e só depois de os desatribuir', async () => {
  const [vazio, cheio, t] = [await sprint('Vazio'), await sprint('Cheio'), await team()];
  assert.equal((await app.call('DELETE', `/api/sprints/${vazio.id}`, { tk: po() })).status, 204);
  assert.equal((await list('/api/sprints')).some((x) => x.id === vazio.id), false);
  assert.equal((await app.call('DELETE', `/api/sprints/${vazio.id}`, { tk: po() })).status, 404);

  const f = await assigned('Em curso', t, cheio);
  const refused = await app.call('DELETE', `/api/sprints/${cheio.id}`, { tk: po() });
  assert.equal(refused.status, 409);
  assert.match((await json(refused)).message, /desatribua/);
  await app.call('DELETE', `/api/features/${f}/assignment`, { tk: po() });
  assert.equal((await app.call('DELETE', `/api/sprints/${cheio.id}`, { tk: po() })).status, 204);
});

test('editar uma equipa muda o nome, a capacidade e os membros; só developers', async () => {
  const t = await team(10, [tiago.id]);
  const ok = await app.call('PUT', `/api/teams/${t.id}`, { tk: po(), body: { name: 'Beta', capacityPoints: 20, memberIds: [tiago.id, rita.id] } });
  assert.equal(ok.status, 200);
  const edited = (await list('/api/teams')).find((x) => x.id === t.id);
  assert.equal(edited.name, 'Beta');
  assert.equal(edited.capacityPoints, 20);
  assert.deepEqual(edited.members.map((m) => m.name).sort(), ['Rita Dias', 'Tiago Silva']);

  const notDev = await app.call('PUT', `/api/teams/${t.id}`, { tk: po(), body: { name: 'Beta', capacityPoints: 20, memberIds: ['nao-e-developer'] } });
  assert.equal(notDev.status, 400);
  assert.deepEqual((await json(notDev)).fields, { memberIds: 'só developers' });
  assert.equal((await app.call('PUT', `/api/teams/${t.id}`, { tk: po(), body: { name: '', capacityPoints: 0, memberIds: [] } })).status, 400);
  assert.equal((await app.call('PUT', '/api/teams/nao-existe', { tk: po(), body: {} })).status, 404);
});

test('a capacidade de uma equipa não desce abaixo do que já ocupa num sprint, e o developer com pedidos não sai', async () => {
  const [t, s] = [await team(10, [tiago.id, rita.id]), await sprint()];
  await assigned('Interface', t, s, tiago.id); // 3 pontos
  await assigned('Outra interface', t, s, tiago.id); // 3 pontos: 6 no sprint

  const low = await app.call('PUT', `/api/teams/${t.id}`, { tk: po(), body: { name: 'Alfa', capacityPoints: 5, memberIds: [tiago.id, rita.id] } });
  assert.equal(low.status, 409);
  assert.match((await json(low)).message, /inferior aos 6 pontos/);
  assert.equal((await app.call('PUT', `/api/teams/${t.id}`, { tk: po(), body: { name: 'Alfa', capacityPoints: 6, memberIds: [tiago.id, rita.id] } })).status, 200); // 6 chega

  const leaves = await app.call('PUT', `/api/teams/${t.id}`, { tk: po(), body: { name: 'Alfa', capacityPoints: 10, memberIds: [rita.id] } });
  assert.equal(leaves.status, 409); // o Tiago tem pedidos
  assert.equal((await app.call('PUT', `/api/teams/${t.id}`, { tk: po(), body: { name: 'Alfa', capacityPoints: 10, memberIds: [tiago.id] } })).status, 200); // a Rita não tem
});

test('apagar uma equipa sem pedidos funciona; com pedidos dá 409', async () => {
  const [vazia, cheia, s] = [await team(10, [rita.id], 'Vazia'), await team(10, [tiago.id], 'Cheia'), await sprint()];
  assert.equal((await app.call('DELETE', `/api/teams/${vazia.id}`, { tk: po() })).status, 204);
  assert.equal((await list('/api/teams')).some((x) => x.id === vazia.id), false);
  assert.equal((await app.call('DELETE', `/api/teams/${vazia.id}`, { tk: po() })).status, 404);

  const f = await assigned('Interface da equipa cheia', cheia, s);
  assert.equal((await app.call('DELETE', `/api/teams/${cheia.id}`, { tk: po() })).status, 409);
  await app.call('DELETE', `/api/features/${f}/assignment`, { tk: po() });
  assert.equal((await app.call('DELETE', `/api/teams/${cheia.id}`, { tk: po() })).status, 204);
});

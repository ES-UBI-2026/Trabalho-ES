import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import { InMemoryUserRepository } from '../src/infrastructure/InMemoryUserRepository.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';

let app;
let helena;
let tiago;
const po = () => token(Role.PRODUCT_OWNER, 'sofia');
const json = (res) => res.json();

before(async () => {
  const users = new InMemoryUserRepository();
  const register = new RegisterUser(users, passwordHasher);
  helena = await register.execute({ name: 'Helena Ribeiro', email: 'helena@roadflow.pt', password: 'umaPalavraPasse', role: Role.CUSTOMER });
  tiago = await register.execute({ name: 'Tiago Silva', email: 'tiago@roadflow.pt', password: 'umaPalavraPasse', role: Role.SOFTWARE_DEVELOPER });
  app = await startApp({ userRepository: users, emailSender: { send: async () => {} } });
});
after(() => app.close());

test('o perfil exige sessão e só mostra o da própria pessoa', async () => {
  assert.equal((await app.call('GET', '/api/auth/profile')).status, 401);
  const mine = await json(await app.call('GET', '/api/auth/profile', { tk: token(Role.CUSTOMER, helena.id) }));
  assert.equal(mine.email, 'helena@roadflow.pt');
  assert.equal(mine.name, 'Helena Ribeiro');
  assert.equal(JSON.stringify(mine).includes('passwordHash'), false);
  assert.equal((await app.call('GET', '/api/auth/profile', { tk: token(Role.CUSTOMER, 'conta-que-nao-existe') })).status, 404);
});

test('o Cliente vê os pedidos que fez, do mais recente para o mais antigo', async () => {
  const mk = async (title) => (await json(await app.call('POST', '/api/features', { tk: token(Role.CUSTOMER, helena.id), body: { title, description: 'D' } }))).id;
  const a = await mk('Perfil A');
  await mk('Perfil B');
  await app.call('PATCH', `/api/features/${a}/status`, { tk: po(), body: { status: 'APROVADO' } });
  const mine = await json(await app.call('GET', '/api/auth/profile', { tk: token(Role.CUSTOMER, helena.id) }));
  assert.deepEqual(mine.recent.map((f) => [f.title, f.status, f.relation]).sort(), [['Perfil A', 'APROVADO', 'submitted'], ['Perfil B', 'EM_ANALISE', 'submitted']]);
  assert.ok(new Date(mine.recent[0].at) >= new Date(mine.recent[1].at));
});

test('o developer vê as equipas e, no trabalho recente, os pedidos que lhe estão atribuídos', async () => {
  const team = await json(await app.call('POST', '/api/teams', { tk: po(), body: { name: 'Alfa', capacityPoints: 10, memberIds: [tiago.id] } }));
  const sprint = await json(await app.call('POST', '/api/sprints', { tk: po(), body: { name: 'S', startsOn: '2026-12-01', endsOn: '2026-12-14' } }));
  const { id } = await json(await app.call('POST', '/api/features', { tk: token(Role.CUSTOMER, helena.id), body: { title: 'Do Tiago', description: 'D' } }));
  await app.call('PATCH', `/api/features/${id}/status`, { tk: po(), body: { status: 'APROVADO' } });
  await app.call('POST', `/api/features/${id}/assignment`, { tk: po(), body: { teamId: team.id, sprintId: sprint.id, assigneeId: tiago.id } });

  const mine = await json(await app.call('GET', '/api/auth/profile', { tk: token(Role.SOFTWARE_DEVELOPER, tiago.id) }));
  assert.deepEqual(mine.teams, [{ id: team.id, name: 'Alfa' }]);
  assert.deepEqual(mine.recent.map(({ id: i, title, status, relation }) => ({ id: i, title, status, relation })), [{ id, title: 'Do Tiago', status: 'EM_DESENVOLVIMENTO', relation: 'assigned' }]);
});

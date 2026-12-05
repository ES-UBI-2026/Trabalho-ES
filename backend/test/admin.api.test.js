import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import { InMemoryUserRepository } from '../src/infrastructure/InMemoryUserRepository.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';

let app;
let users;
let admin;
let helena;
let tiago;
let rita;
const as = (user) => token(user.role, user.id);
const json = (res) => res.json();
const setRole = (id, role, tk = as(admin)) => app.call('PATCH', `/api/admin/users/${id}/role`, { tk, body: { role } });

before(async () => {
  users = new InMemoryUserRepository();
  const register = new RegisterUser(users, passwordHasher);
  const make = (name, email, role) => register.execute({ name, email, password: 'umaPalavraPasse', role });
  admin = await make('Admin RoadFlow', 'admin@roadflow.pt', Role.ADMIN);
  helena = await make('Helena Ribeiro', 'helena@roadflow.pt', Role.CUSTOMER);
  tiago = await make('Tiago Silva', 'tiago@roadflow.pt', Role.SOFTWARE_DEVELOPER);
  rita = await make('Rita Dias', 'rita@roadflow.pt', Role.SOFTWARE_DEVELOPER);
  app = await startApp({ userRepository: users, emailSender: { send: async () => {} } });
});
after(() => app.close());

test('só o Administrador vê as contas (com email) e muda perfis', async () => {
  for (const u of [helena, tiago]) {
    assert.equal((await app.call('GET', '/api/admin/users', { tk: as(u) })).status, 403);
    assert.equal((await setRole(rita.id, Role.SCRUM_MASTER, as(u))).status, 403);
  }
  assert.equal((await app.call('GET', '/api/admin/users')).status, 401);
  const list = await json(await app.call('GET', '/api/admin/users', { tk: as(admin) }));
  assert.deepEqual(list.map((u) => u.email).sort(), ['admin@roadflow.pt', 'helena@roadflow.pt', 'rita@roadflow.pt', 'tiago@roadflow.pt']);
  assert.equal(JSON.stringify(list).includes('passwordHash'), false); // nunca o hash
});

test('o Administrador atribui o perfil e a mudança vale logo, sem voltar a entrar', async () => {
  const helenaToken = as(helena); // token de Cliente, emitido antes da mudança
  assert.equal((await app.call('POST', '/api/milestones', { tk: helenaToken, body: { title: 'R', releaseDate: '2027-01-01' } })).status, 403);

  const res = await setRole(helena.id, Role.PRODUCT_OWNER);
  assert.equal(res.status, 200);
  assert.equal((await json(res)).role, Role.PRODUCT_OWNER);
  // o mesmo token passa a ser de Product Owner
  assert.equal((await app.call('POST', '/api/milestones', { tk: helenaToken, body: { title: 'Release X', releaseDate: '2027-01-01' } })).status, 201);
  assert.equal((await json(await app.call('GET', '/api/auth/me', { tk: helenaToken }))).user.role, Role.PRODUCT_OWNER);

  await setRole(helena.id, Role.CUSTOMER); // volta atrás
  assert.equal((await app.call('POST', '/api/milestones', { tk: helenaToken, body: { title: 'Release Y', releaseDate: '2027-01-01' } })).status, 403);
});

test('perfil inválido dá 400, utilizador que não existe 404, e ninguém muda o próprio perfil', async () => {
  const bad = await setRole(rita.id, 'SUPERUSER');
  assert.equal(bad.status, 400);
  assert.deepEqual((await json(bad)).fields, { role: 'inválido' });
  assert.equal((await setRole(crypto.randomUUID(), Role.CUSTOMER)).status, 404);
  assert.equal((await setRole('nao-existe', Role.CUSTOMER)).status, 404);
  const self = await setRole(admin.id, Role.CUSTOMER);
  assert.equal(self.status, 403);
  assert.equal((await users.findById(admin.id)).role, Role.ADMIN);
});

test('um developer que está numa equipa não deixa de o ser sem sair da equipa', async () => {
  const team = await json(await app.call('POST', '/api/teams', { tk: as(admin), body: { name: 'Alfa', capacityPoints: 10, memberIds: [tiago.id] } }));
  const refused = await setRole(tiago.id, Role.CUSTOMER);
  assert.equal(refused.status, 409);
  assert.match((await json(refused)).message, /equipa/);
  assert.equal((await setRole(rita.id, Role.SCRUM_MASTER)).status, 200); // a Rita não está em nenhuma
  await app.call('PUT', `/api/teams/${team.id}`, { tk: as(admin), body: { name: 'Alfa', capacityPoints: 10, memberIds: [rita.id] } });
  assert.equal((await app.call('PUT', `/api/teams/${team.id}`, { tk: as(admin), body: { name: 'Alfa', capacityPoints: 10, memberIds: [tiago.id] } })).status, 200);
});

test('o Administrador tem acesso VIP: vê tudo e faz o que a Product Owner e o Scrum Master fazem', async () => {
  const a = as(admin);
  const { id } = await json(await app.call('POST', '/api/features', { tk: token(Role.CUSTOMER, 'cliente-x'), body: { title: 'Pedido do VIP', description: 'D' } }));
  assert.equal((await app.call('PATCH', `/api/features/${id}/status`, { tk: a, body: { status: 'APROVADO' } })).status, 200);
  for (const path of ['/api/features', '/api/sprints', '/api/teams', '/api/roadmap', '/api/metrics', '/api/notifications', '/api/users']) {
    assert.equal((await app.call('GET', path, { tk: a })).status, 200, path);
  }
  const all = await json(await app.call('GET', '/api/features', { tk: a }));
  assert.ok('priorityScore' in all.find((f) => f.id === id)); // vê os campos internos, como a equipa
});

test('criar conta continua a dar sempre Cliente, mesmo a pedir Administrador', async () => {
  const res = await app.call('POST', '/api/auth/register', { body: { name: 'Intruso', email: 'intruso@exemplo.pt', password: 'umaPalavraPasse', role: 'ADMIN' } });
  assert.equal(res.status, 201);
  assert.equal((await json(res)).user.role, Role.CUSTOMER);
});

test('o Administrador também submete pedidos e conclui qualquer pedido em desenvolvimento; um developer de fora continua sem poder', async () => {
  const a = as(admin);
  const dev = await new RegisterUser(users, passwordHasher).execute({ name: 'Dev Atribuído', email: 'dev.atribuido@roadflow.pt', password: 'umaPalavraPasse', role: Role.SOFTWARE_DEVELOPER });
  const submitted = await app.call('POST', '/api/features', { tk: a, body: { title: 'Pedido do próprio Administrador', description: 'D' } });
  assert.equal(submitted.status, 201);
  const { id } = await json(submitted);
  const mine = (await json(await app.call('GET', '/api/features', { tk: a }))).find((f) => f.id === id);
  assert.equal(mine.mine, true); // aparece em "Os meus pedidos"

  await app.call('PATCH', `/api/features/${id}/status`, { tk: a, body: { status: 'APROVADO' } });
  const team = await json(await app.call('POST', '/api/teams', { tk: a, body: { name: 'Equipa do Dev Atribuído', capacityPoints: 10, memberIds: [dev.id] } }));
  const sprint = await json(await app.call('POST', '/api/sprints', { tk: a, body: { name: 'S', startsOn: '2026-12-01', endsOn: '2026-12-14' } }));
  assert.equal((await app.call('POST', `/api/features/${id}/assignment`, { tk: a, body: { teamId: team.id, sprintId: sprint.id, assigneeId: dev.id } })).status, 200);

  const conclude = (tk) => app.call('PATCH', `/api/features/${id}/progress`, { tk, body: { status: 'CONCLUIDA' } });
  assert.equal((await conclude(as(tiago))).status, 403); // o Tiago não é o atribuído nem da equipa
  const done = await conclude(a); // o Administrador conclui
  assert.equal(done.status, 200);
  assert.equal((await json(done)).status, 'CONCLUIDA');
});

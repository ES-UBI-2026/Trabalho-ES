import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { SECRET, startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import { InMemoryUserRepository } from '../src/infrastructure/InMemoryUserRepository.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';

let app;
let tiago;
let sofia;
let helena;
const json = (r) => r.json();
const as = (user) => token(user.role, user.id);
const named = (user) => jwt.sign({ sub: user.id, role: user.role, name: user.name }, SECRET); // como o token de um login a sério

before(async () => {
  const users = new InMemoryUserRepository();
  const register = new RegisterUser(users, passwordHasher);
  const person = (name, email, role) => register.execute({ name, email, password: 'umaPalavraPasse', role });
  tiago = await person('Tiago Silva', 'tiago@roadflow.pt', Role.SOFTWARE_DEVELOPER);
  sofia = await person('Sofia Almeida', 'sofia@roadflow.pt', Role.PRODUCT_OWNER);
  helena = await person('Helena Ribeiro', 'helena@roadflow.pt', Role.CUSTOMER);
  app = await startApp({ userRepository: users });
});
after(() => app.close());

test('US7 CA2: mencionar na API guarda as menções, notifica a pessoa e devolve-as na lista', async () => {
  const { id } = await json(await app.call('POST', '/api/features', { tk: as(helena), body: { title: 'Modo escuro', description: 'Tema' } }));
  const res = await app.call('POST', `/api/features/${id}/comments`, { tk: named(sofia), body: { text: 'Vê isto, @Tiago Silva' } });
  assert.equal(res.status, 201);
  assert.deepEqual((await json(res)).mentions, [{ id: tiago.id, name: 'Tiago Silva' }]);

  const list = await json(await app.call('GET', `/api/features/${id}/comments`, { tk: as(tiago) }));
  assert.deepEqual(list[0].mentions, [{ id: tiago.id, name: 'Tiago Silva' }]);
  const inbox = await json(await app.call('GET', '/api/notifications', { tk: as(tiago) }));
  assert.equal(inbox.unread, 1);
  assert.equal(inbox.items[0].message, 'Sofia Almeida mencionou-o num comentário em “Modo escuro”.'); // o nome vem do token da Sofia
});

test('a lista da equipa e o perfil são só para a equipa, e sem emails', async () => {
  assert.equal((await app.call('GET', '/api/users')).status, 401);
  for (const path of ['/api/users', `/api/users/${tiago.id}`]) assert.equal((await app.call('GET', path, { tk: as(helena) })).status, 403);

  const people = await json(await app.call('GET', '/api/users', { tk: as(tiago) }));
  assert.deepEqual(people.map((p) => p.name), ['Sofia Almeida', 'Tiago Silva']); // sem a Helena, que é Cliente
  assert.equal(JSON.stringify(people).includes('@roadflow.pt'), false);
});

test('o perfil mostra o nome, o perfil e as equipas; um Cliente ou um id desconhecido dão 404', async () => {
  const team = await json(await app.call('POST', '/api/teams', { tk: token(Role.PRODUCT_OWNER, sofia.id), body: { name: 'Alfa', capacityPoints: 10, memberIds: [tiago.id] } }));
  const profile = await json(await app.call('GET', `/api/users/${tiago.id}`, { tk: as(sofia) }));
  assert.deepEqual(profile, { id: tiago.id, name: 'Tiago Silva', role: Role.SOFTWARE_DEVELOPER, teams: [{ id: team.id, name: 'Alfa' }] });

  assert.equal((await app.call('GET', `/api/users/${helena.id}`, { tk: as(sofia) })).status, 404);
  assert.equal((await app.call('GET', '/api/users/3b241101-e2bb-4255-8caf-4136c566a962', { tk: as(sofia) })).status, 404);
  assert.equal((await app.call('GET', '/api/users/nao-e-um-id', { tk: as(sofia) })).status, 404);
});

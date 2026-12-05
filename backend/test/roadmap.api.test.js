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
const dev = () => token(Role.SOFTWARE_DEVELOPER, tiago.id);
const customer = () => token(Role.CUSTOMER, 'helena');
const json = (res) => res.json();
const approved = async (title) => {
  const { id } = await json(await app.call('POST', '/api/features', { tk: customer(), body: { title, description: 'Descrição' } }));
  await app.call('PATCH', `/api/features/${id}/status`, { tk: po(), body: { status: 'APROVADO' } });
  return id;
};
const depend = (id, dependsOnId, tk = dev()) => app.call('POST', `/api/features/${id}/dependencies`, { tk, body: { dependsOnId } });
const roadmap = async (query = '', tk = dev()) => json(await app.call('GET', `/api/roadmap${query}`, { tk }));

before(async () => {
  const users = new InMemoryUserRepository();
  tiago = await new RegisterUser(users, passwordHasher).execute({ name: 'Tiago Silva', email: 'tiago@roadflow.pt', password: 'umaPalavraPasse', role: Role.SOFTWARE_DEVELOPER });
  app = await startApp({ userRepository: users });
});
after(() => app.close());

test('as dependências só as ligam a PO e os developers; o Roadmap é da equipa e o Cliente não o vê', async () => {
  const [a, b] = [await approved('Rede A'), await approved('Rede B')];
  assert.equal((await depend(b, a, null)).status, 401);
  for (const tk of [customer(), token(Role.SCRUM_MASTER, 'ricardo')]) assert.equal((await depend(b, a, tk)).status, 403);
  assert.equal((await depend(b, a, po())).status, 201);
  assert.equal((await app.call('GET', '/api/roadmap', { tk: customer() })).status, 403);
  assert.equal((await app.call('GET', '/api/roadmap', { tk: token(Role.SCRUM_MASTER, 'ricardo') })).status, 200);
});

test('US4 CA1: o Roadmap mostra as ligações, o que bloqueia e o que está bloqueado', async () => {
  const [a, b, c] = [await approved('Base'), await approved('Meio'), await approved('Topo')];
  assert.equal((await depend(b, a)).status, 201);
  assert.equal((await depend(c, b)).status, 201);

  const r = await roadmap();
  const by = (id) => r.features.find((f) => f.id === id);
  assert.deepEqual([a, b, c].map((id) => by(id).blocking), [true, true, false]);
  assert.deepEqual([a, b, c].map((id) => by(id).blocked), [false, true, true]);
  assert.ok(r.dependencies.some((d) => d.featureId === c && d.dependsOnId === b));
});

test('um ciclo dá 409, uma dependência de si próprio ou sem pedido válido dá 400, e remover liberta', async () => {
  const [a, b] = [await approved('Ciclo A'), await approved('Ciclo B')];
  await depend(b, a);
  assert.equal((await depend(a, b)).status, 409); // fecharia um ciclo
  assert.equal((await depend(a, a)).status, 400);
  assert.equal((await depend(a, 'nao-e-um-id')).status, 400);
  assert.equal((await depend(a, '3b241101-e2bb-4255-8caf-4136c566a962')).status, 404);

  assert.equal((await app.call('DELETE', `/api/features/${b}/dependencies/${a}`, { tk: dev() })).status, 204);
  assert.equal((await roadmap()).features.find((f) => f.id === b).blocked, false);
});

test('US4 CA2: o filtro por sprint mostra só as tarefas do sprint e o que as bloqueia', async () => {
  const sprint = await json(await app.call('POST', '/api/sprints', { tk: po(), body: { name: 'Sprint filtro', startsOn: '2026-12-01', endsOn: '2026-12-14' } }));
  const team = await json(await app.call('POST', '/api/teams', { tk: po(), body: { name: 'Filtro', capacityPoints: 20, memberIds: [tiago.id] } }));
  const [blocker, inSprint, outside] = [await approved('Filtro bloqueia'), await approved('Filtro no sprint'), await approved('Filtro fora')];
  await depend(inSprint, blocker);
  await depend(outside, blocker);
  await app.call('POST', `/api/features/${inSprint}/assignment`, { tk: po(), body: { teamId: team.id, sprintId: sprint.id } });

  const r = await roadmap(`?sprintId=${sprint.id}`);
  assert.deepEqual(r.features.map((f) => f.id).sort(), [blocker, inSprint].sort());
  assert.deepEqual(r.dependencies, [{ featureId: inSprint, dependsOnId: blocker }]);
});

test('Roadmap por datas: cada pedido traz as datas e a milestone, e a resposta traz as milestones com a data de release', async () => {
  const sprint = await json(await app.call('POST', '/api/sprints', { tk: po(), body: { name: 'Sprint datas', startsOn: '2026-12-01', endsOn: '2026-12-14' } }));
  const team = await json(await app.call('POST', '/api/teams', { tk: po(), body: { name: 'Equipa datas', capacityPoints: 20, memberIds: [tiago.id] } }));
  const milestone = await json(await app.call('POST', '/api/milestones', { tk: po(), body: { title: 'Release datas', releaseDate: '2026-12-20' } }));
  const id = await approved('Pedido com datas');
  await app.call('POST', `/api/milestones/${milestone.id}/features`, { tk: po(), body: { featureId: id } });
  await app.call('POST', `/api/features/${id}/assignment`, { tk: po(), body: { teamId: team.id, sprintId: sprint.id, assigneeId: tiago.id } });

  const r = await roadmap();
  assert.ok(r.milestones.some((m) => m.id === milestone.id && m.title === 'Release datas' && m.releaseDate === '2026-12-20'));
  assert.deepEqual(Object.keys(r.milestones[0]).sort(), ['id', 'releaseDate', 'title']);
  const f = r.features.find((x) => x.id === id);
  assert.equal(f.milestoneId, milestone.id);
  assert.equal(f.sprintId, sprint.id);
  assert.ok(f.startedAt); // começou ao ser atribuído
  assert.equal(f.completedAt, null);
  const s = r.sprints.find((x) => x.id === sprint.id);
  assert.deepEqual([s.startsOn, s.endsOn], ['2026-12-01', '2026-12-14']);

  await app.call('PATCH', `/api/features/${id}/progress`, { tk: dev(), body: { status: 'CONCLUIDA' } });
  assert.ok((await roadmap()).features.find((x) => x.id === id).completedAt);
});

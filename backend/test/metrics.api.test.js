import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import { InMemoryUserRepository } from '../src/infrastructure/InMemoryUserRepository.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';

let app;
let tiago;
const customer = () => token(Role.CUSTOMER, 'helena');
const po = () => token(Role.PRODUCT_OWNER, 'sofia');
const dev = () => token(Role.SOFTWARE_DEVELOPER, tiago.id);
const sm = () => token(Role.SCRUM_MASTER, 'ricardo');
const progress = (id, status, tk = dev()) => app.call('PATCH', `/api/features/${id}/progress`, { tk, body: { status } });
const metrics = (tk = sm()) => app.call('GET', '/api/metrics', { tk });

before(async () => {
  const users = new InMemoryUserRepository();
  tiago = await new RegisterUser(users, passwordHasher).execute({ name: 'Tiago Silva', email: 'tiago@roadflow.pt', password: 'umaPalavraPasse', role: Role.SOFTWARE_DEVELOPER });
  app = await startApp({ userRepository: users });
});
after(() => app.close());

test('as métricas só são do Scrum Master: sem token 401, os outros perfis 403', async () => {
  assert.equal((await metrics(null)).status, 401);
  for (const tk of [customer(), po(), dev()]) assert.equal((await metrics(tk)).status, 403);
  assert.equal((await metrics()).status, 200);
});

test('só o developer conclui um pedido: os outros perfis recebem 403', async () => {
  const { id } = await (await app.call('POST', '/api/features', { tk: customer(), body: { title: 'Perfis', description: 'Descrição' } })).json();
  for (const tk of [customer(), po(), sm()]) assert.equal((await progress(id, 'CONCLUIDA', tk)).status, 403);
});

test('do pedido às métricas: submeter, aprovar, atribuir e concluir aparecem no dashboard', async () => {
  const { id } = await (await app.call('POST', '/api/features', { tk: customer(), body: { title: 'Modo escuro', description: 'Tema' } })).json();

  assert.equal((await progress(id, 'CONCLUIDA')).status, 409); // ainda em análise
  await app.call('PATCH', `/api/features/${id}/status`, { tk: po(), body: { status: 'APROVADO' } });
  assert.equal((await progress(id, 'CONCLUIDA')).status, 409); // aprovado: começar é atribuir à equipa
  const sprint = await (await app.call('POST', '/api/sprints', { tk: po(), body: { name: 'Sprint 5', startsOn: '2026-12-01', endsOn: '2026-12-14' } })).json();
  const team = await (await app.call('POST', '/api/teams', { tk: po(), body: { name: 'Alfa', capacityPoints: 10, memberIds: [tiago.id] } })).json();
  const assigned = await app.call('POST', `/api/features/${id}/assignment`, { tk: po(), body: { teamId: team.id, sprintId: sprint.id, assigneeId: tiago.id } });
  assert.ok((await assigned.json()).startedAt);
  assert.equal((await (await metrics()).json()).completed, 0); // ainda não está concluído

  assert.equal((await progress(id, 'CONCLUIDA')).status, 200);
  const m = await (await metrics()).json();
  assert.equal(m.completed, 1);
  assert.equal(m.features[0].title, 'Modo escuro');
  assert.equal(typeof m.features[0].leadTimeHours, 'number');
  assert.equal(typeof m.features[0].cycleTimeHours, 'number');
  // As métricas novas vêm na mesma resposta.
  assert.ok(m.submitted.total >= 1);
  assert.ok(m.submitted.byStatus.CONCLUIDA >= 1);
  assert.ok(m.decisions.approved >= 1);
  assert.ok(Array.isArray(m.releases));
  assert.ok(m.roadmapProgress.completed >= 1); // tem sprint, por isso está no roadmap
});

test('features por release: a milestone aparece nas métricas com o pedido associado', async () => {
  const milestone = await (await app.call('POST', '/api/milestones', { tk: po(), body: { title: 'Release métricas', releaseDate: '2027-02-01' } })).json();
  const { id } = await (await app.call('POST', '/api/features', { tk: customer(), body: { title: 'Para a release', description: 'Descrição' } })).json();
  await app.call('PATCH', `/api/features/${id}/status`, { tk: po(), body: { status: 'APROVADO' } });
  assert.equal((await app.call('POST', `/api/milestones/${milestone.id}/features`, { tk: po(), body: { featureId: id } })).status, 200);
  const release = (await (await metrics()).json()).releases.find((r) => r.id === milestone.id);
  assert.deepEqual([release.title, release.total, release.completed, release.percent], ['Release métricas', 1, 0, 0]);
});

test('um estado inválido devolve 400 e um pedido inexistente 404', async () => {
  const { id } = await (await app.call('POST', '/api/features', { tk: customer(), body: { title: 'Inválido', description: 'Descrição' } })).json();
  assert.equal((await progress(id, 'EM_DESENVOLVIMENTO')).status, 400); // começar já não se faz por aqui
  assert.equal((await progress('3b241101-e2bb-4255-8caf-4136c566a962', 'CONCLUIDA')).status, 404);
});

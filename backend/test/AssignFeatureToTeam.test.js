import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AssignFeatureToTeam } from '../src/usecases/AssignFeatureToTeam.js';
import { Notifier } from '../src/usecases/Notifier.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { InMemoryTeamRepository } from '../src/infrastructure/InMemoryTeamRepository.js';
import { InMemorySprintRepository } from '../src/infrastructure/InMemorySprintRepository.js';
import { InMemoryUserRepository } from '../src/infrastructure/InMemoryUserRepository.js';
import { InMemoryNotificationRepository } from '../src/infrastructure/InMemoryNotificationRepository.js';
import { HeuristicEstimator } from '../src/infrastructure/ai/HeuristicEstimator.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { createSprint, createTeam } from '../src/domain/Planning.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import { CapacityExceededError, InvalidStateError, NotFoundError, ValidationError } from '../src/domain/errors.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';

async function setup({ capacityPoints = 8 } = {}) {
  const features = new InMemoryFeatureRepository();
  const teams = new InMemoryTeamRepository();
  const sprints = new InMemorySprintRepository();
  const users = new InMemoryUserRepository();
  const notifications = new InMemoryNotificationRepository();
  const sent = [];
  const tiago = await new RegisterUser(users, passwordHasher).execute({ name: 'Tiago Silva', email: 'tiago@roadflow.pt', password: 'umaPalavraPasse', role: 'SOFTWARE_DEVELOPER' });
  const team = createTeam({ name: 'Alfa', capacityPoints, memberIds: [tiago.id] });
  const sprint = createSprint({ name: 'Sprint 5', startsOn: '2026-12-01', endsOn: '2026-12-14' });
  await teams.add(team);
  await sprints.add(sprint);
  const notifier = new Notifier(notifications, users, { send: async (m) => sent.push(m) });
  const uc = new AssignFeatureToTeam({ featureRepository: features, teamRepository: teams, sprintRepository: sprints, estimator: new HeuristicEstimator(), notifier });
  const add = async (title, category, status = 'APROVADO') => {
    const f = createFeatureRequest({ title, description: 'Descrição', category, submitterId: 'helena' });
    await features.add({ ...f, status });
    return f.id;
  };
  return { features, notifications, sent, uc, add, team, sprint, tiago };
}

test('US3 CA1: atribuir um pedido aprovado põe-no Em desenvolvimento, com equipa, sprint, esforço e data de início', async () => {
  const { uc, add, team, sprint, tiago } = await setup();
  const id = await add('Modo escuro', 'INTERFACE');
  const f = await uc.execute({ featureId: id, teamId: team.id, sprintId: sprint.id, assigneeId: tiago.id });
  assert.equal(f.status, 'EM_DESENVOLVIMENTO');
  assert.deepEqual([f.teamId, f.sprintId, f.assigneeId], [team.id, sprint.id, tiago.id]);
  assert.equal(f.effort, 3); // estimativa da categoria Interface
  assert.ok(f.startedAt);
});

test('US3 CA2: a equipa não ultrapassa a capacidade do sprint e a mensagem diz quanto está ocupado', async () => {
  const { uc, add, team, sprint } = await setup({ capacityPoints: 7 });
  const a = await add('A', 'INTERFACE'); // 3 pontos
  const b = await add('B', 'SECURITY'); // 5 pontos
  await uc.execute({ featureId: a, teamId: team.id, sprintId: sprint.id });
  await assert.rejects(uc.execute({ featureId: b, teamId: team.id, sprintId: sprint.id }), (err) => {
    assert.ok(err instanceof CapacityExceededError);
    assert.deepEqual([err.used, err.needed, err.capacity], [3, 5, 7]);
    assert.match(err.message, /Alfa/);
    return true;
  });
});

test('a capacidade conta por sprint: o mesmo pedido cabe num sprint vazio', async () => {
  const { uc, add, team, sprint } = await setup({ capacityPoints: 5 });
  const outro = createSprint({ name: 'Sprint 6', startsOn: '2026-12-15', endsOn: '2026-12-28' });
  await uc.sprints.add(outro);
  await uc.execute({ featureId: await add('A', 'SECURITY'), teamId: team.id, sprintId: sprint.id }); // enche o sprint 5
  assert.equal((await uc.execute({ featureId: await add('B', 'SECURITY'), teamId: team.id, sprintId: outro.id })).sprintId, outro.id);
});

test('US3 CA3: o developer atribuído recebe a notificação e o email; sem developer não há notificação', async () => {
  const { uc, add, team, sprint, tiago, notifications, sent } = await setup();
  await uc.execute({ featureId: await add('Com dev', 'INTERFACE'), teamId: team.id, sprintId: sprint.id, assigneeId: tiago.id });
  await uc.execute({ featureId: await add('Sem dev', 'INTERFACE'), teamId: team.id, sprintId: sprint.id });

  const mine = await notifications.listByUser(tiago.id);
  assert.equal(mine.length, 1);
  assert.match(mine[0].message, /Com dev/);
  assert.equal(mine[0].readAt, null);
  assert.deepEqual(sent.map((m) => m.to), ['tiago@roadflow.pt']);
});

test('o Administrador recebe uma notificação de cada atribuição, tenha ou não developer', async () => {
  const { uc, add, team, sprint, tiago, notifications } = await setup();
  const admin = await new RegisterUser(uc.notifier.users, passwordHasher).execute({ name: 'Admin', email: 'admin@roadflow.pt', password: 'umaPalavraPasse', role: 'ADMIN' });
  await uc.execute({ featureId: await add('Com dev', 'INTERFACE'), teamId: team.id, sprintId: sprint.id, assigneeId: tiago.id });
  await uc.execute({ featureId: await add('Sem dev', 'INTERFACE'), teamId: team.id, sprintId: sprint.id });
  assert.equal((await notifications.listByUser(admin.id)).length, 2);
  assert.equal((await notifications.listByUser(tiago.id)).length, 1);
});

test('um email que falha não impede a atribuição', async () => {
  const { features, uc, add, team, sprint, tiago } = await setup();
  uc.notifier.email = { send: async () => { throw new Error('SMTP em baixo'); } };
  const id = await add('A', 'INTERFACE');
  assert.equal((await uc.execute({ featureId: id, teamId: team.id, sprintId: sprint.id, assigneeId: tiago.id })).status, 'EM_DESENVOLVIMENTO');
  assert.equal((await features.findById(id)).status, 'EM_DESENVOLVIMENTO');
});

test('só se atribuem pedidos aprovados, a equipas e sprints que existem e a developers da equipa', async () => {
  const { uc, add, team, sprint } = await setup();
  for (const status of ['EM_ANALISE', 'REJEITADO', 'EM_DESENVOLVIMENTO', 'CONCLUIDA']) {
    await assert.rejects(uc.execute({ featureId: await add(status, 'INTERFACE', status), teamId: team.id, sprintId: sprint.id }), InvalidStateError, status);
  }
  const id = await add('OK', 'INTERFACE');
  await assert.rejects(uc.execute({ featureId: id, teamId: 'x', sprintId: sprint.id }), NotFoundError);
  await assert.rejects(uc.execute({ featureId: id, teamId: team.id, sprintId: 'x' }), NotFoundError);
  await assert.rejects(uc.execute({ featureId: 'x', teamId: team.id, sprintId: sprint.id }), NotFoundError);
  await assert.rejects(uc.execute({ featureId: id, teamId: team.id, sprintId: sprint.id, assigneeId: 'de-outra-equipa' }), ValidationError);
});

test('um developer em branco é o mesmo que nenhum: fica sem developer e ninguém é notificado', async () => {
  const { uc, add, team, sprint, notifications, tiago } = await setup();
  const f = await uc.execute({ featureId: await add('Sem dev', 'INTERFACE'), teamId: team.id, sprintId: sprint.id, assigneeId: '' });
  assert.equal(f.assigneeId, null);
  assert.equal((await notifications.listByUser(tiago.id)).length, 0);
});

test('se a notificação não se conseguir guardar, a atribuição fica feita e não dá erro', async () => {
  const { features, uc, add, team, sprint, tiago } = await setup();
  uc.notifier.notifications = { add: async () => { throw new Error('base de dados em baixo'); } };
  const id = await add('A', 'INTERFACE');
  const f = await uc.execute({ featureId: id, teamId: team.id, sprintId: sprint.id, assigneeId: tiago.id });
  assert.equal(f.status, 'EM_DESENVOLVIMENTO');
  assert.equal((await features.findById(id)).assigneeId, tiago.id);
});

test('duas atribuições em simultâneo não passam a capacidade: só uma cabe', async () => {
  const { uc, add, team, sprint } = await setup({ capacityPoints: 7 });
  const a = await add('A', 'SECURITY'); // 5 pontos
  const b = await add('B', 'SECURITY'); // 5 pontos
  const results = await Promise.allSettled([uc.execute({ featureId: a, teamId: team.id, sprintId: sprint.id }), uc.execute({ featureId: b, teamId: team.id, sprintId: sprint.id })]);
  assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
  assert.ok(results.find((r) => r.status === 'rejected').reason instanceof CapacityExceededError);
});

test('um SMTP que nunca responde não atrasa a atribuição', async () => {
  const { uc, add, team, sprint, tiago } = await setup();
  uc.notifier.email = { send: () => new Promise(() => {}) }; // nunca resolve
  const id = await add('A', 'INTERFACE');
  const f = await Promise.race([uc.execute({ featureId: id, teamId: team.id, sprintId: sprint.id, assigneeId: tiago.id }), new Promise((_, no) => setTimeout(() => no(new Error('esperou pelo email')), 1500))]);
  assert.equal(f.status, 'EM_DESENVOLVIMENTO');
});

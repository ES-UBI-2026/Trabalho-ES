import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';
import { createPool, initSchema } from '../src/infrastructure/postgres/db.js';
import { PostgresFeatureRepository } from '../src/infrastructure/postgres/PostgresFeatureRepository.js';
import { PostgresMilestoneRepository } from '../src/infrastructure/postgres/PostgresMilestoneRepository.js';
import { PostgresCommentRepository } from '../src/infrastructure/postgres/PostgresCommentRepository.js';
import { PostgresUserRepository } from '../src/infrastructure/postgres/PostgresUserRepository.js';
import { PostgresRevokedTokenRepository } from '../src/infrastructure/postgres/PostgresRevokedTokenRepository.js';
import { PostgresTeamRepository } from '../src/infrastructure/postgres/PostgresTeamRepository.js';
import { PostgresSprintRepository } from '../src/infrastructure/postgres/PostgresSprintRepository.js';
import { PostgresNotificationRepository } from '../src/infrastructure/postgres/PostgresNotificationRepository.js';
import { PostgresAttachmentRepository } from '../src/infrastructure/postgres/PostgresAttachmentRepository.js';
import { PostgresPasswordResetRepository } from '../src/infrastructure/postgres/PostgresPasswordResetRepository.js';

// I-22: os testes *.api.test.js correm a API com repositórios em memória. Estes correm a mesma API com todos os
// repositórios do PostgreSQL (como o server.js com DATABASE_URL) e com contas reais na base de dados, para apanhar o
// que só falha com o Postgres (por exemplo os 500 do I-17, I-18 e I-19).
// Só corre com uma base de dados real (TEST_DATABASE_URL); no CI corre sempre.
const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'defina TEST_DATABASE_URL (docker compose up -d)';
const NAME = 'it-test-api-pg';
const EMAIL_DOMAIN = 'it-test-api-pg.example';

let pool;
let app;
const users = {}; // helena e rui (Clientes), sofia (PO), tiago (Developer), ricardo (Scrum Master)

// As mesmas ligações do server.js com DATABASE_URL: um repositório novo de cada, sobre a mesma base de dados.
const startPostgresApp = () =>
  startApp({
    featureRepository: new PostgresFeatureRepository(pool),
    milestoneRepository: new PostgresMilestoneRepository(pool),
    commentRepository: new PostgresCommentRepository(pool),
    userRepository: new PostgresUserRepository(pool),
    revokedTokenRepository: new PostgresRevokedTokenRepository(pool),
    teamRepository: new PostgresTeamRepository(pool),
    sprintRepository: new PostgresSprintRepository(pool),
    notificationRepository: new PostgresNotificationRepository(pool),
    attachmentRepository: new PostgresAttachmentRepository(pool),
    passwordResetRepository: new PostgresPasswordResetRepository(pool),
    emailSender: { send: async () => {} },
  });

const as = (name) => token(users[name].role, users[name].id);
const json = (res) => res.json();
const submit = async (title) => {
  const res = await app.call('POST', '/api/features', { tk: as('helena'), body: { title: `${NAME} ${title}`, description: 'Teste da API com o PostgreSQL' } });
  assert.equal(res.status, 201);
  return (await json(res)).id;
};

before(async () => {
  if (!url) return;
  pool = createPool(url);
  await initSchema(pool);
  await cleanUp(); // restos de uma execução que tenha sido interrompida
  const register = new RegisterUser(new PostgresUserRepository(pool), passwordHasher);
  const accounts = [
    ['helena', 'Helena Teste', Role.CUSTOMER],
    ['rui', 'Rui Teste', Role.CUSTOMER],
    ['sofia', 'Sofia Teste', Role.PRODUCT_OWNER],
    ['tiago', 'Tiago Teste', Role.SOFTWARE_DEVELOPER],
    ['ricardo', 'Ricardo Teste', Role.SCRUM_MASTER],
  ];
  for (const [key, name, role] of accounts) {
    users[key] = await register.execute({ name, email: `${key}@${EMAIL_DOMAIN}`, password: 'umaPalavraPasse', role });
  }
  app = await startPostgresApp();
});

async function cleanUp() {
  const { rows } = await pool.query('SELECT id::text FROM users WHERE email LIKE $1', [`%@${EMAIL_DOMAIN}`]);
  const ids = rows.map((r) => r.id);
  await pool.query('DELETE FROM features WHERE title LIKE $1', [`${NAME}%`]); // os votos, os comentários e o histórico vão com eles
  await pool.query('DELETE FROM notifications WHERE user_id = ANY($1)', [ids]);
  await pool.query('DELETE FROM teams WHERE name LIKE $1', [`${NAME}%`]);
  await pool.query('DELETE FROM sprints WHERE name LIKE $1', [`${NAME}%`]);
  await pool.query('DELETE FROM milestones WHERE title LIKE $1', [`${NAME}%`]);
  await pool.query('DELETE FROM users WHERE email LIKE $1', [`%@${EMAIL_DOMAIN}`]);
}

after(async () => {
  if (!pool) return;
  app?.close();
  await cleanUp();
  await pool.end();
});

test('I-17 no Postgres: um featureId no corpo não substitui o da URL e não dá 500', { skip }, async () => {
  const id = await submit('Pedido da URL');
  const other = await submit('Outro pedido');
  for (const featureId of ['x', other]) {
    const res = await app.call('PUT', `/api/features/${id}/details`, { tk: as('sofia'), body: { featureId, story: `História ${featureId}` } });
    assert.equal(res.status, 200, `featureId=${featureId}`);
    assert.equal((await json(res)).id, id);
  }
  const all = await json(await app.call('GET', '/api/features', { tk: as('sofia') }));
  assert.equal(all.find((f) => f.id === id).story, `História ${other}`);
  assert.equal(all.find((f) => f.id === other).story, null);
});

test('fluxo completo no Postgres: submeter, votar, aprovar, atribuir, comentar, concluir e ver nas métricas', { skip }, async () => {
  // Helena submete; não vota no próprio pedido, mas o Rui (outro cliente) vota.
  const id = await submit('Modo escuro');
  assert.equal((await app.call('POST', `/api/features/${id}/votes`, { tk: as('helena') })).status, 409);
  const vote = await app.call('POST', `/api/features/${id}/votes`, { tk: as('rui') });
  assert.equal(vote.status, 200);
  assert.deepEqual(await json(vote), { featureId: id, votes: 1, voted: true });
  // Sofia aprova.
  const approved = await app.call('PATCH', `/api/features/${id}/status`, { tk: as('sofia'), body: { status: 'APROVADO' } });
  assert.equal(approved.status, 200);

  // Sofia cria o sprint e a equipa do Tiago, e atribui-lhe o pedido.
  const sprint = await json(await app.call('POST', '/api/sprints', { tk: as('sofia'), body: { name: `${NAME} Sprint`, startsOn: '2026-12-01', endsOn: '2026-12-14' } }));
  const teamRes = await app.call('POST', '/api/teams', { tk: as('sofia'), body: { name: `${NAME} Alfa`, capacityPoints: 20, memberIds: [users.tiago.id] } });
  assert.equal(teamRes.status, 201);
  const team = await json(teamRes);
  const assigned = await app.call('POST', `/api/features/${id}/assignment`, { tk: as('sofia'), body: { teamId: team.id, sprintId: sprint.id, assigneeId: users.tiago.id } });
  assert.equal(assigned.status, 200);
  assert.equal((await json(assigned)).status, 'EM_DESENVOLVIMENTO');

  // Tiago recebe a notificação da atribuição, comenta e conclui.
  const { unread, items } = await json(await app.call('GET', '/api/notifications', { tk: as('tiago') }));
  assert.ok(items.some((n) => n.featureId === id), 'o developer atribuído é notificado');
  assert.ok(unread >= 1);
  const comment = await app.call('POST', `/api/features/${id}/comments`, { tk: as('tiago'), body: { text: 'Começo hoje.' } });
  assert.equal(comment.status, 201);
  const comments = await json(await app.call('GET', `/api/features/${id}/comments`, { tk: as('sofia') }));
  assert.deepEqual(comments.map((c) => [c.text, c.authorId]), [['Começo hoje.', users.tiago.id]]);
  const done = await app.call('PATCH', `/api/features/${id}/progress`, { tk: as('tiago'), body: { status: 'CONCLUIDA' } });
  assert.equal(done.status, 200);

  // O histórico de estados fica na base de dados, pela ordem.
  const { rows } = await pool.query('SELECT from_state, to_state FROM state_transition_logs WHERE feature_id = $1 ORDER BY changed_at, id', [id]);
  assert.deepEqual(
    rows.map((r) => [r.from_state, r.to_state]),
    [
      [null, 'EM_ANALISE'],
      ['EM_ANALISE', 'APROVADO'],
      ['APROVADO', 'EM_DESENVOLVIMENTO'],
      ['EM_DESENVOLVIMENTO', 'CONCLUIDA'],
    ],
  );

  // Ricardo vê-o no Dashboard, filtrado pela equipa (só este pedido, mesmo com outros dados na base).
  const res = await app.call('GET', `/api/metrics?teamId=${team.id}`, { tk: as('ricardo') });
  assert.equal(res.status, 200);
  const m = await json(res);
  assert.equal(m.completed, 1);
  assert.equal(m.features[0].title, `${NAME} Modo escuro`);
  assert.equal(typeof m.features[0].leadTimeHours, 'number');
  assert.equal(typeof m.features[0].cycleTimeHours, 'number');
  assert.equal(m.submitted.total, 1);
  assert.equal(m.submitted.byStatus.CONCLUIDA, 1);
  assert.deepEqual(m.decisions, { approved: 1, rejected: 0 });
  assert.deepEqual(m.roadmapProgress, { total: 1, completed: 1, percent: 100 });
});

test('no Postgres os dados sobrevivem ao reinício da API', { skip }, async () => {
  const id = await submit('Sobrevive ao reinício');
  await app.call('PATCH', `/api/features/${id}/status`, { tk: as('sofia'), body: { status: 'APROVADO' } });

  // Uma API nova, com repositórios novos sobre a mesma base de dados (como parar e voltar a arrancar).
  const restarted = await startPostgresApp();
  try {
    const all = await json(await restarted.call('GET', '/api/features', { tk: as('sofia') }));
    const found = all.find((f) => f.id === id);
    assert.equal(found?.status, 'APROVADO');
    const { user } = await json(await restarted.call('GET', '/api/auth/me', { tk: as('tiago') }));
    assert.equal(user.role, Role.SOFTWARE_DEVELOPER); // a conta e o perfil vêm da base de dados
  } finally {
    restarted.close();
  }
});

test('I-13 no Postgres: uma sessão sem conta (tokens de desenvolvimento) não escreve dados e não dá 500', { skip }, async () => {
  const id = await submit('Votos sem conta');
  for (const sub of ['dev-customer', '3b241101-e2bb-4255-8caf-4136c566a962']) {
    const tk = token(Role.CUSTOMER, sub); // "dev-customer" não é UUID; o outro é um UUID que não é de nenhuma conta
    const created = await app.call('POST', '/api/features', { tk, body: { title: `${NAME} sem conta`, description: 'Teste' } });
    assert.equal(created.status, 409, `submeter com sub=${sub}`);
    assert.equal((await json(created)).error, 'UNKNOWN_USER');
    const vote = await app.call('POST', `/api/features/${id}/votes`, { tk });
    assert.equal(vote.status, 409, `votar com sub=${sub}`);
  }
  const all = await json(await app.call('GET', '/api/features', { tk: as('sofia') }));
  assert.equal(all.some((f) => f.title === `${NAME} sem conta`), false);
  assert.equal(all.find((f) => f.id === id).votes, 0);
  // Ler continua a funcionar (I-19).
  assert.equal((await app.call('GET', '/api/features', { tk: token(Role.PRODUCT_OWNER, 'dev-po') })).status, 200);
  const inbox = await app.call('GET', '/api/notifications', { tk: token(Role.SOFTWARE_DEVELOPER, 'dev-tiago') });
  assert.equal(inbox.status, 200);
  assert.deepEqual(await json(inbox), { unread: 0, items: [] });
});

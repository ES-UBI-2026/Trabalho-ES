import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPool, initSchema } from '../src/infrastructure/postgres/db.js';
import { PostgresFeatureRepository } from '../src/infrastructure/postgres/PostgresFeatureRepository.js';
import { PostgresCommentRepository } from '../src/infrastructure/postgres/PostgresCommentRepository.js';
import { PostgresUserRepository } from '../src/infrastructure/postgres/PostgresUserRepository.js';
import { PostgresRevokedTokenRepository } from '../src/infrastructure/postgres/PostgresRevokedTokenRepository.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import { LoginUser } from '../src/usecases/LoginUser.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { createComment } from '../src/domain/Comment.js';
import { EmailTakenError, InvalidCredentialsError } from '../src/domain/errors.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';
import { createTestUsers, deleteTestUsers } from './postgresTestUsers.js';

// Só corre com uma base de dados real: docker compose up -d e
// TEST_DATABASE_URL=postgres://roadflow_user:roadflow_password@localhost:5432/roadflow_test
const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'defina TEST_DATABASE_URL (docker compose up -d)';
// Dono e prefixo próprios: os ficheiros de teste correm em paralelo e a limpeza de um não pode apagar os dados do outro.
const TAG = 'it-test-accounts';
let accounts = {}; // contas reais (I-13): o autor dos pedidos e o dos comentários
let OWNER;
const EMAIL_PREFIX = 'it-test-accounts';

let pool;
let features;
let comments;
let users;

before(async () => {
  if (!url) return;
  pool = createPool(url);
  await initSchema(pool);
  features = new PostgresFeatureRepository(pool);
  comments = new PostgresCommentRepository(pool);
  users = new PostgresUserRepository(pool);
  await deleteTestUsers(pool, TAG); // restos de uma execução interrompida
  await pool.query('DELETE FROM users WHERE email LIKE $1', [`${EMAIL_PREFIX}%`]);
  accounts = await createTestUsers(pool, TAG, ['owner', 'tiago']);
  OWNER = accounts.owner;
});

after(async () => {
  if (!pool) return;
  await deleteTestUsers(pool, TAG); // os pedidos e os comentários vão com as contas
  await pool.query('DELETE FROM users WHERE email LIKE $1', [`${EMAIL_PREFIX}%`]);
  await pool.query('DELETE FROM revoked_tokens WHERE jti LIKE $1', [`${TAG}%`]);
  await pool.end();
});

test('um token anulado fica guardado na base de dados', { skip }, async () => {
  const revoked = new PostgresRevokedTokenRepository(pool);
  const jti = `${TAG}-${crypto.randomUUID()}`;
  assert.equal(await revoked.has(jti), false);
  await revoked.add(jti, new Date(Date.now() + 60_000));
  await revoked.add(jti, new Date(Date.now() + 60_000)); // carregar em Sair duas vezes não falha
  assert.equal(await new PostgresRevokedTokenRepository(pool).has(jti), true);
});

test('o pedido guarda e devolve a categoria e as tags', { skip }, async () => {
  const f = createFeatureRequest({ title: 'Tags no Postgres', description: 'Teste', category: 'SECURITY', tags: ['UI', 'MOBILE'], submitterId: OWNER });
  await features.add(f);

  const stored = await features.findById(f.id);
  assert.equal(stored.category, 'SECURITY');
  assert.deepEqual(stored.tags, ['UI', 'MOBILE']);
  assert.equal(stored.decisionNote, null);
});

test('rejeitar guarda o motivo e aprovar limpa-o', { skip }, async () => {
  const f = createFeatureRequest({ title: 'Motivo no Postgres', description: 'Teste', submitterId: OWNER });
  await features.add(f);

  await features.updateStatus(f.id, 'REJEITADO', 'Fora do âmbito desta versão');
  assert.equal((await features.findById(f.id)).decisionNote, 'Fora do âmbito desta versão');
  await features.updateStatus(f.id, 'APROVADO');
  assert.equal((await features.findById(f.id)).decisionNote, null);
});

test('o comentário guarda o nome do autor', { skip }, async () => {
  const f = createFeatureRequest({ title: 'Autor no Postgres', description: 'Teste', submitterId: OWNER });
  await features.add(f);
  await comments.add(createComment({ featureId: f.id, authorId: accounts.tiago, authorName: 'Tiago Silva', text: 'Olá' }));

  assert.equal((await comments.listByFeature(f.id))[0].authorName, 'Tiago Silva');
});

test('criar conta e entrar: a palavra-passe fica com hash e o email é único sem olhar a maiúsculas', { skip }, async () => {
  const email = `${EMAIL_PREFIX}-a@roadflow.pt`;
  const user = await new RegisterUser(users, passwordHasher).execute({ name: 'Conta de teste', email, password: 'umaPalavraPasse', role: 'CUSTOMER' });

  const stored = await users.findByEmail(email.toUpperCase());
  assert.equal(stored.id, user.id);
  assert.equal(stored.passwordHash.includes('umaPalavraPasse'), false);

  const login = new LoginUser(users, passwordHasher);
  assert.equal((await login.execute({ email, password: 'umaPalavraPasse' })).id, user.id);
  await assert.rejects(login.execute({ email, password: 'errada-errada' }), InvalidCredentialsError);

  // A base de dados recusa o email repetido, mesmo que a verificação da aplicação falhe (corrida entre dois pedidos).
  await assert.rejects(users.add({ ...stored, id: crypto.randomUUID(), email: email.toUpperCase() }), EmailTakenError);
});

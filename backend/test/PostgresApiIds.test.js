import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';
import { createPool, initSchema } from '../src/infrastructure/postgres/db.js';
import { PostgresUserRepository } from '../src/infrastructure/postgres/PostgresUserRepository.js';
import { PostgresTeamRepository } from '../src/infrastructure/postgres/PostgresTeamRepository.js';

// A API com o PostgreSQL a sério: ids que não são UUID davam 500 (I-18 e I-19 da auditoria).
// Só corre com uma base de dados real (TEST_DATABASE_URL); no CI corre sempre.
const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'defina TEST_DATABASE_URL (docker compose up -d)';
const NAME = 'it-test-api-ids';

let pool;
let app;

before(async () => {
  if (!url) return;
  pool = createPool(url);
  await initSchema(pool);
  app = await startApp({
    userRepository: new PostgresUserRepository(pool),
    teamRepository: new PostgresTeamRepository(pool),
    emailSender: { send: async () => {} },
  });
});

after(async () => {
  if (!pool) return;
  app.close();
  await pool.query('DELETE FROM teams WHERE name LIKE $1', [`${NAME}%`]);
  await pool.end();
});

test('I-18 no Postgres: uma equipa com um membro que não é UUID dá 400, não 500', { skip }, async () => {
  const res = await app.call('POST', '/api/teams', { tk: token(Role.PRODUCT_OWNER, 'sofia'), body: { name: `${NAME} equipa`, capacityPoints: 10, memberIds: ['x'] } });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, 'VALIDATION');
});

test('I-19 no Postgres: um token com um sub que não é UUID não dá 500', { skip }, async () => {
  const res = await app.call('GET', '/api/features', { tk: token(Role.PRODUCT_OWNER, 'dev-po') });
  assert.equal(res.status, 200);
});

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPool, initSchema } from '../src/infrastructure/postgres/db.js';
import { PostgresUserRepository } from '../src/infrastructure/postgres/PostgresUserRepository.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';

// Só corre com uma base de dados real (ver PostgresPlanning.test.js).
const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'defina TEST_DATABASE_URL (docker compose up -d)';
const PREFIX = 'it-test-admin';
let pool;
let users;

before(async () => {
  if (!url) return;
  pool = createPool(url);
  await initSchema(pool);
  users = new PostgresUserRepository(pool);
});
after(async () => {
  if (!pool) return;
  await pool.query('DELETE FROM users WHERE email LIKE $1', [`${PREFIX}%`]);
  await pool.end();
});

test('listar contas e mudar o perfil de uma', { skip }, async () => {
  const u = await new RegisterUser(users, passwordHasher).execute({ name: 'Teste Admin', email: `${PREFIX}@exemplo.pt`, password: 'umaPalavraPasse', role: 'CUSTOMER' });
  assert.ok((await users.listAll()).some((x) => x.id === u.id && x.role === 'CUSTOMER'));
  await users.updateRole(u.id, 'ADMIN');
  assert.equal((await users.findById(u.id)).role, 'ADMIN');
});

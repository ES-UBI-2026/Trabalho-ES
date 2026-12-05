import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPool, initSchema } from '../src/infrastructure/postgres/db.js';
import { PostgresUserRepository } from '../src/infrastructure/postgres/PostgresUserRepository.js';
import { PostgresPasswordResetRepository } from '../src/infrastructure/postgres/PostgresPasswordResetRepository.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';

// Só corre com uma base de dados real (ver PostgresPlanning.test.js).
const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'defina TEST_DATABASE_URL (docker compose up -d)';
const PREFIX = 'it-test-recuperar';
let pool;
let users;
let resets;

before(async () => {
  if (!url) return;
  pool = createPool(url);
  await initSchema(pool);
  users = new PostgresUserRepository(pool);
  resets = new PostgresPasswordResetRepository(pool);
});
after(async () => {
  if (!pool) return;
  await pool.query('DELETE FROM users WHERE email LIKE $1', [`${PREFIX}%`]); // os pedidos saem em cascata
  await pool.end();
});

const newUser = (n) => new RegisterUser(users, passwordHasher).execute({ name: 'Teste Recuperar', email: `${PREFIX}${n}@exemplo.pt`, password: 'palavraPasseAntiga', role: 'CUSTOMER' });
const inOneHour = () => new Date(Date.now() + 3_600_000);

test('o token gasta-se uma vez, e um pedido novo anula o anterior', { skip }, async () => {
  const u = await newUser(1);
  await resets.add({ tokenHash: `${PREFIX}-a`, userId: u.id, expiresAt: inOneHour() });
  await resets.add({ tokenHash: `${PREFIX}-b`, userId: u.id, expiresAt: inOneHour() });

  assert.equal(await resets.consume(`${PREFIX}-a`), null); // anulado pelo pedido seguinte
  assert.equal(await resets.consume(`${PREFIX}-b`), u.id);
  assert.equal(await resets.consume(`${PREFIX}-b`), null); // já foi gasto
});

test('um token expirado não serve, e dois pedidos em simultâneo só gastam o token uma vez', { skip }, async () => {
  const u = await newUser(2);
  await resets.add({ tokenHash: `${PREFIX}-velho`, userId: u.id, expiresAt: new Date(Date.now() - 1000) });
  assert.equal(await resets.consume(`${PREFIX}-velho`), null);

  await resets.add({ tokenHash: `${PREFIX}-corrida`, userId: u.id, expiresAt: inOneHour() });
  const results = await Promise.all([resets.consume(`${PREFIX}-corrida`), resets.consume(`${PREFIX}-corrida`)]);
  assert.deepEqual(results.filter(Boolean), [u.id]); // só um ganha
});

test('mudar a palavra-passe guarda o hash novo e o momento da mudança', { skip }, async () => {
  const u = await newUser(3);
  assert.equal((await users.findById(u.id)).passwordChangedAt, null);
  const before = Date.now();
  await users.updatePassword(u.id, 'scrypt$novo$hash');

  const changed = await users.findById(u.id);
  assert.equal(changed.passwordHash, 'scrypt$novo$hash');
  assert.ok(new Date(changed.passwordChangedAt).getTime() >= before - 2000);
});

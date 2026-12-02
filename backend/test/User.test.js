import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUser, toPublicUser, MAX_NAME } from '../src/domain/User.js';
import { hashPassword, verifyPassword } from '../src/infrastructure/passwordHasher.js';
import { ValidationError } from '../src/domain/errors.js';

const valid = { name: 'Helena Ribeiro', email: 'Helena@Roadflow.pt', password: 'umaPalavraPasse', role: 'CUSTOMER' };
const fieldsOf = (input) => {
  try {
    createUser(input);
  } catch (err) {
    assert.ok(err instanceof ValidationError);
    return err.fields;
  }
  return null;
};

test('Criar conta: dados válidos criam o utilizador, com o email em minúsculas e sem palavra-passe', () => {
  const user = createUser(valid);
  assert.equal(user.email, 'helena@roadflow.pt');
  assert.equal(user.role, 'CUSTOMER');
  assert.equal('password' in user || 'passwordHash' in user, false);
  assert.deepEqual(Object.keys(toPublicUser(user)).sort(), ['email', 'id', 'name', 'role']);
});

test('Criar conta: a palavra-passe precisa de pelo menos 8 caracteres', () => {
  assert.ok(fieldsOf({ ...valid, password: '1234567' }).password);
  assert.equal(fieldsOf({ ...valid, password: '12345678' }), null);
});

test('Criar conta: nome, email e perfil são validados', () => {
  assert.ok(fieldsOf({ ...valid, name: '  ' }).name);
  assert.ok(fieldsOf({ ...valid, name: 'x'.repeat(MAX_NAME + 1) }).name);
  assert.ok(fieldsOf({ ...valid, email: 'sem-arroba' }).email);
  assert.ok(fieldsOf({ ...valid, role: 'SUPERUSER' }).role);
  assert.ok(fieldsOf({}).password);
});

test('a palavra-passe guarda-se com hash e sal: nunca em claro e diferente de cada vez', async () => {
  const first = await hashPassword('umaPalavraPasse');
  const second = await hashPassword('umaPalavraPasse');
  assert.notEqual(first, second);
  assert.equal(first.includes('umaPalavraPasse'), false);
  assert.ok(await verifyPassword('umaPalavraPasse', first));
});

test('verificar a palavra-passe errada, ou um hash inválido, devolve false', async () => {
  const stored = await hashPassword('umaPalavraPasse');
  assert.equal(await verifyPassword('outra-palavra', stored), false);
  assert.equal(await verifyPassword('umaPalavraPasse', 'lixo'), false);
});

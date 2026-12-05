import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token, sessionToken } from './helpers.js';
import { Role } from '../src/domain/enums.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import { InMemoryUserRepository } from '../src/infrastructure/InMemoryUserRepository.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';

const account = { name: 'Sofia Almeida', email: 'sofia@roadflow.pt', password: 'umaPalavraPasse', role: Role.PRODUCT_OWNER };
let users;

before(async () => {
  users = new InMemoryUserRepository();
  await new RegisterUser(users, passwordHasher).execute(account);
});

test('a API não anuncia a framework e manda cabeçalhos de proteção', async () => {
  const app = await startApp();
  try {
    const res = await app.call('GET', '/api/features', { tk: token(Role.CUSTOMER) });
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('cache-control'), 'no-store');
  } finally {
    app.close();
  }
});

test('depois de 3 tentativas para o mesmo email, entrar devolve 429; outros emails não são afetados', async () => {
  const app = await startApp({ userRepository: users, rateLimits: { login: { windowMs: 60_000, max: 3 }, register: { windowMs: 60_000, max: 1e6 } } });
  try {
    const login = (email, password) => app.call('POST', '/api/auth/login', { body: { email, password } });
    for (let i = 0; i < 3; i++) assert.equal((await login(account.email, 'errada-errada')).status, 401);
    const blocked = await login(account.email, account.password); // até a palavra-passe certa fica bloqueada
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) > 0);
    assert.equal((await login('outra@roadflow.pt', 'errada-errada')).status, 401);
  } finally {
    app.close();
  }
});

test('criar contas também tem limite por IP', async () => {
  const app = await startApp({ rateLimits: { login: { windowMs: 60_000, max: 1e6 }, register: { windowMs: 60_000, max: 2 } } });
  try {
    const register = (n) => app.call('POST', '/api/auth/register', { body: { name: 'Rui', email: `rui${n}@roadflow.pt`, password: 'umaPalavraPasse' } });
    assert.equal((await register(1)).status, 201);
    assert.equal((await register(2)).status, 201);
    assert.equal((await register(3)).status, 429);
  } finally {
    app.close();
  }
});

test('/api/auth/me devolve o utilizador da sessão e 401 sem sessão', async () => {
  const app = await startApp({ userRepository: users });
  try {
    assert.equal((await app.call('GET', '/api/auth/me')).status, 401);
    const jwt = sessionToken(await app.call('POST', '/api/auth/login', { body: { email: account.email, password: account.password } }));
    const me = await (await app.call('GET', '/api/auth/me', { tk: jwt })).json();
    assert.equal(me.user.role, Role.PRODUCT_OWNER);
    assert.equal(me.user.name, 'Sofia Almeida');
  } finally {
    app.close();
  }
});

test('por omissão um token sem identificador (que o "Sair" não conseguiria anular) é recusado', async () => {
  const app = await startApp({ allowUnrevocableTokens: false });
  try {
    assert.equal((await app.call('GET', '/api/features', { tk: token(Role.CUSTOMER) })).status, 401);
  } finally {
    app.close();
  }
});

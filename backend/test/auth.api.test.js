import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token, sessionToken } from './helpers.js';
import { Role } from '../src/domain/enums.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import { InMemoryUserRepository } from '../src/infrastructure/InMemoryUserRepository.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';

let app;
const account = { name: 'Sofia Almeida', email: 'sofia@roadflow.pt', password: 'umaPalavraPasse', role: Role.PRODUCT_OWNER };
const register = (body) => app.call('POST', '/api/auth/register', { body });
const login = (body) => app.call('POST', '/api/auth/login', { body });

// Registar cria sempre um Cliente; as contas dos outros perfis são criadas pela equipa (aqui, direto no repositório).
before(async () => {
  const users = new InMemoryUserRepository();
  await new RegisterUser(users, passwordHasher).execute(account);
  await new RegisterUser(users, passwordHasher).execute({ name: 'Tiago Silva', email: 'tiago@roadflow.pt', password: 'umaPalavraPasse', role: Role.SOFTWARE_DEVELOPER });
  app = await startApp({ userRepository: users });
});
after(() => app.close());

test('Criar conta devolve 201 com o cookie de sessão e o utilizador, sem token nem palavra-passe no corpo', async () => {
  const res = await register({ name: 'Rui Costa', email: 'rui@roadflow.pt', password: 'umaPalavraPasse' });
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.ok(sessionToken(res));
  assert.deepEqual(Object.keys(body), ['user']);
  const { user } = body;
  assert.equal(user.email, 'rui@roadflow.pt');
  assert.equal(user.role, Role.CUSTOMER);
  assert.equal(JSON.stringify(user).includes('assword'), false);
});

test('Criar conta ignora o perfil pedido: quem pede Product Owner fica Cliente e não tem esses poderes', async () => {
  const res = await register({ name: 'Ana Reis', email: 'ana@roadflow.pt', password: 'umaPalavraPasse', role: Role.PRODUCT_OWNER });
  assert.equal(res.status, 201);
  assert.equal((await res.json()).user.role, Role.CUSTOMER);
  const jwt = sessionToken(res);
  assert.equal((await app.call('POST', '/api/backlog/ai-prioritize', { tk: jwt })).status, 403);
  assert.equal((await app.call('POST', '/api/features', { tk: jwt, body: { title: 'X', description: 'Y' } })).status, 201);
});

test('o token de uma conta dá acesso ao perfil dessa conta (e só a esse)', async () => {
  const jwt = sessionToken(await login({ email: account.email, password: account.password }));
  assert.equal((await app.call('GET', '/api/features', { tk: jwt })).status, 200);
  assert.equal((await app.call('POST', '/api/backlog/ai-prioritize', { tk: jwt })).status, 200); // Product Owner
  const submit = await app.call('POST', '/api/features', { tk: jwt, body: { title: 'X', description: 'Y' } });
  assert.equal(submit.status, 403); // a Product Owner não submete pedidos
});

test('Criar conta com um email já registado devolve 409, mesmo com maiúsculas diferentes', async () => {
  const res = await register({ ...account, email: 'SOFIA@roadflow.pt' });
  assert.equal(res.status, 409);
  assert.equal((await res.json()).error, 'EMAIL_TAKEN');
});

test('Criar conta com dados inválidos devolve 400 e diz que campos', async () => {
  const res = await register({ name: '', email: 'x', password: '123', role: 'ADMIN' });
  assert.equal(res.status, 400);
  const { fields } = await res.json();
  assert.deepEqual(Object.keys(fields).sort(), ['email', 'name', 'password']); // o perfil já não se escolhe
});

test('Entrar com a palavra-passe errada, ou com um email sem conta, dá a mesma resposta 401', async () => {
  const wrongPassword = await login({ email: account.email, password: 'palavra-errada' });
  const noAccount = await login({ email: 'ninguem@roadflow.pt', password: 'palavra-errada' });
  assert.equal(wrongPassword.status, 401);
  assert.equal(noAccount.status, 401);
  assert.deepEqual(await wrongPassword.json(), await noAccount.json());
});

test('Entrar sem corpo, ou com a palavra-passe em falta, devolve 401', async () => {
  assert.equal((await app.call('POST', '/api/auth/login')).status, 401);
  assert.equal((await login({ email: account.email })).status, 401);
});

test('o nome da conta fica no comentário', async () => {
  const customer = sessionToken(await register({ name: 'Helena Ribeiro', email: 'helena@roadflow.pt', password: 'umaPalavraPasse' }));
  const created = await app.call('POST', '/api/features', { tk: customer, body: { title: 'Modo escuro', description: 'Tema' } });
  const { id } = await created.json();

  const dev = sessionToken(await login({ email: 'tiago@roadflow.pt', password: 'umaPalavraPasse' }));
  const comment = await app.call('POST', `/api/features/${id}/comments`, { tk: dev, body: { text: 'Qual é o limite?' } });
  assert.equal((await comment.json()).authorName, 'Tiago Silva');
});

const withCookie = (res) => fetch(`${app.base}/api/features`, { headers: { cookie: res.headers.get('set-cookie').split(';')[0] } });

test('o cookie de sessão é HttpOnly e SameSite=Strict, e chega para usar a API', async () => {
  const res = await login({ email: account.email, password: account.password });
  const header = res.headers.get('set-cookie');
  assert.match(header, /HttpOnly/);
  assert.match(header, /SameSite=Strict/);
  assert.equal((await withCookie(res)).status, 200);
});

test('só com "Manter sessão iniciada" o cookie fica depois de fechar o browser', async () => {
  const credentials = { email: account.email, password: account.password };
  assert.match((await login({ ...credentials, remember: true })).headers.get('set-cookie'), /Max-Age=28800/);
  assert.doesNotMatch((await login(credentials)).headers.get('set-cookie'), /Max-Age|Expires/);
});

test('Sair manda o browser apagar o cookie de sessão', async () => {
  const res = await app.call('POST', '/api/auth/logout');
  assert.equal(res.status, 204);
  assert.match(res.headers.get('set-cookie'), /^roadflow_token=;.*Expires=Thu, 01 Jan 1970/);
});

test('Sair anula o token: uma cópia deixa de funcionar, e as outras sessões continuam', async () => {
  const credentials = { email: account.email, password: account.password };
  const mine = sessionToken(await login(credentials));
  const other = sessionToken(await login(credentials));
  const use = (jwt) => app.call('GET', '/api/features', { tk: jwt }); // a cópia, usada fora do browser
  assert.equal((await use(mine)).status, 200);

  await fetch(`${app.base}/api/auth/logout`, { method: 'POST', headers: { cookie: `roadflow_token=${mine}` } });

  assert.equal((await use(mine)).status, 401);
  const withOldCookie = await fetch(`${app.base}/api/features`, { headers: { cookie: `roadflow_token=${mine}` } });
  assert.equal(withOldCookie.status, 401);
  assert.equal((await use(other)).status, 200);
});

test('um token assinado à mão, sem conta, continua a ser aceite (atalho dos testes)', async () => {
  assert.equal((await app.call('GET', '/api/features', { tk: token(Role.CUSTOMER) })).status, 200);
});

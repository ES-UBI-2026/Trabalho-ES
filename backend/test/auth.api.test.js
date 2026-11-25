import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token, sessionToken } from './helpers.js';
import { Role } from '../src/domain/enums.js';

let app;
const account = { name: 'Sofia Almeida', email: 'sofia@roadflow.pt', password: 'umaPalavraPasse', role: Role.PRODUCT_OWNER };
const register = (body) => app.call('POST', '/api/auth/register', { body });
const login = (body) => app.call('POST', '/api/auth/login', { body });

before(async () => {
  app = await startApp();
});
after(() => app.close());

test('Criar conta devolve 201 com o cookie de sessão e o utilizador, sem token nem palavra-passe no corpo', async () => {
  const res = await register(account);
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.ok(sessionToken(res));
  assert.deepEqual(Object.keys(body), ['user']);
  const { user } = body;
  assert.equal(user.email, 'sofia@roadflow.pt');
  assert.equal(user.role, Role.PRODUCT_OWNER);
  assert.equal(JSON.stringify(user).includes('assword'), false);
});

test('o token da conta nova dá acesso ao perfil escolhido (e só a esse)', async () => {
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
  assert.deepEqual(Object.keys(fields).sort(), ['email', 'name', 'password', 'role']);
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
  const customer = sessionToken(await register({ name: 'Helena Ribeiro', email: 'helena@roadflow.pt', password: 'umaPalavraPasse', role: Role.CUSTOMER }));
  const created = await app.call('POST', '/api/features', { tk: customer, body: { title: 'Modo escuro', description: 'Tema' } });
  const { id } = await created.json();

  const dev = sessionToken(await register({ name: 'Tiago Silva', email: 'tiago@roadflow.pt', password: 'umaPalavraPasse', role: Role.SOFTWARE_DEVELOPER }));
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

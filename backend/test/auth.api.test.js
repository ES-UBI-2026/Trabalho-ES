import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';

let app;
const account = { name: 'Sofia Almeida', email: 'sofia@roadflow.pt', password: 'umaPalavraPasse', role: Role.PRODUCT_OWNER };
const register = (body) => app.call('POST', '/api/auth/register', { body });
const login = (body) => app.call('POST', '/api/auth/login', { body });

before(async () => {
  app = await startApp();
});
after(() => app.close());

test('Criar conta devolve 201 com o token e o utilizador, sem palavra-passe', async () => {
  const res = await register(account);
  assert.equal(res.status, 201);
  const { token: jwt, user } = await res.json();
  assert.ok(jwt);
  assert.equal(user.email, 'sofia@roadflow.pt');
  assert.equal(user.role, Role.PRODUCT_OWNER);
  assert.equal(JSON.stringify(user).includes('assword'), false);
});

test('o token da conta nova dá acesso ao perfil escolhido (e só a esse)', async () => {
  const { token: jwt } = await (await login({ email: account.email, password: account.password })).json();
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
  const customer = await (await register({ name: 'Helena Ribeiro', email: 'helena@roadflow.pt', password: 'umaPalavraPasse', role: Role.CUSTOMER })).json();
  const created = await app.call('POST', '/api/features', { tk: customer.token, body: { title: 'Modo escuro', description: 'Tema' } });
  const { id } = await created.json();

  const dev = await (await register({ name: 'Tiago Silva', email: 'tiago@roadflow.pt', password: 'umaPalavraPasse', role: Role.SOFTWARE_DEVELOPER })).json();
  const comment = await app.call('POST', `/api/features/${id}/comments`, { tk: dev.token, body: { text: 'Qual é o limite?' } });
  assert.equal((await comment.json()).authorName, 'Tiago Silva');
});

test('um token assinado à mão, sem conta, continua a ser aceite (atalho dos testes)', async () => {
  assert.equal((await app.call('GET', '/api/features', { tk: token(Role.CUSTOMER) })).status, 200);
});

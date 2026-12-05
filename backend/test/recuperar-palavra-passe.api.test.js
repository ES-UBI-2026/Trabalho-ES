import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { startApp, sessionToken } from './helpers.js';
import { InMemoryUserRepository } from '../src/infrastructure/InMemoryUserRepository.js';
import { InMemoryPasswordResetRepository } from '../src/infrastructure/InMemoryPasswordResetRepository.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import { Role } from '../src/domain/enums.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';

const OLD = 'palavraPasseAntiga';
const NEW = 'palavraPasseNova1';

// Uma API nova por teste (os limites de tentativas são por processo), com um email que guarda o que "envia".
async function setup(options = {}) {
  const users = new InMemoryUserRepository();
  const resets = new InMemoryPasswordResetRepository();
  const sent = [];
  const user = await new RegisterUser(users, passwordHasher).execute({ name: 'Helena Ribeiro', email: 'helena@roadflow.pt', password: OLD, role: Role.CUSTOMER });
  const app = await startApp({ userRepository: users, passwordResetRepository: resets, appUrl: 'http://localhost:5173', emailSender: { send: async (m) => sent.push(m) }, ...options });
  const forgot = (email) => app.call('POST', '/api/auth/forgot-password', { body: { email } });
  const reset = (token, password) => app.call('POST', '/api/auth/reset-password', { body: { token, password } });
  const login = (password) => app.call('POST', '/api/auth/login', { body: { email: 'helena@roadflow.pt', password } });
  // O pedido responde sem esperar pelo email: espera até ele aparecer (ou desiste ao fim de 1 segundo).
  const emailed = async (n = 1) => {
    for (let i = 0; i < 50 && sent.length < n; i += 1) await new Promise((r) => setTimeout(r, 20));
    return sent;
  };
  const tokenOf = (message) => /\?reset=([\w-]+)/.exec(message.text)?.[1];
  return { app, users, resets, sent, user, forgot, reset, login, emailed, tokenOf };
}

test('pedir a recuperação: a resposta é igual exista a conta ou não, e só quem tem conta recebe o email com a ligação', async () => {
  const { app, forgot, emailed, sent } = await setup();
  try {
    const known = await forgot('helena@roadflow.pt');
    const unknown = await forgot('ninguem@exemplo.pt');
    assert.equal(known.status, 202);
    assert.equal(unknown.status, 202);
    assert.deepEqual(await known.json(), await unknown.json()); // nada que diga se a conta existe

    await emailed();
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, 'helena@roadflow.pt');
    assert.match(sent[0].subject, /repor a palavra-passe/);
    assert.match(sent[0].text, /^Olá, Helena Ribeiro\./);
    assert.match(sent[0].text, /http:\/\/localhost:5173\/\?reset=[\w-]{40,}/);
    assert.equal(sent[0].text.includes(OLD), false);
  } finally {
    app.close();
  }
});

test('o email não distingue maiúsculas, e um corpo sem email também dá 202', async () => {
  const { app, forgot, emailed, sent } = await setup();
  try {
    assert.equal((await forgot('  HELENA@Roadflow.PT ')).status, 202);
    assert.equal((await app.call('POST', '/api/auth/forgot-password', { body: {} })).status, 202);
    await emailed();
    assert.equal(sent.length, 1);
  } finally {
    app.close();
  }
});

test('repor a palavra-passe: a ligação funciona, a antiga deixa de entrar e a nova entra', async () => {
  const { app, forgot, reset, login, emailed, tokenOf } = await setup();
  try {
    await forgot('helena@roadflow.pt');
    const token = tokenOf((await emailed())[0]);

    const res = await reset(token, NEW);
    assert.equal(res.status, 204);
    assert.equal((await login(OLD)).status, 401);
    assert.equal((await login(NEW)).status, 200);
  } finally {
    app.close();
  }
});

test('a ligação vale uma vez: usá-la outra vez, ou usar uma inventada, dá 400', async () => {
  const { app, forgot, reset, emailed, tokenOf } = await setup();
  try {
    await forgot('helena@roadflow.pt');
    const token = tokenOf((await emailed())[0]);
    assert.equal((await reset(token, NEW)).status, 204);

    const again = await reset(token, 'outraPalavraPasse1');
    assert.equal(again.status, 400);
    assert.equal((await again.json()).error, 'INVALID_TOKEN');
    assert.equal((await reset('um-token-inventado', NEW)).status, 400);
    assert.equal((await reset(undefined, NEW)).status, 400);
    assert.equal((await reset('', NEW)).status, 400);
  } finally {
    app.close();
  }
});

test('uma ligação expirada é recusada', async () => {
  const { app, resets, user, reset, login } = await setup();
  try {
    const tokenHash = createHash('sha256').update('token-antigo').digest('hex');
    await resets.add({ tokenHash, userId: user.id, expiresAt: new Date(Date.now() - 1000) });
    assert.equal((await reset('token-antigo', NEW)).status, 400);
    assert.equal((await login(OLD)).status, 200); // a palavra-passe não mudou
  } finally {
    app.close();
  }
});

test('uma palavra-passe fraca dá 400 e não gasta a ligação: dá para tentar outra vez', async () => {
  const { app, forgot, reset, login, emailed, tokenOf } = await setup();
  try {
    await forgot('helena@roadflow.pt');
    const token = tokenOf((await emailed())[0]);

    const weak = await reset(token, 'curta');
    assert.equal(weak.status, 400);
    assert.deepEqual((await weak.json()).fields, { password: 'pelo menos 8 caracteres' });
    assert.equal((await reset(token, 12345678)).status, 400);

    assert.equal((await reset(token, NEW)).status, 204);
    assert.equal((await login(NEW)).status, 200);
  } finally {
    app.close();
  }
});

test('um pedido novo anula a ligação anterior', async () => {
  const { app, forgot, reset, emailed, tokenOf } = await setup();
  try {
    await forgot('helena@roadflow.pt');
    const first = tokenOf((await emailed(1))[0]);
    await forgot('helena@roadflow.pt');
    const second = tokenOf((await emailed(2))[1]);

    assert.notEqual(first, second);
    assert.equal((await reset(first, NEW)).status, 400);
    assert.equal((await reset(second, NEW)).status, 204);
  } finally {
    app.close();
  }
});

test('depois de repor, as sessões iniciadas antes deixam de valer, mas uma entrada nova funciona logo', async () => {
  const { app, forgot, reset, login, emailed, tokenOf } = await setup();
  try {
    const before = sessionToken(await login(OLD));
    const call = (tk) => app.call('GET', '/api/auth/me', { tk });
    assert.equal((await call(before)).status, 200);

    // o token só tem segundos de precisão: espera que o segundo mude antes de repor
    await new Promise((r) => setTimeout(r, 1100));
    await forgot('helena@roadflow.pt');
    assert.equal((await reset(tokenOf((await emailed())[0]), NEW)).status, 204);

    assert.equal((await call(before)).status, 401); // a sessão antiga (de quem sabia a palavra-passe antiga) acabou
    const after = sessionToken(await login(NEW));
    assert.equal((await call(after)).status, 200); // e a nova, no mesmo segundo, não é recusada
  } finally {
    app.close();
  }
});

test('se o email falhar, o pedido continua a dar 202 e nada rebenta', async () => {
  const { app, forgot } = await setup({ emailSender: { send: async () => { throw new Error('SMTP em baixo'); } } });
  const originalError = console.error;
  console.error = () => {}; // o erro é registado, mas não interessa ao relatório do teste
  try {
    assert.equal((await forgot('helena@roadflow.pt')).status, 202);
    await new Promise((r) => setTimeout(r, 100));
    assert.equal((await forgot('helena@roadflow.pt')).status, 202); // a API continua de pé
  } finally {
    console.error = originalError;
    app.close();
  }
});

test('há limite de pedidos por email e de tentativas de repor: depois dá 429', async () => {
  const { app, forgot, reset } = await setup();
  try {
    for (let i = 0; i < 5; i += 1) assert.equal((await forgot('helena@roadflow.pt')).status, 202);
    assert.equal((await forgot('helena@roadflow.pt')).status, 429);
    assert.equal((await forgot('outra@exemplo.pt')).status, 202); // outro email não é afetado

    for (let i = 0; i < 10; i += 1) assert.equal((await reset(`adivinhar-${i}`, NEW)).status, 400);
    assert.equal((await reset('adivinhar-11', NEW)).status, 429);
  } finally {
    app.close();
  }
});

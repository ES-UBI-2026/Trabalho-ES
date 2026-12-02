import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers.js';

test('por omissão o endpoint de tokens de desenvolvimento não existe', async () => {
  const app = await startApp();
  try {
    assert.equal((await app.call('GET', '/api/dev/token?role=CUSTOMER')).status, 404);
  } finally {
    app.close();
  }
});

test('com ENABLE_DEV_TOKENS devolve um token que a API aceita', async () => {
  const app = await startApp({ enableDevTokens: true });
  try {
    const res = await app.call('GET', '/api/dev/token?role=CUSTOMER&user=ana');
    assert.equal(res.status, 200);
    const { token, sub, role } = await res.json();
    assert.equal(sub, 'dev-ana');
    assert.equal(role, 'CUSTOMER');

    const created = await app.call('POST', '/api/features', { tk: token, body: { title: 'Teste', description: 'Com token dev' } });
    assert.equal(created.status, 201);
    assert.equal((await created.json()).submitterId, 'dev-ana');
  } finally {
    app.close();
  }
});

test('rejeita perfis e utilizadores inválidos', async () => {
  const app = await startApp({ enableDevTokens: true });
  try {
    assert.equal((await app.call('GET', '/api/dev/token?role=SUPERUSER')).status, 400);
    assert.equal((await app.call('GET', '/api/dev/token')).status, 400);
    assert.equal((await app.call('GET', '/api/dev/token?role=CUSTOMER&user=a%20b')).status, 400);
  } finally {
    app.close();
  }
});

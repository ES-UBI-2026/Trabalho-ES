import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLoopback, startupProblems } from '../src/startupChecks.js';

const dev = { HOST: '127.0.0.1', SEED_DEMO_USERS: 'true', DEMO_PASSWORD: 'teste123', ENABLE_DEV_TOKENS: 'false' };

test('desenvolvimento local (o .env.example): arranca', () => {
  assert.deepEqual(startupProblems(dev), []);
  assert.deepEqual(startupProblems({ ...dev, HOST: undefined }), []); // HOST por omissão é 127.0.0.1
  assert.deepEqual(startupProblems({ ...dev, HOST: 'localhost', ENABLE_DEV_TOKENS: 'true' }), []);
});

test('contas de demonstração recusadas em produção ou com a API exposta na rede', () => {
  assert.equal(startupProblems({ ...dev, NODE_ENV: 'production' }).length, 1);
  const exposed = startupProblems({ ...dev, HOST: '0.0.0.0' });
  assert.equal(exposed.length, 1);
  assert.match(exposed[0], /SEED_DEMO_USERS/);
});

test('tokens de desenvolvimento recusados em produção ou com a API exposta na rede', () => {
  const base = { ...dev, SEED_DEMO_USERS: 'false', ENABLE_DEV_TOKENS: 'true' };
  assert.match(startupProblems({ ...base, NODE_ENV: 'production' })[0], /ENABLE_DEV_TOKENS/);
  assert.match(startupProblems({ ...base, HOST: '0.0.0.0' })[0], /ENABLE_DEV_TOKENS/);
});

test('produção na rede sem atalhos: arranca', () => {
  assert.deepEqual(startupProblems({ NODE_ENV: 'production', HOST: '0.0.0.0', SEED_DEMO_USERS: 'false', ENABLE_DEV_TOKENS: 'false' }), []);
});

test('SEED_DEMO_USERS sem DEMO_PASSWORD é recusado', () => {
  assert.match(startupProblems({ ...dev, DEMO_PASSWORD: '' })[0], /DEMO_PASSWORD/);
});

test('isLoopback', () => {
  for (const h of ['127.0.0.1', '::1', 'localhost', ' LOCALHOST ']) assert.equal(isLoopback(h), true);
  for (const h of ['0.0.0.0', '192.168.1.10', '::']) assert.equal(isLoopback(h), false);
});

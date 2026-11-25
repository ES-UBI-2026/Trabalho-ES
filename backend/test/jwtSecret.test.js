import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveJwtSecret } from '../src/jwtSecret.js';

test('o JWT_SECRET de exemplo ou curto é recusado', () => {
  assert.throws(() => resolveJwtSecret('dev-secret-change-me'), /fraco/);
  assert.throws(() => resolveJwtSecret('x'.repeat(31)), /fraco/);
  assert.equal(resolveJwtSecret('x'.repeat(32)).secret, 'x'.repeat(32));
});

test('sem JWT_SECRET gera um aleatório em desenvolvimento e recusa arrancar em produção', () => {
  const a = resolveJwtSecret(undefined);
  assert.ok(a.generated && a.secret.length >= 32);
  assert.notEqual(a.secret, resolveJwtSecret(undefined).secret);
  assert.throws(() => resolveJwtSecret('', { production: true }), /obrigatório/);
});

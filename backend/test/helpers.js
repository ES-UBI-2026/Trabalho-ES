import jwt from 'jsonwebtoken';
import { createApp } from '../src/http/app.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';

export const SECRET = 'test-secret';
export const token = (role, sub = 'u1') => jwt.sign({ sub, role }, SECRET);
// O token que a API põe no cookie de sessão.
export const sessionToken = (res) => /roadflow_token=([^;]+)/.exec(res.headers.get('set-cookie') ?? '')?.[1];

// Arranca a API numa porta livre, com repositório em memória.
export async function startApp(options = {}) {
  const featureRepository = options.featureRepository ?? new InMemoryFeatureRepository();
  const server = createApp({
    featureRepository,
    jwtSecret: SECRET,
    allowUnrevocableTokens: true, // os testes assinam tokens à mão
    rateLimits: { login: { windowMs: 1000, max: 1e6 }, register: { windowMs: 1000, max: 1e6 } },
    ...options,
  }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://localhost:${server.address().port}`;

  const call = (method, path, { tk, body, raw } = {}) =>
    fetch(base + path, {
      method,
      headers: { ...(body || raw ? { 'content-type': 'application/json' } : {}), ...(tk ? { authorization: `Bearer ${tk}` } : {}) },
      body: raw ?? (body ? JSON.stringify(body) : undefined),
    });

  return { call, base, featureRepository, close: () => server.close() };
}

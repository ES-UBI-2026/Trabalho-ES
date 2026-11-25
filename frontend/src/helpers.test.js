import { vi, test, expect, beforeEach } from 'vitest';
import { effortLevel, impactLevel, matchesQuery, points } from './labels.js';
import { clearSession, loadSession, saveSession } from './session.js';
import { timeAgo } from './time.js';
import { makeApi } from './api.js';

const NOW = new Date('2026-11-13T12:00:00Z');
const ago = (ms) => new Date(NOW - ms).toISOString();
const MIN = 60000;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

test('timeAgo escreve "agora", minutos, horas e dias, com o singular certo', () => {
  expect(timeAgo(ago(10_000), NOW)).toBe('Agora mesmo');
  expect(timeAgo(ago(5 * MIN), NOW)).toBe('Há 5 min');
  expect(timeAgo(ago(60 * MIN), NOW)).toBe('Há 1 hora');
  expect(timeAgo(ago(3 * 60 * MIN), NOW)).toBe('Há 3 horas');
  expect(timeAgo(ago(24 * 60 * MIN), NOW)).toBe('Há 1 dia');
  expect(timeAgo(ago(2 * 24 * 60 * MIN), NOW)).toBe('Há 2 dias');
  expect(timeAgo(ago(40 * 24 * 60 * MIN), NOW)).toMatch(/\d{2}\/\d{2}\/\d{4}|\d+\/\d+\/\d+/);
});

test('o impacto e o esforço viram Alto, Médio ou Baixo, e "—" quando ainda não há estimativa', () => {
  expect([80, 70, 69, 45, 44, 0].map(impactLevel)).toEqual(['Alto', 'Alto', 'Médio', 'Médio', 'Baixo', 'Baixo']);
  expect([8, 7, 6, 4, 3, 1].map(effortLevel)).toEqual(['Alto', 'Alto', 'Médio', 'Médio', 'Baixo', 'Baixo']);
  expect([impactLevel(null), effortLevel(undefined)]).toEqual(['—', '—']);
  expect([points(5), points(null)]).toEqual(['5 pts', '0 pts']);
});

test('matchesQuery procura no título, na descrição, na categoria e nas tags, sem maiúsculas nem acentos', () => {
  const f = { title: 'Autenticação 2FA', description: 'Segurança extra no login', category: 'SECURITY', tags: ['MOBILE'] };
  for (const q of ['autenticacao', 'EXTRA', 'segurança', 'mobile', '  ', '']) expect(matchesQuery(f, q)).toBe(true);
  expect(matchesQuery(f, 'relatórios')).toBe(false);
});

test('a sessão guarda-se no localStorage (lembrar) ou no sessionStorage, e apaga-se', () => {
  const session = { user: { id: 'u1', role: 'CUSTOMER', name: 'Helena' } };

  saveSession(session, true);
  expect(localStorage.getItem('roadflow.session')).not.toBeNull();
  expect(loadSession()).toEqual(session);

  saveSession(session, false);
  expect(localStorage.getItem('roadflow.session')).toBeNull(); // não fica uma cópia antiga
  expect(sessionStorage.getItem('roadflow.session')).not.toBeNull();
  expect(loadSession()).toEqual(session);

  clearSession();
  expect(loadSession()).toBeNull();
});

test('o token nunca fica no armazenamento do browser, e uma sessão antiga com token é apagada', () => {
  const user = { id: 'u1', role: 'CUSTOMER', name: 'Helena' };
  saveSession({ user, token: 'jwt' }, true);
  expect(localStorage.getItem('roadflow.session')).not.toContain('jwt');

  localStorage.setItem('roadflow.session', JSON.stringify({ token: 'jwt', user }));
  expect(loadSession()).toBeNull();
  expect(localStorage.getItem('roadflow.session')).toBeNull();
});

test('uma sessão guardada estragada ou incompleta é ignorada', () => {
  localStorage.setItem('roadflow.session', '{não é json');
  expect(loadSession()).toBeNull();
  localStorage.setItem('roadflow.session', JSON.stringify({ token: 'jwt' })); // sem utilizador
  expect(loadSession()).toBeNull();
});

test('a API não manda token (vai no cookie) e chama onUnauthorized quando o servidor diz 401', async () => {
  const fetchMock = vi.fn().mockResolvedValue({ status: 401, json: async () => ({ error: 'UNAUTHENTICATED' }) });
  vi.stubGlobal('fetch', fetchMock);
  const onUnauthorized = vi.fn();

  const { status } = await makeApi(onUnauthorized).listFeatures();

  expect(status).toBe(401);
  expect(onUnauthorized).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][1].headers.authorization).toBeUndefined();
});

test('a API envia o motivo só quando há, e apply por omissão a true', async () => {
  const fetchMock = vi.fn().mockResolvedValue({ status: 200, json: async () => ({}) });
  vi.stubGlobal('fetch', fetchMock);
  const api = makeApi();

  await api.setStatus('a', 'REJEITADO', 'Duplicado');
  await api.setStatus('a', 'APROVADO');
  await api.prioritizeBacklog();
  await api.prioritizeBacklog({ apply: false });

  const bodies = fetchMock.mock.calls.map(([, opts]) => JSON.parse(opts.body));
  expect(bodies).toEqual([{ status: 'REJEITADO', reason: 'Duplicado' }, { status: 'APROVADO' }, { apply: true }, { apply: false }]);
});

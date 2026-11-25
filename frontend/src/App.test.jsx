import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect, beforeEach } from 'vitest';
import App from './App.jsx';

const respond = (status, body) => ({ status, json: async () => body });
const user = (role, name) => ({ id: `id-${role}`, name, email: `${role}@roadflow.pt`, role });
const login = (u) => respond(200, { user: u });

// Responde a cada rota da API com o que o teste precisa.
function stubApi(routes) {
  const fetchMock = vi.fn(async (url, { method = 'GET' } = {}) => routes[`${method} ${url}`] ?? respond(200, []));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function signIn(u) {
  await u.type(screen.getByLabelText('Email'), 'alguem@roadflow.pt');
  await u.type(screen.getByLabelText('Palavra-passe'), 'umaPalavraPasse');
  await u.click(screen.getByRole('button', { name: 'Entrar' }));
}

beforeEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

test('sem sessão abre o ecrã Entrar', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Entrar' })).toBeTruthy();
});

test('o Customer entra no telemóvel, com a barra inferior Pedidos, Submeter e Os meus', async () => {
  stubApi({ 'POST /api/auth/login': login(user('CUSTOMER', 'Helena Ribeiro')) });
  const u = userEvent.setup();
  render(<App />);

  await signIn(u);

  expect(await screen.findByRole('button', { name: 'Submeter' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Os meus' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Pedidos' })).toBeTruthy();
  expect(screen.queryByText('Sprint')).toBeNull(); // sem sidebar

  await u.click(screen.getByRole('button', { name: 'Submeter' }));
  expect(screen.getByRole('heading', { name: 'Novo pedido' })).toBeTruthy();
  await u.click(screen.getByRole('button', { name: 'Os meus' }));
  expect(await screen.findByRole('heading', { name: 'Os meus pedidos' })).toBeTruthy();
});

test('a Product Owner entra com a sidebar: Backlog e Milestones abertos, o resto desenhado para o Sprint 5', async () => {
  stubApi({ 'POST /api/auth/login': login(user('PRODUCT_OWNER', 'Sofia Almeida')) });
  const u = userEvent.setup();
  render(<App />);

  await signIn(u);

  expect(await screen.findByRole('heading', { name: 'Backlog' })).toBeTruthy();
  expect(screen.getByText('Sofia Almeida')).toBeTruthy();
  expect(screen.getByText('Product Owner')).toBeTruthy();
  for (const name of [/^Sprint/, /^Roadmap/, /^Dashboard/, /^Notificações/]) {
    expect(screen.getByRole('button', { name }).disabled).toBe(true);
  }
  expect(screen.getByRole('button', { name: 'Milestones' }).disabled).toBe(false);

  await u.click(screen.getByRole('button', { name: 'Milestones' }));
  expect(await screen.findByRole('heading', { name: 'Milestones' })).toBeTruthy();
});

test('o Developer não gere milestones: o item aparece desativado', async () => {
  stubApi({ 'POST /api/auth/login': login(user('SOFTWARE_DEVELOPER', 'Tiago Silva')) });
  const u = userEvent.setup();
  render(<App />);

  await signIn(u);

  expect(await screen.findByRole('heading', { name: 'Backlog' })).toBeTruthy();
  expect(screen.getByText('Software Developer')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Milestones' }).disabled).toBe(true);
});

test('"/" põe o foco na pesquisa da sidebar, mas não enquanto se escreve noutro campo', async () => {
  stubApi({ 'POST /api/auth/login': login(user('PRODUCT_OWNER', 'Sofia Almeida')) });
  const u = userEvent.setup();
  render(<App />);
  await signIn(u);
  await screen.findByRole('heading', { name: 'Backlog' });

  await u.keyboard('/');
  expect(document.activeElement).toBe(screen.getByLabelText('Pesquisar'));

  await u.click(screen.getByLabelText('Pesquisar no backlog'));
  await u.keyboard('/');
  expect(document.activeElement).toBe(screen.getByLabelText('Pesquisar no backlog'));
  expect(screen.getByLabelText('Pesquisar no backlog').value).toBe('/');
});

test('Sair apaga a sessão e volta ao ecrã Entrar', async () => {
  const fetchMock = stubApi({ 'POST /api/auth/login': login(user('PRODUCT_OWNER', 'Sofia Almeida')) });
  const u = userEvent.setup();
  render(<App />);

  await signIn(u);
  await u.click(await screen.findByRole('button', { name: 'Sair' }));
  expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', expect.objectContaining({ method: 'POST' })); // apaga o cookie

  expect(screen.getByRole('heading', { name: 'Entrar' })).toBeTruthy();
  expect(localStorage.getItem('roadflow.session')).toBeNull();
});

test('uma sessão guardada abre direto, sem pedir o login', async () => {
  localStorage.setItem('roadflow.session', JSON.stringify({ user: user('CUSTOMER', 'Helena Ribeiro') }));
  stubApi({});
  render(<App />);

  expect(await screen.findByRole('button', { name: 'Submeter' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Entrar' })).toBeNull();
});

test('se o servidor recusar a sessão (expirou), volta ao ecrã Entrar', async () => {
  localStorage.setItem('roadflow.session', JSON.stringify({ user: user('CUSTOMER', 'Helena Ribeiro') }));
  stubApi({ 'GET /api/features': respond(401, { error: 'UNAUTHENTICATED' }) });
  render(<App />);

  expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeTruthy();
  expect(localStorage.getItem('roadflow.session')).toBeNull();
});

test('sem "Manter sessão iniciada" a sessão fica só no separador', async () => {
  stubApi({ 'POST /api/auth/login': login(user('CUSTOMER', 'Helena Ribeiro')) });
  const u = userEvent.setup();
  render(<App />);

  await u.type(screen.getByLabelText('Email'), 'helena@roadflow.pt');
  await u.type(screen.getByLabelText('Palavra-passe'), 'umaPalavraPasse');
  await u.click(screen.getByLabelText('Manter sessão iniciada'));
  await u.click(screen.getByRole('button', { name: 'Entrar' }));
  await screen.findByRole('button', { name: 'Submeter' });

  expect(localStorage.getItem('roadflow.session')).toBeNull();
  expect(sessionStorage.getItem('roadflow.session')).not.toBeNull();
});

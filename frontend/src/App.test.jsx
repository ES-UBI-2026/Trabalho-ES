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

test('a Product Owner entra com a sidebar: Backlog, Sprint, Roadmap, Milestones e Notificações abertos; o Dashboard é do Scrum Master', async () => {
  stubApi({ 'POST /api/auth/login': login(user('PRODUCT_OWNER', 'Sofia Almeida')) });
  const u = userEvent.setup();
  render(<App />);

  await signIn(u);

  expect(await screen.findByRole('heading', { name: 'Backlog' })).toBeTruthy();
  expect(screen.getByText('Sofia Almeida')).toBeTruthy();
  expect(screen.getByText('Product Owner')).toBeTruthy();
  for (const name of [/^Sprint/, /^Roadmap/, /^Notificações/, 'Milestones']) {
    expect(screen.getByRole('button', { name }).disabled).toBe(false);
  }
  expect(screen.getByRole('button', { name: /^Dashboard/ }).disabled).toBe(true);

  await u.click(screen.getByRole('button', { name: 'Milestones' }));
  expect(await screen.findByRole('heading', { name: 'Milestones' })).toBeTruthy();
});

test('o Scrum Master abre o Dashboard com as métricas', async () => {
  const metrics = { completed: 1, averageLeadTimeHours: 30, averageCycleTimeHours: 10, features: [{ id: 'a', title: 'Modo escuro', leadTimeHours: 30, cycleTimeHours: 10 }] };
  stubApi({ 'POST /api/auth/login': login(user('SCRUM_MASTER', 'Ricardo Neves')), 'GET /api/metrics': respond(200, metrics) });
  const u = userEvent.setup();
  render(<App />);
  await signIn(u);

  const dashboard = await screen.findByRole('button', { name: 'Dashboard' });
  expect(dashboard.disabled).toBe(false);
  await u.click(dashboard);
  expect(await screen.findByText('Lead Time médio')).toBeTruthy();
  expect(screen.getAllByText('30 h').length).toBeGreaterThan(0); // a média e o pedido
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

test('se o cookie passou a ser de outra conta (outro separador), este separador volta ao ecrã Entrar sem anular a sessão nova', async () => {
  localStorage.setItem('roadflow.session', JSON.stringify({ user: user('CUSTOMER', 'Helena Ribeiro') }));
  const fetchMock = stubApi({ 'GET /api/auth/me': respond(200, { user: { id: 'id-PRODUCT_OWNER', name: 'Sofia Almeida', role: 'PRODUCT_OWNER' } }) });
  render(<App />);

  expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeTruthy();
  expect(fetchMock).not.toHaveBeenCalledWith('/api/auth/logout', expect.anything()); // não pode apagar a sessão da outra conta
});

test('se o cookie é da mesma conta, o ecrã fica como está', async () => {
  localStorage.setItem('roadflow.session', JSON.stringify({ user: user('CUSTOMER', 'Helena Ribeiro') }));
  stubApi({ 'GET /api/auth/me': respond(200, { user: { id: 'id-CUSTOMER', name: 'Helena Ribeiro', role: 'CUSTOMER' } }) });
  render(<App />);

  expect(await screen.findByRole('button', { name: 'Submeter' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Entrar' })).toBeNull();
});

test('a sidebar mostra as notificações por ler, e abrir o ecrã deixa marcá-las como lidas', async () => {
  const note = { id: 'n1', message: 'Foi-lhe atribuído o pedido “Modo escuro”.', createdAt: new Date().toISOString(), readAt: null };
  const fetchMock = stubApi({
    'POST /api/auth/login': login(user('SOFTWARE_DEVELOPER', 'Tiago Silva')),
    'GET /api/notifications': respond(200, { unread: 1, items: [note] }),
    'POST /api/notifications/n1/read': respond(204, null),
  });
  const u = userEvent.setup();
  render(<App />);
  await signIn(u);

  expect(await screen.findByLabelText('1 por ler')).toBeTruthy();
  await u.click(screen.getByRole('button', { name: /^Notificações/ }));
  await u.click(await screen.findByRole('button', { name: /Marcar como lida/ }));

  expect(fetchMock).toHaveBeenCalledWith('/api/notifications/n1/read', expect.objectContaining({ method: 'POST' }));
});

test('o Developer abre o Roadmap, mas o Sprint é só da Product Owner', async () => {
  stubApi({
    'POST /api/auth/login': login(user('SOFTWARE_DEVELOPER', 'Tiago Silva')),
    'GET /api/roadmap': respond(200, { sprints: [], features: [], dependencies: [] }),
  });
  const u = userEvent.setup();
  render(<App />);
  await signIn(u);

  expect((await screen.findByRole('button', { name: /^Sprint/ })).disabled).toBe(true);
  await u.click(screen.getByRole('button', { name: /^Roadmap/ }));
  expect(await screen.findByRole('heading', { name: 'Roadmap' })).toBeTruthy();
});

test('a Product Owner abre o Sprint', async () => {
  stubApi({
    'POST /api/auth/login': login(user('PRODUCT_OWNER', 'Sofia Almeida')),
    'GET /api/sprints': respond(200, []),
    'GET /api/developers': respond(200, []),
  });
  const u = userEvent.setup();
  render(<App />);
  await signIn(u);

  await u.click(await screen.findByRole('button', { name: /^Sprint/ }));
  expect(await screen.findByText('Ainda não há sprints.')).toBeTruthy();
});

test('US7 CA2: clicar numa menção abre o perfil, e "Voltar" regressa ao pedido', async () => {
  const feature = { id: 'f1', title: 'Modo escuro', description: 'Tema', status: 'APROVADO', category: 'INTERFACE', tags: [], votes: 0, createdAt: new Date().toISOString() };
  const comment = { id: 'c1', featureId: 'f1', authorId: 'u9', authorName: 'Sofia Almeida', text: 'Vê isto, @Tiago Silva', mentions: [{ id: 'u2', name: 'Tiago Silva' }], createdAt: new Date().toISOString() };
  stubApi({
    'POST /api/auth/login': login(user('SOFTWARE_DEVELOPER', 'Ricardo Dev')),
    'GET /api/features': respond(200, [feature]),
    'GET /api/features/f1/comments': respond(200, [comment]),
    'GET /api/users/u2': respond(200, { id: 'u2', name: 'Tiago Silva', role: 'SOFTWARE_DEVELOPER', teams: [{ id: 't1', name: 'Alfa' }] }),
  });
  const u = userEvent.setup();
  render(<App />);
  await signIn(u);

  await u.click(await screen.findByRole('button', { name: 'Abrir Modo escuro' }));
  await u.click(await screen.findByRole('button', { name: '@Tiago Silva' }));
  expect(await screen.findByRole('heading', { name: 'Tiago Silva' })).toBeTruthy();
  expect(screen.getByText('Alfa')).toBeTruthy();

  await u.click(screen.getByRole('button', { name: 'Voltar' }));
  expect(await screen.findByText('Vê isto,', { exact: false })).toBeTruthy(); // de volta aos comentários do pedido
});

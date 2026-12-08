import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect, beforeEach } from 'vitest';
import App from './App.jsx';

const respond = (status, body) => ({ status, json: async () => body });
const user = (role, name) => ({ id: `id-${role}`, name, email: `${role}@roadflow.pt`, role });
const login = (u) => respond(200, { user: u });

// Responde a cada rota da API com o que o teste precisa.
function stubApi(routes) {
  const fetchMock = vi.fn(async (url, { method = 'GET' } = {}) => {
    const r = routes[`${method} ${url}`];
    return typeof r === 'function' ? r() : (r ?? respond(200, []));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function signIn(u) {
  await u.type(await screen.findByLabelText('Email'), 'alguem@roadflow.pt');
  await u.type(screen.getByLabelText('Palavra-passe'), 'umaPalavraPasse');
  await u.click(screen.getByRole('button', { name: 'Entrar' }));
}

beforeEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/'); // o endereço (#/ecrã) não passa de um teste para o outro
});

test('sem sessão abre o ecrã Entrar', async () => {
  stubApi({ 'GET /api/auth/me': respond(401, { error: 'UNAUTHENTICATED' }) });
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeTruthy();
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
  expect(screen.queryByRole('button', { name: /^Dashboard/ })).toBeNull(); // o item que o perfil não pode abrir não aparece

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

test('o Developer não gere milestones: o item não aparece', async () => {
  stubApi({ 'POST /api/auth/login': login(user('SOFTWARE_DEVELOPER', 'Tiago Silva')) });
  const u = userEvent.setup();
  render(<App />);

  await signIn(u);

  expect(await screen.findByRole('heading', { name: 'Backlog' })).toBeTruthy();
  expect(screen.getByText('Software Developer')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Milestones' })).toBeNull();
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
  await u.click(await screen.findByRole('button', { name: 'Menu de Sofia Almeida' }));
  await u.click(screen.getByRole('menuitem', { name: 'Terminar sessão' }));
  expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', expect.objectContaining({ method: 'POST' })); // apaga o cookie

  expect(screen.getByRole('heading', { name: 'Entrar' })).toBeTruthy();
  expect(localStorage.getItem('roadflow.session')).toBeNull();
});

test('com o cookie de sessão válido abre direto, sem pedir o login, e não guarda nada no browser', async () => {
  stubApi({ 'GET /api/auth/me': respond(200, { user: user('CUSTOMER', 'Helena Ribeiro') }) });
  render(<App />);

  expect(await screen.findByRole('button', { name: 'Submeter' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Entrar' })).toBeNull();
  expect(localStorage.length + sessionStorage.length).toBe(0);
});

test('o email nunca vem para o estado do ecrã nem fica guardado: o /me e o login só dão o que o ecrã precisa', async () => {
  stubApi({ 'POST /api/auth/login': login(user('CUSTOMER', 'Helena Ribeiro')) });
  const u = userEvent.setup();
  render(<App />);
  await signIn(u);
  await screen.findByRole('button', { name: 'Submeter' });

  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('roadflow.pt');
});

test('uma sessão antiga deixada pelo browser (com email) é apagada ao abrir', async () => {
  localStorage.setItem('roadflow.session', JSON.stringify({ user: user('CUSTOMER', 'Helena Ribeiro') }));
  stubApi({ 'GET /api/auth/me': respond(401, { error: 'UNAUTHENTICATED' }) });
  render(<App />);

  expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeTruthy();
  expect(localStorage.getItem('roadflow.session')).toBeNull();
});

test('se o servidor recusar a sessão (expirou), volta ao ecrã Entrar', async () => {
  stubApi({ 'GET /api/auth/me': respond(200, { user: user('CUSTOMER', 'Helena Ribeiro') }), 'GET /api/features': respond(401, { error: 'UNAUTHENTICATED' }) });
  render(<App />);

  expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeTruthy();
  expect(localStorage.getItem('roadflow.session')).toBeNull();
});

test('se o cookie passou a ser de outra conta (outro separador), este separador volta ao ecrã Entrar sem anular a sessão nova', async () => {
  let calls = 0;
  const helena = { id: 'id-CUSTOMER', name: 'Helena Ribeiro', role: 'CUSTOMER' };
  const sofia = { id: 'id-PRODUCT_OWNER', name: 'Sofia Almeida', role: 'PRODUCT_OWNER' };
  const fetchMock = stubApi({ 'GET /api/auth/me': () => respond(200, { user: ++calls === 1 ? helena : sofia }) }); // a 1.ª resposta abre a sessão; as seguintes já são da outra conta
  render(<App />);
  await screen.findByRole('button', { name: 'Submeter' });
  window.dispatchEvent(new Event('focus'));

  expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeTruthy();
  expect(fetchMock).not.toHaveBeenCalledWith('/api/auth/logout', expect.anything()); // não pode apagar a sessão da outra conta
});

test('se o cookie é da mesma conta, o ecrã fica como está', async () => {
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

  expect(await screen.findByRole('button', { name: /^Roadmap/ })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Sprint/ })).toBeNull();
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
  const feature = { id: 'f1', title: 'Modo escuro', description: 'Tema', status: 'APROVADO', category: 'INTERFACE', tags: [], votes: 0, assigneeId: 'id-SOFTWARE_DEVELOPER', createdAt: new Date().toISOString() };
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

test('o menu do utilizador abre "Perfil" (o meu perfil com email, equipas e pedidos) e fecha com Escape', async () => {
  stubApi({
    'POST /api/auth/login': login(user('SOFTWARE_DEVELOPER', 'Tiago Silva')),
    'GET /api/auth/profile': respond(200, { id: 'id-SOFTWARE_DEVELOPER', name: 'Tiago Silva', email: 'tiago@roadflow.pt', role: 'SOFTWARE_DEVELOPER', teams: [{ id: 't', name: 'Equipa Alfa' }], recent: [{ id: 'f', title: 'Modo escuro', status: 'EM_DESENVOLVIMENTO', relation: 'assigned', at: new Date().toISOString() }] }),
  });
  const u = userEvent.setup();
  render(<App />);
  await signIn(u);

  await u.click(await screen.findByRole('button', { name: 'Menu de Tiago Silva' }));
  expect(screen.getByRole('menuitem', { name: 'Perfil' })).toBeTruthy();
  await u.keyboard('{Escape}');
  expect(screen.queryByRole('menu')).toBeNull();

  await u.click(screen.getByRole('button', { name: 'Menu de Tiago Silva' }));
  await u.click(screen.getByRole('menuitem', { name: 'Perfil' }));
  expect(await screen.findByRole('heading', { name: 'Tiago Silva' })).toBeTruthy();
  expect(screen.getByText('tiago@roadflow.pt')).toBeTruthy();
  expect(screen.getByText('Trabalho recente')).toBeTruthy();
  expect(screen.getByText(/Atribuído a mim/)).toBeTruthy();
  expect(screen.getByText('Equipa Alfa')).toBeTruthy();
  expect(screen.getByText('Modo escuro')).toBeTruthy();
});

test('o Cliente tem o mesmo menu: Perfil mostra quantos pedidos fez e Terminar sessão sai', async () => {
  const fetchMock = stubApi({ 'GET /api/auth/me': respond(200, { user: user('CUSTOMER', 'Helena Ribeiro') }), 'GET /api/auth/profile': respond(200, { id: 'id-CUSTOMER', name: 'Helena Ribeiro', email: 'helena@roadflow.pt', role: 'CUSTOMER', teams: [], recent: [{ id: 'p', title: 'Quero um tema escuro', status: 'EM_ANALISE', relation: 'submitted', at: new Date().toISOString() }] }) });
  const u = userEvent.setup();
  render(<App />);

  await u.click(await screen.findByRole('button', { name: 'Menu de Helena Ribeiro' }));
  await u.click(screen.getByRole('menuitem', { name: 'Perfil' }));
  expect(await screen.findByText('helena@roadflow.pt')).toBeTruthy();
  expect(screen.getByText('Quero um tema escuro')).toBeTruthy();
  expect(screen.getByText('Ainda não faz parte de nenhuma equipa.')).toBeTruthy();

  await u.click(screen.getByRole('button', { name: 'Menu de Helena Ribeiro' }));
  await u.click(screen.getByRole('menuitem', { name: 'Terminar sessão' }));
  expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', expect.objectContaining({ method: 'POST' }));
  expect(screen.getByRole('heading', { name: 'Entrar' })).toBeTruthy();
});

test('quando o Administrador muda o perfil da conta, o ecrã passa logo aos menus do novo perfil', async () => {
  let calls = 0;
  const as = (role) => ({ id: 'id-1', name: 'Helena Ribeiro', role });
  stubApi({ 'GET /api/auth/me': () => respond(200, { user: ++calls === 1 ? as('CUSTOMER') : as('PRODUCT_OWNER') }) });
  render(<App />);
  await screen.findByRole('button', { name: 'Submeter' }); // ainda Cliente

  window.dispatchEvent(new Event('focus'));
  expect(await screen.findByRole('heading', { name: 'Backlog' })).toBeTruthy(); // já Product Owner
});

test('no Portal de pedidos só o Administrador pode votar; a Product Owner vê os votos sem o botão ativo', async () => {
  const feature = { id: 'f1', title: 'Modo escuro', description: 'D', category: 'INTERFACE', tags: [], status: 'APROVADO', votes: 3, votedByMe: false, createdAt: new Date().toISOString() };
  for (const [role, canVote] of [['ADMIN', true], ['PRODUCT_OWNER', false]]) {
    const fetchMock = stubApi({
      'POST /api/auth/login': login(user(role, 'Pessoa')),
      'GET /api/features': respond(200, [feature]),
      'POST /api/features/f1/votes': respond(200, { featureId: 'f1', votes: 4, voted: true }),
    });
    const u = userEvent.setup();
    const { unmount } = render(<App />);
    await signIn(u);
    await u.click(await screen.findByRole('button', { name: 'Portal de pedidos' }));

    const vote = await screen.findByRole('button', { name: 'Votar em Modo escuro' });
    expect(vote.disabled).toBe(!canVote);
    if (canVote) {
      await u.click(vote);
      expect(fetchMock).toHaveBeenCalledWith('/api/features/f1/votes', expect.objectContaining({ method: 'POST' }));
    }
    unmount();
  }
});

test('o Administrador vê "Novo pedido" e "Os meus pedidos" na barra lateral e submete um pedido; os outros perfis não os veem', async () => {
  const fetchMock = stubApi({
    'POST /api/auth/login': login(user('ADMIN', 'Admin RoadFlow')),
    'POST /api/features': respond(201, { id: 'novo', title: 'Do admin' }),
  });
  const u = userEvent.setup();
  const { unmount } = render(<App />);
  await signIn(u);

  await u.click(await screen.findByRole('button', { name: 'Novo pedido' }));
  expect(screen.getByRole('heading', { name: 'Novo pedido' })).toBeTruthy();
  await u.type(screen.getByLabelText('Título'), 'Do admin');
  await u.type(screen.getByLabelText('Descrição'), 'Feito pelo Administrador');
  await u.click(screen.getByRole('button', { name: 'Submeter' }));
  expect(fetchMock).toHaveBeenCalledWith('/api/features', expect.objectContaining({ method: 'POST' }));
  expect(await screen.findByText('Obrigado! O seu pedido foi enviado.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Os meus pedidos' })).toBeTruthy();
  unmount();

  stubApi({ 'POST /api/auth/login': login(user('PRODUCT_OWNER', 'Sofia')) });
  render(<App />);
  await signIn(userEvent.setup());
  await screen.findByRole('heading', { name: 'Backlog' });
  expect(screen.queryByRole('button', { name: 'Novo pedido' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Os meus pedidos' })).toBeNull();
});

test('I-28: cada ecrã tem o seu endereço e o Retroceder do browser volta ao ecrã anterior', async () => {
  stubApi({ 'POST /api/auth/login': login(user('PRODUCT_OWNER', 'Sofia Almeida')) });
  const u = userEvent.setup();
  render(<App />);
  await signIn(u);
  await screen.findByRole('heading', { name: 'Backlog' });

  await u.click(screen.getByRole('button', { name: 'Milestones' }));
  expect(await screen.findByRole('heading', { name: 'Milestones' })).toBeTruthy();
  expect(window.location.hash).toBe('#/milestones');

  window.history.back();
  expect(await screen.findByRole('heading', { name: 'Backlog' })).toBeTruthy();
});

test('I-28: abrir a aplicação com um endereço abre esse ecrã, mas só se o perfil o puder abrir', async () => {
  window.history.replaceState(null, '', '/#/roadmap');
  stubApi({ 'GET /api/auth/me': respond(200, { user: user('SOFTWARE_DEVELOPER', 'Tiago Silva') }), 'GET /api/roadmap': respond(200, { sprints: [], features: [], dependencies: [] }) });
  const { unmount } = render(<App />);
  expect(await screen.findByRole('heading', { name: 'Roadmap' })).toBeTruthy();
  unmount();

  window.history.replaceState(null, '', '/#/sprint'); // o Sprint é só da Product Owner
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Backlog' })).toBeTruthy();
});

test('I-28: o detalhe do pedido tem endereço: recarregar abre o pedido e o Retroceder volta à lista', async () => {
  const feature = { id: 'f1', title: 'Modo escuro', description: 'Tema', status: 'APROVADO', category: 'INTERFACE', tags: [], votes: 0, createdAt: new Date().toISOString() };
  window.history.replaceState(null, '', '/#/backlog/pedido/f1');
  stubApi({ 'GET /api/auth/me': respond(200, { user: user('SOFTWARE_DEVELOPER', 'Tiago Silva') }), 'GET /api/features': respond(200, [feature]) });
  const u = userEvent.setup();
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Modo escuro' })).toBeTruthy();

  await u.click(screen.getByRole('button', { name: /Backlog/, current: 'page' }));
  expect(window.location.hash).toBe('#/backlog');
  window.history.back();
  expect(await screen.findByRole('heading', { name: 'Modo escuro' })).toBeTruthy();
});

test('I-28: Sair limpa o endereço, para a conta seguinte não abrir onde a anterior estava', async () => {
  stubApi({ 'POST /api/auth/login': login(user('PRODUCT_OWNER', 'Sofia Almeida')) });
  const u = userEvent.setup();
  render(<App />);
  await signIn(u);
  await u.click(await screen.findByRole('button', { name: 'Milestones' }));
  expect(window.location.hash).toBe('#/milestones');

  await u.click(screen.getByRole('button', { name: 'Menu de Sofia Almeida' }));
  await u.click(screen.getByRole('menuitem', { name: 'Terminar sessão' }));
  expect(window.location.hash).toBe('');
});

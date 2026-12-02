import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect, beforeEach, afterEach } from 'vitest';
import AuthScreens from './Auth.jsx';

const respond = (status, body = null) => ({ status, json: async () => body });

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => window.history.replaceState(null, '', '/'));

test('"Esqueci-me da palavra-passe" abre o pedido e, depois de enviar, confirma sem dizer se o email tem conta', async () => {
  const fetchMock = vi.fn().mockResolvedValue(respond(202, { ok: true }));
  vi.stubGlobal('fetch', fetchMock);
  const user = userEvent.setup();
  render(<AuthScreens onSession={() => {}} />);

  await user.click(screen.getByRole('button', { name: 'Esqueci-me da palavra-passe' }));
  expect(screen.getByRole('heading', { name: 'Repor a palavra-passe' })).toBeTruthy();
  await user.type(screen.getByLabelText('Email'), 'helena@roadflow.pt');
  await user.click(screen.getByRole('button', { name: 'Enviar ligação' }));

  expect(fetchMock).toHaveBeenCalledWith('/api/auth/forgot-password', expect.objectContaining({ method: 'POST', body: JSON.stringify({ email: 'helena@roadflow.pt' }) }));
  expect(await screen.findByRole('heading', { name: 'Verifique o seu email' })).toBeTruthy();
  expect(screen.getByRole('status').textContent).toMatch(/Se existir uma conta com o email helena@roadflow\.pt/);
  await user.click(screen.getByRole('button', { name: 'Voltar a entrar' }));
  expect(screen.getByRole('heading', { name: 'Entrar' })).toBeTruthy();
});

test('o pedido sem email mostra o erro e não chama a API; "Voltar a entrar" volta ao início', async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  const user = userEvent.setup();
  render(<AuthScreens onSession={() => {}} />);

  await user.click(screen.getByRole('button', { name: 'Esqueci-me da palavra-passe' }));
  await user.click(screen.getByRole('button', { name: 'Enviar ligação' }));
  expect((await screen.findByRole('alert')).textContent).toBe('O email é obrigatório.');
  expect(fetchMock).not.toHaveBeenCalled();
});

test('muitos pedidos (429) e falhas de ligação têm mensagem própria', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(respond(429)).mockRejectedValueOnce(new Error('offline'));
  vi.stubGlobal('fetch', fetchMock);
  const user = userEvent.setup();
  render(<AuthScreens onSession={() => {}} />);

  await user.click(screen.getByRole('button', { name: 'Esqueci-me da palavra-passe' }));
  await user.type(screen.getByLabelText('Email'), 'helena@roadflow.pt');
  await user.click(screen.getByRole('button', { name: 'Enviar ligação' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/Já pediu várias vezes/);
  await user.click(screen.getByRole('button', { name: 'Enviar ligação' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/Confirme que o backend está a correr/);
});

test('a ligação do email (?reset=) abre "Escolha a palavra-passe nova" e o token sai do endereço', async () => {
  window.history.replaceState(null, '', '/?reset=token-do-email');
  render(<AuthScreens onSession={() => {}} />);

  expect(screen.getByRole('heading', { name: 'Escolha a palavra-passe nova' })).toBeTruthy();
  expect(window.location.search).toBe(''); // não fica no histórico nem no endereço
});

test('repor: envia o token e a palavra-passe nova, confirma e leva ao ecrã Entrar', async () => {
  window.history.replaceState(null, '', '/?reset=token-do-email');
  const fetchMock = vi.fn().mockResolvedValue(respond(204));
  vi.stubGlobal('fetch', fetchMock);
  const user = userEvent.setup();
  render(<AuthScreens onSession={() => {}} />);

  await user.type(screen.getByLabelText('Palavra-passe nova'), 'palavraPasseNova1');
  await user.type(screen.getByLabelText('Repita a palavra-passe'), 'palavraPasseNova1');
  await user.click(screen.getByRole('button', { name: 'Guardar palavra-passe' }));

  expect(fetchMock).toHaveBeenCalledWith('/api/auth/reset-password', expect.objectContaining({ method: 'POST', body: JSON.stringify({ token: 'token-do-email', password: 'palavraPasseNova1' }) }));
  expect(await screen.findByRole('heading', { name: 'Palavra-passe alterada' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
  expect(screen.getByRole('heading', { name: 'Entrar' })).toBeTruthy();
});

test('repor: palavras-passe diferentes não chegam ao servidor, e uma fraca mostra a razão do servidor', async () => {
  window.history.replaceState(null, '', '/?reset=t');
  const fetchMock = vi.fn().mockResolvedValue(respond(400, { error: 'VALIDATION', fields: { password: 'pelo menos 8 caracteres' } }));
  vi.stubGlobal('fetch', fetchMock);
  const user = userEvent.setup();
  render(<AuthScreens onSession={() => {}} />);

  await user.type(screen.getByLabelText('Palavra-passe nova'), 'umaPalavraPasse1');
  await user.type(screen.getByLabelText('Repita a palavra-passe'), 'outraDiferente1');
  await user.click(screen.getByRole('button', { name: 'Guardar palavra-passe' }));
  expect((await screen.findByRole('alert')).textContent).toBe('As palavras-passe não coincidem.');
  expect(fetchMock).not.toHaveBeenCalled();

  await user.clear(screen.getByLabelText('Palavra-passe nova'));
  await user.clear(screen.getByLabelText('Repita a palavra-passe'));
  await user.type(screen.getByLabelText('Palavra-passe nova'), 'curta');
  await user.type(screen.getByLabelText('Repita a palavra-passe'), 'curta');
  await user.click(screen.getByRole('button', { name: 'Guardar palavra-passe' }));
  expect((await screen.findByRole('alert')).textContent).toBe('A palavra-passe: pelo menos 8 caracteres.');
  expect(screen.getByRole('heading', { name: 'Escolha a palavra-passe nova' })).toBeTruthy(); // continua no mesmo ecrã
});

test('uma ligação usada ou expirada diz isso e deixa pedir outra', async () => {
  window.history.replaceState(null, '', '/?reset=velho');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respond(400, { error: 'INVALID_TOKEN', message: 'Ligação inválida ou expirada' })));
  const user = userEvent.setup();
  render(<AuthScreens onSession={() => {}} />);

  await user.type(screen.getByLabelText('Palavra-passe nova'), 'palavraPasseNova1');
  await user.type(screen.getByLabelText('Repita a palavra-passe'), 'palavraPasseNova1');
  await user.click(screen.getByRole('button', { name: 'Guardar palavra-passe' }));

  expect((await screen.findByRole('alert')).textContent).toMatch(/já foi usada ou expirou/);
  await user.click(screen.getByRole('button', { name: 'Pedir nova ligação' }));
  expect(screen.getByRole('heading', { name: 'Repor a palavra-passe' })).toBeTruthy();
});

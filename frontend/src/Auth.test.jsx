import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect, beforeEach } from 'vitest';
import AuthScreens from './Auth.jsx';

const respond = (status, body) => ({ status, json: async () => body });
const session = { user: { id: 'u1', name: 'Sofia Almeida', email: 'sofia@roadflow.pt', role: 'PRODUCT_OWNER' } };

beforeEach(() => vi.unstubAllGlobals());

async function fillLogin(user, email = 'sofia@roadflow.pt', password = 'umaPalavraPasse') {
  await user.type(screen.getByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Palavra-passe'), password);
}

test('Entrar: com credenciais certas entrega a sessão e lembra a opção "Manter sessão iniciada"', async () => {
  const fetchMock = vi.fn().mockResolvedValue(respond(200, session));
  vi.stubGlobal('fetch', fetchMock);
  const onSession = vi.fn();
  const user = userEvent.setup();
  render(<AuthScreens onSession={onSession} />);

  await fillLogin(user);
  await user.click(screen.getByRole('button', { name: 'Entrar' }));

  expect(onSession).toHaveBeenCalledWith(session, true);
  expect(fetchMock).toHaveBeenCalledWith('/api/auth/login', expect.objectContaining({ method: 'POST', body: JSON.stringify({ email: 'sofia@roadflow.pt', password: 'umaPalavraPasse', remember: true }) }));
});

test('Entrar: sem "Manter sessão iniciada" a sessão não fica guardada', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respond(200, session)));
  const onSession = vi.fn();
  const user = userEvent.setup();
  render(<AuthScreens onSession={onSession} />);

  await fillLogin(user);
  await user.click(screen.getByLabelText('Manter sessão iniciada'));
  await user.click(screen.getByRole('button', { name: 'Entrar' }));

  expect(onSession).toHaveBeenCalledWith(session, false);
});

test('Entrar: credenciais erradas mostram uma mensagem e não entram', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respond(401, { error: 'INVALID_CREDENTIALS' })));
  const onSession = vi.fn();
  const user = userEvent.setup();
  render(<AuthScreens onSession={onSession} />);

  await fillLogin(user, 'sofia@roadflow.pt', 'errada-errada');
  await user.click(screen.getByRole('button', { name: 'Entrar' }));

  expect(await screen.findByText('Email ou palavra-passe incorretos.')).toBeTruthy();
  expect(onSession).not.toHaveBeenCalled();
});

test('Entrar: sem ligação à API mostra como resolver', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('failed')));
  const user = userEvent.setup();
  render(<AuthScreens onSession={vi.fn()} />);

  await fillLogin(user);
  await user.click(screen.getByRole('button', { name: 'Entrar' }));

  expect(await screen.findByText(/Não foi possível ligar à API/)).toBeTruthy();
});

test('"Mostrar" revela a palavra-passe e "Esconder" volta a escondê-la', async () => {
  const user = userEvent.setup();
  render(<AuthScreens onSession={vi.fn()} />);

  const field = screen.getByLabelText('Palavra-passe');
  expect(field.type).toBe('password');
  await user.click(screen.getByRole('button', { name: 'Mostrar' }));
  expect(field.type).toBe('text');
  await user.click(screen.getByRole('button', { name: 'Esconder' }));
  expect(field.type).toBe('password');
});

test('Criar conta: envia nome, email, palavra-passe e o perfil escolhido', async () => {
  const fetchMock = vi.fn().mockResolvedValue(respond(201, session));
  vi.stubGlobal('fetch', fetchMock);
  const onSession = vi.fn();
  const user = userEvent.setup();
  render(<AuthScreens onSession={onSession} />);

  await user.click(screen.getByRole('button', { name: 'Criar conta' }));
  expect(screen.getByLabelText('Cliente').checked).toBe(true); // perfil por omissão
  await user.type(screen.getByLabelText('Nome'), 'Sofia Almeida');
  await user.type(screen.getByLabelText('Email'), 'sofia@roadflow.pt');
  await user.type(screen.getByLabelText('Palavra-passe'), 'umaPalavraPasse');
  await user.click(screen.getByLabelText('Product Owner'));
  await user.click(screen.getByRole('button', { name: 'Criar conta' }));

  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ name: 'Sofia Almeida', email: 'sofia@roadflow.pt', password: 'umaPalavraPasse', role: 'PRODUCT_OWNER', remember: true });
  expect(onSession).toHaveBeenCalledWith(session, true);
});

test('Criar conta: mostra a dica dos 8 caracteres e os erros de cada campo', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respond(400, { error: 'VALIDATION', fields: { name: 'obrigatório', email: 'inválido', password: 'pelo menos 8 caracteres' } })));
  const user = userEvent.setup();
  render(<AuthScreens onSession={vi.fn()} />);

  await user.click(screen.getByRole('button', { name: 'Criar conta' }));
  expect(screen.getByText('Pelo menos 8 caracteres.')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Criar conta' }));

  expect(await screen.findByText('O nome é obrigatório.')).toBeTruthy();
  expect(screen.getByText('O email não é válido.')).toBeTruthy();
  expect(screen.getByText('A palavra-passe: pelo menos 8 caracteres.')).toBeTruthy();
});

test('Criar conta: um email já registado diz que já existe conta', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respond(409, { error: 'EMAIL_TAKEN' })));
  const user = userEvent.setup();
  render(<AuthScreens onSession={vi.fn()} />);

  await user.click(screen.getByRole('button', { name: 'Criar conta' }));
  await user.click(screen.getByRole('button', { name: 'Criar conta' }));

  expect(await screen.findByText('Já existe uma conta com este email.')).toBeTruthy();
});

test('"Já tem conta? Entrar" volta ao ecrã de entrada', async () => {
  const user = userEvent.setup();
  render(<AuthScreens onSession={vi.fn()} />);

  await user.click(screen.getByRole('button', { name: 'Criar conta' }));
  expect(screen.getByRole('heading', { name: 'Criar conta' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
  expect(screen.getByRole('heading', { name: 'Entrar' })).toBeTruthy();
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import FeatureComments from './FeatureComments.jsx';

const feature = { id: 'f1', title: 'Modo escuro', description: 'Tema escuro para uso noturno', status: 'EM_DESENVOLVIMENTO' };
const comment = (over) => ({ id: 'c1', featureId: 'f1', authorId: 'dev-tiago', text: 'Qual é o limite da API?', createdAt: '2026-11-10T10:00:00Z', ...over });
const ok = (body) => ({ status: 200, body });
const apiWith = (over = {}) => ({ listComments: vi.fn().mockResolvedValue(ok([])), addComment: vi.fn(), ...over });

test('mostra a funcionalidade e os comentários com o autor e o texto', async () => {
  const api = apiWith({
    listComments: vi.fn().mockResolvedValue(ok([comment(), comment({ id: 'c2', authorId: 'dev-sofia', text: '100 pedidos por minuto.' })])),
  });
  render(<FeatureComments api={api} feature={feature} onBack={() => {}} />);

  expect(await screen.findByText('Qual é o limite da API?')).toBeTruthy();
  expect(screen.getByText('Tiago')).toBeTruthy();
  expect(screen.getByText('Sofia')).toBeTruthy();
  expect(screen.getByText('Modo escuro')).toBeTruthy();
  expect(screen.getByText('Em desenvolvimento')).toBeTruthy();
  expect(api.listComments).toHaveBeenCalledWith('f1');
});

test('sem comentários mostra a indicação', async () => {
  render(<FeatureComments api={apiWith()} feature={feature} onBack={() => {}} />);
  expect(await screen.findByText('Ainda não há comentários.')).toBeTruthy();
});

test('US7 CA1: comentar guarda o texto, mostra o comentário e limpa a caixa', async () => {
  const user = userEvent.setup();
  const api = apiWith({
    listComments: vi.fn().mockResolvedValueOnce(ok([])).mockResolvedValueOnce(ok([comment()])),
    addComment: vi.fn().mockResolvedValue({ status: 201, body: comment() }),
  });
  render(<FeatureComments api={api} feature={feature} onBack={() => {}} />);

  await user.type(await screen.findByLabelText('Comentário'), 'Qual é o limite da API?');
  await user.click(screen.getByRole('button', { name: 'Comentar' }));

  expect(api.addComment).toHaveBeenCalledWith('f1', 'Qual é o limite da API?');
  expect(await screen.findByText('Tiago')).toBeTruthy();
  expect(screen.getByLabelText('Comentário').value).toBe('');
});

test('Ctrl + Enter também comenta', async () => {
  const user = userEvent.setup();
  const api = apiWith({ addComment: vi.fn().mockResolvedValue({ status: 201, body: comment() }) });
  render(<FeatureComments api={api} feature={feature} onBack={() => {}} />);

  await user.type(await screen.findByLabelText('Comentário'), 'Olá{Control>}{Enter}{/Control}');

  expect(api.addComment).toHaveBeenCalledWith('f1', 'Olá');
});

test('um comentário vazio mostra a mensagem de erro', async () => {
  const user = userEvent.setup();
  const api = apiWith({ addComment: vi.fn().mockResolvedValue({ status: 400, body: { error: 'VALIDATION', fields: { text: 'obrigatório' } } }) });
  render(<FeatureComments api={api} feature={feature} onBack={() => {}} />);

  await user.click(await screen.findByRole('button', { name: 'Comentar' }));

  expect(await screen.findByText('O comentário não pode estar vazio.')).toBeTruthy();
});

test('uma falha ao comentar mostra uma mensagem genérica', async () => {
  const user = userEvent.setup();
  const api = apiWith({ addComment: vi.fn().mockResolvedValue({ status: 500, body: null }) });
  render(<FeatureComments api={api} feature={feature} onBack={() => {}} />);

  await user.type(await screen.findByLabelText('Comentário'), 'Olá');
  await user.click(screen.getByRole('button', { name: 'Comentar' }));

  expect(await screen.findByText('Não foi possível comentar. Tente novamente.')).toBeTruthy();
});

test('o botão Voltar chama onBack', async () => {
  const user = userEvent.setup();
  const onBack = vi.fn();
  render(<FeatureComments api={apiWith()} feature={feature} onBack={onBack} />);

  await user.click(await screen.findByRole('button', { name: '← Voltar' }));

  expect(onBack).toHaveBeenCalledTimes(1);
});

test('erro ao carregar os comentários permite tentar de novo', async () => {
  const user = userEvent.setup();
  const api = apiWith({ listComments: vi.fn().mockResolvedValueOnce({ status: 500, body: null }).mockResolvedValue(ok([comment()])) });
  render(<FeatureComments api={api} feature={feature} onBack={() => {}} />);

  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));

  expect(await screen.findByText('Qual é o limite da API?')).toBeTruthy();
});

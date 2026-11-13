import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import ProductBacklog from './ProductBacklog.jsx';

const feature = (over) => ({
  id: 'a',
  title: 'Modo escuro',
  description: 'D',
  category: 'IDEA',
  status: 'EM_ANALISE',
  votes: 0,
  priorityScore: 0,
  effort: null,
  impact: null,
  createdAt: '2026-11-01T10:00:00Z',
  ...over,
});
const apiWith = (features, over = {}) => ({ listFeatures: vi.fn().mockResolvedValue({ status: 200, body: features }), ...over });
const button = (name) => screen.findByRole('button', { name });

test('a PO aprova um pedido em análise e os botões de decisão desaparecem', async () => {
  const user = userEvent.setup();
  const api = apiWith([feature()], { setStatus: vi.fn().mockResolvedValue({ status: 200, body: {} }) });
  render(<ProductBacklog api={api} />);

  await user.click(await button('Aprovar Modo escuro'));

  expect(api.setStatus).toHaveBeenCalledWith('a', 'APROVADO');
  expect(await screen.findByText('Aprovado')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Aprovar Modo escuro' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Rejeitar Modo escuro' })).toBeNull();
});

test('a PO rejeita um pedido em análise', async () => {
  const user = userEvent.setup();
  const api = apiWith([feature()], { setStatus: vi.fn().mockResolvedValue({ status: 200, body: {} }) });
  render(<ProductBacklog api={api} />);

  await user.click(await button('Rejeitar Modo escuro'));

  expect(api.setStatus).toHaveBeenCalledWith('a', 'REJEITADO');
  expect(await screen.findByText('Rejeitado')).toBeTruthy();
});

test('pedidos já decididos não têm botões de decisão', async () => {
  render(<ProductBacklog api={apiWith([feature({ status: 'APROVADO' })])} />);

  await screen.findByText('Aprovado');
  expect(screen.queryByRole('button', { name: /Aprovar|Rejeitar/ })).toBeNull();
});

test('uma decisão que falha mostra uma mensagem e mantém o estado', async () => {
  const user = userEvent.setup();
  const api = apiWith([feature()], { setStatus: vi.fn().mockResolvedValue({ status: 500, body: null }) });
  render(<ProductBacklog api={api} />);

  await user.click(await button('Aprovar Modo escuro'));

  expect(await screen.findByText('Não foi possível guardar a decisão. Tente novamente.')).toBeTruthy();
  expect(screen.getByText('Em análise')).toBeTruthy();
});

test('um pedido já decidido por outra pessoa (409) avisa para recarregar', async () => {
  const user = userEvent.setup();
  const api = apiWith([feature()], { setStatus: vi.fn().mockResolvedValue({ status: 409, body: { error: 'INVALID_STATE' } }) });
  render(<ProductBacklog api={api} />);

  await user.click(await button('Aprovar Modo escuro'));

  expect(await screen.findByText('Este pedido já foi decidido. Recarregue a página.')).toBeTruthy();
});

test('o botão de comentários abre o pedido', async () => {
  const user = userEvent.setup();
  const onOpenComments = vi.fn();
  render(<ProductBacklog api={apiWith([feature()])} onOpenComments={onOpenComments} />);

  await user.click(await button('Comentários de Modo escuro'));

  expect(onOpenComments).toHaveBeenCalledWith(expect.objectContaining({ id: 'a', title: 'Modo escuro' }));
});

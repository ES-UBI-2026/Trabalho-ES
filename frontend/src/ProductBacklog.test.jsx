import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import ProductBacklog from './ProductBacklog.jsx';

const feature = (over) => ({
  id: 'x',
  title: 'T',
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
const listing = (...features) => ({ listFeatures: vi.fn().mockResolvedValue({ status: 200, body: features }) });
// Títulos das linhas do corpo da tabela, pela ordem em que aparecem.
const titles = () => screen.getAllByRole('row').slice(1).map((row) => row.cells[1].textContent);
const aiButton = () => screen.findByRole('button', { name: /Sugerir prioridades/ });

test('antes de priorizar mostra os pedidos pela data, sem pontuação', async () => {
  const api = listing(
    feature({ id: 'a', title: 'Antigo', createdAt: '2026-10-01T10:00:00Z' }),
    feature({ id: 'b', title: 'Recente', createdAt: '2026-11-05T10:00:00Z', votes: 3 }),
  );
  render(<ProductBacklog api={api} />);

  await screen.findByText('Recente');
  expect(titles()).toEqual(['Recente', 'Antigo']);
  expect(screen.queryByText(/\/100/)).toBeNull();
});

test('US1 CA1: a IA reordena o backlog pela pontuação e mostra o resultado', async () => {
  const user = userEvent.setup();
  const api = {
    ...listing(
      feature({ id: 'a', title: 'Corrigir tooltip', category: 'BUG', createdAt: '2026-11-05T10:00:00Z' }),
      feature({ id: 'b', title: 'Webhook API', category: 'ENHANCEMENT', createdAt: '2026-11-01T10:00:00Z' }),
    ),
    prioritizeBacklog: vi.fn().mockResolvedValue({
      status: 200,
      body: {
        message: 'Backlog reordenado por IA',
        features: [
          feature({ id: 'b', title: 'Webhook API', category: 'ENHANCEMENT', priorityScore: 36, impact: 70, effort: 8 }),
          feature({ id: 'a', title: 'Corrigir tooltip', category: 'BUG', priorityScore: 24, impact: 40, effort: 2 }),
        ],
      },
    }),
  };
  render(<ProductBacklog api={api} />);
  await screen.findByText('Corrigir tooltip');
  expect(titles()).toEqual(['Corrigir tooltip', 'Webhook API']);

  await user.click(await aiButton());

  expect(api.prioritizeBacklog).toHaveBeenCalledTimes(1);
  expect(await screen.findByText(/Backlog reordenado pela IA: 2 pedidos/)).toBeTruthy();
  expect(titles()).toEqual(['Webhook API', 'Corrigir tooltip']);
  expect(screen.getByText('36/100')).toBeTruthy();
  expect(screen.getByText('70')).toBeTruthy();
});

test('US1 CA2: sem pedidos pendentes mostra a mensagem informativa', async () => {
  const user = userEvent.setup();
  const api = {
    ...listing(),
    prioritizeBacklog: vi.fn().mockResolvedValue({ status: 200, body: { message: 'Sem dados suficientes para análise', features: [] } }),
  };
  render(<ProductBacklog api={api} />);

  expect(await screen.findByText('Ainda não há pedidos.')).toBeTruthy();
  await user.click(await aiButton());

  expect(await screen.findByText('Sem dados suficientes para análise')).toBeTruthy();
});

test('uma falha ao priorizar mostra uma mensagem e deixa tentar de novo', async () => {
  const user = userEvent.setup();
  const api = {
    ...listing(feature({ id: 'a', title: 'Bug' })),
    prioritizeBacklog: vi.fn().mockResolvedValue({ status: 500, body: null }),
  };
  render(<ProductBacklog api={api} />);

  await user.click(await aiButton());

  expect(await screen.findByText('Não foi possível priorizar o backlog. Tente novamente.')).toBeTruthy();
  expect((await aiButton()).disabled).toBe(false);
});

test('erro ao carregar o backlog mostra a mensagem e permite tentar de novo', async () => {
  const user = userEvent.setup();
  const api = {
    listFeatures: vi.fn().mockResolvedValueOnce({ status: 500, body: null }).mockResolvedValueOnce({ status: 200, body: [feature({ id: 'a', title: 'Bug' })] }),
  };
  render(<ProductBacklog api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));

  expect(await screen.findByText('Bug')).toBeTruthy();
  expect(api.listFeatures).toHaveBeenCalledTimes(2);
});

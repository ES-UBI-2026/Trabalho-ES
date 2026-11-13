import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import DeveloperFeatures from './DeveloperFeatures.jsx';

const feature = (over) => ({ id: 'x', title: 'T', description: 'D', category: 'INTERFACE', tags: [], status: 'EM_ANALISE', ...over });
const apiWith = (body) => ({ listFeatures: vi.fn().mockResolvedValue({ status: 200, body }) });

test('lista os pedidos com o estado e abre o detalhe de cada um', async () => {
  const user = userEvent.setup();
  const onOpen = vi.fn();
  const f = feature({ id: 'a', title: 'Modo escuro', status: 'APROVADO' });
  render(<DeveloperFeatures api={apiWith([f])} onOpen={onOpen} />);

  expect(await screen.findByText('Aprovado')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Abrir Modo escuro' }));
  expect(onOpen).toHaveBeenCalledWith(f);
});

test('a pesquisa filtra e, sem resultados, permite limpar', async () => {
  const user = userEvent.setup();
  const onQuery = vi.fn();
  render(<DeveloperFeatures api={apiWith([feature({ id: 'a', title: 'Modo escuro' })])} query="slack" onQuery={onQuery} />);

  expect(await screen.findByText('Nada encontrado para “slack”')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
  expect(onQuery).toHaveBeenCalledWith('');
});

test('sem pedidos mostra o estado vazio', async () => {
  render(<DeveloperFeatures api={apiWith([])} />);
  expect(await screen.findByText('Ainda não há pedidos.')).toBeTruthy();
});

test('erro ao carregar permite tentar de novo', async () => {
  const user = userEvent.setup();
  const api = { listFeatures: vi.fn().mockResolvedValueOnce({ status: 500, body: null }).mockResolvedValueOnce({ status: 200, body: [feature({ id: 'a', title: 'Modo escuro' })] }) };
  render(<DeveloperFeatures api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByText('Modo escuro')).toBeTruthy();
});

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

test('I-29: com utilizador, o filtro "Os meus" vem ligado por omissão e "Todos" mostra os restantes', async () => {
  const user = userEvent.setup();
  const tiago = { id: 'dev-1', name: 'Tiago Silva', role: 'SOFTWARE_DEVELOPER' };
  const items = [
    feature({ id: 'a', title: 'Atribuído a mim', assigneeId: 'dev-1', status: 'EM_DESENVOLVIMENTO' }),
    feature({ id: 'b', title: 'De outro developer', assigneeId: 'dev-2', status: 'EM_DESENVOLVIMENTO' }),
    feature({ id: 'c', title: 'Por atribuir', assigneeId: null, status: 'APROVADO' }),
  ];
  render(<DeveloperFeatures api={apiWith(items)} user={tiago} onOpen={() => {}} />);

  expect(await screen.findByText('Atribuído a mim')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Os meus' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.queryByText('De outro developer')).toBeNull();
  expect(screen.queryByText('Por atribuir')).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Todos' }));
  expect(screen.getByText('De outro developer')).toBeTruthy();
  expect(screen.getByText('Por atribuir')).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Os meus' }));
  expect(screen.queryByText('De outro developer')).toBeNull();
});

test('I-29: quando não tem pedidos atribuídos mostra estado vazio com botão "Ver todos"', async () => {
  const user = userEvent.setup();
  const tiago = { id: 'dev-1', name: 'Tiago Silva', role: 'SOFTWARE_DEVELOPER' };
  render(<DeveloperFeatures api={apiWith([feature({ id: 'b', title: 'De outro', assigneeId: 'dev-2' })])} user={tiago} onOpen={() => {}} />);

  expect(await screen.findByText('Ainda não tem pedidos atribuídos.')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Ver todos' }));
  expect(await screen.findByText('De outro')).toBeTruthy();
});

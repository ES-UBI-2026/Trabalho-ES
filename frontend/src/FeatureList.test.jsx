import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import FeatureList from './FeatureList.jsx';

const feature = (over) => ({
  id: 'x',
  title: 'T',
  description: 'D',
  status: 'EM_ANALISE',
  votes: 0,
  votedByMe: false,
  createdAt: '2026-11-01T10:00:00Z',
  ...over,
});
const titles = () => screen.getAllByRole('listitem').map((li) => within(li).getByText(/^(Modo escuro|Autenticação 2FA|Exportar PDF|Filtros guardados)$/).textContent);
const listApi = (body) => ({ listFeatures: vi.fn().mockResolvedValue({ status: 200, body }) });

test('mostra os pedidos por ordem de votos, com o estado em português', async () => {
  render(
    <FeatureList
      api={listApi([
        feature({ id: 'a', title: 'Exportar PDF', votes: 5 }),
        feature({ id: 'b', title: 'Modo escuro', votes: 128, status: 'APROVADO' }),
        feature({ id: 'c', title: 'Autenticação 2FA', votes: 55 }),
      ])}
    />,
  );

  expect(await screen.findByText('Aprovado')).toBeTruthy();
  expect(titles()).toEqual(['Modo escuro', 'Autenticação 2FA', 'Exportar PDF']);
});

test('"Recentes" ordena pela data e "Aprovados" mostra só os aprovados', async () => {
  const user = userEvent.setup();
  render(
    <FeatureList
      api={listApi([
        feature({ id: 'a', title: 'Exportar PDF', votes: 5, createdAt: '2026-11-03T10:00:00Z' }),
        feature({ id: 'b', title: 'Modo escuro', votes: 128, status: 'APROVADO', createdAt: '2026-11-01T10:00:00Z' }),
        feature({ id: 'c', title: 'Autenticação 2FA', votes: 55, createdAt: '2026-11-02T10:00:00Z' }),
      ])}
    />,
  );

  await user.click(await screen.findByRole('button', { name: 'Recentes' }));
  expect(titles()).toEqual(['Exportar PDF', 'Autenticação 2FA', 'Modo escuro']);

  await user.click(screen.getByRole('button', { name: 'Aprovados' }));
  expect(titles()).toEqual(['Modo escuro']);
});

test('US5 CA1 e CA2: votar atualiza o contador e votar de novo retira o voto', async () => {
  const user = userEvent.setup();
  const api = {
    ...listApi([feature({ id: 'a', title: 'Modo escuro', votes: 3 })]),
    vote: vi.fn().mockResolvedValueOnce({ status: 200, body: { votes: 4, voted: true } }).mockResolvedValueOnce({ status: 200, body: { votes: 3, voted: false } }),
  };
  render(<FeatureList api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Votar em Modo escuro' }));
  const voted = await screen.findByRole('button', { name: 'Retirar voto de Modo escuro' });
  expect(voted.textContent).toContain('4');
  expect(voted.getAttribute('aria-pressed')).toBe('true');
  expect(api.vote).toHaveBeenCalledWith('a');

  await user.click(voted);
  const removed = await screen.findByRole('button', { name: 'Votar em Modo escuro' });
  expect(removed.textContent).toContain('3');
});

test('os pedidos rejeitados não aparecem na lista pública', async () => {
  render(<FeatureList api={listApi([feature({ id: 'a', title: 'Modo escuro' }), feature({ id: 'b', title: 'Exportar PDF', status: 'REJEITADO' })])} />);

  expect(await screen.findByText('Modo escuro')).toBeTruthy();
  expect(screen.queryByText('Exportar PDF')).toBeNull();
});

test('sem canVote (perfis que não votam) o botão mostra os votos mas está desativado', async () => {
  render(<FeatureList api={listApi([feature({ id: 'a', title: 'Modo escuro', votes: 7 })])} canVote={false} title="Portal de pedidos" />);

  const button = await screen.findByRole('button', { name: 'Votar em Modo escuro' });
  expect(button.disabled).toBe(true);
  expect(button.textContent).toContain('7');
  expect(screen.getByRole('heading', { name: 'Portal de pedidos' })).toBeTruthy();
});

test('uma falha ao votar mostra uma mensagem', async () => {
  const user = userEvent.setup();
  const api = { ...listApi([feature({ id: 'a', title: 'Modo escuro' })]), vote: vi.fn().mockResolvedValue({ status: 500, body: null }) };
  render(<FeatureList api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Votar em Modo escuro' }));
  expect(await screen.findByText('Não foi possível registar o voto. Tente novamente.')).toBeTruthy();
});

test('a pesquisa filtra pelo título e "Limpar filtros" repõe a lista', async () => {
  const user = userEvent.setup();
  const onQuery = vi.fn();
  const api = listApi([feature({ id: 'a', title: 'Modo escuro' })]);
  const { rerender } = render(<FeatureList api={api} searchBox query="" onQuery={onQuery} />);

  await screen.findByText('Modo escuro');
  await user.type(screen.getByLabelText('Pesquisar pedidos'), 'a');
  expect(onQuery).toHaveBeenCalledWith('a');

  rerender(<FeatureList api={api} searchBox query="modo claro" onQuery={onQuery} />);
  expect(screen.getByText('Nada encontrado para “modo claro”')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
  expect(onQuery).toHaveBeenLastCalledWith('');
});

test('a pesquisa ignora maiúsculas e acentos', async () => {
  render(<FeatureList api={listApi([feature({ id: 'a', title: 'Autenticação 2FA' }), feature({ id: 'b', title: 'Exportar PDF' })])} query="AUTENTICACAO" />);

  expect(await screen.findByText('Autenticação 2FA')).toBeTruthy();
  expect(screen.queryByText('Exportar PDF')).toBeNull();
});

test('sem pedidos mostra o estado vazio', async () => {
  render(<FeatureList api={listApi([])} />);
  expect(await screen.findByText('Ainda não há pedidos.')).toBeTruthy();
});

test('erro ao carregar mostra a mensagem e permite tentar de novo', async () => {
  const user = userEvent.setup();
  const api = {
    listFeatures: vi.fn().mockResolvedValueOnce({ status: 500, body: null }).mockResolvedValueOnce({ status: 200, body: [feature({ id: 'a', title: 'Modo escuro' })] }),
  };
  render(<FeatureList api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByText('Modo escuro')).toBeTruthy();
  expect(api.listFeatures).toHaveBeenCalledTimes(2);
});

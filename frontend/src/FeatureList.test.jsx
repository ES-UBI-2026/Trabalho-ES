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
const titles = () => screen.getAllByRole('listitem').map((li) => within(li).getByText(/^(Modo escuro|Autenticação 2FA|Exportar PDF)$/).textContent);

test('mostra os pedidos por ordem de votos, com o estado em português', async () => {
  const api = {
    listFeatures: vi.fn().mockResolvedValue({
      status: 200,
      body: [
        feature({ id: 'a', title: 'Exportar PDF', votes: 5 }),
        feature({ id: 'b', title: 'Modo escuro', votes: 128, status: 'APROVADO' }),
        feature({ id: 'c', title: 'Autenticação 2FA', votes: 55 }),
      ],
    }),
  };
  render(<FeatureList api={api} />);

  expect(await screen.findByText('Aprovado')).toBeTruthy();
  expect(titles()).toEqual(['Modo escuro', 'Autenticação 2FA', 'Exportar PDF']);
});

test('US5 CA1 e CA2: votar atualiza o contador e votar de novo retira o voto', async () => {
  const user = userEvent.setup();
  const api = {
    listFeatures: vi.fn().mockResolvedValue({ status: 200, body: [feature({ id: 'a', title: 'Modo escuro', votes: 3 })] }),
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

test('um pedido rejeitado mostra os votos mas não deixa votar', async () => {
  const api = {
    listFeatures: vi.fn().mockResolvedValue({
      status: 200,
      body: [feature({ id: 'a', title: 'Modo escuro', votes: 2, status: 'REJEITADO' }), feature({ id: 'b', title: 'Exportar PDF' })],
    }),
  };
  render(<FeatureList api={api} />);

  expect((await screen.findByRole('button', { name: 'Votar em Modo escuro' })).disabled).toBe(true);
  expect(screen.getByRole('button', { name: 'Votar em Exportar PDF' }).disabled).toBe(false);
});

test('uma falha ao votar mostra uma mensagem', async () => {
  const user = userEvent.setup();
  const api = {
    listFeatures: vi.fn().mockResolvedValue({ status: 200, body: [feature({ id: 'a', title: 'Modo escuro' })] }),
    vote: vi.fn().mockResolvedValue({ status: 500, body: null }),
  };
  render(<FeatureList api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Votar em Modo escuro' }));
  expect(await screen.findByText('Não foi possível registar o voto. Tente novamente.')).toBeTruthy();
});

test('sem pedidos mostra o estado vazio', async () => {
  render(<FeatureList api={{ listFeatures: vi.fn().mockResolvedValue({ status: 200, body: [] }) }} />);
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

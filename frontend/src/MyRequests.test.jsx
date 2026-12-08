import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import MyRequests from './MyRequests.jsx';

const NOW = new Date('2026-11-13T12:00:00Z');
const feature = (over) => ({ id: 'x', title: 'T', description: 'D', status: 'EM_ANALISE', votes: 0, mine: true, milestoneId: null, decisionNote: null, createdAt: '2026-11-13T09:00:00Z', ...over });
const apiWith = (features, milestones = []) => ({
  listFeatures: vi.fn().mockResolvedValue({ status: 200, body: features }),
  listMilestones: vi.fn().mockResolvedValue({ status: 200, body: milestones }),
});

test('mostra só os meus pedidos, com o estado, há quanto tempo, os votos e a release prevista', async () => {
  const api = apiWith(
    [
      feature({ id: 'a', title: 'Modo escuro', status: 'APROVADO', votes: 128, milestoneId: 'm1', createdAt: '2026-11-11T12:00:00Z' }),
      feature({ id: 'b', title: 'Atalhos de teclado', votes: 12, createdAt: '2026-11-08T12:00:00Z' }),
      feature({ id: 'c', title: 'Pedido de outra pessoa', mine: false }),
    ],
    [{ id: 'm1', title: 'Release 1.2' }],
  );
  render(<MyRequests api={api} now={NOW} />);

  expect(await screen.findByText('Há 2 dias · 128 votos · previsto para a Release 1.2')).toBeTruthy();
  expect(screen.getByText('Aprovado')).toBeTruthy();
  expect(screen.getByText('Há 5 dias · 12 votos')).toBeTruthy();
  expect(screen.getByText('Em análise')).toBeTruthy();
  expect(screen.queryByText('Pedido de outra pessoa')).toBeNull();
});

test('um pedido rejeitado mostra o motivo que a Product Owner deixou', async () => {
  render(<MyRequests api={apiWith([feature({ title: 'Exportar para Excel', status: 'REJEITADO', decisionNote: 'Fora do âmbito desta versão' })])} now={NOW} />);

  expect(await screen.findByText('Fora do âmbito desta versão')).toBeTruthy();
  expect(screen.getByText('Rejeitado')).toBeTruthy();
});

test('o singular de "1 voto" e a falta de release não deixam texto a mais', async () => {
  render(<MyRequests api={apiWith([feature({ votes: 1, createdAt: '2026-11-13T11:59:00Z' })])} now={NOW} />);
  expect(await screen.findByText('Há 1 min · 1 voto')).toBeTruthy();
});

test('se as milestones falharem, o pedido aparece na mesma, sem a release', async () => {
  const api = { listFeatures: vi.fn().mockResolvedValue({ status: 200, body: [feature({ votes: 3, milestoneId: 'm1', createdAt: '2026-11-12T12:00:00Z' })] }), listMilestones: vi.fn().mockResolvedValue({ status: 500, body: null }) };
  render(<MyRequests api={api} now={NOW} />);
  expect(await screen.findByText('Há 1 dia · 3 votos')).toBeTruthy();
});

test('sem pedidos diz que ainda não submeteu, e "Novo pedido" leva ao formulário', async () => {
  const user = userEvent.setup();
  const onNew = vi.fn();
  render(<MyRequests api={apiWith([feature({ mine: false })])} onNew={onNew} now={NOW} />);

  expect(await screen.findByText('Ainda não submeteu pedidos.')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Novo pedido' }));
  expect(onNew).toHaveBeenCalled();
});

test('erro ao carregar permite tentar de novo', async () => {
  const user = userEvent.setup();
  const api = {
    listFeatures: vi.fn().mockResolvedValueOnce({ status: 500, body: null }).mockResolvedValueOnce({ status: 200, body: [feature({ title: 'Modo escuro' })] }),
    listMilestones: vi.fn().mockResolvedValue({ status: 200, body: [] }),
  };
  render(<MyRequests api={api} now={NOW} />);

  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByText('Modo escuro')).toBeTruthy();
});

test('mostra a ligação para o anexo do pedido', async () => {
  const api = {
    listFeatures: vi.fn().mockResolvedValue({ status: 200, body: [{ id: 'f1', title: 'Com anexo', status: 'EM_ANALISE', votes: 0, mine: true, createdAt: new Date().toISOString(), attachment: { name: 'ecra.png', type: 'image/png', size: 2048 } }] }),
    listMilestones: vi.fn().mockResolvedValue({ status: 200, body: [] }),
  };
  render(<MyRequests api={api} />);
  const link = await screen.findByRole('link', { name: 'ecra.png' });
  expect(link.getAttribute('href')).toBe('/api/features/f1/attachment');
});

test('I-04: mostra o botão Editar só em pedidos EM_ANALISE e guarda alterações pelo formulário preenchido', async () => {
  const user = userEvent.setup();
  const editFeature = vi.fn().mockResolvedValue({
    status: 200,
    body: { id: 'a', title: 'Modo escuro v2', description: 'Tema atualizado', category: 'SECURITY', tags: ['UI'] },
  });
  const api = {
    ...apiWith([
      feature({ id: 'a', title: 'Modo escuro', description: 'Tema antigo', category: 'INTERFACE', tags: [], status: 'EM_ANALISE' }),
      feature({ id: 'b', title: 'Já aprovado', status: 'APROVADO' }),
    ]),
    editFeature,
  };
  render(<MyRequests api={api} now={NOW} />);

  await screen.findByText('Modo escuro');
  expect(screen.queryByRole('button', { name: 'Editar Já aprovado' })).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Editar Modo escuro' }));
  const titleInput = screen.getByLabelText('Título');
  expect(titleInput.value).toBe('Modo escuro');
  expect(screen.getByLabelText('Descrição').value).toBe('Tema antigo');

  await user.clear(titleInput);
  await user.type(titleInput, 'Modo escuro v2');
  await user.clear(screen.getByLabelText('Descrição'));
  await user.type(screen.getByLabelText('Descrição'), 'Tema atualizado');
  await user.selectOptions(screen.getByLabelText('Categoria'), 'SECURITY');
  await user.click(screen.getByLabelText('UI'));
  await user.click(screen.getByRole('button', { name: 'Guardar alterações' }));

  expect(editFeature).toHaveBeenCalledWith(
    'a',
    { title: 'Modo escuro v2', description: 'Tema atualizado', category: 'SECURITY', tags: ['UI'] },
    { confirm: false },
  );
  expect(await screen.findByText('Modo escuro v2')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Editar pedido' })).toBeNull();
});

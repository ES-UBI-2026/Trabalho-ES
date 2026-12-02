import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import ProductBacklog from './ProductBacklog.jsx';

const feature = (over) => ({
  id: 'x',
  title: 'T',
  description: 'D',
  category: 'INTERFACE',
  tags: [],
  status: 'EM_ANALISE',
  votes: 0,
  priorityScore: 0,
  impact: null,
  effort: null,
  createdAt: '2026-11-01T10:00:00Z',
  ...over,
});
const apiWith = (features, extra = {}) => ({ listFeatures: vi.fn().mockResolvedValue({ status: 200, body: features }), ...extra });
const rowOf = (title) => screen.getByRole('button', { name: `Abrir ${title}` }).closest('tr');
const order = () => screen.getAllByRole('row').slice(1).map((r) => r.querySelector('td.title button').textContent);

test('mostra cada pedido com a categoria, as tags e o impacto e o esforço em níveis', async () => {
  const api = apiWith([feature({ id: 'a', title: 'Modo escuro', category: 'INTERFACE', tags: ['UI'], impact: 80, effort: 3, votes: 128, status: 'APROVADO' })]);
  render(<ProductBacklog api={api} />);

  const row = within(await screen.findByRole('row', { name: /Modo escuro/ }));
  expect(row.getByText('Interface · UI')).toBeTruthy();
  expect(row.getByText('Alto')).toBeTruthy(); // impacto 80
  expect(row.getByText('Baixo')).toBeTruthy(); // esforço 3
  expect(row.getByText('128')).toBeTruthy();
  expect(row.getByText('Aprovado')).toBeTruthy();
  expect(screen.getByText('1 pedido')).toBeTruthy();
});

test('sem pedidos mostra o estado vazio', async () => {
  render(<ProductBacklog api={apiWith([])} />);
  expect(await screen.findByText('Ainda não há pedidos')).toBeTruthy();
});

test('erro ao carregar mostra a mensagem e permite tentar de novo', async () => {
  const user = userEvent.setup();
  const api = { listFeatures: vi.fn().mockResolvedValueOnce({ status: 500, body: null }).mockResolvedValueOnce({ status: 200, body: [feature({ id: 'a', title: 'Modo escuro' })] }) };
  render(<ProductBacklog api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByRole('button', { name: 'Abrir Modo escuro' })).toBeTruthy();
});

test('US1 CA1: "Sugerir ordem" mostra a sugestão, com as subidas e descidas, sem a aplicar', async () => {
  const user = userEvent.setup();
  const older = feature({ id: 'a', title: 'Autenticação 2FA', createdAt: '2026-11-01T10:00:00Z' });
  const newer = feature({ id: 'b', title: 'Modo escuro', createdAt: '2026-11-02T10:00:00Z' });
  const api = apiWith([older, newer], {
    prioritizeBacklog: vi.fn().mockResolvedValue({
      status: 200,
      body: { applied: false, features: [{ ...older, impact: 80, effort: 5, priorityScore: 46 }, { ...newer, impact: 70, effort: 3, priorityScore: 42 }] },
    }),
  });
  render(<ProductBacklog api={api} />);

  await screen.findByRole('button', { name: 'Abrir Modo escuro' });
  expect(order()).toEqual(['Modo escuro', 'Autenticação 2FA']); // sem pontuação: a mais recente primeiro

  await user.click(screen.getByRole('button', { name: 'Sugerir ordem' }));

  expect(api.prioritizeBacklog).toHaveBeenCalledWith({ apply: false });
  expect(await screen.findByText('Ordem sugerida por impacto, esforço e votos. Ainda não foi aplicada.')).toBeTruthy();
  expect(order()).toEqual(['Autenticação 2FA', 'Modo escuro']);
  expect(within(rowOf('Autenticação 2FA')).getByLabelText('sobe 1')).toBeTruthy();
  expect(within(rowOf('Modo escuro')).getByLabelText('desce 1')).toBeTruthy();
  expect(within(rowOf('Autenticação 2FA')).getByText('Alto')).toBeTruthy(); // o impacto vem da sugestão
});

test('"Aplicar" grava a ordem sugerida e tira o aviso', async () => {
  const user = userEvent.setup();
  const a = feature({ id: 'a', title: 'Autenticação 2FA' });
  const ranked = [{ ...a, impact: 80, effort: 5, priorityScore: 46 }];
  const api = apiWith([a], { prioritizeBacklog: vi.fn().mockResolvedValue({ status: 200, body: { applied: true, features: ranked } }) });
  render(<ProductBacklog api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Sugerir ordem' }));
  await user.click(await screen.findByRole('button', { name: 'Aplicar' }));

  expect(api.prioritizeBacklog).toHaveBeenLastCalledWith({ apply: true });
  expect(await screen.findByText(/Ordem aplicada: 1 pedidos/)).toBeTruthy();
  expect(screen.queryByText(/Ainda não foi aplicada/)).toBeNull();
  expect(within(rowOf('Autenticação 2FA')).getByText('Alto')).toBeTruthy();
});

test('"Descartar" deita fora a sugestão sem gravar nada', async () => {
  const user = userEvent.setup();
  const a = feature({ id: 'a', title: 'Autenticação 2FA' });
  const api = apiWith([a], { prioritizeBacklog: vi.fn().mockResolvedValue({ status: 200, body: { applied: false, features: [{ ...a, impact: 80, effort: 5, priorityScore: 46 }] } }) });
  render(<ProductBacklog api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Sugerir ordem' }));
  await user.click(await screen.findByRole('button', { name: 'Descartar' }));

  expect(screen.queryByText(/Ainda não foi aplicada/)).toBeNull();
  expect(api.prioritizeBacklog).toHaveBeenCalledTimes(1);
  expect(within(rowOf('Autenticação 2FA')).getAllByText('—').length).toBe(2); // impacto e esforço continuam por definir
});

test('US1 CA2: sem pedidos pendentes mostra a mensagem informativa', async () => {
  const user = userEvent.setup();
  const api = apiWith([feature({ id: 'a', title: 'Em curso', status: 'EM_DESENVOLVIMENTO' })], {
    prioritizeBacklog: vi.fn().mockResolvedValue({ status: 200, body: { message: 'Sem dados suficientes para análise', applied: false, features: [] } }),
  });
  render(<ProductBacklog api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Sugerir ordem' }));
  expect(await screen.findByText('Sem dados suficientes para análise')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Aplicar' })).toBeNull();
});

test('uma falha ao sugerir a ordem mostra uma mensagem', async () => {
  const user = userEvent.setup();
  const api = apiWith([feature({ id: 'a', title: 'Modo escuro' })], { prioritizeBacklog: vi.fn().mockResolvedValue({ status: 500, body: null }) });
  render(<ProductBacklog api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Sugerir ordem' }));
  expect(await screen.findByText('Não foi possível priorizar o backlog. Tente novamente.')).toBeTruthy();
});

test('Aprovar muda o estado do pedido e tira os botões de decisão', async () => {
  const user = userEvent.setup();
  const api = apiWith([feature({ id: 'a', title: 'Modo escuro' })], { setStatus: vi.fn().mockResolvedValue({ status: 200, body: { decisionNote: null } }) });
  render(<ProductBacklog api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Aprovar Modo escuro' }));

  expect(api.setStatus).toHaveBeenCalledWith('a', 'APROVADO', undefined);
  expect(await within(rowOf('Modo escuro')).findByText('Aprovado')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Aprovar Modo escuro' })).toBeNull();
});

test('Rejeitar pede o motivo (opcional) e envia-o', async () => {
  const user = userEvent.setup();
  const api = apiWith([feature({ id: 'a', title: 'Exportar para Excel' })], { setStatus: vi.fn().mockResolvedValue({ status: 200, body: { decisionNote: 'Fora do âmbito desta versão' } }) });
  render(<ProductBacklog api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Rejeitar Exportar para Excel' }));
  await user.type(screen.getByLabelText('Motivo da rejeição de Exportar para Excel'), 'Fora do âmbito desta versão');
  await user.click(screen.getByRole('button', { name: 'Confirmar rejeição' }));

  expect(api.setStatus).toHaveBeenCalledWith('a', 'REJEITADO', 'Fora do âmbito desta versão');
  expect(await within(rowOf('Exportar para Excel')).findByText('Rejeitado')).toBeTruthy();
});

test('cancelar a rejeição não decide nada', async () => {
  const user = userEvent.setup();
  const api = apiWith([feature({ id: 'a', title: 'Modo escuro' })], { setStatus: vi.fn() });
  render(<ProductBacklog api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Rejeitar Modo escuro' }));
  await user.click(screen.getByRole('button', { name: 'Cancelar' }));

  expect(api.setStatus).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Aprovar Modo escuro' })).toBeTruthy();
});

test('um pedido já decidido (409) avisa para recarregar', async () => {
  const user = userEvent.setup();
  const api = apiWith([feature({ id: 'a', title: 'Modo escuro' })], { setStatus: vi.fn().mockResolvedValue({ status: 409, body: { error: 'INVALID_STATE' } }) });
  render(<ProductBacklog api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Aprovar Modo escuro' }));
  expect(await screen.findByText('Este pedido já foi decidido. Recarregue a página.')).toBeTruthy();
});

test('só os pedidos em análise têm botões de decisão', async () => {
  render(<ProductBacklog api={apiWith([feature({ id: 'a', title: 'Aprovado já', status: 'APROVADO' }), feature({ id: 'b', title: 'Em análise', status: 'EM_ANALISE' })])} />);

  await screen.findByRole('button', { name: 'Abrir Aprovado já' });
  expect(screen.queryByRole('button', { name: 'Aprovar Aprovado já' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Aprovar Em análise' })).toBeTruthy();
});

test('os filtros de estado, categoria e tag reduzem a tabela, e "Limpar filtros" repõe-na', async () => {
  const user = userEvent.setup();
  render(
    <ProductBacklog
      api={apiWith([
        feature({ id: 'a', title: 'Modo escuro', category: 'INTERFACE', tags: ['UI'], status: 'APROVADO' }),
        feature({ id: 'b', title: 'Autenticação 2FA', category: 'SECURITY', status: 'EM_ANALISE' }),
        feature({ id: 'c', title: 'Exportar PDF', category: 'REPORTS', status: 'EM_ANALISE' }),
      ])}
    />,
  );

  await screen.findByRole('button', { name: 'Abrir Modo escuro' });
  await user.selectOptions(screen.getByLabelText('Filtrar por estado'), 'EM_ANALISE');
  expect(order().sort()).toEqual(['Autenticação 2FA', 'Exportar PDF']);
  expect(screen.getByText('2 pedidos de 3')).toBeTruthy();

  await user.selectOptions(screen.getByLabelText('Filtrar por categoria'), 'SECURITY');
  expect(order()).toEqual(['Autenticação 2FA']);

  await user.selectOptions(screen.getByLabelText('Filtrar por tag'), 'UI'); // nenhuma segurança em análise tem a tag UI
  expect(screen.getByText('Nenhum pedido com estes filtros.')).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
  expect(order().length).toBe(3);
});

test('a pesquisa sem resultados diz o que se procurou', async () => {
  const onQuery = vi.fn();
  render(<ProductBacklog api={apiWith([feature({ id: 'a', title: 'Modo escuro' })])} query="modo claro" onQuery={onQuery} />);

  expect(await screen.findByText('Nada encontrado para “modo claro”')).toBeTruthy();
  await userEvent.setup().click(screen.getByRole('button', { name: 'Limpar filtros' }));
  expect(onQuery).toHaveBeenCalledWith('');
});

test('clicar no título abre o detalhe do pedido', async () => {
  const user = userEvent.setup();
  const onOpen = vi.fn();
  const f = feature({ id: 'a', title: 'Modo escuro' });
  render(<ProductBacklog api={apiWith([f])} onOpen={onOpen} />);

  await user.click(await screen.findByRole('button', { name: 'Abrir Modo escuro' }));
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'a', title: 'Modo escuro' }));
});

test('US1 CA3: a PO fixa a prioridade de um pedido, que sobe na lista e fica marcada como manual', async () => {
  const setPriority = vi.fn().mockResolvedValue({ status: 200, body: {} });
  const api = apiWith([feature({ id: 'a', title: 'Alta', priorityScore: 80 }), feature({ id: 'b', title: 'Baixa', priorityScore: 10 })], { setPriority });
  const user = userEvent.setup();
  render(<ProductBacklog api={api} />);
  await screen.findByRole('button', { name: 'Abrir Alta' });
  expect(order()).toEqual(['Alta', 'Baixa']);

  await user.type(screen.getByLabelText('Prioridade de Baixa'), '95');
  await user.click(screen.getByRole('button', { name: 'Guardar a prioridade de Baixa' }));

  expect(setPriority).toHaveBeenCalledWith('b', 95);
  expect(await screen.findByText(/Prioridade de “Baixa” fixada em 95/)).toBeTruthy();
  expect(order()).toEqual(['Baixa', 'Alta']);
  expect(within(rowOf('Baixa')).getByText('manual')).toBeTruthy();
});

test('uma prioridade recusada pelo servidor mostra o erro e não muda a lista', async () => {
  const setPriority = vi.fn().mockResolvedValue({ status: 400, body: { error: 'VALIDATION' } });
  const user = userEvent.setup();
  render(<ProductBacklog api={apiWith([feature({ id: 'a', title: 'Alta', priorityScore: 80 })], { setPriority })} />);

  await user.type(await screen.findByLabelText('Prioridade de Alta'), '500');
  await user.click(screen.getByRole('button', { name: 'Guardar a prioridade de Alta' }));

  expect(await screen.findByText('A prioridade tem de ser um número inteiro de 1 a 100.')).toBeTruthy();
  expect(within(rowOf('Alta')).queryByText('manual')).toBeNull();
});

test('só os pedidos pendentes têm o campo da prioridade', async () => {
  render(<ProductBacklog api={apiWith([feature({ id: 'a', title: 'Aprovado', status: 'APROVADO' }), feature({ id: 'b', title: 'Rejeitado', status: 'REJEITADO' })])} />);
  await screen.findByRole('button', { name: 'Abrir Aprovado' });
  expect(screen.getByLabelText('Prioridade de Aprovado')).toBeTruthy();
  expect(screen.queryByLabelText('Prioridade de Rejeitado')).toBeNull();
});

test('o Scrum Master aprova e rejeita, mas não vê "Sugerir ordem" nem fixa prioridades', async () => {
  const setStatus = vi.fn().mockResolvedValue({ status: 200, body: { id: 'a', status: 'APROVADO' } });
  const user = userEvent.setup();
  render(<ProductBacklog api={apiWith([feature({ id: 'a', title: 'Em análise' }), feature({ id: 'b', title: 'Aprovado', status: 'APROVADO' })], { setStatus })} canPrioritize={false} />);

  expect(await screen.findByRole('button', { name: 'Rejeitar Em análise' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Aprovar Em análise' }));
  expect(setStatus).toHaveBeenCalledWith('a', 'APROVADO', undefined);
  expect(screen.queryByRole('button', { name: 'Sugerir ordem' })).toBeNull();
  expect(screen.queryByLabelText('Prioridade de Aprovado')).toBeNull();
});

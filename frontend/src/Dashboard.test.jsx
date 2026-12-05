import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import Dashboard from './Dashboard.jsx';

const metrics = {
  completed: 2,
  averageLeadTimeHours: 66,
  averageCycleTimeHours: 18,
  features: [
    { id: 'a', title: 'Modo escuro', leadTimeHours: 60, cycleTimeHours: 12 },
    { id: 'b', title: '=SOMA(A1)', leadTimeHours: 72, cycleTimeHours: 24 },
  ],
};
const apiWith = (result) => ({ getMetrics: vi.fn().mockResolvedValue(result) });

test('US6 CA1: mostra o Lead Time e o Cycle Time médios e o de cada pedido', async () => {
  render(<Dashboard api={apiWith({ status: 200, body: metrics })} />);

  expect(await screen.findByText('Lead Time médio')).toBeTruthy();
  expect(screen.getByText('2,8 dias')).toBeTruthy(); // 66 horas
  expect(screen.getByText('18 h')).toBeTruthy();
  expect(screen.getByText('Pedidos concluídos').nextSibling.textContent).toBe('2');
  expect(screen.getByText('Modo escuro')).toBeTruthy();
  expect(screen.getByText('2,5 dias')).toBeTruthy(); // 60 horas do Lead Time de "Modo escuro"
});

test('sem pedidos concluídos mostra o estado vazio e não oferece exportar', async () => {
  render(<Dashboard api={apiWith({ status: 200, body: { completed: 0, averageLeadTimeHours: null, averageCycleTimeHours: null, features: [] } })} />);

  expect(await screen.findByText('Ainda não há pedidos concluídos.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Exportar CSV' })).toBeNull();
  expect(screen.getAllByText('—').length).toBe(2); // as duas médias
});

test('erro ao carregar mostra a mensagem e permite tentar de novo', async () => {
  const api = { getMetrics: vi.fn().mockResolvedValueOnce({ status: 500, body: null }).mockResolvedValueOnce({ status: 200, body: metrics }) };
  const user = userEvent.setup();
  render(<Dashboard api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByText('Lead Time médio')).toBeTruthy();
});

const teams = [{ id: 't1', name: 'Alfa' }, { id: 't2', name: 'Beta' }];
const sprints = [{ id: 's1', name: 'Sprint 5' }];
const withLists = (getMetrics) => ({ getMetrics, listTeams: vi.fn().mockResolvedValue({ status: 200, body: teams }), listSprints: vi.fn().mockResolvedValue({ status: 200, body: sprints }) });

test('US6 CA3: filtrar por equipa e por sprint pede as métricas filtradas e atualiza os números', async () => {
  const filtered = { completed: 1, averageLeadTimeHours: 12, averageCycleTimeHours: 6, features: [{ id: 'a', title: 'Só da Alfa', leadTimeHours: 12, cycleTimeHours: 6 }] };
  const getMetrics = vi.fn(async (f = {}) => ({ status: 200, body: f.teamId ? filtered : metrics }));
  const user = userEvent.setup();
  render(<Dashboard api={withLists(getMetrics)} />);

  expect(await screen.findByText('Modo escuro')).toBeTruthy();
  expect(getMetrics).toHaveBeenLastCalledWith({ teamId: undefined, sprintId: undefined }); // sem filtros: tudo

  await screen.findByRole('option', { name: 'Alfa' });
  await user.selectOptions(screen.getByLabelText('Filtrar por equipa'), 't1');
  expect(await screen.findByText('Só da Alfa')).toBeTruthy();
  expect(screen.queryByText('Modo escuro')).toBeNull();
  expect(getMetrics).toHaveBeenLastCalledWith({ teamId: 't1', sprintId: undefined });

  await user.selectOptions(screen.getByLabelText('Filtrar por sprint'), 's1');
  await vi.waitFor(() => expect(getMetrics).toHaveBeenLastCalledWith({ teamId: 't1', sprintId: 's1' }));
});

test('um filtro sem resultados diz isso, mantém os filtros e deixa voltar a "todas"', async () => {
  const empty = { completed: 0, averageLeadTimeHours: null, averageCycleTimeHours: null, features: [] };
  const getMetrics = vi.fn(async (f = {}) => ({ status: 200, body: f.teamId ? empty : metrics }));
  const user = userEvent.setup();
  render(<Dashboard api={withLists(getMetrics)} />);

  await screen.findByRole('option', { name: 'Beta' });
  await user.selectOptions(screen.getByLabelText('Filtrar por equipa'), 't2');
  expect(await screen.findByText('Nenhum pedido concluído com estes filtros.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Exportar PDF' })).toBeNull();

  await user.selectOptions(screen.getByLabelText('Filtrar por equipa'), '');
  expect(await screen.findByText('Modo escuro')).toBeTruthy();
});

test('US6 CA2: "Exportar PDF" descarrega um PDF com os filtros e os valores do ecrã', async () => {
  let blob;
  URL.createObjectURL = vi.fn((b) => ((blob = b), 'blob:teste'));
  URL.revokeObjectURL = vi.fn();
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const user = userEvent.setup();
  render(<Dashboard api={withLists(vi.fn().mockResolvedValue({ status: 200, body: metrics }))} />);

  await screen.findByRole('option', { name: 'Alfa' });
  await user.selectOptions(screen.getByLabelText('Filtrar por equipa'), 't1');
  await user.click(await screen.findByRole('button', { name: 'Exportar PDF' }));

  expect(click).toHaveBeenCalledTimes(1);
  expect(blob.type).toBe('application/pdf');
  const pdf = await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsBinaryString(blob);
  });
  expect(pdf.startsWith('%PDF-1.4')).toBe(true);
  expect(pdf).toContain('Equipa: Alfa');
  expect(pdf).toContain('Sprint: todos');
  expect(pdf).toContain('Lead Time m\xe9dio: 2,8 dias');
  expect(pdf).toContain('Modo escuro');
  click.mockRestore();
});

test('US6 CA2: "Exportar CSV" descarrega um ficheiro e protege os títulos que parecem fórmulas', async () => {
  let blob;
  URL.createObjectURL = vi.fn((b) => ((blob = b), 'blob:teste'));
  URL.revokeObjectURL = vi.fn();
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const user = userEvent.setup();
  render(<Dashboard api={apiWith({ status: 200, body: metrics })} />);

  await user.click(await screen.findByRole('button', { name: 'Exportar CSV' }));

  expect(click).toHaveBeenCalledTimes(1);
  const text = await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsText(blob);
  });
  expect(text).toContain('Pedido;Lead Time (h);Cycle Time (h)');
  expect(text).toContain('"Modo escuro";60;12');
  expect(text).toContain('"\'=SOMA(A1)";72;24');
  click.mockRestore();
});

test('mostra a carga por equipa: pontos ocupados face à capacidade, em desenvolvimento e concluídos', async () => {
  const teams = [{ id: 't1', name: 'Equipa Alfa', capacityPoints: 12, inProgress: 2, completed: 3, points: 9 }];
  render(<Dashboard api={apiWith({ status: 200, body: { ...metrics, teams } })} />);

  expect(await screen.findByText('Carga por equipa')).toBeTruthy();
  expect(screen.getByText('9 de 12 pts')).toBeTruthy();
  expect(screen.getByText('2 em desenvolvimento · 3 concluídos')).toBeTruthy();
});

const full = {
  ...metrics,
  submitted: { total: 7, byStatus: { EM_ANALISE: 2, APROVADO: 1, REJEITADO: 1, EM_DESENVOLVIMENTO: 1, CONCLUIDA: 2 } },
  decisions: { approved: 5, rejected: 1 },
  roadmapProgress: { total: 3, completed: 2, percent: 67 },
  releases: [{ id: 'm1', title: 'Release 1', releaseDate: '2027-01-15', total: 3, completed: 2, percent: 67 }],
};

test('US6: mostra pedidos submetidos, aprovados vs rejeitados, progresso do roadmap e features por release', async () => {
  render(<Dashboard api={apiWith({ status: 200, body: full })} />);

  expect((await screen.findByText('Pedidos submetidos')).nextSibling.textContent).toBe('7');
  expect(screen.getByText('2 em análise · 1 aprovados · 1 em desenvolvimento · 2 concluídos · 1 rejeitados')).toBeTruthy();
  expect(screen.getByText('Aprovados vs rejeitados').nextSibling.textContent).toBe('5 / 1');
  expect(screen.getByText('Progresso do roadmap').nextSibling.textContent).toBe('67 %');
  expect(screen.getByText('2 de 3 pedidos do roadmap concluídos')).toBeTruthy();
  const row = screen.getByRole('row', { name: /Release 1/ });
  expect(row.textContent).toContain('15/01/2027');
  expect(row.textContent).toContain('67 %');
});

test('sem milestones diz isso na tabela de releases; com pedidos e nada concluído deixa exportar', async () => {
  const none = { completed: 0, averageLeadTimeHours: null, averageCycleTimeHours: null, features: [], ...full, releases: [] };
  render(<Dashboard api={apiWith({ status: 200, body: { ...none, completed: 0, features: [] } })} />);

  expect(await screen.findByText('Ainda não há milestones. A Product Owner cria-as no ecrã Milestones.')).toBeTruthy();
  expect(screen.getByText('Ainda não há pedidos concluídos.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Exportar CSV' })).toBeTruthy();
});

test('US6 CA2: o CSV e o PDF levam as métricas novas', async () => {
  const blobs = [];
  URL.createObjectURL = vi.fn((b) => (blobs.push(b), 'blob:teste'));
  URL.revokeObjectURL = vi.fn();
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const user = userEvent.setup();
  render(<Dashboard api={apiWith({ status: 200, body: full })} />);

  await user.click(await screen.findByRole('button', { name: 'Exportar CSV' }));
  await user.click(screen.getByRole('button', { name: 'Exportar PDF' }));
  const read = (blob, how) =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader[how](blob);
    });
  const csv = await read(blobs[0], 'readAsText');
  expect(csv).toContain('Pedidos submetidos;7');
  expect(csv).toContain('"Pedidos rejeitados";1');
  expect(csv).toContain('Aprovados;5');
  expect(csv).toContain('Progresso do roadmap (%);67');
  expect(csv).toContain('"Release 1";15/01/2027;3;2;67');
  const pdf = await read(blobs[1], 'readAsBinaryString');
  expect(pdf).toContain('Pedidos submetidos: 7');
  expect(pdf).toContain('Aprovados vs rejeitados: 5 aprovados, 1 rejeitados');
  expect(pdf).toContain('Release 1 \\(15/01/2027\\): 2 de 3 conclu\xeddos, 67 %'); // o PDF escapa os parênteses
  expect(pdf).toContain('1 em desenvolvimento \xb7 2 conclu\xeddos \xb7 1 rejeitados');
  click.mockRestore();
});

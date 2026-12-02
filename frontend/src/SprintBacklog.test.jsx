import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import SprintBacklog from './SprintBacklog.jsx';

const sprint = { id: 's1', name: 'Sprint 5', startsOn: '2026-12-01', endsOn: '2026-12-14' };
const team = { id: 't1', name: 'Alfa', capacityPoints: 8, usedPoints: 3, members: [{ id: 'd1', name: 'Tiago Silva' }] };
const features = [
  { id: 'f1', title: 'Modo escuro', status: 'APROVADO', effort: 3, teamId: null, sprintId: null },
  { id: 'f2', title: 'Em curso', status: 'EM_DESENVOLVIMENTO', effort: 3, teamId: 't1', sprintId: 's1', assigneeId: 'd1' },
  { id: 'f3', title: 'Ainda em análise', status: 'EM_ANALISE', effort: null, teamId: null, sprintId: null },
];
const apiWith = (extra = {}) => ({
  listSprints: vi.fn().mockResolvedValue({ status: 200, body: [sprint] }),
  listDevelopers: vi.fn().mockResolvedValue({ status: 200, body: [{ id: 'd1', name: 'Tiago Silva', email: 'tiago@roadflow.pt' }] }),
  listFeatures: vi.fn().mockResolvedValue({ status: 200, body: features }),
  listTeams: vi.fn().mockResolvedValue({ status: 200, body: [team] }),
  ...extra,
});

test('mostra a capacidade de cada equipa no sprint, o que falta atribuir e o que já está no sprint', async () => {
  render(<SprintBacklog api={apiWith()} />);

  expect(await screen.findByText('3 de 8 pontos')).toBeTruthy();
  const pending = within(screen.getByRole('table'));
  expect(pending.getByText('Modo escuro')).toBeTruthy(); // aprovado e por atribuir
  expect(screen.queryByText('Ainda em análise')).toBeNull(); // só os aprovados se atribuem
  expect(screen.getByText('Em curso').closest('li').textContent).toContain('Alfa · Tiago Silva');
});

test('US3 CA1: atribuir a uma equipa e developer chama a API, mostra o sucesso e sobe os pontos ocupados', async () => {
  const assignFeature = vi.fn().mockResolvedValue({ status: 200, body: { id: 'f1', status: 'EM_DESENVOLVIMENTO', teamId: 't1', sprintId: 's1', assigneeId: 'd1', effort: 3 } });
  const user = userEvent.setup();
  render(<SprintBacklog api={apiWith({ assignFeature })} />);

  await screen.findByText('3 de 8 pontos'); // as equipas já chegaram
  await user.selectOptions(screen.getByLabelText('Equipa para Modo escuro'), 't1');
  await user.selectOptions(screen.getByLabelText('Developer para Modo escuro'), 'd1');
  await user.click(screen.getByRole('button', { name: 'Atribuir Modo escuro' }));

  expect(assignFeature).toHaveBeenCalledWith('f1', { teamId: 't1', sprintId: 's1', assigneeId: 'd1' });
  expect(await screen.findByText(/“Modo escuro” atribuído: já está em desenvolvimento/)).toBeTruthy();
  expect(screen.getByText('6 de 8 pontos')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Atribuir Modo escuro' })).toBeNull(); // já não está por atribuir
});

test('sem escolher developer não manda assigneeId, e o botão só abre depois de escolher a equipa', async () => {
  const assignFeature = vi.fn().mockResolvedValue({ status: 200, body: { id: 'f1', status: 'EM_DESENVOLVIMENTO', teamId: 't1', effort: 3 } });
  const user = userEvent.setup();
  render(<SprintBacklog api={apiWith({ assignFeature })} />);

  await screen.findByText('3 de 8 pontos'); // as equipas já chegaram
  const button = await screen.findByRole('button', { name: 'Atribuir Modo escuro' });
  expect(button.disabled).toBe(true);
  await user.selectOptions(screen.getByLabelText('Equipa para Modo escuro'), 't1');
  await user.click(button);

  expect(assignFeature).toHaveBeenCalledWith('f1', { teamId: 't1', sprintId: 's1' });
});

test('US3 CA2: a equipa sem capacidade mostra o aviso de sobrecarga e o pedido continua por atribuir', async () => {
  const message = 'A equipa Alfa não tem capacidade neste sprint: 7 de 8 pontos ocupados e o pedido precisa de 3';
  const assignFeature = vi.fn().mockResolvedValue({ status: 409, body: { error: 'CAPACITY_EXCEEDED', message } });
  const user = userEvent.setup();
  render(<SprintBacklog api={apiWith({ assignFeature })} />);

  await screen.findByText('3 de 8 pontos'); // as equipas já chegaram
  await user.selectOptions(screen.getByLabelText('Equipa para Modo escuro'), 't1');
  await user.click(screen.getByRole('button', { name: 'Atribuir Modo escuro' }));

  expect((await screen.findByRole('alert')).textContent).toContain('não tem capacidade neste sprint');
  expect(screen.getByText('3 de 8 pontos')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Atribuir Modo escuro' })).toBeTruthy();
});

test('criar um sprint: manda os dados, escolhe-o e mostra os erros dos campos', async () => {
  const created = { id: 's2', name: 'Sprint 6', startsOn: '2026-12-15', endsOn: '2026-12-28' };
  const createSprint = vi.fn().mockResolvedValueOnce({ status: 400, body: { fields: { name: 'obrigatório' } } }).mockResolvedValueOnce({ status: 201, body: created });
  const user = userEvent.setup();
  render(<SprintBacklog api={apiWith({ createSprint })} />);

  await user.click(await screen.findByRole('button', { name: 'Novo sprint' }));
  await user.click(screen.getByRole('button', { name: 'Criar sprint' }));
  expect(await screen.findByText('Nome: obrigatório')).toBeTruthy();

  await user.type(screen.getByLabelText('Nome do sprint'), 'Sprint 6');
  fireEvent.change(screen.getByLabelText('Início do sprint'), { target: { value: '2026-12-15' } });
  fireEvent.change(screen.getByLabelText('Fim do sprint'), { target: { value: '2026-12-28' } });
  await user.click(screen.getByRole('button', { name: 'Criar sprint' }));

  expect(createSprint).toHaveBeenLastCalledWith({ name: 'Sprint 6', startsOn: '2026-12-15', endsOn: '2026-12-28' });
  expect((await screen.findByLabelText('Sprint')).value).toBe('s2'); // o novo sprint fica escolhido
});

test('criar uma equipa: nome, capacidade e developers', async () => {
  const createTeam = vi.fn().mockResolvedValue({ status: 201, body: { id: 't2' } });
  const listTeams = vi.fn().mockResolvedValue({ status: 200, body: [team] });
  const user = userEvent.setup();
  render(<SprintBacklog api={apiWith({ createTeam, listTeams })} />);

  await user.click(await screen.findByRole('button', { name: 'Nova equipa' }));
  await user.type(screen.getByLabelText('Nome da equipa'), 'Beta');
  await user.type(screen.getByLabelText('Capacidade da equipa em pontos'), '10');
  await user.click(screen.getByLabelText('Tiago Silva'));
  await user.click(screen.getByRole('button', { name: 'Criar equipa' }));

  expect(createTeam).toHaveBeenCalledWith({ name: 'Beta', capacityPoints: 10, memberIds: ['d1'] });
  await vi.waitFor(() => expect(listTeams).toHaveBeenCalledTimes(2)); // recarrega as equipas
});

test('sem sprints pede para criar um, e um erro ao carregar permite tentar de novo', async () => {
  const { unmount } = render(<SprintBacklog api={apiWith({ listSprints: vi.fn().mockResolvedValue({ status: 200, body: [] }) })} />);
  expect(await screen.findByText('Ainda não há sprints.')).toBeTruthy();
  unmount();

  const listSprints = vi.fn().mockResolvedValueOnce({ status: 500, body: null }).mockResolvedValueOnce({ status: 200, body: [sprint] });
  const user = userEvent.setup();
  render(<SprintBacklog api={apiWith({ listSprints })} />);
  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByText('3 de 8 pontos')).toBeTruthy();
});

test('desatribuir: chama a API, o pedido volta a Aprovado por atribuir e os pontos ocupados descem', async () => {
  const unassignFeature = vi.fn().mockResolvedValue({ status: 200, body: { id: 'f2', status: 'APROVADO', teamId: null, sprintId: null, assigneeId: null, effort: 3 } });
  const user = userEvent.setup();
  render(<SprintBacklog api={apiWith({ unassignFeature })} />);

  await screen.findByText('3 de 8 pontos');
  await user.click(screen.getByRole('button', { name: 'Desatribuir Em curso' }));

  expect(unassignFeature).toHaveBeenCalledWith('f2');
  expect(await screen.findByText(/“Em curso” voltou a Aprovado/)).toBeTruthy();
  expect(screen.getByText('0 de 8 pontos')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Atribuir Em curso' })).toBeTruthy(); // voltou à lista por atribuir
});

test('desatribuir: se o pedido já não está em desenvolvimento, avisa para recarregar', async () => {
  const unassignFeature = vi.fn().mockResolvedValue({ status: 409, body: { error: 'INVALID_STATE' } });
  const user = userEvent.setup();
  render(<SprintBacklog api={apiWith({ unassignFeature })} />);

  await screen.findByText('3 de 8 pontos');
  await user.click(screen.getByRole('button', { name: 'Desatribuir Em curso' }));
  expect(await screen.findByText(/já não está em desenvolvimento/)).toBeTruthy();
});

import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import Milestones from './Milestones.jsx';

const milestone = (over) => ({ id: 'm1', title: 'Release 1.2', releaseDate: '2026-12-15', progress: 0, features: [], ...over });
const feature = (over) => ({ id: 'f1', title: 'Modo escuro', status: 'APROVADO', milestoneId: null, votes: 0, ...over });
const ok = (body) => ({ status: 200, body });
const apiWith = (over = {}) => ({
  listMilestones: vi.fn().mockResolvedValue(ok([])),
  listFeatures: vi.fn().mockResolvedValue(ok([])),
  createMilestone: vi.fn(),
  assignToMilestone: vi.fn(),
  ...over,
});

test('sem milestones sugere criar uma', async () => {
  render(<Milestones api={apiWith()} />);
  expect(await screen.findByText(/Ainda não há milestones/)).toBeTruthy();
});

test('mostra cada milestone com a data, o progresso e as funcionalidades', async () => {
  const api = apiWith({
    listMilestones: vi.fn().mockResolvedValue(ok([milestone({ progress: 50, features: [{ id: 'f9', title: 'API de votos', status: 'CONCLUIDA' }] })])),
  });
  render(<Milestones api={api} />);

  expect(await screen.findByText('Release 1.2')).toBeTruthy();
  expect(screen.getByText('Release 15/12/2026 · 50% concluída')).toBeTruthy();
  expect(screen.getByText('API de votos')).toBeTruthy();
  expect(screen.getByText('Concluída')).toBeTruthy();
});

test('US8 CA1: com título e data a milestone é criada e aparece', async () => {
  const user = userEvent.setup();
  const api = apiWith({
    listMilestones: vi.fn().mockResolvedValueOnce(ok([])).mockResolvedValueOnce(ok([milestone()])),
    createMilestone: vi.fn().mockResolvedValue({ status: 201, body: milestone() }),
  });
  render(<Milestones api={api} />);

  await user.type(await screen.findByLabelText('Título'), 'Release 1.2');
  fireEvent.change(screen.getByLabelText('Data de release'), { target: { value: '2026-12-15' } });
  await user.click(screen.getByRole('button', { name: 'Criar milestone' }));

  expect(api.createMilestone).toHaveBeenCalledWith({ title: 'Release 1.2', releaseDate: '2026-12-15' });
  expect(await screen.findByText('Release 1.2')).toBeTruthy();
  expect(screen.getByLabelText('Título').value).toBe('');
});

test('US8 CA1: sem título e data mostra os erros e não cria', async () => {
  const user = userEvent.setup();
  const api = apiWith({
    createMilestone: vi.fn().mockResolvedValue({ status: 400, body: { error: 'VALIDATION', fields: { title: 'obrigatório', releaseDate: 'obrigatória' } } }),
  });
  render(<Milestones api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Criar milestone' }));

  expect(await screen.findByText('O título é obrigatório.')).toBeTruthy();
  expect(screen.getByText('A data de release é obrigatória.')).toBeTruthy();
});

test('US8 CA2: só as funcionalidades aprovadas e sem milestone podem ser associadas', async () => {
  const api = apiWith({
    listMilestones: vi.fn().mockResolvedValue(ok([milestone()])),
    listFeatures: vi.fn().mockResolvedValue(
      ok([
        feature(),
        feature({ id: 'f2', title: 'Pedido pendente', status: 'EM_ANALISE' }),
        feature({ id: 'f3', title: 'Já agrupada', milestoneId: 'm1' }),
      ]),
    ),
  });
  render(<Milestones api={api} />);

  expect(await screen.findByLabelText('Milestone de Modo escuro')).toBeTruthy();
  expect(screen.queryByLabelText('Milestone de Pedido pendente')).toBeNull();
  expect(screen.queryByLabelText('Milestone de Já agrupada')).toBeNull();
});

test('US8 CA2: escolher a milestone e associar agrupa a funcionalidade', async () => {
  const user = userEvent.setup();
  const api = apiWith({
    listMilestones: vi.fn().mockResolvedValue(ok([milestone()])),
    listFeatures: vi
      .fn()
      .mockResolvedValueOnce(ok([feature()]))
      .mockResolvedValueOnce(ok([feature({ milestoneId: 'm1' })])),
    assignToMilestone: vi.fn().mockResolvedValue({ status: 200, body: {} }),
  });
  render(<Milestones api={api} />);

  const associate = await screen.findByRole('button', { name: 'Associar Modo escuro' });
  expect(associate.disabled).toBe(true);
  await user.selectOptions(screen.getByLabelText('Milestone de Modo escuro'), 'm1');
  await user.click(associate);

  expect(api.assignToMilestone).toHaveBeenCalledWith('m1', 'f1');
  expect(await screen.findByText('Não há funcionalidades aprovadas por associar.')).toBeTruthy();
  expect(api.listMilestones).toHaveBeenCalledTimes(2);
});

test('erro ao carregar mostra a mensagem e permite tentar de novo', async () => {
  const user = userEvent.setup();
  const api = apiWith({ listMilestones: vi.fn().mockResolvedValueOnce({ status: 500, body: null }).mockResolvedValue(ok([])) });
  render(<Milestones api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));

  expect(await screen.findByText(/Ainda não há milestones/)).toBeTruthy();
});

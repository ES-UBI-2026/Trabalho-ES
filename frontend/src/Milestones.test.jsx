import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import Milestones from './Milestones.jsx';

const feature = (over) => ({ id: 'x', title: 'T', status: 'APROVADO', milestoneId: null, effort: 5, createdAt: '2026-11-01T10:00:00Z', ...over });
const milestone = (over) => ({ id: 'm1', title: 'Release 1.2', releaseDate: '2026-12-15', progress: 0, features: [], ...over });
const apiWith = (milestones, features, extra = {}) => ({
  listMilestones: vi.fn().mockResolvedValue({ status: 200, body: milestones }),
  listFeatures: vi.fn().mockResolvedValue({ status: 200, body: features }),
  ...extra,
});
const column = (heading) => screen.getByText(heading).closest('.col-head').parentElement;

test('mostra "Sem milestone" e cada milestone com a data e os pontos', async () => {
  const api = apiWith(
    [milestone({ progress: 0 }), milestone({ id: 'm2', title: 'Release 1.3', releaseDate: '2027-02-28' })],
    [
      feature({ id: 'a', title: 'Autenticação 2FA', effort: 8 }),
      feature({ id: 'b', title: 'Exportar relatórios PDF', effort: 5 }),
      feature({ id: 'c', title: 'Modo escuro', effort: 5, milestoneId: 'm1' }),
    ],
  );
  render(<Milestones api={api} />);

  await screen.findByText('Sem milestone');
  const free = within(column('Sem milestone'));
  expect(free.getByText('13 pts')).toBeTruthy();
  expect(free.getByText('Autenticação 2FA')).toBeTruthy();

  const release = within(column('Release 1.2'));
  expect(release.getByText('Modo escuro')).toBeTruthy();
  expect(release.getByText(/5 pts/)).toBeTruthy();
  expect(within(column('Release 1.3')).getByText('Sem funcionalidades')).toBeTruthy();
});

test('só as funcionalidades aprovadas (ou já em desenvolvimento ou concluídas) e sem milestone aparecem em "Sem milestone"', async () => {
  const api = apiWith(
    [],
    [
      feature({ id: 'a', title: 'Aprovada' }),
      feature({ id: 'b', title: 'Em análise', status: 'EM_ANALISE' }),
      feature({ id: 'c', title: 'Já no sprint', status: 'EM_DESENVOLVIMENTO' }),
      feature({ id: 'd', title: 'Concluída', status: 'CONCLUIDA' }),
      feature({ id: 'e', title: 'Rejeitada', status: 'REJEITADO' }),
    ],
  );
  render(<Milestones api={api} />);

  expect(await screen.findByText('Aprovada')).toBeTruthy();
  expect(screen.getByText('Já no sprint')).toBeTruthy();
  expect(screen.getByText('Concluída')).toBeTruthy();
  expect(screen.queryByText('Em análise')).toBeNull();
  expect(screen.queryByText('Rejeitada')).toBeNull();
  expect(screen.getByText('Ainda não há milestones. Crie uma para agrupar funcionalidades.')).toBeTruthy();
});

test('US8 CA1: "Nova milestone" abre o formulário e cria a milestone com título e data', async () => {
  const user = userEvent.setup();
  const api = apiWith([], [], { createMilestone: vi.fn().mockResolvedValue({ status: 201, body: milestone() }) });
  render(<Milestones api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Nova milestone' }));
  await user.type(screen.getByLabelText('Título'), 'Release 1.2');
  await user.type(screen.getByLabelText('Data de release'), '2026-12-15');
  await user.click(screen.getByRole('button', { name: 'Criar milestone' }));

  expect(api.createMilestone).toHaveBeenCalledWith({ title: 'Release 1.2', releaseDate: '2026-12-15' });
  expect(api.listMilestones).toHaveBeenCalledTimes(2); // recarrega para mostrar a nova milestone
  expect(screen.queryByLabelText('Título')).toBeNull(); // o formulário fecha
});

test('US8 CA1: título ou data em falta mostram o erro', async () => {
  const user = userEvent.setup();
  const api = apiWith([], [], { createMilestone: vi.fn().mockResolvedValue({ status: 400, body: { fields: { title: 'obrigatório', releaseDate: 'obrigatória' } } }) });
  render(<Milestones api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Nova milestone' }));
  await user.click(screen.getByRole('button', { name: 'Criar milestone' }));

  expect(await screen.findByText('O título é obrigatório.')).toBeTruthy();
  expect(screen.getByText('A data de release é obrigatória.')).toBeTruthy();
});

test('US8 CA2: escolher uma funcionalidade e a milestone de destino associa-as e recarrega o progresso', async () => {
  const user = userEvent.setup();
  const api = apiWith([milestone()], [feature({ id: 'a', title: 'Autenticação 2FA', effort: 8 })], { assignToMilestone: vi.fn().mockResolvedValue({ status: 200, body: {} }) });
  render(<Milestones api={api} />);

  expect(await screen.findByText('Arraste uma funcionalidade para a milestone, ou selecione-a para a mover.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Mover para Release 1.2' })).toBeNull(); // só aparece com uma escolhida

  await user.click(screen.getByRole('button', { name: /Autenticação 2FA/ }));
  expect(screen.getByText('Escolha a milestone de destino de “Autenticação 2FA”.')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Mover para Release 1.2' }));

  expect(api.assignToMilestone).toHaveBeenCalledWith('m1', 'a');
  expect(api.listMilestones).toHaveBeenCalledTimes(2);
  expect(api.listFeatures).toHaveBeenCalledTimes(2);
});

test('clicar outra vez na funcionalidade escolhida desfaz a escolha', async () => {
  const user = userEvent.setup();
  render(<Milestones api={apiWith([milestone()], [feature({ id: 'a', title: 'Autenticação 2FA' })])} />);

  const item = await screen.findByRole('button', { name: /Autenticação 2FA/ });
  await user.click(item);
  expect(item.getAttribute('aria-pressed')).toBe('true');
  await user.click(item);
  expect(item.getAttribute('aria-pressed')).toBe('false');
});

test('uma falha ao mover mostra uma mensagem', async () => {
  const user = userEvent.setup();
  const api = apiWith([milestone()], [feature({ id: 'a', title: 'Autenticação 2FA' })], { assignToMilestone: vi.fn().mockResolvedValue({ status: 500, body: null }) });
  render(<Milestones api={api} />);

  await user.click(await screen.findByRole('button', { name: /Autenticação 2FA/ }));
  await user.click(screen.getByRole('button', { name: 'Mover para Release 1.2' }));

  expect(await screen.findByText('Não foi possível guardar. Tente novamente.')).toBeTruthy();
});

test('erro ao carregar permite tentar de novo', async () => {
  const user = userEvent.setup();
  const api = {
    listMilestones: vi.fn().mockResolvedValueOnce({ status: 500, body: null }).mockResolvedValue({ status: 200, body: [] }),
    listFeatures: vi.fn().mockResolvedValue({ status: 200, body: [] }),
  };
  render(<Milestones api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByRole('heading', { name: 'Milestones' })).toBeTruthy();
});

// Como no Jira: arrastar o cartão para a coluna da milestone.
function drag(card, targetColumn) {
  const data = {};
  const dataTransfer = { setData: (k, v) => (data[k] = v), getData: (k) => data[k], effectAllowed: '', dropEffect: '' };
  fireEvent.dragStart(card, { dataTransfer });
  fireEvent.dragOver(targetColumn, { dataTransfer });
  fireEvent.drop(targetColumn, { dataTransfer });
}

test('arrastar um cartão para a coluna de uma milestone associa-o a ela e recarrega', async () => {
  const assignToMilestone = vi.fn().mockResolvedValue({ status: 200, body: {} });
  const api = apiWith([milestone()], [feature({ id: 'a', title: 'Autenticação 2FA' })], { assignToMilestone });
  render(<Milestones api={api} />);

  const card = (await screen.findByText('Autenticação 2FA')).closest('li');
  expect(card.getAttribute('draggable')).toBe('true');
  drag(card, column('Release 1.2'));

  await vi.waitFor(() => expect(assignToMilestone).toHaveBeenCalledWith('m1', 'a'));
  await vi.waitFor(() => expect(api.listFeatures).toHaveBeenCalledTimes(2));
});

test('arrastar de volta para "Sem milestone" tira o cartão da milestone', async () => {
  const unassignFromMilestone = vi.fn().mockResolvedValue({ status: 204, body: null });
  const api = apiWith([milestone()], [feature({ id: 'c', title: 'Modo escuro', milestoneId: 'm1' })], { unassignFromMilestone });
  render(<Milestones api={api} />);

  const card = (await screen.findByText('Modo escuro')).closest('li');
  drag(card, column('Sem milestone'));

  await vi.waitFor(() => expect(unassignFromMilestone).toHaveBeenCalledWith('m1', 'c'));
});

test('largar o cartão na coluna onde já está não chama a API', async () => {
  const assignToMilestone = vi.fn();
  const api = apiWith([milestone()], [feature({ id: 'c', title: 'Modo escuro', milestoneId: 'm1' })], { assignToMilestone });
  render(<Milestones api={api} />);

  const card = (await screen.findByText('Modo escuro')).closest('li');
  drag(card, column('Release 1.2'));

  expect(assignToMilestone).not.toHaveBeenCalled();
});

test('I-32: editar uma milestone atualiza título e data e recarrega a lista', async () => {
  const user = userEvent.setup();
  const updateMilestone = vi.fn().mockResolvedValue({ status: 200, body: milestone({ title: 'Release 2.0', releaseDate: '2027-03-01' }) });
  const api = apiWith([milestone()], [], { updateMilestone });
  render(<Milestones api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Editar Release 1.2' }));
  const form = within(screen.getByRole('form', { name: 'Editar Release 1.2' }));
  const titleInput = form.getByLabelText('Título');
  const dateInput = form.getByLabelText('Data de release');
  expect(titleInput.value).toBe('Release 1.2');
  expect(dateInput.value).toBe('2026-12-15');

  await user.clear(titleInput);
  await user.type(titleInput, 'Release 2.0');
  await user.clear(dateInput);
  await user.type(dateInput, '2027-03-01');
  await user.click(form.getByRole('button', { name: 'Guardar' }));

  expect(updateMilestone).toHaveBeenCalledWith('m1', { title: 'Release 2.0', releaseDate: '2027-03-01' });
  expect(api.listMilestones).toHaveBeenCalledTimes(2);
});

test('I-32: apagar uma milestone vazia funciona e com pedidos mostra o aviso do servidor', async () => {
  const user = userEvent.setup();
  const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
  try {
    const deleteMilestone = vi
      .fn()
      .mockResolvedValueOnce({ status: 409, body: { error: 'INVALID_STATE', message: 'Esta milestone tem pedidos associados: retire-os primeiro' } })
      .mockResolvedValueOnce({ status: 204, body: null });
    const api = apiWith([milestone()], [], { deleteMilestone });
    render(<Milestones api={api} />);

    await user.click(await screen.findByRole('button', { name: 'Apagar Release 1.2' }));
    expect(await screen.findByText('Esta milestone tem pedidos associados: retire-os primeiro')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Apagar Release 1.2' }));
    expect(deleteMilestone).toHaveBeenCalledWith('m1');
    expect(api.listMilestones).toHaveBeenCalledTimes(2);
  } finally {
    confirmSpy.mockRestore();
  }
});

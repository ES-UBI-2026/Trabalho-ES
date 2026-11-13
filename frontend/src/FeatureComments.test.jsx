import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import FeatureComments from './FeatureComments.jsx';

const feature = { id: 'f1', title: 'Modo escuro', description: 'Tema escuro para uso noturno', category: 'INTERFACE', tags: ['UI'], status: 'APROVADO', votes: 128, impact: 80, effort: 5, milestoneId: 'm1' };
const comment = (over) => ({ id: 'c1', featureId: 'f1', authorId: 'u1', authorName: 'Tiago Silva', text: 'Qual é o limite para ícones SVG?', createdAt: new Date().toISOString(), ...over });
const apiWith = (comments, extra = {}) => ({
  listComments: vi.fn().mockResolvedValue({ status: 200, body: comments }),
  listMilestones: vi.fn().mockResolvedValue({ status: 200, body: [{ id: 'm1', title: 'Release 1.2' }] }),
  ...extra,
});

test('mostra a descrição, o painel de detalhes e os comentários com o nome do autor', async () => {
  render(<FeatureComments api={apiWith([comment(), comment({ id: 'c2', authorName: 'Sofia Almeida', text: 'Máximo de 2 MB por ficheiro.' })])} feature={feature} onBack={() => {}} />);

  expect(await screen.findByText('Qual é o limite para ícones SVG?')).toBeTruthy();
  expect(screen.getByText('Tiago Silva')).toBeTruthy();
  expect(screen.getByText('Sofia Almeida')).toBeTruthy();
  expect(screen.getByText('Tema escuro para uso noturno')).toBeTruthy();

  const panel = within(screen.getByLabelText('Detalhes'));
  expect(panel.getByText('Aprovado')).toBeTruthy();
  expect(panel.getByText('Interface')).toBeTruthy();
  expect(panel.getByText('UI')).toBeTruthy();
  expect(panel.getByText('128')).toBeTruthy();
  expect(panel.getByText('Alto')).toBeTruthy(); // impacto 80
  expect(panel.getByText('5 pts')).toBeTruthy();
  expect(await panel.findByText('Release 1.2')).toBeTruthy();
});

test('sem milestone, estimativa ou tags o painel mostra "—" e não mostra as tags', async () => {
  const bare = { ...feature, tags: [], effort: null, milestoneId: null };
  render(<FeatureComments api={apiWith([])} feature={bare} onBack={() => {}} />);

  const panel = within(screen.getByLabelText('Detalhes'));
  expect((await panel.findAllByText('—')).length).toBe(2); // estimativa e milestone
  expect(panel.queryByText('Tags')).toBeNull();
});

test('sem comentários diz que ainda não há', async () => {
  render(<FeatureComments api={apiWith([])} feature={feature} onBack={() => {}} />);
  expect(await screen.findByText('Ainda não há comentários.')).toBeTruthy();
});

test('US7 CA1: o comentário é enviado e a lista recarrega com ele', async () => {
  const user = userEvent.setup();
  const api = apiWith([], {
    listComments: vi.fn().mockResolvedValueOnce({ status: 200, body: [] }).mockResolvedValueOnce({ status: 200, body: [comment({ text: 'Máximo de 2 MB por ficheiro.' })] }),
    addComment: vi.fn().mockResolvedValue({ status: 201, body: comment() }),
  });
  render(<FeatureComments api={api} feature={feature} onBack={() => {}} />);

  await user.type(await screen.findByLabelText('Comentário'), 'Máximo de 2 MB por ficheiro.');
  await user.click(screen.getByRole('button', { name: 'Enviar' }));

  expect(api.addComment).toHaveBeenCalledWith('f1', 'Máximo de 2 MB por ficheiro.');
  expect(await screen.findByText('Máximo de 2 MB por ficheiro.', { selector: 'p' })).toBeTruthy();
  expect(screen.getByLabelText('Comentário').value).toBe('');
});

test('Ctrl + Enter também envia', async () => {
  const user = userEvent.setup();
  const api = apiWith([], { addComment: vi.fn().mockResolvedValue({ status: 201, body: comment() }) });
  render(<FeatureComments api={api} feature={feature} onBack={() => {}} />);

  await user.type(await screen.findByLabelText('Comentário'), 'Olá{Control>}{Enter}{/Control}');
  expect(api.addComment).toHaveBeenCalledWith('f1', 'Olá');
});

test('um comentário vazio mostra o erro do servidor', async () => {
  const user = userEvent.setup();
  const api = apiWith([], { addComment: vi.fn().mockResolvedValue({ status: 400, body: { error: 'VALIDATION' } }) });
  render(<FeatureComments api={api} feature={feature} onBack={() => {}} />);

  await user.click(await screen.findByRole('button', { name: 'Enviar' }));
  expect(await screen.findByText('O comentário não pode estar vazio.')).toBeTruthy();
});

test('uma falha ao comentar mostra uma mensagem', async () => {
  const user = userEvent.setup();
  const api = apiWith([], { addComment: vi.fn().mockResolvedValue({ status: 500, body: null }) });
  render(<FeatureComments api={api} feature={feature} onBack={() => {}} />);

  await user.type(await screen.findByLabelText('Comentário'), 'Olá');
  await user.click(screen.getByRole('button', { name: 'Enviar' }));
  expect(await screen.findByText('Não foi possível comentar. Tente novamente.')).toBeTruthy();
});

test('erro ao carregar os comentários permite tentar de novo', async () => {
  const user = userEvent.setup();
  const api = apiWith([], { listComments: vi.fn().mockResolvedValueOnce({ status: 500, body: null }).mockResolvedValueOnce({ status: 200, body: [comment()] }) });
  render(<FeatureComments api={api} feature={feature} onBack={() => {}} />);

  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByText('Qual é o limite para ícones SVG?')).toBeTruthy();
});

test('a migalha de pão volta à lista de onde veio', async () => {
  const user = userEvent.setup();
  const onBack = vi.fn();
  render(<FeatureComments api={apiWith([])} feature={feature} onBack={onBack} backLabel="Portal de pedidos" />);

  await user.click(await screen.findByRole('button', { name: 'Portal de pedidos' }));
  expect(onBack).toHaveBeenCalled();
});

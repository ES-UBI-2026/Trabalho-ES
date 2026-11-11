import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import SubmitFeatureForm from './SubmitFeatureForm.jsx';

const fill = async (user, title = 'Modo escuro', description = 'Tema escuro para uso noturno') => {
  if (title) await user.type(screen.getByLabelText('Título'), title);
  if (description) await user.type(screen.getByLabelText('Descrição'), description);
};
const submit = (user) => user.click(screen.getByRole('button', { name: 'Submeter pedido' }));
const apiReturning = (...responses) => {
  const submitFeature = vi.fn();
  responses.forEach((r) => submitFeature.mockResolvedValueOnce(r));
  return { submitFeature };
};

test('US2 CA1: submissão válida mostra a mensagem de sucesso e limpa o formulário', async () => {
  const user = userEvent.setup();
  const api = apiReturning({ status: 201, body: { id: '1' } });
  render(<SubmitFeatureForm api={api} />);

  await fill(user);
  await submit(user);

  expect(api.submitFeature).toHaveBeenCalledWith(
    { title: 'Modo escuro', description: 'Tema escuro para uso noturno', category: 'IDEA' },
    { confirm: false },
  );
  expect(await screen.findByText('Obrigado! O seu pedido foi enviado.')).toBeTruthy();
  expect(screen.getByLabelText('Título').value).toBe('');
});

test('depois de enviar, "Ver pedidos" leva à lista', async () => {
  const user = userEvent.setup();
  const onViewList = vi.fn();
  render(<SubmitFeatureForm api={apiReturning({ status: 201, body: {} })} onViewList={onViewList} />);

  await fill(user);
  await submit(user);
  await user.click(await screen.findByRole('button', { name: 'Ver pedidos' }));

  expect(onViewList).toHaveBeenCalledTimes(1);
});

test('a categoria escolhida segue no pedido', async () => {
  const user = userEvent.setup();
  const api = apiReturning({ status: 201, body: {} });
  render(<SubmitFeatureForm api={api} />);

  await user.click(screen.getByLabelText('Bug'));
  await fill(user);
  await submit(user);

  expect(api.submitFeature.mock.calls[0][0].category).toBe('BUG');
});

test('US2 CA2: campos obrigatórios em falta mostram mensagens de erro', async () => {
  const user = userEvent.setup();
  const api = apiReturning({ status: 400, body: { error: 'VALIDATION', fields: { title: 'obrigatório', description: 'obrigatório' } } });
  render(<SubmitFeatureForm api={api} />);

  await submit(user);

  expect(await screen.findByText('O título é obrigatório.')).toBeTruthy();
  expect(screen.getByText('A descrição é obrigatória.')).toBeTruthy();
  expect(screen.queryByText('Obrigado! O seu pedido foi enviado.')).toBeNull();
});

test('US2 CA3: título duplicado mostra o aviso e deixa avançar na mesma', async () => {
  const user = userEvent.setup();
  const api = apiReturning(
    { status: 409, body: { error: 'DUPLICATE', duplicates: [{ id: 'a', title: 'Modo Escuro' }] } },
    { status: 201, body: {} },
  );
  render(<SubmitFeatureForm api={api} />);

  await fill(user);
  await submit(user);
  expect(await screen.findByText('Modo Escuro')).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Submeter na mesma' }));

  expect(api.submitFeature).toHaveBeenCalledTimes(2);
  expect(api.submitFeature.mock.calls[1][1]).toEqual({ confirm: true });
  expect(await screen.findByText('Obrigado! O seu pedido foi enviado.')).toBeTruthy();
});

test('US2 CA3: cancelar esconde o aviso e não volta a submeter', async () => {
  const user = userEvent.setup();
  const api = apiReturning({ status: 409, body: { error: 'DUPLICATE', duplicates: [{ id: 'a', title: 'Modo Escuro' }] } });
  render(<SubmitFeatureForm api={api} />);

  await fill(user);
  await submit(user);
  await user.click(await screen.findByRole('button', { name: 'Cancelar' }));

  expect(screen.queryByText('Modo Escuro')).toBeNull();
  expect(api.submitFeature).toHaveBeenCalledTimes(1);
});

test('uma falha do servidor mostra uma mensagem genérica', async () => {
  const user = userEvent.setup();
  const api = apiReturning({ status: 500, body: { error: 'INTERNAL' } });
  render(<SubmitFeatureForm api={api} />);

  await fill(user);
  await submit(user);

  expect(await screen.findByText('Não foi possível enviar o pedido. Tente novamente.')).toBeTruthy();
});

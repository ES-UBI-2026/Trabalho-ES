import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import SubmitFeatureForm from './SubmitFeatureForm.jsx';

async function fill(user, title = 'Modo escuro', description = 'Gostava de um tema escuro') {
  if (title) await user.type(screen.getByLabelText('Título'), title);
  if (description) await user.type(screen.getByLabelText('Descrição'), description);
}

test('US2 CA1: submete com a categoria e as tags escolhidas e mostra a mensagem de sucesso', async () => {
  const user = userEvent.setup();
  const api = { submitFeature: vi.fn().mockResolvedValue({ status: 201, body: { id: '1' } }) };
  render(<SubmitFeatureForm api={api} />);

  await fill(user);
  await user.selectOptions(screen.getByLabelText('Categoria'), 'SECURITY');
  await user.click(screen.getByLabelText('UI'));
  await user.click(screen.getByLabelText('Mobile'));
  await user.click(screen.getByRole('button', { name: 'Submeter' }));

  expect(api.submitFeature).toHaveBeenCalledWith(
    { title: 'Modo escuro', description: 'Gostava de um tema escuro', category: 'SECURITY', tags: ['UI', 'MOBILE'] },
    { confirm: false },
  );
  expect(await screen.findByText('Obrigado! O seu pedido foi enviado.')).toBeTruthy();
  expect(screen.getByLabelText('Título').value).toBe(''); // o formulário volta a ficar vazio
});

test('por omissão a categoria é Interface e não há tags; uma tag desmarca-se ao clicar de novo', async () => {
  const user = userEvent.setup();
  const api = { submitFeature: vi.fn().mockResolvedValue({ status: 201, body: {} }) };
  render(<SubmitFeatureForm api={api} />);

  expect(screen.getByLabelText('Categoria').value).toBe('INTERFACE');
  await fill(user);
  await user.click(screen.getByLabelText('Acessibilidade'));
  await user.click(screen.getByLabelText('Acessibilidade'));
  await user.click(screen.getByRole('button', { name: 'Submeter' }));

  expect(api.submitFeature.mock.calls[0][0]).toMatchObject({ category: 'INTERFACE', tags: [] });
});

test('US2 CA2: campos obrigatórios em falta mostram o erro e não registam', async () => {
  const user = userEvent.setup();
  const api = { submitFeature: vi.fn().mockResolvedValue({ status: 400, body: { error: 'VALIDATION', fields: { title: 'obrigatório', description: 'obrigatório' } } }) };
  render(<SubmitFeatureForm api={api} />);

  await user.click(screen.getByRole('button', { name: 'Submeter' }));

  expect(await screen.findByText('O título é obrigatório.')).toBeTruthy();
  expect(screen.getByText('A descrição é obrigatória.')).toBeTruthy();
  expect(screen.queryByText('Obrigado! O seu pedido foi enviado.')).toBeNull();
});

test('US2 CA3: título duplicado avisa e deixa cancelar ou submeter na mesma', async () => {
  const user = userEvent.setup();
  const api = {
    submitFeature: vi
      .fn()
      .mockResolvedValueOnce({ status: 409, body: { error: 'DUPLICATE', duplicates: [{ id: 'a', title: 'Modo escuro' }] } })
      .mockResolvedValueOnce({ status: 201, body: {} }),
  };
  render(<SubmitFeatureForm api={api} />);

  await fill(user);
  await user.click(screen.getByRole('button', { name: 'Submeter' }));
  expect(await screen.findByText(/Já existe um pedido com um título igual/)).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Submeter na mesma' }));
  expect(api.submitFeature).toHaveBeenLastCalledWith(expect.anything(), { confirm: true });
  expect(await screen.findByText('Obrigado! O seu pedido foi enviado.')).toBeTruthy();
});

test('cancelar o aviso de duplicado fecha-o sem submeter', async () => {
  const user = userEvent.setup();
  const api = { submitFeature: vi.fn().mockResolvedValue({ status: 409, body: { duplicates: [{ id: 'a', title: 'Modo escuro' }] } }) };
  render(<SubmitFeatureForm api={api} />);

  await fill(user);
  await user.click(screen.getByRole('button', { name: 'Submeter' }));
  await user.click(await screen.findByRole('button', { name: 'Cancelar' }));

  expect(screen.queryByText(/Já existe um pedido/)).toBeNull();
  expect(api.submitFeature).toHaveBeenCalledTimes(1);
});

test('depois de enviar, "Ver os meus pedidos" leva ao ecrã M11', async () => {
  const user = userEvent.setup();
  const onViewMine = vi.fn();
  const api = { submitFeature: vi.fn().mockResolvedValue({ status: 201, body: {} }) };
  render(<SubmitFeatureForm api={api} onViewMine={onViewMine} />);

  await fill(user);
  await user.click(screen.getByRole('button', { name: 'Submeter' }));
  await user.click(await screen.findByRole('button', { name: 'Ver os meus pedidos' }));

  expect(onViewMine).toHaveBeenCalled();
});

test('uma falha do servidor mostra uma mensagem', async () => {
  const user = userEvent.setup();
  const api = { submitFeature: vi.fn().mockResolvedValue({ status: 500, body: null }) };
  render(<SubmitFeatureForm api={api} />);

  await fill(user);
  await user.click(screen.getByRole('button', { name: 'Submeter' }));

  expect(await screen.findByText('Não foi possível enviar o pedido. Tente novamente.')).toBeTruthy();
});

// US2 CA4: o ficheiro escolhido vai com o pedido, em base64.
test('US2 CA4: o anexo escolhido é enviado com o pedido', async () => {
  const user = userEvent.setup();
  const api = { submitFeature: vi.fn().mockResolvedValue({ status: 201, body: {} }) };
  render(<SubmitFeatureForm api={api} />);

  await fill(user);
  await user.upload(screen.getByLabelText(/Anexo/), new File(['olá'], 'nota.txt', { type: 'text/plain' }));
  await user.click(screen.getByRole('button', { name: 'Submeter' }));

  expect(api.submitFeature.mock.calls[0][0].attachment).toEqual({ name: 'nota.txt', type: 'text/plain', data: btoa('ol\xc3\xa1') });
  expect(await screen.findByText('Obrigado! O seu pedido foi enviado.')).toBeTruthy();
});

test('US2 CA4: um tipo de ficheiro que não é aceite é recusado antes de enviar', async () => {
  const user = userEvent.setup({ applyAccept: false });
  const api = { submitFeature: vi.fn() };
  render(<SubmitFeatureForm api={api} />);

  await user.upload(screen.getByLabelText(/Anexo/), new File(['x'], 'a.exe', { type: 'application/x-msdownload' }));

  expect((await screen.findByRole('alert')).textContent).toMatch(/só PNG, JPEG, PDF ou texto/);
  await fill(user);
  await user.click(screen.getByRole('button', { name: 'Submeter' }));
  expect(api.submitFeature.mock.calls[0]?.[0].attachment).toBeUndefined();
});

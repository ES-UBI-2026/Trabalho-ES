import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import DeveloperFeatures from './DeveloperFeatures.jsx';

const feature = (over) => ({ id: 'a', title: 'Modo escuro', description: 'Tema escuro', status: 'EM_DESENVOLVIMENTO', ...over });
const apiWith = (body, status = 200) => ({ listFeatures: vi.fn().mockResolvedValue({ status, body }) });

test('mostra as funcionalidades com o estado e abre os comentários da escolhida', async () => {
  const user = userEvent.setup();
  const onOpenComments = vi.fn();
  render(<DeveloperFeatures api={apiWith([feature(), feature({ id: 'b', title: 'Webhooks', status: 'APROVADO' })])} onOpenComments={onOpenComments} />);

  expect(await screen.findByText('Em desenvolvimento')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Comentários de Webhooks' }));

  expect(onOpenComments).toHaveBeenCalledWith(expect.objectContaining({ id: 'b', title: 'Webhooks' }));
});

test('sem funcionalidades mostra a indicação', async () => {
  render(<DeveloperFeatures api={apiWith([])} onOpenComments={() => {}} />);
  expect(await screen.findByText('Ainda não há funcionalidades.')).toBeTruthy();
});

test('erro ao carregar permite tentar de novo', async () => {
  const user = userEvent.setup();
  const api = { listFeatures: vi.fn().mockResolvedValueOnce({ status: 500, body: null }).mockResolvedValue({ status: 200, body: [feature()] }) };
  render(<DeveloperFeatures api={api} onOpenComments={() => {}} />);

  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));

  expect(await screen.findByText('Modo escuro')).toBeTruthy();
});

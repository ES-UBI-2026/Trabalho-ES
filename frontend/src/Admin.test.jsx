import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import Admin from './Admin.jsx';

const accounts = [
  { id: 'a1', name: 'Admin RoadFlow', email: 'admin@roadflow.pt', role: 'ADMIN' },
  { id: 'h1', name: 'Helena Ribeiro', email: 'helena@roadflow.pt', role: 'CUSTOMER' },
  { id: 't1', name: 'Tiago Silva', email: 'tiago@roadflow.pt', role: 'SOFTWARE_DEVELOPER' },
];
const apiWith = (extra = {}) => ({ listUsers: vi.fn().mockResolvedValue({ status: 200, body: accounts }), ...extra });
const me = { id: 'a1', name: 'Admin RoadFlow', role: 'ADMIN' };

test('mostra as contas com o email e o perfil; o próprio perfil não se altera', async () => {
  render(<Admin api={apiWith()} user={me} />);

  expect(await screen.findByText('helena@roadflow.pt')).toBeTruthy();
  expect(screen.getByLabelText('Perfil de Helena Ribeiro').value).toBe('CUSTOMER');
  expect(screen.getByLabelText('Perfil de Admin RoadFlow').disabled).toBe(true);
  expect(screen.getByLabelText('Perfil de Tiago Silva').disabled).toBe(false);
});

test('mudar o perfil chama a API e mostra a confirmação', async () => {
  const setUserRole = vi.fn().mockResolvedValue({ status: 200, body: { id: 'h1', role: 'PRODUCT_OWNER' } });
  const user = userEvent.setup();
  render(<Admin api={apiWith({ setUserRole })} user={me} />);

  await user.selectOptions(await screen.findByLabelText('Perfil de Helena Ribeiro'), 'PRODUCT_OWNER');

  expect(setUserRole).toHaveBeenCalledWith('h1', 'PRODUCT_OWNER');
  expect(await screen.findByText('Helena Ribeiro passou a Product Owner.')).toBeTruthy();
  expect(screen.getByLabelText('Perfil de Helena Ribeiro').value).toBe('PRODUCT_OWNER');
});

test('se o servidor recusar (developer numa equipa), mostra a razão e o perfil não muda', async () => {
  const setUserRole = vi.fn().mockResolvedValue({ status: 409, body: { error: 'INVALID_STATE', message: 'Este developer está numa equipa: retire-o primeiro' } });
  const user = userEvent.setup();
  render(<Admin api={apiWith({ setUserRole })} user={me} />);

  await user.selectOptions(await screen.findByLabelText('Perfil de Tiago Silva'), 'CUSTOMER');

  expect((await screen.findByRole('alert')).textContent).toBe('Este developer está numa equipa: retire-o primeiro');
  expect(screen.getByLabelText('Perfil de Tiago Silva').value).toBe('SOFTWARE_DEVELOPER');
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import Notifications from './Notifications.jsx';

const note = (over) => ({ id: 'n1', message: 'Foi-lhe atribuído o pedido “Modo escuro”.', createdAt: new Date().toISOString(), readAt: null, ...over });
const apiWith = (items, extra = {}) => ({ listNotifications: vi.fn().mockResolvedValue({ status: 200, body: { unread: items.filter((n) => !n.readAt).length, items } }), ...extra });

test('mostra as notificações, as por ler primeiro com o botão para as marcar', async () => {
  render(<Notifications api={apiWith([note(), note({ id: 'n2', message: 'Já vista', readAt: new Date().toISOString() })])} />);

  expect(await screen.findByText('Foi-lhe atribuído o pedido “Modo escuro”.')).toBeTruthy();
  expect(screen.getByText('Já vista')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: /Marcar como lida/ }).length).toBe(1); // só a por ler
});

test('marcar como lida chama a API, tira o botão e avisa a sidebar para atualizar o total', async () => {
  const markNotificationRead = vi.fn().mockResolvedValue({ status: 204, body: null });
  const onChange = vi.fn();
  const user = userEvent.setup();
  render(<Notifications api={apiWith([note()], { markNotificationRead })} onChange={onChange} />);

  await user.click(await screen.findByRole('button', { name: /Marcar como lida/ }));

  expect(markNotificationRead).toHaveBeenCalledWith('n1');
  expect(screen.queryByRole('button', { name: /Marcar como lida/ })).toBeNull();
  expect(screen.getByText(/lida$/)).toBeTruthy();
  expect(onChange).toHaveBeenCalledTimes(1);
});

test('se a API recusar, a notificação continua por ler', async () => {
  const markNotificationRead = vi.fn().mockResolvedValue({ status: 404, body: null });
  const user = userEvent.setup();
  render(<Notifications api={apiWith([note()], { markNotificationRead })} />);
  await user.click(await screen.findByRole('button', { name: /Marcar como lida/ }));
  expect(screen.getByRole('button', { name: /Marcar como lida/ })).toBeTruthy();
});

test('sem notificações mostra o estado vazio, e um erro ao carregar permite tentar de novo', async () => {
  const { unmount } = render(<Notifications api={apiWith([])} />);
  expect(await screen.findByText('Ainda não há notificações.')).toBeTruthy();
  unmount();

  const api = { listNotifications: vi.fn().mockResolvedValueOnce({ status: 500, body: null }).mockResolvedValueOnce({ status: 200, body: { unread: 0, items: [] } }) };
  const user = userEvent.setup();
  render(<Notifications api={api} />);
  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByText('Ainda não há notificações.')).toBeTruthy();
});

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import Roadmap from './Roadmap.jsx';

const roadmap = {
  sprints: [{ id: 's1', name: 'Sprint 5' }],
  features: [
    { id: 'a', title: 'Tema base', status: 'EM_DESENVOLVIMENTO', sprintId: null, blocked: false, blocking: true, blockedBy: [] },
    { id: 'b', title: 'Modo escuro', status: 'APROVADO', sprintId: 's1', blocked: true, blocking: false, blockedBy: ['a'] },
    { id: 'c', title: 'Sem ligações', status: 'APROVADO', sprintId: 's1', blocked: false, blocking: false, blockedBy: [] },
  ],
  dependencies: [{ featureId: 'b', dependsOnId: 'a' }],
};
const apiWith = (body = roadmap) => ({ getRoadmap: vi.fn().mockResolvedValue({ status: 200, body }) });

test('US4 CA1: desenha uma seta entre os pedidos ligados e destaca o que bloqueia e o que está bloqueado', async () => {
  const { container } = render(<Roadmap api={apiWith()} />);

  expect(await screen.findByRole('img', { name: /Diagrama de dependências/ })).toBeTruthy();
  expect(container.querySelectorAll('g.node').length).toBe(3);
  expect(container.querySelectorAll('path.edge').length).toBe(1);
  expect(within(container.querySelector('g.node.blocking')).getByText('Tema base')).toBeTruthy();
  expect(within(container.querySelector('g.node.blocked')).getByText('Modo escuro')).toBeTruthy();
  expect(container.querySelectorAll('g.node.blocking, g.node.blocked').length).toBe(2); // o pedido sem ligações não se destaca
});

test('as colunas são os sprints, com "Sem sprint" à esquerda, e há uma lista de texto das dependências', async () => {
  const { container } = render(<Roadmap api={apiWith()} />);
  await screen.findByRole('img', { name: /Diagrama/ });

  expect([...container.querySelectorAll('.col-title')].map((t) => t.textContent)).toEqual(['Sem sprint', 'Sprint 5']);
  const list = within(screen.getByRole('list'));
  expect(list.getByText('Modo escuro').closest('li').textContent).toBe('Modo escuro depende de Tema base');
});

test('US4 CA2: filtrar por sprint pede o Roadmap desse sprint', async () => {
  const api = apiWith();
  const user = userEvent.setup();
  render(<Roadmap api={api} />);

  await user.selectOptions(await screen.findByLabelText('Filtrar por sprint'), 's1');

  expect(api.getRoadmap).toHaveBeenLastCalledWith('s1');
  await user.selectOptions(screen.getByLabelText('Filtrar por sprint'), '');
  expect(api.getRoadmap).toHaveBeenLastCalledWith(undefined);
});

test('sem dependências explica como as criar, e sem pedidos mostra o estado vazio', async () => {
  const { unmount } = render(<Roadmap api={apiWith({ ...roadmap, dependencies: [] })} />);
  expect(await screen.findByText(/Nenhum pedido depende de outro/)).toBeTruthy();
  unmount();

  render(<Roadmap api={apiWith({ sprints: [], features: [], dependencies: [] })} />);
  expect(await screen.findByText('Ainda não há pedidos no Roadmap.')).toBeTruthy();
});

test('um erro ao carregar permite tentar de novo', async () => {
  const api = { getRoadmap: vi.fn().mockResolvedValueOnce({ status: 500, body: null }).mockResolvedValueOnce({ status: 200, body: roadmap }) };
  const user = userEvent.setup();
  render(<Roadmap api={api} />);
  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByRole('img', { name: /Diagrama/ })).toBeTruthy();
});

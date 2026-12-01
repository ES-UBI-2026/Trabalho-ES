import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import Dashboard from './Dashboard.jsx';

const metrics = {
  completed: 2,
  averageLeadTimeHours: 66,
  averageCycleTimeHours: 18,
  features: [
    { id: 'a', title: 'Modo escuro', leadTimeHours: 60, cycleTimeHours: 12 },
    { id: 'b', title: '=SOMA(A1)', leadTimeHours: 72, cycleTimeHours: 24 },
  ],
};
const apiWith = (result) => ({ getMetrics: vi.fn().mockResolvedValue(result) });

test('US6 CA1: mostra o Lead Time e o Cycle Time médios e o de cada pedido', async () => {
  render(<Dashboard api={apiWith({ status: 200, body: metrics })} />);

  expect(await screen.findByText('Lead Time médio')).toBeTruthy();
  expect(screen.getByText('2,8 dias')).toBeTruthy(); // 66 horas
  expect(screen.getByText('18 h')).toBeTruthy();
  expect(screen.getByText('Pedidos concluídos').nextSibling.textContent).toBe('2');
  expect(screen.getByText('Modo escuro')).toBeTruthy();
  expect(screen.getByText('2,5 dias')).toBeTruthy(); // 60 horas do Lead Time de "Modo escuro"
});

test('sem pedidos concluídos mostra o estado vazio e não oferece exportar', async () => {
  render(<Dashboard api={apiWith({ status: 200, body: { completed: 0, averageLeadTimeHours: null, averageCycleTimeHours: null, features: [] } })} />);

  expect(await screen.findByText('Ainda não há pedidos concluídos.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Exportar CSV' })).toBeNull();
  expect(screen.getAllByText('—').length).toBe(2); // as duas médias
});

test('erro ao carregar mostra a mensagem e permite tentar de novo', async () => {
  const api = { getMetrics: vi.fn().mockResolvedValueOnce({ status: 500, body: null }).mockResolvedValueOnce({ status: 200, body: metrics }) };
  const user = userEvent.setup();
  render(<Dashboard api={api} />);

  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByText('Lead Time médio')).toBeTruthy();
});

test('US6 CA2: "Exportar CSV" descarrega um ficheiro e protege os títulos que parecem fórmulas', async () => {
  let blob;
  URL.createObjectURL = vi.fn((b) => ((blob = b), 'blob:teste'));
  URL.revokeObjectURL = vi.fn();
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const user = userEvent.setup();
  render(<Dashboard api={apiWith({ status: 200, body: metrics })} />);

  await user.click(await screen.findByRole('button', { name: 'Exportar CSV' }));

  expect(click).toHaveBeenCalledTimes(1);
  const text = await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsText(blob);
  });
  expect(text).toContain('Pedido;Lead Time (h);Cycle Time (h)');
  expect(text).toContain('"Modo escuro";60;12');
  expect(text).toContain('"\'=SOMA(A1)";72;24');
  click.mockRestore();
});

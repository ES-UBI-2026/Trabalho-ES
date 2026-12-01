import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import Profile from './Profile.jsx';

const person = { id: 'u2', name: 'Tiago Silva', role: 'SOFTWARE_DEVELOPER', teams: [{ id: 't1', name: 'Alfa' }, { id: 't2', name: 'Beta' }] };

test('mostra o nome, o perfil e as equipas', async () => {
  const api = { getPerson: vi.fn().mockResolvedValue({ status: 200, body: person }) };
  render(<Profile api={api} id="u2" onBack={() => {}} />);

  expect(await screen.findByRole('heading', { name: 'Tiago Silva' })).toBeTruthy();
  expect(screen.getByText('Software Developer')).toBeTruthy();
  expect(screen.getByText('Alfa, Beta')).toBeTruthy();
  expect(api.getPerson).toHaveBeenCalledWith('u2');
});

test('sem equipas mostra "—" e "Voltar" chama onBack', async () => {
  const onBack = vi.fn();
  const user = userEvent.setup();
  render(<Profile api={{ getPerson: vi.fn().mockResolvedValue({ status: 200, body: { ...person, teams: [] } }) }} id="u2" onBack={onBack} />);

  expect(await screen.findByText('—')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Voltar' }));
  expect(onBack).toHaveBeenCalledTimes(1);
});

test('um perfil que não carrega (ou que não existe) mostra o erro e deixa tentar de novo', async () => {
  const getPerson = vi.fn().mockResolvedValueOnce({ status: 404, body: null }).mockResolvedValueOnce({ status: 200, body: person });
  const user = userEvent.setup();
  render(<Profile api={{ getPerson }} id="u2" onBack={() => {}} />);

  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByRole('heading', { name: 'Tiago Silva' })).toBeTruthy();
});

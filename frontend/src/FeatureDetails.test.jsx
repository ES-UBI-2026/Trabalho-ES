import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, test, expect } from 'vitest';
import FeatureDetails from './FeatureDetails.jsx';

const feature = { id: 'f1', title: 'Modo escuro', links: ['https://exemplo.pt/pr/1'] };

test('"Gerar com IA" preenche a história e os critérios, mantém as ligações e não grava sozinho', async () => {
  const api = { suggestStory: vi.fn().mockResolvedValue({ status: 200, body: { story: 'Como utilizador, quero X.', criteria: ['Dado A', 'Dado B'] } }), saveDetails: vi.fn() };
  const user = userEvent.setup();
  render(<FeatureDetails api={api} feature={feature} canEdit />);

  await user.click(screen.getByRole('button', { name: 'Gerar com IA' }));

  expect(api.suggestStory).toHaveBeenCalledWith('f1');
  expect(screen.getByLabelText('História').value).toBe('Como utilizador, quero X.');
  expect(screen.getByLabelText('Critérios de aceitação (um por linha)').value).toBe('Dado A\nDado B');
  expect(screen.getByLabelText('Ligações (uma por linha, http ou https)').value).toBe('https://exemplo.pt/pr/1');
  expect(api.saveDetails).not.toHaveBeenCalled();
});

test('se a sugestão falhar, avisa; quem não edita não vê o botão', async () => {
  const user = userEvent.setup();
  const { unmount } = render(<FeatureDetails api={{ suggestStory: vi.fn().mockResolvedValue({ status: 500 }) }} feature={feature} canEdit />);
  await user.click(screen.getByRole('button', { name: 'Gerar com IA' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível gerar');
  unmount();

  render(<FeatureDetails api={{}} feature={feature} canEdit={false} />);
  expect(screen.queryByRole('button', { name: 'Gerar com IA' })).toBeNull();
});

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

test('sem milestone, estimativa, atribuição ou tags o painel mostra "—" e não mostra as tags', async () => {
  const bare = { ...feature, tags: [], effort: null, milestoneId: null };
  render(<FeatureComments api={apiWith([])} feature={bare} onBack={() => {}} />);

  const panel = within(screen.getByLabelText('Detalhes'));
  expect((await panel.findAllByText('—')).length).toBe(6); // estimativa, milestone, equipa, sprint, developer e dependências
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

test('o developer conclui o pedido em desenvolvimento e o detalhe passa a mostrar o novo estado', async () => {
  const advanceFeature = vi.fn().mockResolvedValue({ status: 200, body: { status: 'CONCLUIDA', completedAt: '2026-11-17T10:00:00Z' } });
  const onChange = vi.fn();
  const user = userEvent.setup();
  render(<FeatureComments api={apiWith([], { advanceFeature })} feature={{ ...feature, status: 'EM_DESENVOLVIMENTO' }} onBack={() => {}} canAdvance onChange={onChange} />);

  await user.click(await screen.findByRole('button', { name: 'Marcar como concluída' }));

  expect(advanceFeature).toHaveBeenCalledWith('f1', 'CONCLUIDA');
  expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'f1', votes: 128, status: 'CONCLUIDA' }));
});

test('um pedido aprovado não tem botão para começar: começar é a Product Owner atribuí-lo a uma equipa', async () => {
  render(<FeatureComments api={apiWith([])} feature={feature} onBack={() => {}} canAdvance />);
  await screen.findByText('Ainda não há comentários.');
  expect(screen.queryByRole('button', { name: /Iniciar desenvolvimento/ })).toBeNull();
});

test('um pedido em desenvolvimento pode ser marcado como concluído, e uma falha mostra uma mensagem', async () => {
  const advanceFeature = vi.fn().mockResolvedValue({ status: 409, body: { error: 'INVALID_STATE' } });
  const user = userEvent.setup();
  render(<FeatureComments api={apiWith([], { advanceFeature })} feature={{ ...feature, status: 'EM_DESENVOLVIMENTO' }} onBack={() => {}} canAdvance />);

  await user.click(await screen.findByRole('button', { name: 'Marcar como concluída' }));

  expect(advanceFeature).toHaveBeenCalledWith('f1', 'CONCLUIDA');
  expect(await screen.findByText('Não foi possível atualizar o estado. Tente novamente.')).toBeTruthy();
});

test('sem ser developer, ou com o pedido já concluído ou em análise, não há botão para avançar', async () => {
  const { rerender } = render(<FeatureComments api={apiWith([])} feature={feature} onBack={() => {}} />);
  await screen.findByText('Ainda não há comentários.');
  expect(screen.queryByRole('button', { name: /Iniciar desenvolvimento|Marcar como concluída/ })).toBeNull();

  for (const status of ['EM_ANALISE', 'CONCLUIDA', 'REJEITADO']) {
    rerender(<FeatureComments api={apiWith([])} feature={{ ...feature, status }} onBack={() => {}} canAdvance />);
    expect(screen.queryByRole('button', { name: /Iniciar desenvolvimento|Marcar como concluída/ })).toBeNull();
  }
});

test('a migalha de pão volta à lista de onde veio', async () => {
  const user = userEvent.setup();
  const onBack = vi.fn();
  render(<FeatureComments api={apiWith([])} feature={feature} onBack={onBack} backLabel="Portal de pedidos" />);

  await user.click(await screen.findByRole('button', { name: 'Portal de pedidos' }));
  expect(onBack).toHaveBeenCalled();
});

const roadmapOf = (features, dependencies) => ({ getRoadmap: vi.fn().mockResolvedValue({ status: 200, body: { sprints: [], features, dependencies } }) });
const node = (id, title, status = 'APROVADO') => ({ id, title, status });

test('US4: o detalhe mostra de que pedidos depende, com o estado', async () => {
  const api = apiWith([], roadmapOf([node('f1', 'Modo escuro'), node('b', 'Tema base', 'EM_DESENVOLVIMENTO')], [{ featureId: 'f1', dependsOnId: 'b' }]));
  render(<FeatureComments api={api} feature={feature} onBack={() => {}} />);

  const panel = within(screen.getByLabelText('Detalhes'));
  expect(await panel.findByText('Tema base')).toBeTruthy();
  expect(panel.getByText('Em desenvolvimento')).toBeTruthy();
  expect(panel.queryByRole('button', { name: /Remover a dependência/ })).toBeNull(); // sem permissão para ligar
});

test('US4: quem pode ligar adiciona uma dependência, e o painel recarrega', async () => {
  const roadmap = roadmapOf([node('f1', 'Modo escuro'), node('b', 'Tema base'), node('c', 'Ícones')], []);
  const addDependency = vi.fn().mockResolvedValue({ status: 201, body: {} });
  const user = userEvent.setup();
  render(<FeatureComments api={apiWith([], { ...roadmap, addDependency })} feature={feature} onBack={() => {}} canLink />);

  const select = await screen.findByLabelText('Adicionar dependência');
  expect([...select.options].map((o) => o.textContent)).toEqual(['Depende de…', 'Tema base', 'Ícones']); // não oferece o próprio pedido
  await user.selectOptions(select, 'c');
  await user.click(screen.getByRole('button', { name: 'Adicionar' }));

  expect(addDependency).toHaveBeenCalledWith('f1', 'c');
  await vi.waitFor(() => expect(roadmap.getRoadmap).toHaveBeenCalledTimes(2));
});

test('US4: remover uma dependência, e um ciclo mostra o aviso', async () => {
  const roadmap = roadmapOf([node('f1', 'Modo escuro'), node('b', 'Tema base'), node('c', 'Ícones')], [{ featureId: 'f1', dependsOnId: 'b' }]);
  const removeDependency = vi.fn().mockResolvedValue({ status: 204, body: null });
  const addDependency = vi.fn().mockResolvedValue({ status: 409, body: { error: 'INVALID_STATE' } });
  const user = userEvent.setup();
  render(<FeatureComments api={apiWith([], { ...roadmap, removeDependency, addDependency })} feature={feature} onBack={() => {}} canLink />);

  await user.selectOptions(await screen.findByLabelText('Adicionar dependência'), 'c');
  await user.click(screen.getByRole('button', { name: 'Adicionar' }));
  expect(await screen.findByText('Esta dependência criaria um ciclo.')).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Remover a dependência de Tema base' }));
  expect(removeDependency).toHaveBeenCalledWith('f1', 'b');
});

test('um pedido que ainda não está no Roadmap (em análise) não oferece dependências', async () => {
  render(<FeatureComments api={apiWith([], roadmapOf([node('b', 'Tema base')], []))} feature={{ ...feature, status: 'EM_ANALISE' }} onBack={() => {}} canLink />);
  await screen.findByText('Ainda não há comentários.');
  expect(screen.queryByLabelText('Adicionar dependência')).toBeNull();
});

test('um developer que não é o atribuído vê porque não pode concluir o pedido', async () => {
  const advanceFeature = vi.fn().mockResolvedValue({ status: 403, body: { error: 'FORBIDDEN' } });
  const user = userEvent.setup();
  render(<FeatureComments api={apiWith([], { advanceFeature })} feature={{ ...feature, status: 'EM_DESENVOLVIMENTO' }} onBack={() => {}} canAdvance />);

  await user.click(await screen.findByRole('button', { name: 'Marcar como concluída' }));

  expect(await screen.findByText(/Este pedido foi atribuído a outro developer ou equipa/)).toBeTruthy();
});

const person = (id, name, role = 'SOFTWARE_DEVELOPER') => ({ id, name, role });
const mentioned = [{ id: 'u2', name: 'Tiago Silva' }];

test('US7 CA2: o "@Nome" mencionado é uma ligação ao perfil', async () => {
  const onOpenProfile = vi.fn();
  const user = userEvent.setup();
  render(<FeatureComments api={apiWith([comment({ text: 'Vê isto, @Tiago Silva, por favor', mentions: mentioned })])} feature={feature} onBack={() => {}} onOpenProfile={onOpenProfile} />);

  const link = await screen.findByRole('button', { name: '@Tiago Silva' });
  expect(link.closest('p').textContent).toBe('Vê isto, @Tiago Silva, por favor');
  await user.click(link);
  expect(onOpenProfile).toHaveBeenCalledWith('u2');
});

test('um "@" sem pessoa mencionada fica como texto, e sem onOpenProfile a menção não é um botão', async () => {
  render(<FeatureComments api={apiWith([comment({ id: 'c1', text: 'Escrevi @Ninguém', mentions: [] }), comment({ id: 'c2', text: 'Olá @Tiago Silva', mentions: mentioned })])} feature={feature} onBack={() => {}} />);

  expect(await screen.findByText('Escrevi @Ninguém')).toBeTruthy();
  expect(screen.queryByRole('button', { name: '@Tiago Silva' })).toBeNull();
  expect(screen.getByText('@Tiago Silva').className).toBe('mention');
});

test('mais do que uma menção, e a maiúscula do que se escreveu fica como foi escrita', async () => {
  const text = 'cc @tiago silva e @Sofia Almeida';
  render(<FeatureComments api={apiWith([comment({ text, mentions: [...mentioned, { id: 'u3', name: 'Sofia Almeida' }] })])} feature={feature} onBack={() => {}} onOpenProfile={() => {}} />);
  expect(await screen.findByRole('button', { name: '@tiago silva' })).toBeTruthy();
  expect(screen.getByRole('button', { name: '@Sofia Almeida' })).toBeTruthy();
});

test('US7 CA2: ao escrever "@" aparecem as sugestões da equipa e escolher uma completa o nome', async () => {
  const listPeople = vi.fn().mockResolvedValue({ status: 200, body: [person('u2', 'Tiago Silva'), person('u3', 'Sofia Almeida', 'PRODUCT_OWNER')] });
  const user = userEvent.setup();
  render(<FeatureComments api={apiWith([], { listPeople })} feature={feature} onBack={() => {}} />);
  await screen.findByText('Ainda não há comentários.');

  const box = screen.getByLabelText('Comentário');
  await user.type(box, 'Podes ver, @ti');
  const suggestion = await screen.findByRole('button', { name: '@Tiago Silva' });
  expect(screen.queryByRole('button', { name: '@Sofia Almeida' })).toBeNull(); // só as que começam por "ti"
  await user.click(suggestion);

  expect(box.value).toBe('Podes ver, @Tiago Silva ');
  expect(screen.queryByRole('list', { name: 'Sugestões de menção' })).toBeNull(); // já escolheu
});

test('sem "@" no fim do texto não há sugestões, e um "@" a meio de uma palavra também não as abre', async () => {
  const listPeople = vi.fn().mockResolvedValue({ status: 200, body: [person('u2', 'Tiago Silva')] });
  const user = userEvent.setup();
  render(<FeatureComments api={apiWith([], { listPeople })} feature={feature} onBack={() => {}} />);
  await screen.findByText('Ainda não há comentários.');

  const box = screen.getByLabelText('Comentário');
  await user.type(box, 'escreve para ti@');
  expect(screen.queryByRole('list', { name: 'Sugestões de menção' })).toBeNull();
  await user.clear(box);
  await user.type(box, '@ti e depois mais texto');
  expect(screen.queryByRole('list', { name: 'Sugestões de menção' })).toBeNull();
});

test('M7: mostra a história, os critérios e as ligações; só abre ligações http(s) numa janela nova', async () => {
  const f = { ...feature, story: 'Como cliente quero o tema escuro', criteria: ['Dado A, então B'], links: ['https://github.com/x/y/pull/9'] };
  render(<FeatureComments api={apiWith([])} feature={f} onBack={() => {}} />);

  expect(await screen.findByText('Como cliente quero o tema escuro')).toBeTruthy();
  expect(screen.getByText('Dado A, então B')).toBeTruthy();
  const link = screen.getByRole('link', { name: 'https://github.com/x/y/pull/9' });
  expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  expect(screen.queryByRole('button', { name: /detalhes/i })).toBeNull(); // quem não edita não vê o botão
});

test('M7: a PO ou o developer editam os detalhes e a lista passa a mostrá-los', async () => {
  const saveDetails = vi.fn().mockResolvedValue({ status: 200, body: { story: 'Nova história', criteria: ['Um', 'Dois'], links: [] } });
  const onChange = vi.fn();
  const user = userEvent.setup();
  render(<FeatureComments api={apiWith([], { saveDetails })} feature={feature} canLink onChange={onChange} onBack={() => {}} />);

  await user.click(await screen.findByRole('button', { name: 'Acrescentar detalhes' }));
  await user.type(screen.getByLabelText('História'), 'Nova história');
  await user.type(screen.getByLabelText(/Critérios/), 'Um{Enter}Dois');
  await user.click(screen.getByRole('button', { name: 'Guardar' }));

  expect(saveDetails).toHaveBeenCalledWith('f1', { story: 'Nova história', criteria: ['Um', 'Dois'], links: [] });
  expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'f1', story: 'Nova história', criteria: ['Um', 'Dois'] }));
});

test('M7: ligações inválidas mostram a mensagem do servidor e mantêm o formulário aberto', async () => {
  const saveDetails = vi.fn().mockResolvedValue({ status: 400, body: { error: 'VALIDATION', fields: { links: 'até 5 ligações http ou https' } } });
  const user = userEvent.setup();
  render(<FeatureComments api={apiWith([], { saveDetails })} feature={feature} canLink onBack={() => {}} />);

  await user.click(await screen.findByRole('button', { name: 'Acrescentar detalhes' }));
  await user.type(screen.getByLabelText(/Ligações/), 'javascript:alert(1)');
  await user.click(screen.getByRole('button', { name: 'Guardar' }));

  expect((await screen.findByRole('alert')).textContent).toBe('Ligações: até 5 ligações http ou https.');
  expect(screen.getByLabelText(/Ligações/)).toBeTruthy();
});

test('a PO corrige o impacto e a estimativa de um pedido aprovado e guarda', async () => {
  const setEstimate = vi.fn().mockResolvedValue({ status: 200, body: { impact: 30, effort: 8 } });
  const onChange = vi.fn();
  const user = userEvent.setup();
  render(<FeatureComments api={apiWith([], { setEstimate })} feature={feature} canEstimate onChange={onChange} onBack={() => {}} />);

  const save = await screen.findByRole('button', { name: 'Guardar estimativa' });
  expect(save.disabled).toBe(true); // nada mudou
  await user.selectOptions(screen.getByLabelText('Impacto'), 'BAIXO');
  await user.selectOptions(screen.getByLabelText('Estimativa'), '8');
  await user.click(save);

  expect(setEstimate).toHaveBeenCalledWith('f1', 8, 'BAIXO');
  expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'f1', impact: 30, effort: 8 }));
});

test('sem permissão, ou num pedido já em desenvolvimento, o impacto e a estimativa só se leem', async () => {
  render(<FeatureComments api={apiWith([])} feature={feature} onBack={() => {}} />);
  expect(await screen.findByText('Alto')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Guardar estimativa' })).toBeNull();
});

test('I-04: no detalhe, quem pode editar altera o pedido e vê o histórico de versões anteriores', async () => {
  const user = userEvent.setup();
  const edited = { ...feature, title: 'Modo noturno', description: 'Tema escuro revisto', category: 'SECURITY', tags: ['UI', 'MOBILE'] };
  const listVersions = vi
    .fn()
    .mockResolvedValueOnce({ status: 200, body: [] })
    .mockResolvedValueOnce({
      status: 200,
      body: [
        {
          featureId: 'f1',
          version: 1,
          title: 'Modo escuro',
          description: 'Tema escuro para uso noturno',
          category: 'INTERFACE',
          tags: ['UI'],
          editedBy: 'sofia',
          editedByName: 'Sofia Almeida',
          editedAt: new Date().toISOString(),
        },
      ],
    });
  const editFeature = vi.fn().mockResolvedValue({ status: 200, body: edited });
  const onChange = vi.fn();
  render(<FeatureComments api={apiWith([], { editFeature, listVersions })} feature={feature} canEditFeature onChange={onChange} onBack={() => {}} />);

  await user.click(await screen.findByRole('button', { name: 'Editar' }));
  expect(screen.getByLabelText('Título').value).toBe('Modo escuro');
  await user.clear(screen.getByLabelText('Título'));
  await user.type(screen.getByLabelText('Título'), 'Modo noturno');
  await user.click(screen.getByRole('button', { name: 'Guardar alterações' }));

  expect(editFeature).toHaveBeenCalledWith(
    'f1',
    { title: 'Modo noturno', description: 'Tema escuro para uso noturno', category: 'INTERFACE', tags: ['UI'] },
    { confirm: false },
  );
  expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'f1', title: 'Modo noturno' }));
  expect(await screen.findByRole('heading', { name: 'Histórico de versões' })).toBeTruthy();
  expect(screen.getByText('v1 · Modo escuro')).toBeTruthy();
  expect(screen.getByText(/Sofia Almeida/)).toBeTruthy();
});

test('I-04: num pedido concluído ou sem permissão não aparece o botão Editar', async () => {
  const { rerender } = render(<FeatureComments api={apiWith([])} feature={feature} onBack={() => {}} />);
  await screen.findByText('Ainda não há comentários.');
  expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull();

  rerender(<FeatureComments api={apiWith([])} feature={{ ...feature, status: 'CONCLUIDA' }} canEditFeature onBack={() => {}} />);
  expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull();
});

test('I-30: o painel de detalhes mostra a equipa, o sprint e o developer atribuídos', async () => {
  const assigned = { ...feature, status: 'EM_DESENVOLVIMENTO', teamId: 't1', sprintId: 's1', assigneeId: 'u2' };
  const api = apiWith([], {
    listTeams: vi.fn().mockResolvedValue({ status: 200, body: [{ id: 't1', name: 'Equipa Alfa' }] }),
    listSprints: vi.fn().mockResolvedValue({ status: 200, body: [{ id: 's1', name: 'Sprint 5' }] }),
    listPeople: vi.fn().mockResolvedValue({ status: 200, body: [person('u2', 'Tiago Silva')] }),
  });
  render(<FeatureComments api={api} feature={assigned} onBack={() => {}} />);

  const panel = within(screen.getByLabelText('Detalhes'));
  expect(await panel.findByText('Equipa Alfa')).toBeTruthy();
  expect(await panel.findByText('Sprint 5')).toBeTruthy();
  expect(await panel.findByText('Tiago Silva')).toBeTruthy();
});

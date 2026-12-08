import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';

let app;
before(async () => {
  app = await startApp();
});
after(() => app.close());

const customer = () => token(Role.CUSTOMER);

test('POST /api/features sem token devolve 401', async () => {
  const res = await app.call('POST', '/api/features', { body: { title: 'X', description: 'Y' } });
  assert.equal(res.status, 401);
});

test('POST /api/features com token de outro segredo devolve 401', async () => {
  const tk = jwt.sign({ sub: 'u1', role: Role.CUSTOMER }, 'outro-segredo');
  const res = await app.call('POST', '/api/features', { tk, body: { title: 'X', description: 'Y' } });
  assert.equal(res.status, 401);
});

test('POST /api/features com perfil que não é Customer devolve 403', async () => {
  const res = await app.call('POST', '/api/features', { tk: token(Role.PRODUCT_OWNER), body: { title: 'X', description: 'Y' } });
  assert.equal(res.status, 403);
});

test('POST /api/features válido devolve 201 e estado EM_ANALISE (US2 CA1)', async () => {
  const res = await app.call('POST', '/api/features', { tk: customer(), body: { title: 'Modo Escuro', description: 'Tema escuro' } });
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.status, 'EM_ANALISE');
  assert.equal(body.submitterId, 'u1');
});

test('o cliente não consegue definir id, estado, impacto nem esforço', async () => {
  const res = await app.call('POST', '/api/features', {
    tk: customer(),
    body: { title: 'Tentativa', description: 'Campos a mais', id: 'FR-1', status: 'CONCLUIDA', impact: 100, effort: 1, priorityScore: 99 },
  });
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.notEqual(body.id, 'FR-1');
  assert.equal(body.status, 'EM_ANALISE');
  assert.equal(body.impact, null);
  assert.equal(body.effort, null);
  assert.equal(body.priorityScore, 0);
});

test('POST /api/features sem título devolve 400 com o campo em falta (US2 CA2)', async () => {
  const res = await app.call('POST', '/api/features', { tk: customer(), body: { description: 'Sem título' } });
  assert.equal(res.status, 400);
  assert.deepEqual((await res.json()).fields, { title: 'obrigatório' });
});

test('POST /api/features com JSON inválido devolve 400', async () => {
  const res = await app.call('POST', '/api/features', { tk: customer(), raw: '{' });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, 'BAD_JSON');
});

test('POST /api/features duplicado devolve 409 e ?confirm=true avança (US2 CA3)', async () => {
  const body = { title: 'Exportar PDF', description: 'Relatórios em PDF' };
  assert.equal((await app.call('POST', '/api/features', { tk: customer(), body })).status, 201);

  const dup = await app.call('POST', '/api/features', { tk: customer(), body });
  assert.equal(dup.status, 409);
  assert.equal((await dup.json()).duplicates.length, 1);

  assert.equal((await app.call('POST', '/api/features?confirm=true', { tk: customer(), body })).status, 201);
});

test('GET /api/features exige token e devolve os pedidos com votos', async () => {
  assert.equal((await app.call('GET', '/api/features')).status, 401);

  const res = await app.call('GET', '/api/features', { tk: customer() });
  assert.equal(res.status, 200);
  const list = await res.json();
  assert.ok(list.length >= 1);
  assert.equal(list[0].votes, 0);
  assert.equal(list[0].votedByMe, false);
});

test('o Cliente não vê pedidos rejeitados de outros, nem o motivo, nem dados internos; os seus (com o motivo) sim', async () => {
  const app = await startApp();
  try {
    const helena = token(Role.CUSTOMER, 'helena');
    const rui = token(Role.CUSTOMER, 'rui');
    const po = token(Role.PRODUCT_OWNER, 'sofia');
    const submit = async (tk, title) => (await (await app.call('POST', '/api/features', { tk, body: { title, description: 'Descrição' } })).json()).id;
    const reject = (id) => app.call('PATCH', `/api/features/${id}/status`, { tk: po, body: { status: 'REJEITADO', reason: 'Fora do âmbito' } });

    const helenaRejected = await submit(helena, 'Rejeitado da Helena');
    const ruiOpen = await submit(rui, 'Aberto do Rui');
    await reject(helenaRejected);

    const asRui = await (await app.call('GET', '/api/features', { tk: rui })).json();
    assert.deepEqual(asRui.map((f) => f.title), ['Aberto do Rui']); // o rejeitado da Helena não aparece
    for (const internal of ['submitterId', 'priorityScore', 'impact', 'effort', 'manualPriority']) assert.equal(internal in asRui[0], false, internal);

    const asHelena = await (await app.call('GET', '/api/features', { tk: helena })).json();
    const own = asHelena.find((f) => f.id === helenaRejected);
    assert.equal(own.decisionNote, 'Fora do âmbito'); // a Helena vê o motivo do seu pedido (M11)
    assert.equal(own.mine, true);
    const others = asHelena.find((f) => f.id === ruiOpen);
    assert.ok(others);
    assert.equal('decisionNote' in others, false); // o motivo só aparece nos pedidos do próprio

    const asPo = await (await app.call('GET', '/api/features', { tk: po })).json();
    assert.equal(asPo.length, 2); // a equipa vê tudo
    assert.ok('submitterId' in asPo[0] && 'priorityScore' in asPo[0]);
  } finally {
    app.close();
  }
});

test('I-04: PUT /api/features/:id e GET /api/features/:id/versions (regras, validação, duplicados e histórico)', async () => {
  const app = await startApp();
  try {
    const helena = token(Role.CUSTOMER, 'helena');
    const rui = token(Role.CUSTOMER, 'rui');
    const po = token(Role.PRODUCT_OWNER, 'sofia');
    const dev = token(Role.SOFTWARE_DEVELOPER, 'tiago');

    const created = await (
      await app.call('POST', '/api/features', {
        tk: helena,
        body: { title: 'Modo escuro original', description: 'Tema escuro', category: 'INTERFACE', tags: ['UI'] },
      })
    ).json();
    const other = await (
      await app.call('POST', '/api/features', {
        tk: rui,
        body: { title: 'Outro pedido existente', description: 'Outra descrição' },
      })
    ).json();

    // Sem token -> 401; perfil sem permissão -> 403; outro cliente -> 403; id inválido -> 404
    assert.equal((await app.call('PUT', `/api/features/${created.id}`, { body: { title: 'X', description: 'Y' } })).status, 401);
    assert.equal((await app.call('GET', `/api/features/${created.id}/versions`)).status, 401);
    assert.equal((await app.call('PUT', `/api/features/${created.id}`, { tk: dev, body: { title: 'X', description: 'Y' } })).status, 403);
    assert.equal((await app.call('PUT', `/api/features/${created.id}`, { tk: rui, body: { title: 'X', description: 'Y' } })).status, 403);
    assert.equal((await app.call('PUT', '/api/features/nao-e-uuid', { tk: po, body: { title: 'X', description: 'Y' } })).status, 404);
    assert.equal((await app.call('GET', '/api/features/nao-e-uuid/versions', { tk: po })).status, 404);

    // Validação -> 400
    const bad = await app.call('PUT', `/api/features/${created.id}`, { tk: helena, body: { title: '', description: '' } });
    assert.equal(bad.status, 400);
    assert.deepEqual((await bad.json()).fields, { title: 'obrigatório', description: 'obrigatório' });

    // Duplicado -> 409 e ?confirm=true avança
    const dup = await app.call('PUT', `/api/features/${created.id}`, {
      tk: helena,
      body: { title: other.title, description: 'Tema escuro atualizado' },
    });
    assert.equal(dup.status, 409);
    assert.equal((await dup.json()).error, 'DUPLICATE');

    // Edição válida pela autora em EM_ANALISE -> 200
    const editedByAuthor = await app.call('PUT', `/api/features/${created.id}`, {
      tk: helena,
      body: { title: 'Modo noturno', description: 'Tema escuro melhorado', category: 'SECURITY', tags: ['UI', 'ACCESSIBILITY'] },
    });
    assert.equal(editedByAuthor.status, 200);
    const afterAuthor = await editedByAuthor.json();
    assert.equal(afterAuthor.title, 'Modo noturno');
    assert.equal(afterAuthor.category, 'SECURITY');
    assert.deepEqual(afterAuthor.tags, ['UI', 'ACCESSIBILITY']);

    // Depois de aprovado, autora recebe 409; PO continua a poder editar
    await app.call('PATCH', `/api/features/${created.id}/status`, { tk: po, body: { status: 'APROVADO' } });
    assert.equal((await app.call('PUT', `/api/features/${created.id}`, { tk: helena, body: { title: 'Tarde demais', description: 'D' } })).status, 409);

    const editedByPo = await app.call('PUT', `/api/features/${created.id}?confirm=true`, {
      tk: po,
      body: { title: other.title, description: 'Ajustado pela PO', category: 'INTERFACE', tags: [] },
    });
    assert.equal(editedByPo.status, 200);

    // Histórico devolve as duas versões anteriores pela ordem
    const versionsRes = await app.call('GET', `/api/features/${created.id}/versions`, { tk: dev });
    assert.equal(versionsRes.status, 200);
    const versions = await versionsRes.json();
    assert.deepEqual(
      versions.map((v) => [v.version, v.title, v.editedBy]),
      [
        [1, 'Modo escuro original', 'helena'],
        [2, 'Modo noturno', 'sofia'],
      ],
    );

    // Concluído: nem a PO pode editar
    await app.featureRepository.updateStatus(created.id, 'CONCLUIDA');
    assert.equal((await app.call('PUT', `/api/features/${created.id}`, { tk: po, body: { title: 'Fim', description: 'D' } })).status, 409);
  } finally {
    app.close();
  }
});

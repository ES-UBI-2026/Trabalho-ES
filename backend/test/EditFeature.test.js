import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EditFeature, ListFeatureVersions } from '../src/usecases/EditFeature.js';
import { SubmitFeature } from '../src/usecases/SubmitFeature.js';
import { Notifier } from '../src/usecases/Notifier.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { InMemoryNotificationRepository } from '../src/infrastructure/InMemoryNotificationRepository.js';
import { InMemoryUserRepository } from '../src/infrastructure/InMemoryUserRepository.js';
import { FeatureStatus, Role } from '../src/domain/enums.js';
import { DuplicateError, ForbiddenError, InvalidStateError, NotFoundError, ValidationError } from '../src/domain/errors.js';

function setup() {
  const features = new InMemoryFeatureRepository();
  const notifications = new InMemoryNotificationRepository();
  const users = new InMemoryUserRepository();
  const notifier = new Notifier(notifications, users, { send: async () => {} });
  const submit = new SubmitFeature(features);
  const edit = new EditFeature(features, notifier);
  const listVersions = new ListFeatureVersions(features, users);
  return { features, notifications, users, submit, edit, listVersions };
}

test('autor edita o próprio pedido em EM_ANALISE e guarda a versão anterior', async () => {
  const { submit, edit, listVersions, features } = setup();
  const f = await submit.execute({ title: 'Modo escuro', description: 'Tema escuro', category: 'INTERFACE', tags: ['UI'], submitterId: 'helena' });

  const updated = await edit.execute({
    featureId: f.id,
    userId: 'helena',
    role: Role.CUSTOMER,
    title: 'Modo noturno',
    description: 'Tema escuro com contraste alto',
    category: 'REPORTS',
    tags: ['UI', 'ACCESSIBILITY'],
  });

  assert.equal(updated.title, 'Modo noturno');
  assert.equal(updated.description, 'Tema escuro com contraste alto');
  assert.equal(updated.category, 'REPORTS');
  assert.deepEqual(updated.tags, ['UI', 'ACCESSIBILITY']);

  const stored = await features.findById(f.id);
  assert.equal(stored.title, 'Modo noturno');

  const versions = await listVersions.execute({ featureId: f.id, userId: 'helena', role: Role.CUSTOMER });
  assert.equal(versions.length, 1);
  assert.equal(versions[0].version, 1);
  assert.equal(versions[0].title, 'Modo escuro');
  assert.equal(versions[0].description, 'Tema escuro');
  assert.equal(versions[0].category, 'INTERFACE');
  assert.deepEqual(versions[0].tags, ['UI']);
  assert.equal(versions[0].editedBy, 'helena');
  assert.ok(versions[0].editedAt instanceof Date);
});

test('outro cliente não pode editar o pedido de outra pessoa (ForbiddenError)', async () => {
  const { submit, edit } = setup();
  const f = await submit.execute({ title: 'Modo escuro', description: 'Tema escuro', submitterId: 'helena' });

  await assert.rejects(
    edit.execute({ featureId: f.id, userId: 'rui', role: Role.CUSTOMER, title: 'Alterado', description: 'Outra' }),
    ForbiddenError,
  );
});

test('autor não pode editar depois de sair de EM_ANALISE (InvalidStateError)', async () => {
  const { submit, edit, features } = setup();
  const f = await submit.execute({ title: 'Modo escuro', description: 'Tema escuro', submitterId: 'helena' });

  for (const status of [FeatureStatus.APROVADO, FeatureStatus.REJEITADO, FeatureStatus.EM_DESENVOLVIMENTO, FeatureStatus.CONCLUIDA]) {
    await features.updateStatus(f.id, status);
    await assert.rejects(
      edit.execute({ featureId: f.id, userId: 'helena', role: Role.CUSTOMER, title: 'Alterado', description: 'Outra' }),
      InvalidStateError,
    );
  }
});

test('a Product Owner e o Admin editam em qualquer estado exceto CONCLUIDA', async () => {
  const { submit, edit, features } = setup();
  const f = await submit.execute({ title: 'Pedido inicial', description: 'Descrição inicial', submitterId: 'helena' });

  for (const status of [FeatureStatus.EM_ANALISE, FeatureStatus.APROVADO, FeatureStatus.REJEITADO, FeatureStatus.EM_DESENVOLVIMENTO]) {
    await features.updateStatus(f.id, status);
    const updated = await edit.execute({
      featureId: f.id,
      userId: 'sofia',
      role: Role.PRODUCT_OWNER,
      title: `Pedido ${status}`,
      description: 'Atualizado pela PO',
    });
    assert.equal(updated.title, `Pedido ${status}`);
  }

  const adminEdited = await edit.execute({
    featureId: f.id,
    userId: 'admin',
    role: Role.ADMIN,
    title: 'Pedido pelo Admin',
    description: 'Atualizado pelo Admin',
  });
  assert.equal(adminEdited.title, 'Pedido pelo Admin');

  await features.updateStatus(f.id, FeatureStatus.CONCLUIDA);
  await assert.rejects(
    edit.execute({ featureId: f.id, userId: 'sofia', role: Role.PRODUCT_OWNER, title: 'Depois de concluído', description: 'X' }),
    InvalidStateError,
  );
  await assert.rejects(
    edit.execute({ featureId: f.id, userId: 'admin', role: Role.ADMIN, title: 'Depois de concluído', description: 'X' }),
    InvalidStateError,
  );
});

test('outros perfis (Developer, Scrum Master) não podem editar pedidos (ForbiddenError)', async () => {
  const { submit, edit } = setup();
  const f = await submit.execute({ title: 'Modo escuro', description: 'Tema escuro', submitterId: 'helena' });

  for (const role of [Role.SOFTWARE_DEVELOPER, Role.SCRUM_MASTER]) {
    await assert.rejects(
      edit.execute({ featureId: f.id, userId: 'staff', role, title: 'Outro', description: 'Desc' }),
      ForbiddenError,
    );
  }
});

test('pedido inexistente lança NotFoundError na edição e no histórico', async () => {
  const { edit, listVersions } = setup();
  await assert.rejects(
    edit.execute({ featureId: 'nao-existe', userId: 'sofia', role: Role.PRODUCT_OWNER, title: 'X', description: 'Y' }),
    NotFoundError,
  );
  await assert.rejects(listVersions.execute({ featureId: 'nao-existe', userId: 'sofia', role: Role.PRODUCT_OWNER }), NotFoundError);
});

test('validação na edição recusa campos inválidos e não grava versão', async () => {
  const { submit, edit, features } = setup();
  const f = await submit.execute({ title: 'Modo escuro', description: 'Tema escuro', submitterId: 'helena' });

  await assert.rejects(
    edit.execute({ featureId: f.id, userId: 'helena', role: Role.CUSTOMER, title: '', description: '' }),
    (err) => err instanceof ValidationError && err.fields.title === 'obrigatório' && err.fields.description === 'obrigatório',
  );
  assert.deepEqual(await features.listVersions(f.id), []);
});

test('regra de títulos duplicados aplica-se na edição, ignora o próprio pedido e aceita confirmDuplicate', async () => {
  const { submit, edit } = setup();
  const first = await submit.execute({ title: 'Exportar PDF', description: 'D1', submitterId: 'helena' });
  const second = await submit.execute({ title: 'Modo escuro', description: 'D2', submitterId: 'helena' });

  // Editar a descrição mantendo o mesmo título não é duplicado
  const sameTitle = await edit.execute({ featureId: second.id, userId: 'helena', role: Role.CUSTOMER, title: 'Modo escuro', description: 'Nova descrição' });
  assert.equal(sameTitle.description, 'Nova descrição');

  // Trocar o título para um igual ao de outro pedido (ignorando maiúsculas/acentos/espaços) dá DuplicateError
  await assert.rejects(
    edit.execute({ featureId: second.id, userId: 'helena', role: Role.CUSTOMER, title: '  exportar   pdf ', description: 'D2' }),
    (err) => err instanceof DuplicateError && err.duplicates.length === 1 && err.duplicates[0].id === first.id,
  );

  // Com confirmDuplicate=true avança
  const forced = await edit.execute(
    { featureId: second.id, userId: 'helena', role: Role.CUSTOMER, title: 'Exportar PDF', description: 'D2' },
    { confirmDuplicate: true },
  );
  assert.equal(forced.title, 'Exportar PDF');
});

test('várias edições acumulam versões por ordem e notificam os votantes e o autor', async () => {
  const { submit, edit, features, notifications } = setup();
  const f = await submit.execute({ title: 'Versão 1', description: 'Desc 1', submitterId: 'helena' });
  await features.addVote(f.id, 'rui');

  await edit.execute({ featureId: f.id, userId: 'helena', role: Role.CUSTOMER, title: 'Versão 2', description: 'Desc 2' });
  await edit.execute({ featureId: f.id, userId: 'sofia', role: Role.PRODUCT_OWNER, title: 'Versão 3', description: 'Desc 3' });

  const versions = await features.listVersions(f.id);
  assert.deepEqual(
    versions.map((v) => [v.version, v.title, v.editedBy]),
    [
      [1, 'Versão 1', 'helena'],
      [2, 'Versão 2', 'sofia'],
    ],
  );

  // Rui (votante) recebeu 2 notificações; Helena (autora) recebeu 1 quando a Sofia editou
  assert.equal((await notifications.listByUser('rui')).length, 2);
  assert.equal((await notifications.listByUser('helena')).length, 1);
  assert.equal((await notifications.listByUser('sofia')).length, 0);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AddComment } from '../src/usecases/AddComment.js';
import { ListComments } from '../src/usecases/ListComments.js';
import { Notifier } from '../src/usecases/Notifier.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import { InMemoryFeatureRepository } from '../src/infrastructure/InMemoryFeatureRepository.js';
import { InMemoryCommentRepository } from '../src/infrastructure/InMemoryCommentRepository.js';
import { InMemoryUserRepository } from '../src/infrastructure/InMemoryUserRepository.js';
import { InMemoryNotificationRepository } from '../src/infrastructure/InMemoryNotificationRepository.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';

async function setup() {
  const features = new InMemoryFeatureRepository();
  const comments = new InMemoryCommentRepository();
  const users = new InMemoryUserRepository();
  const notifications = new InMemoryNotificationRepository();
  const sent = [];
  const register = new RegisterUser(users, passwordHasher);
  const person = (name, email, role) => register.execute({ name, email, password: 'umaPalavraPasse', role });
  const tiago = await person('Tiago Silva', 'tiago@x.pt', 'SOFTWARE_DEVELOPER');
  const sofia = await person('Sofia Almeida', 'sofia@x.pt', 'PRODUCT_OWNER');
  const helena = await person('Helena Ribeiro', 'helena@x.pt', 'CUSTOMER');
  const f = createFeatureRequest({ title: 'Modo escuro', description: 'Tema', submitterId: helena.id });
  await features.add(f);
  const notifier = new Notifier(notifications, users, { send: async (m) => sent.push(m) });
  return { f, tiago, sofia, helena, notifications, sent, features, add: new AddComment(comments, features, { users, notifier }), list: new ListComments(comments, features) };
}

test('US7 CA2: o comentário guarda quem foi mencionado e cada um recebe a notificação e o email', async () => {
  const { f, tiago, sofia, add, list, notifications, sent } = await setup();
  const c = await add.execute({ featureId: f.id, authorId: sofia.id, authorName: sofia.name, text: 'Podes ver isto, @Tiago Silva?' });

  assert.deepEqual(c.mentions, [{ id: tiago.id, name: 'Tiago Silva' }]);
  assert.deepEqual((await list.execute({ featureId: f.id }))[0].mentions, c.mentions);
  const [n] = await notifications.listByUser(tiago.id);
  assert.equal(n.message, 'Sofia Almeida mencionou-o num comentário em “Modo escuro”.');
  assert.equal(n.featureId, f.id);
  assert.deepEqual(sent.map((m) => m.to), ['tiago@x.pt']);
});

test('quem se menciona a si próprio não recebe notificação, e o mesmo nome repetido avisa uma vez', async () => {
  const { f, tiago, sofia, add, notifications } = await setup();
  await add.execute({ featureId: f.id, authorId: tiago.id, authorName: tiago.name, text: 'Eu, @Tiago Silva, trato disto' });
  await add.execute({ featureId: f.id, authorId: sofia.id, authorName: sofia.name, text: '@Tiago Silva @Tiago Silva' });
  assert.equal((await notifications.listByUser(tiago.id)).length, 1);
});

test('só a equipa pode ser mencionada: um Cliente com esse nome não é', async () => {
  const { f, sofia, helena, add, notifications } = await setup();
  const c = await add.execute({ featureId: f.id, authorId: sofia.id, authorName: sofia.name, text: 'Obrigada @Helena Ribeiro' });
  assert.deepEqual(c.mentions, []);
  assert.equal((await notifications.listByUser(helena.id)).length, 0);
});

test('uma menção a quem não existe não faz mal, e sem notificador o comentário guarda-se na mesma', async () => {
  const { f, sofia, add } = await setup();
  assert.deepEqual((await add.execute({ featureId: f.id, authorId: sofia.id, text: 'olá @Ninguém' })).mentions, []);
  const plain = new AddComment(new InMemoryCommentRepository(), add.features);
  assert.deepEqual((await plain.execute({ featureId: f.id, authorId: sofia.id, text: '@Tiago Silva' })).mentions, []);
});

test('um comentário avisa o Administrador e o developer atribuído, mas não quem comentou nem quem já foi mencionado', async () => {
  const { f, tiago, sofia, add, notifications, features } = await setup();
  const admin = await new RegisterUser(add.users, passwordHasher).execute({ name: 'Admin', email: 'admin@x.pt', password: 'umaPalavraPasse', role: 'ADMIN' });
  await features.assignFeature(f.id, { teamId: 't', sprintId: 's', assigneeId: tiago.id, effort: 3, impact: 3 }, 'EM_ANALISE');

  await add.execute({ featureId: f.id, authorId: sofia.id, authorName: sofia.name, text: 'Atenção a isto' });
  assert.match((await notifications.listByUser(admin.id))[0].message, /Sofia Almeida comentou o pedido “Modo escuro”/);
  assert.equal((await notifications.listByUser(tiago.id)).length, 1);
  assert.equal((await notifications.listByUser(sofia.id)).length, 0);

  await add.execute({ featureId: f.id, authorId: admin.id, authorName: admin.name, text: '@Administrador melhora isso' }); // o próprio autor
  assert.equal((await notifications.listByUser(admin.id)).length, 1);
});

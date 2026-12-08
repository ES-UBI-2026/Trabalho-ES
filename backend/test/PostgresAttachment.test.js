import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPool, initSchema } from '../src/infrastructure/postgres/db.js';
import { PostgresFeatureRepository } from '../src/infrastructure/postgres/PostgresFeatureRepository.js';
import { PostgresAttachmentRepository } from '../src/infrastructure/postgres/PostgresAttachmentRepository.js';
import { createFeatureRequest } from '../src/domain/FeatureRequest.js';
import { createTestUsers, deleteTestUsers } from './postgresTestUsers.js';
import { createAttachment } from '../src/domain/Attachment.js';

// Só corre com uma base de dados real (ver PostgresPlanning.test.js).
const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'defina TEST_DATABASE_URL (docker compose up -d)';
const TAG = 'it-test-attachment';
let users = {}; // contas reais (I-13): os ids de utilizador têm chave estrangeira para users(id)
let OWNER;

let pool;
let features;
let attachments;

before(async () => {
  if (!url) return;
  pool = createPool(url);
  await initSchema(pool);
  await deleteTestUsers(pool, TAG); // restos de uma execução interrompida
  users = await createTestUsers(pool, TAG, ['owner']);
  OWNER = users.owner;
  features = new PostgresFeatureRepository(pool);
  attachments = new PostgresAttachmentRepository(pool);
});

after(async () => {
  if (!pool) return;
  await deleteTestUsers(pool, TAG); // os pedidos (e o que depende deles) vão com as contas
  await pool.end();
});

test('o anexo guarda-se e lê-se byte a byte, e a lista só traz nome, tipo e tamanho', { skip }, async () => {
  const f = createFeatureRequest({ title: 'it-attachment', description: 'Teste de integração', submitterId: OWNER });
  await features.add(f);
  const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 255, 7]);
  await attachments.add(f.id, createAttachment({ name: 'a.png', type: 'image/png', data: bytes.toString('base64') }));

  const found = await attachments.find(f.id);
  assert.equal(found.name, 'a.png');
  assert.equal(found.type, 'image/png');
  assert.deepEqual(Buffer.from(found.data), bytes);
  assert.deepEqual((await attachments.listMeta()).get(f.id), { name: 'a.png', type: 'image/png', size: 7 });
  assert.equal(await attachments.find('3b241101-e2bb-4255-8caf-4136c566a962'), null);
});

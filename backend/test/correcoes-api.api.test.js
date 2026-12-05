import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role } from '../src/domain/enums.js';
import { isUuid } from '../src/domain/ids.js';
import { RegisterUser } from '../src/usecases/RegisterUser.js';
import { InMemoryUserRepository } from '../src/infrastructure/InMemoryUserRepository.js';
import * as passwordHasher from '../src/infrastructure/passwordHasher.js';

// Correções da API da auditoria: I-17 (id do corpo), I-18 (membros das equipas), I-19 (tokens com sub que não é UUID)
// e I-20 (rotas /api que não existem). No PostgreSQL os ids são colunas UUID e um "x" faz a consulta rebentar; este
// repositório faz o mesmo, para os testes apanharem o 500 sem precisarem da base de dados (os de Postgres estão em
// PostgresApiIds.test.js e correm no CI).
class StrictUserRepository extends InMemoryUserRepository {
  async findById(id) {
    if (!isUuid(id)) throw new Error(`invalid input syntax for type uuid: "${id}"`);
    return super.findById(id);
  }
}

let app;
let tiago;
const po = () => token(Role.PRODUCT_OWNER, 'sofia');
const customer = () => token(Role.CUSTOMER, 'helena');
const json = (res) => res.json();

before(async () => {
  const users = new StrictUserRepository();
  tiago = await new RegisterUser(users, passwordHasher).execute({ name: 'Tiago Silva', email: 'tiago@roadflow.pt', password: 'umaPalavraPasse', role: Role.SOFTWARE_DEVELOPER });
  app = await startApp({ userRepository: users, emailSender: { send: async () => {} } });
});
after(() => app.close());

const newFeature = async (title) => (await json(await app.call('POST', '/api/features', { tk: customer(), body: { title, description: 'D' } }))).id;

// ---------- I-17 ----------
test('I-17: um featureId no corpo não substitui o da URL (os detalhes ficam no pedido da URL)', async () => {
  const id = await newFeature('Pedido da URL');
  const other = await newFeature('Outro pedido');
  for (const featureId of ['x', other]) {
    const res = await app.call('PUT', `/api/features/${id}/details`, { tk: po(), body: { featureId, story: `História ${featureId}` } });
    assert.equal(res.status, 200, `featureId=${featureId}`);
    assert.equal((await json(res)).id, id);
  }
  const all = await json(await app.call('GET', '/api/features', { tk: po() }));
  assert.equal(all.find((f) => f.id === id).story, `História ${other}`);
  assert.equal(all.find((f) => f.id === other).story, null);
});

// ---------- I-18 ----------
test('I-18: uma equipa com um membro que não é UUID dá 400, não 500', async () => {
  for (const memberIds of [['x'], [tiago.id, 'nao-e-uuid'], [42]]) {
    const res = await app.call('POST', '/api/teams', { tk: po(), body: { name: 'Beta', capacityPoints: 10, memberIds } });
    assert.equal(res.status, 400, JSON.stringify(memberIds));
    assert.equal((await json(res)).error, 'VALIDATION');
  }
  assert.equal((await app.call('POST', '/api/teams', { tk: po(), body: { name: 'Gama', capacityPoints: 10, memberIds: [tiago.id] } })).status, 201);
});

// ---------- I-19 ----------
test('I-19: um token com um sub que não é UUID (tokens de desenvolvimento) não dá 500', async () => {
  const res = await app.call('GET', '/api/features', { tk: token(Role.PRODUCT_OWNER, 'dev-po') });
  assert.equal(res.status, 200);
  // E a conta real continua a ser lida da base de dados (o perfil vem de lá, não do token).
  const { user } = await json(await app.call('GET', '/api/auth/me', { tk: token(Role.CUSTOMER, tiago.id) }));
  assert.equal(user.role, Role.SOFTWARE_DEVELOPER);
});

// ---------- I-20 ----------
test('I-20: uma rota /api que não existe devolve 404 em JSON', async () => {
  for (const [method, path] of [['GET', '/api/nao-existe'], ['POST', '/api/features/x/nada'], ['DELETE', '/api']]) {
    const res = await app.call(method, path, { tk: po() });
    assert.equal(res.status, 404, `${method} ${path}`);
    assert.match(res.headers.get('content-type'), /application\/json/);
    assert.deepEqual(await json(res), { error: 'NOT_FOUND' });
  }
});

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, token } from './helpers.js';
import { Role, FeatureCategory, FeatureTag } from '../src/domain/enums.js';
import { createFeatureDetails } from '../src/domain/FeatureDetails.js';
import { TemplateStoryGenerator } from '../src/infrastructure/ai/TemplateStoryGenerator.js';

let app;
before(async () => (app = await startApp()));
after(() => app.close());
const suggest = (id, tk) => app.call('POST', `/api/features/${id}/story-suggestion`, { tk });

test('a sugestão cumpre o formato e os limites, mesmo com os textos no máximo', async () => {
  for (const category of Object.values(FeatureCategory)) {
    const s = await new TemplateStoryGenerator().generate({ title: 't'.repeat(100), description: 'd'.repeat(500), category, tags: Object.values(FeatureTag) });
    assert.match(s.story, /^Como .+, quero “/);
    assert.ok(s.criteria.length >= 2 && s.criteria.length <= 4);
    assert.ok(s.criteria.every((c) => /^Dado .+ quando .+ então /.test(c)));
    createFeatureDetails(s); // lança se passar os limites
  }
});

test('a PO e o developer recebem a sugestão sem a gravar; o Cliente leva 403 e um pedido inexistente 404', async () => {
  const customer = token(Role.CUSTOMER, 'helena');
  const { id } = await (await app.call('POST', '/api/features', { tk: customer, body: { title: 'Modo escuro', description: 'Cansa menos a vista. Para a noite.', tags: ['MOBILE'] } })).json();
  for (const tk of [token(Role.PRODUCT_OWNER, 'sofia'), token(Role.SOFTWARE_DEVELOPER, 'tiago')]) {
    const res = await suggest(id, tk);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.match(body.story, /“Modo escuro”.+Cansa menos a vista\.$/);
    assert.ok(body.criteria.some((c) => c.includes('telemóvel')));
  }
  const list = await (await app.call('GET', '/api/features', { tk: token(Role.PRODUCT_OWNER, 'sofia') })).json();
  assert.ok(!JSON.stringify(list).includes('Como utilizador')); // nada foi gravado
  assert.equal((await suggest(id, customer)).status, 403);
  assert.equal((await suggest('3b241101-e2bb-4255-8caf-4136c566a962', token(Role.PRODUCT_OWNER, 'sofia'))).status, 404);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFeatureRequest, editFeatureRequest, MAX_TITLE, MAX_DESCRIPTION } from '../src/domain/FeatureRequest.js';
import { ValidationError } from '../src/domain/errors.js';

const valid = { title: 'Modo Escuro', description: 'Tema escuro', submitterId: 'u1' };

test('título com mais de 100 caracteres é inválido', () => {
  assert.throws(() => createFeatureRequest({ ...valid, title: 'x'.repeat(MAX_TITLE + 1) }), (err) => {
    assert.ok(err instanceof ValidationError);
    assert.ok(err.fields.title.includes(String(MAX_TITLE)));
    return true;
  });
  assert.doesNotThrow(() => createFeatureRequest({ ...valid, title: 'x'.repeat(MAX_TITLE) }));
});

test('descrição com mais de 500 caracteres é inválida', () => {
  assert.throws(() => createFeatureRequest({ ...valid, description: 'x'.repeat(MAX_DESCRIPTION + 1) }), ValidationError);
});

test('categoria desconhecida é inválida', () => {
  assert.throws(() => createFeatureRequest({ ...valid, category: 'OUTRA' }), (err) => err.fields.category === 'inválida');
});

test('campos que não vêm do formulário são ignorados', () => {
  const f = createFeatureRequest({ ...valid, id: 'x', status: 'CONCLUIDA', impact: 100, effort: 1 });
  assert.notEqual(f.id, 'x');
  assert.equal(f.status, 'EM_ANALISE');
  assert.equal(f.impact, null);
  assert.equal(f.effort, null);
});

test('editFeatureRequest valida com as mesmas regras e ignora campos fora do formulário', () => {
  const original = createFeatureRequest({ ...valid, category: 'INTERFACE', tags: ['UI'] });
  const changes = editFeatureRequest(original, {
    title: '  Modo Noturno  ',
    description: '  Tema escuro completo  ',
    category: 'SECURITY',
    tags: ['UI', 'ACCESSIBILITY'],
    status: 'CONCLUIDA',
    impact: 99,
  });
  assert.deepEqual(changes, {
    title: 'Modo Noturno',
    description: 'Tema escuro completo',
    category: 'SECURITY',
    tags: ['UI', 'ACCESSIBILITY'],
  });
  assert.throws(() => editFeatureRequest(original, { title: '   ' }), (err) => err instanceof ValidationError && err.fields.title === 'obrigatório');
  assert.throws(() => editFeatureRequest(original, { description: 'x'.repeat(MAX_DESCRIPTION + 1) }), ValidationError);
  assert.throws(() => editFeatureRequest(original, { category: 'INEXISTENTE' }), (err) => err.fields.category === 'inválida');
  assert.throws(() => editFeatureRequest(original, { tags: ['UI', 'UI'] }), (err) => err.fields.tags === 'inválidas');
});

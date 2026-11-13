import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createComment, MAX_COMMENT } from '../src/domain/Comment.js';
import { ValidationError } from '../src/domain/errors.js';

const base = { featureId: 'f1', authorId: 'dev-tiago' };

test('US7 CA1: o comentário guarda o texto, o autor e a data', () => {
  const when = new Date('2026-11-10T10:00:00Z');
  const c = createComment({ ...base, text: '  Qual é o limite da API?  ' }, when);
  assert.equal(c.text, 'Qual é o limite da API?');
  assert.equal(c.authorId, 'dev-tiago');
  assert.equal(c.createdAt, when);
});

test('comentário vazio ou só com espaços é inválido', () => {
  for (const text of [undefined, '', '   ']) {
    assert.throws(() => createComment({ ...base, text }), (err) => err instanceof ValidationError && err.fields.text === 'obrigatório');
  }
});

test('comentário com mais de 1000 caracteres é inválido', () => {
  assert.throws(() => createComment({ ...base, text: 'x'.repeat(MAX_COMMENT + 1) }), ValidationError);
  assert.doesNotThrow(() => createComment({ ...base, text: 'x'.repeat(MAX_COMMENT) }));
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMilestone, MAX_MILESTONE_TITLE } from '../src/domain/Milestone.js';
import { ValidationError } from '../src/domain/errors.js';

test('US8 CA1: título e data válidos criam a milestone', () => {
  const m = createMilestone({ title: '  Release 1.2  ', releaseDate: '2026-12-15' });
  assert.equal(m.title, 'Release 1.2');
  assert.equal(m.releaseDate, '2026-12-15');
  assert.ok(m.id);
});

test('US8 CA1: título e data em falta são obrigatórios', () => {
  assert.throws(() => createMilestone({}), (err) => {
    assert.ok(err instanceof ValidationError);
    assert.deepEqual(err.fields, { title: 'obrigatório', releaseDate: 'obrigatória' });
    return true;
  });
});

test('título com mais de 100 caracteres é inválido', () => {
  assert.throws(() => createMilestone({ title: 'x'.repeat(MAX_MILESTONE_TITLE + 1), releaseDate: '2026-12-15' }), ValidationError);
  assert.doesNotThrow(() => createMilestone({ title: 'x'.repeat(MAX_MILESTONE_TITLE), releaseDate: '2026-12-15' }));
});

test('datas que não existem ou noutro formato são inválidas', () => {
  for (const releaseDate of ['2026-02-30', '15/12/2026', 'amanhã', 20261215]) {
    assert.throws(
      () => createMilestone({ title: 'Release', releaseDate }),
      (err) => err.fields.releaseDate.startsWith('inválida'),
      `devia recusar ${releaseDate}`,
    );
  }
});

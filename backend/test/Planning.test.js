import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSprint, createTeam } from '../src/domain/Planning.js';
import { ValidationError } from '../src/domain/errors.js';

const fieldsOf = (fn) => {
  try {
    fn();
  } catch (err) {
    assert.ok(err instanceof ValidationError);
    return Object.keys(err.fields).sort();
  }
  return [];
};

test('uma equipa precisa de nome, capacidade inteira de 1 a 200 e developers sem repetidos', () => {
  assert.equal(createTeam({ name: ' Alfa ', capacityPoints: 20, memberIds: ['a', 'b'] }).name, 'Alfa');
  assert.deepEqual(fieldsOf(() => createTeam({ name: '', capacityPoints: 0, memberIds: [] })), ['capacityPoints', 'memberIds', 'name']);
  assert.deepEqual(fieldsOf(() => createTeam({ name: 'A', capacityPoints: 201, memberIds: ['a'] })), ['capacityPoints']);
  assert.deepEqual(fieldsOf(() => createTeam({ name: 'A', capacityPoints: 2.5, memberIds: ['a'] })), ['capacityPoints']);
  assert.deepEqual(fieldsOf(() => createTeam({ name: 'A', capacityPoints: 5, memberIds: ['a', 'a'] })), ['memberIds']);
});

test('um sprint precisa de nome e de datas reais, com o fim depois do início', () => {
  assert.equal(createSprint({ name: 'Sprint 5', startsOn: '2026-12-01', endsOn: '2026-12-14' }).endsOn, '2026-12-14');
  assert.equal(createSprint({ name: 'Curto', startsOn: '2026-12-01', endsOn: '2026-12-01' }).name, 'Curto'); // um dia chega
  assert.deepEqual(fieldsOf(() => createSprint({ name: '', startsOn: '2026-02-30', endsOn: 'amanhã' })), ['endsOn', 'name', 'startsOn']);
  assert.deepEqual(fieldsOf(() => createSprint({ name: 'S', startsOn: '2026-12-10', endsOn: '2026-12-01' })), ['endsOn']);
});

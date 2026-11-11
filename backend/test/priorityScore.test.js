import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculatePriorityScore } from '../src/domain/priorityScore.js';

test('mais impacto e menos esforço dão mais prioridade', () => {
  const darkMode = calculatePriorityScore({ impact: 95, effort: 2, votes: 0 }); // 61,75 - 2,4 = 59
  const tooltip = calculatePriorityScore({ impact: 20, effort: 8, votes: 0 }); // 13 - 9,6 = 3
  assert.equal(darkMode, 59);
  assert.equal(tooltip, 3);
});

test('os votos somam pontos, com teto de 30', () => {
  assert.equal(calculatePriorityScore({ impact: 100, effort: 1, votes: 0 }), 64); // 65 - 1,2
  assert.equal(calculatePriorityScore({ impact: 100, effort: 1, votes: 1000 }), 94); // 65 + 30 - 1,2
});

test('o resultado nunca fica abaixo de 1', () => {
  assert.equal(calculatePriorityScore({ impact: 0, effort: 10, votes: 0 }), 1);
});

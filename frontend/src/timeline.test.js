import { test, expect, assert } from 'vitest';
import { buildTimeline, DAY, featureSpan, toMs } from './timeline.js';

const NOW = Date.parse('2026-12-08T12:00:00Z');
const sprint = { id: 's1', name: 'Sprint 5', startsOn: '2026-12-01', endsOn: '2026-12-14' };

test('um pedido concluído vai do início à conclusão; sem início usa o sprint; sem sprint nem início não tem datas', () => {
  const done = featureSpan({ startedAt: '2026-12-02T09:00:00Z', completedAt: '2026-12-05T17:00:00Z', status: 'CONCLUIDA' }, sprint, NOW);
  expect(new Date(done.start).toISOString().slice(0, 10)).toBe('2026-12-02');
  expect(new Date(done.end).toISOString().slice(0, 10)).toBe('2026-12-06'); // o dia da conclusão conta inteiro

  const planned = featureSpan({ startedAt: null, completedAt: null, status: 'APROVADO' }, sprint, NOW);
  expect(planned.start).toBe(toMs('2026-12-01'));
  expect(planned.end).toBe(toMs('2026-12-15')); // o último dia do sprint conta inteiro

  expect(featureSpan({ startedAt: null, completedAt: null, status: 'APROVADO' }, undefined, NOW)).toBeNull();
});

test('um pedido ainda em curso depois do fim do sprint estende-se até hoje, e uma barra tem sempre pelo menos um dia', () => {
  const late = featureSpan({ startedAt: '2026-12-03T09:00:00Z', completedAt: null, status: 'EM_DESENVOLVIMENTO' }, { ...sprint, endsOn: '2026-12-05' }, NOW);
  expect(late.end).toBeGreaterThanOrEqual(Math.floor(NOW / DAY) * DAY);

  const sameDay = featureSpan({ startedAt: '2026-12-02T09:00:00Z', completedAt: '2026-12-02T10:00:00Z', status: 'CONCLUIDA' }, sprint, NOW);
  expect(sameDay.end - sameDay.start).toBe(DAY);
});

test('as posições seguem as datas: o que começa depois fica mais à direita e o hoje cai no sítio certo', () => {
  const tl = buildTimeline(
    {
      sprints: [sprint],
      milestones: [{ id: 'm1', title: 'Release 1.2', releaseDate: '2026-12-20' }],
      features: [
        { id: 'a', title: 'A', status: 'CONCLUIDA', sprintId: 's1', startedAt: '2026-12-02T09:00:00Z', completedAt: '2026-12-05T17:00:00Z' },
        { id: 'b', title: 'B', status: 'EM_DESENVOLVIMENTO', sprintId: 's1', startedAt: '2026-12-06T09:00:00Z', completedAt: null },
        { id: 'c', title: 'C', status: 'APROVADO', sprintId: null, startedAt: null, completedAt: null },
      ],
      dependencies: [],
    },
    NOW,
  );

  const [a, b] = tl.rows;
  expect(tl.rows.length).toBe(2);
  expect(tl.undated.map((f) => f.id)).toEqual(['c']);
  expect(b.x - a.x).toBeCloseTo(4 * tl.ppd, 5); // 4 dias depois
  expect(a.w).toBeCloseTo(4 * tl.ppd, 5); // 2 a 5 de dezembro, ambos inclusivos
  expect(tl.milestones[0].x - tl.sprints[0].x).toBeCloseTo(19 * tl.ppd, 5); // 1 a 20 de dezembro
  expect(tl.today).toBeCloseTo(tl.sprints[0].x + 7.5 * tl.ppd, 5);
  expect(tl.months.some((m) => m.label === 'Dez 2026')).toBe(true);
  expect(tl.rows.every((r, i) => r.y === tl.rows[0].y + i * 36)).toBe(true);
});

test('com o filtro de sprint só ficam as milestones e os sprints dos pedidos visíveis', () => {
  const tl = buildTimeline(
    {
      filtered: true,
      sprints: [sprint, { id: 's2', name: 'Sprint 6', startsOn: '2027-01-04', endsOn: '2027-01-15' }],
      milestones: [
        { id: 'm1', title: 'Release 1.2', releaseDate: '2026-12-20' },
        { id: 'm2', title: 'Release 2', releaseDate: '2027-06-01' },
      ],
      features: [{ id: 'a', title: 'A', status: 'APROVADO', sprintId: 's1', milestoneId: 'm1', startedAt: null, completedAt: null }],
      dependencies: [],
    },
    NOW,
  );
  expect(tl.sprints.map((s) => s.name)).toEqual(['Sprint 5']);
  expect(tl.milestones.map((m) => m.title)).toEqual(['Release 1.2']);
});

test('o primeiro mês, cortado, não fica por cima do seguinte', () => {
  const tl = buildTimeline(
    { sprints: [{ id: 's', name: 'S', startsOn: '2026-11-02', endsOn: '2026-11-13' }], milestones: [], features: [], dependencies: [] },
    Date.parse('2026-11-05T12:00:00Z'),
  );
  for (let i = 1; i < tl.months.length; i += 1) expect(tl.months[i].x - tl.months[i - 1].x).toBeGreaterThanOrEqual(70);
});

test('uma milestone com a data muito antiga não estica o eixo: fica de fora e conta-se à parte', () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  const roadmap = {
    sprints: [{ id: 's', name: 'Sprint 5', startsOn: '2026-12-01', endsOn: '2026-12-14' }],
    features: [{ id: 'f', title: 'A', status: 'EM_DESENVOLVIMENTO', sprintId: 's', startedAt: '2026-12-01T10:00:00Z' }],
    milestones: [{ id: 'm1', title: 'Antiga', releaseDate: '2000-01-17' }, { id: 'm2', title: 'Atual', releaseDate: '2026-12-20' }],
  };
  const tl = buildTimeline(roadmap, now);
  assert.deepEqual(tl.milestones.map((m) => m.title), ['Atual']);
  assert.equal(tl.outOfRange, 1);
  assert.ok(tl.width < 2000); // e não os 26 anos
});

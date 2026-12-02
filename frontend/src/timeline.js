// Roadmap por datas: converte as datas dos pedidos, sprints e milestones em posições num eixo de tempo.
export const DAY = 86_400_000;
export const LABEL_W = 220; // coluna dos nomes, à esquerda
export const ROW_H = 36;
export const HEAD_H = 104; // meses, semanas, faixa dos sprints e milestones

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

// "AAAA-MM-DD" conta como meia-noite UTC; um instante ISO conta como é.
export const toMs = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? Date.parse(`${v}T00:00:00Z`) : Date.parse(v));
const startOfDay = (ms) => Math.floor(ms / DAY) * DAY;

// Datas de um pedido: começa quando foi iniciado (ou no início do sprint) e acaba quando foi concluído (ou no fim do sprint).
// Um pedido ainda em curso depois do fim do sprint estende-se até hoje. Sem sprint e sem início, não tem datas.
export function featureSpan(feature, sprint, now) {
  const rawStart = feature.startedAt ? toMs(feature.startedAt) : sprint ? toMs(sprint.startsOn) : null;
  if (rawStart === null) return null;
  const start = startOfDay(rawStart);
  const today = startOfDay(now) + DAY; // o dia de hoje conta inteiro
  let end = feature.completedAt ? startOfDay(toMs(feature.completedAt)) + DAY : sprint ? toMs(sprint.endsOn) + DAY : today;
  if (!feature.completedAt && feature.status === 'EM_DESENVOLVIMENTO') end = Math.max(end, today);
  return { start, end: Math.max(end, start + DAY) };
}

export function buildTimeline(roadmap, now = Date.now()) {
  const sprintById = new Map(roadmap.sprints.map((s) => [s.id, s]));
  const dated = [];
  const undated = [];
  for (const f of roadmap.features) {
    const span = featureSpan(f, sprintById.get(f.sprintId), now);
    (span ? dated : undated).push({ feature: f, ...span });
  }
  dated.sort((a, b) => a.start - b.start || a.feature.title.localeCompare(b.feature.title));

  const sprints = roadmap.sprints.filter((s) => dated.some((d) => d.feature.sprintId === s.id) || !roadmap.filtered);
  // Uma milestone com a data a mais de um ano para trás, ou a mais de três para a frente, não entra no eixo (esticava-o anos): conta-se à parte.
  const near = (m) => toMs(m.releaseDate) >= now - 365 * DAY && toMs(m.releaseDate) <= now + 3 * 365 * DAY;
  const wanted = (roadmap.milestones ?? []).filter((m) => !roadmap.filtered || dated.some((d) => d.feature.milestoneId === m.id));
  const milestones = wanted.filter(near);

  const points = [
    ...dated.flatMap((d) => [d.start, d.end]),
    ...sprints.flatMap((s) => [toMs(s.startsOn), toMs(s.endsOn) + DAY]),
    ...milestones.map((m) => toMs(m.releaseDate)),
    now,
  ];
  const first = startOfDay(Math.min(...points)) - 3 * DAY;
  const last = startOfDay(Math.max(...points)) + 4 * DAY;
  const days = Math.round((last - first) / DAY);
  const ppd = Math.min(28, Math.max(7, Math.round(1000 / days))); // pixels por dia
  const x = (ms) => LABEL_W + ((ms - first) / DAY) * ppd;

  // Meses (com o nome) e segundas-feiras (uma marca por semana).
  const months = [];
  const weeks = [];
  for (let d = first; d <= last; d += DAY) {
    const date = new Date(d);
    if (date.getUTCDate() === 1 || d === first) months.push({ x: x(d), label: `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}` });
    if (date.getUTCDay() === 1) weeks.push({ x: x(d), label: String(date.getUTCDate()) });
  }

  // Se o mês de arranque (cortado) está muito perto do seguinte, os nomes sobrepunham-se: fica só o seguinte.
  if (months.length > 1 && months[1].x - months[0].x < 70) months.shift();

  return {
    ppd,
    width: x(last),
    height: HEAD_H + Math.max(1, dated.length) * ROW_H + 8,
    months,
    weeks,
    sprints: sprints.map((s) => ({ id: s.id, name: s.name, x: x(toMs(s.startsOn)), w: ((toMs(s.endsOn) + DAY - toMs(s.startsOn)) / DAY) * ppd })),
    milestones: milestones.map((m) => ({ id: m.id, title: m.title, x: x(toMs(m.releaseDate)), date: m.releaseDate })),
    rows: dated.map((d, i) => ({ feature: d.feature, x: x(d.start), w: ((d.end - d.start) / DAY) * ppd, y: HEAD_H + i * ROW_H })),
    undated: undated.map((u) => u.feature),
    outOfRange: wanted.length - milestones.length,
    today: now >= first && now <= last ? x(now) : null,
  };
}

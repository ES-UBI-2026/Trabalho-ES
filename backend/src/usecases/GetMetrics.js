import { FeatureStatus } from '../domain/enums.js';
import { sumEffort } from '../domain/Planning.js';

const round1 = (n) => Math.round(n * 10) / 10;
const hoursBetween = (from, to) => (from ? round1((new Date(to) - new Date(from)) / 3_600_000) : null);
const average = (values) => {
  const v = values.filter((x) => x != null);
  return v.length ? round1(v.reduce((a, b) => a + b, 0) / v.length) : null;
};
const percent = (part, total) => (total ? Math.round((100 * part) / total) : 0);
const none = { list: async () => [] };
// O início mais antigo entre o histórico e o startedAt do pedido: o histórico cobre a desatribuição (que apaga o startedAt);
// o startedAt cobre pedidos sem histórico ou com datas acertadas à mão.
const earliest = (...dates) => dates.filter(Boolean).sort((a, b) => new Date(a) - new Date(b))[0] ?? null;

// US6: as 7 métricas do Dashboard.
// Lead Time (da submissão até "Concluída") e Cycle Time (da primeira passagem a "Em desenvolvimento" até "Concluída"), em horas,
// tirados do histórico de estados: desatribuir e voltar a atribuir não recomeça o Cycle Time.
// US6 CA3: com equipa e/ou sprint, tudo conta só com os pedidos atribuídos a essa equipa ou sprint.
export class GetMetrics {
  constructor(featureRepository, teamRepository = none, milestoneRepository = none) {
    this.repo = featureRepository;
    this.teams = teamRepository;
    this.milestones = milestoneRepository;
  }

  async execute({ teamId, sprintId } = {}) {
    const [all, transitions, milestones] = await Promise.all([this.repo.list(), this.repo.listTransitions(), this.milestones.list()]);
    const scope = all.filter((f) => (!teamId || f.teamId === teamId) && (!sprintId || f.sprintId === sprintId));
    const inScope = new Set(scope.map((f) => f.id));
    const firstStart = new Map();
    for (const t of transitions) {
      if (t.toState === FeatureStatus.EM_DESENVOLVIMENTO && !firstStart.has(t.featureId)) firstStart.set(t.featureId, t.changedAt);
    }

    const features = scope
      .filter((f) => f.status === FeatureStatus.CONCLUIDA && f.completedAt)
      .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt))
      .map((f) => ({
        id: f.id,
        title: f.title,
        completedAt: f.completedAt,
        leadTimeHours: hoursBetween(f.createdAt, f.completedAt),
        cycleTimeHours: hoursBetween(earliest(firstStart.get(f.id), f.startedAt), f.completedAt),
      }));

    // Carga por equipa (no sprint do filtro, se houver): pedidos em desenvolvimento e concluídos, e os pontos que ocupam face à capacidade.
    const teams = (await this.teams.list())
      .filter((t) => !teamId || t.id === teamId)
      .map((t) => {
        const mine = all.filter((f) => f.teamId === t.id && (!sprintId || f.sprintId === sprintId));
        return {
          id: t.id,
          name: t.name,
          capacityPoints: t.capacityPoints,
          inProgress: mine.filter((f) => f.status === FeatureStatus.EM_DESENVOLVIMENTO).length,
          completed: mine.filter((f) => f.status === FeatureStatus.CONCLUIDA).length,
          points: sumEffort(mine),
        };
      });

    const byStatus = Object.fromEntries(Object.values(FeatureStatus).map((s) => [s, scope.filter((f) => f.status === s).length]));
    const decided = transitions.filter((t) => inScope.has(t.featureId) && t.fromState === FeatureStatus.EM_ANALISE);
    const releases = milestones.map((m) => {
      const mine = scope.filter((f) => f.milestoneId === m.id);
      const completed = mine.filter((f) => f.status === FeatureStatus.CONCLUIDA).length;
      return { id: m.id, title: m.title, releaseDate: m.releaseDate, total: mine.length, completed, percent: percent(completed, mine.length) };
    });
    const onRoadmap = scope.filter((f) => f.sprintId || f.milestoneId);
    const roadmapDone = onRoadmap.filter((f) => f.status === FeatureStatus.CONCLUIDA).length;

    return {
      submitted: { total: scope.length, byStatus },
      decisions: {
        approved: decided.filter((t) => t.toState === FeatureStatus.APROVADO).length,
        rejected: decided.filter((t) => t.toState === FeatureStatus.REJEITADO).length,
      },
      releases,
      roadmapProgress: { total: onRoadmap.length, completed: roadmapDone, percent: percent(roadmapDone, onRoadmap.length) },
      teams,
      completed: features.length,
      averageLeadTimeHours: average(features.map((f) => f.leadTimeHours)),
      averageCycleTimeHours: average(features.map((f) => f.cycleTimeHours)),
      features,
    };
  }
}

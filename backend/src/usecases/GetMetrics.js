import { FeatureStatus } from '../domain/enums.js';

const round1 = (n) => Math.round(n * 10) / 10;
const hoursBetween = (from, to) => (from ? round1((new Date(to) - new Date(from)) / 3_600_000) : null);
const average = (values) => {
  const v = values.filter((x) => x != null);
  return v.length ? round1(v.reduce((a, b) => a + b, 0) / v.length) : null;
};

// US6: Lead Time (de "Em análise" até "Concluída") e Cycle Time (de "Em desenvolvimento" até "Concluída"), em horas.
// US6 CA3: filtra por equipa e/ou sprint (só contam os pedidos atribuídos a essa equipa ou sprint).
export class GetMetrics {
  constructor(featureRepository) {
    this.repo = featureRepository;
  }

  async execute({ teamId, sprintId } = {}) {
    const features = (await this.repo.list())
      .filter((f) => f.status === FeatureStatus.CONCLUIDA && f.completedAt)
      .filter((f) => (!teamId || f.teamId === teamId) && (!sprintId || f.sprintId === sprintId))
      .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt))
      .map((f) => ({
        id: f.id,
        title: f.title,
        completedAt: f.completedAt,
        leadTimeHours: hoursBetween(f.createdAt, f.completedAt),
        cycleTimeHours: hoursBetween(f.startedAt, f.completedAt),
      }));
    return {
      completed: features.length,
      averageLeadTimeHours: average(features.map((f) => f.leadTimeHours)),
      averageCycleTimeHours: average(features.map((f) => f.cycleTimeHours)),
      features,
    };
  }
}

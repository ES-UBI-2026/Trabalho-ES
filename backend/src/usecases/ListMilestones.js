import { FeatureStatus } from '../domain/enums.js';

// Milestones com as funcionalidades que entregam e o progresso (percentagem de concluídas).
export class ListMilestones {
  constructor(milestoneRepository, featureRepository) {
    this.milestones = milestoneRepository;
    this.features = featureRepository;
  }

  async execute() {
    const [milestones, features] = await Promise.all([this.milestones.list(), this.features.list()]);
    return milestones.map((milestone) => {
      const mine = features.filter((f) => f.milestoneId === milestone.id);
      const done = mine.filter((f) => f.status === FeatureStatus.CONCLUIDA).length;
      return {
        ...milestone,
        features: mine.map(({ id, title, status }) => ({ id, title, status })),
        progress: mine.length ? Math.round((100 * done) / mine.length) : 0,
      };
    });
  }
}

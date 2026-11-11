import { FeatureStatus } from '../domain/enums.js';
import { calculatePriorityScore } from '../domain/priorityScore.js';

const PENDING = [FeatureStatus.EM_ANALISE, FeatureStatus.APROVADO];

// Caso de uso UC2 / US1 (PrioritizeBacklogAI da arquitetura).
export class PrioritizeBacklogAI {
  constructor(featureRepository, estimator) {
    this.repo = featureRepository;
    this.estimator = estimator;
  }

  async execute() {
    const pending = (await this.repo.list()).filter((f) => PENDING.includes(f.status));
    if (!pending.length) {
      return { message: 'Sem dados suficientes para análise', features: [] }; // US1 CA2
    }

    const counts = await this.repo.countVotesByFeature();
    const scored = [];
    for (const feature of pending) {
      // Respeita o impacto/esforço que a PO já tenha definido; senão pede a estimativa.
      const { effort, impact } =
        feature.effort != null && feature.impact != null ? feature : await this.estimator.estimate(feature);
      const votes = counts.get(feature.id) ?? 0;
      scored.push({ ...feature, effort, impact, votes, priorityScore: calculatePriorityScore({ impact, effort, votes }) });
    }
    scored.sort((a, b) => b.priorityScore - a.priorityScore); // US1 CA1

    await this.repo.updateScores(scored.map(({ id, effort, impact, priorityScore }) => ({ id, effort, impact, priorityScore })));
    return { message: 'Backlog reordenado por IA', features: scored };
  }
}

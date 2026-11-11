import { FeatureStatus } from '../domain/enums.js';
import { calculatePriorityScore } from '../domain/priorityScore.js';

const PENDING = [FeatureStatus.EM_ANALISE, FeatureStatus.APROVADO];
const isPending = (feature) => PENDING.includes(feature.status);
const hasEstimates = ({ effort, impact }) => effort != null && impact != null;
const byScoreDesc = (a, b) => b.priorityScore - a.priorityScore;
const toScoreUpdate = ({ id, effort, impact, priorityScore }) => ({ id, effort, impact, priorityScore });

// Caso de uso UC2 / US1 (PrioritizeBacklogAI da arquitetura).
export class PrioritizeBacklogAI {
  constructor(featureRepository, estimator) {
    this.repo = featureRepository;
    this.estimator = estimator;
  }

  async execute() {
    const pending = (await this.repo.list()).filter(isPending);
    if (!pending.length) {
      return { message: 'Sem dados suficientes para análise', features: [] }; // US1 CA2
    }

    const votesByFeature = await this.repo.countVotesByFeature();
    const ranked = [];
    for (const feature of pending) {
      ranked.push(await this.#score(feature, votesByFeature.get(feature.id) ?? 0));
    }
    ranked.sort(byScoreDesc); // US1 CA1

    await this.repo.updateScores(ranked.map(toScoreUpdate));
    return { message: 'Backlog reordenado por IA', features: ranked };
  }

  async #score(feature, votes) {
    const { effort, impact } = await this.#estimatesFor(feature);
    return { ...feature, effort, impact, votes, priorityScore: calculatePriorityScore({ impact, effort, votes }) };
  }

  // Respeita o impacto e o esforço que a PO já tenha definido; senão pede a estimativa.
  #estimatesFor(feature) {
    return hasEstimates(feature) ? feature : this.estimator.estimate(feature);
  }
}

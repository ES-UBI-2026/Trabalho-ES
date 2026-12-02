import { FeatureStatus } from '../domain/enums.js';
import { InvalidStateError, NotFoundError, ValidationError } from '../domain/errors.js';
import { calculatePriorityScore } from '../domain/priorityScore.js';

const PENDING = [FeatureStatus.EM_ANALISE, FeatureStatus.APROVADO];
export const IMPACT_LEVELS = Object.freeze({ BAIXO: 30, MEDIO: 55, ALTO: 85 }); // dentro das faixas que o ecrã mostra (≥45 Médio, ≥70 Alto)
export const MIN_EFFORT = 1;
export const MAX_EFFORT = 13;

// A Product Owner corrige à mão o esforço (pontos) e o impacto (Baixo/Médio/Alto) que a IA estimou.
// A IA passa a respeitar estes valores. Se a prioridade não foi fixada à mão, recalcula-se com a fórmula do backlog.
export class SetEstimate {
  constructor(featureRepository) {
    this.repo = featureRepository;
  }

  async execute({ featureId, effort, impact }) {
    const problems = {};
    if (!Number.isInteger(effort) || effort < MIN_EFFORT || effort > MAX_EFFORT) problems.effort = `número inteiro de ${MIN_EFFORT} a ${MAX_EFFORT}`;
    if (!Object.hasOwn(IMPACT_LEVELS, impact)) problems.impact = 'Baixo, Médio ou Alto';
    if (Object.keys(problems).length) throw new ValidationError(problems);

    const feature = await this.repo.findById(featureId);
    if (!feature) throw new NotFoundError('Funcionalidade não encontrada');
    if (!PENDING.includes(feature.status)) throw new InvalidStateError('Só se estima pedidos em análise ou aprovados'); // depois de atribuído, o esforço conta para a capacidade da equipa

    const impactValue = IMPACT_LEVELS[impact];
    const votes = (await this.repo.countVotesByFeature()).get(featureId) ?? 0;
    const priorityScore = feature.manualPriority ? feature.priorityScore : calculatePriorityScore({ impact: impactValue, effort, votes });
    await this.repo.updateScores([{ id: featureId, effort, impact: impactValue, priorityScore }]);
    return this.repo.findById(featureId);
  }
}

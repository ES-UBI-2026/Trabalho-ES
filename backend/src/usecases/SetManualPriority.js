import { FeatureStatus } from '../domain/enums.js';
import { InvalidStateError, NotFoundError, ValidationError } from '../domain/errors.js';

export const MIN_PRIORITY = 1;
export const MAX_PRIORITY = 100;
const PENDING = [FeatureStatus.EM_ANALISE, FeatureStatus.APROVADO];

// US1 CA3: a Product Owner fixa a prioridade de um pedido. Fica registado (feedback para a IA) e a IA deixa de a recalcular.
// shortcut: não há como devolver o pedido à IA; trocar por um "Devolver à IA" se for preciso.
export class SetManualPriority {
  constructor(featureRepository) {
    this.repo = featureRepository;
  }

  async execute({ featureId, priorityScore, userId }) {
    if (!Number.isInteger(priorityScore) || priorityScore < MIN_PRIORITY || priorityScore > MAX_PRIORITY) {
      throw new ValidationError({ priorityScore: `número inteiro de ${MIN_PRIORITY} a ${MAX_PRIORITY}` });
    }
    const feature = await this.repo.findById(featureId);
    if (!feature) throw new NotFoundError('Funcionalidade não encontrada');
    if (!PENDING.includes(feature.status)) throw new InvalidStateError('Só se prioriza pedidos em análise ou aprovados');

    await this.repo.setManualPriority(featureId, priorityScore, userId);
    return this.repo.findById(featureId);
  }
}

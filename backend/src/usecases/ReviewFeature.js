import { FeatureStatus } from '../domain/enums.js';
import { InvalidStateError, NotFoundError, ValidationError } from '../domain/errors.js';

const DECISIONS = [FeatureStatus.APROVADO, FeatureStatus.REJEITADO];
export const MAX_REASON = 200;

// Aprovar ou rejeitar um pedido em análise (passo "Classificar Estado" das atividades).
// Ao rejeitar, a PO pode dizer porquê; o cliente vê o motivo em "Os meus pedidos" (M11).
export class ReviewFeature {
  constructor(featureRepository) {
    this.repo = featureRepository;
  }

  async execute({ featureId, status, reason }) {
    if (!DECISIONS.includes(status)) throw new ValidationError({ status: 'inválido' });
    const note = status === FeatureStatus.REJEITADO && typeof reason === 'string' && reason.trim() ? reason.trim() : null;
    if (note && note.length > MAX_REASON) throw new ValidationError({ reason: `máximo ${MAX_REASON} caracteres` });

    const feature = await this.repo.findById(featureId);
    if (!feature) throw new NotFoundError('Funcionalidade não encontrada');
    if (feature.status !== FeatureStatus.EM_ANALISE) {
      throw new InvalidStateError('Só é possível aprovar ou rejeitar pedidos em análise');
    }

    if (!(await this.repo.updateStatus(featureId, status, note, feature.status))) throw new InvalidStateError('Este pedido já foi decidido');
    return { ...feature, status, decisionNote: note };
  }
}

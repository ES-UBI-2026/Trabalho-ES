import { FeatureStatus } from '../domain/enums.js';
import { InvalidStateError, NotFoundError, ValidationError } from '../domain/errors.js';

const DECISIONS = [FeatureStatus.APROVADO, FeatureStatus.REJEITADO];

// Aprovar ou rejeitar um pedido em análise (passo "Classificar Estado" das atividades).
export class ReviewFeature {
  constructor(featureRepository) {
    this.repo = featureRepository;
  }

  async execute({ featureId, status }) {
    if (!DECISIONS.includes(status)) throw new ValidationError({ status: 'inválido' });

    const feature = await this.repo.findById(featureId);
    if (!feature) throw new NotFoundError('Funcionalidade não encontrada');
    if (feature.status !== FeatureStatus.EM_ANALISE) {
      throw new InvalidStateError('Só é possível aprovar ou rejeitar pedidos em análise');
    }

    await this.repo.updateStatus(featureId, status);
    return { ...feature, status };
  }
}

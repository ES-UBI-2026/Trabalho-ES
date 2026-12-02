import { FeatureStatus } from '../domain/enums.js';
import { InvalidStateError, NotFoundError } from '../domain/errors.js';

// US3: a PO desfaz a atribuição de um pedido em desenvolvimento: volta a "Aprovado" e liberta a capacidade da equipa.
// O developer que o tinha recebe uma notificação. Um pedido concluído não se desatribui.
export class UnassignFeature {
  constructor({ featureRepository, notifier }) {
    this.features = featureRepository;
    this.notifier = notifier;
  }

  async execute({ featureId }) {
    const feature = await this.features.findById(featureId);
    if (!feature) throw new NotFoundError('Funcionalidade não encontrada');
    if (feature.status !== FeatureStatus.EM_DESENVOLVIMENTO) throw new InvalidStateError('Só se desatribui um pedido em desenvolvimento');
    if (!(await this.features.unassignFeature(featureId, FeatureStatus.EM_DESENVOLVIMENTO))) throw new InvalidStateError('Este pedido já mudou de estado');
    if (feature.assigneeId) {
      await this.notifier.notify({ userId: feature.assigneeId, featureId, message: `O pedido “${feature.title}” deixou de lhe estar atribuído.` });
    }
    await this.notifier.notifyAdmins({ featureId, message: `O pedido “${feature.title}” foi desatribuído e voltou a Aprovado.` });
    return this.features.findById(featureId);
  }
}

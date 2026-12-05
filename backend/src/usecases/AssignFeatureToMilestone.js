import { FeatureStatus } from '../domain/enums.js';
import { InvalidStateError, NotFoundError } from '../domain/errors.js';

// Pedidos que já foram aprovados: continuam a poder ir para uma release depois de atribuídos a um sprint
// (no diagrama de atividades, "Associar a Milestone" vem depois de "Atribuir ao Sprint Backlog").
export const MILESTONE_STATUSES = Object.freeze([FeatureStatus.APROVADO, FeatureStatus.EM_DESENVOLVIMENTO, FeatureStatus.CONCLUIDA]);

// US8 CA2: só se agrupam funcionalidades aprovadas (ou já em desenvolvimento ou concluídas); cada uma fica em no máximo uma milestone.
export class AssignFeatureToMilestone {
  constructor(milestoneRepository, featureRepository) {
    this.milestones = milestoneRepository;
    this.features = featureRepository;
  }

  async execute({ milestoneId, featureId }) {
    if (!(await this.milestones.findById(milestoneId))) throw new NotFoundError('Milestone não encontrada');
    const feature = await this.features.findById(featureId);
    if (!feature) throw new NotFoundError('Funcionalidade não encontrada');
    if (!MILESTONE_STATUSES.includes(feature.status)) {
      throw new InvalidStateError('Só é possível associar funcionalidades aprovadas');
    }

    await this.features.setMilestone(featureId, milestoneId);
    return { ...feature, milestoneId };
  }
}

// Arrastar de volta para "Sem milestone": o pedido deixa a milestone indicada.
export class UnassignFeatureFromMilestone {
  constructor(featureRepository) {
    this.features = featureRepository;
  }

  async execute({ milestoneId, featureId }) {
    const feature = await this.features.findById(featureId);
    if (!feature || feature.milestoneId !== milestoneId) throw new NotFoundError('Esta funcionalidade não está nesta milestone');
    await this.features.setMilestone(featureId, null);
  }
}

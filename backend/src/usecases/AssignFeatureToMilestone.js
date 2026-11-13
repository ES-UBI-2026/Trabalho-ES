import { FeatureStatus } from '../domain/enums.js';
import { InvalidStateError, NotFoundError } from '../domain/errors.js';

// US8 CA2: só se agrupam funcionalidades aprovadas; cada uma fica em no máximo uma milestone.
export class AssignFeatureToMilestone {
  constructor(milestoneRepository, featureRepository) {
    this.milestones = milestoneRepository;
    this.features = featureRepository;
  }

  async execute({ milestoneId, featureId }) {
    if (!(await this.milestones.findById(milestoneId))) throw new NotFoundError('Milestone não encontrada');
    const feature = await this.features.findById(featureId);
    if (!feature) throw new NotFoundError('Funcionalidade não encontrada');
    if (feature.status !== FeatureStatus.APROVADO) {
      throw new InvalidStateError('Só é possível associar funcionalidades aprovadas');
    }

    await this.features.setMilestone(featureId, milestoneId);
    return { ...feature, milestoneId };
  }
}

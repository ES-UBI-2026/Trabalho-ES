import { createMilestone } from '../domain/Milestone.js';
import { InvalidStateError, NotFoundError } from '../domain/errors.js';

// I-32: editar título e data de release de uma milestone (mesma validação de createMilestone).
export class UpdateMilestone {
  constructor(milestoneRepository) {
    this.repo = milestoneRepository;
  }

  async execute({ id, title, releaseDate }) {
    const current = await this.repo.findById(id);
    if (!current) throw new NotFoundError('Milestone não encontrada');
    const validated = createMilestone({ title, releaseDate });
    const updated = { ...current, title: validated.title, releaseDate: validated.releaseDate };
    await this.repo.update(id, { title: updated.title, releaseDate: updated.releaseDate });
    return updated;
  }
}

// I-32: apagar uma milestone apenas quando não tem pedidos associados (como nos sprints e equipas).
export class DeleteMilestone {
  constructor(milestoneRepository, featureRepository) {
    this.repo = milestoneRepository;
    this.features = featureRepository;
  }

  async execute({ id }) {
    if (!(await this.repo.findById(id))) throw new NotFoundError('Milestone não encontrada');
    if ((await this.features.list()).some((f) => f.milestoneId === id)) {
      throw new InvalidStateError('Esta milestone tem pedidos associados: retire-os primeiro');
    }
    await this.repo.remove(id);
  }
}

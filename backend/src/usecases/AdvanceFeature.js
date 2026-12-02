import { FeatureStatus } from '../domain/enums.js';
import { ForbiddenError, InvalidStateError, NotFoundError, ValidationError } from '../domain/errors.js';

// O developer conclui o pedido em que trabalhou. Começar é a PO a atribuí-lo a uma equipa (AssignFeatureToTeam).
// Só conclui o developer atribuído ou, se não houver, um membro da equipa. Estas datas alimentam o Lead Time e o Cycle Time (US6).
export class AdvanceFeature {
  constructor(featureRepository, teamRepository, notifier = null) {
    this.repo = featureRepository;
    this.teams = teamRepository;
    this.notifier = notifier;
  }

  async execute({ featureId, status, userId, role }) {
    if (status !== FeatureStatus.CONCLUIDA) throw new ValidationError({ status: 'inválido' });

    const feature = await this.repo.findById(featureId);
    if (!feature) throw new NotFoundError('Funcionalidade não encontrada');
    if (feature.status !== FeatureStatus.EM_DESENVOLVIMENTO) throw new InvalidStateError('Só se conclui um pedido em desenvolvimento');
    if (role !== 'ADMIN') await this.#ensureAllowed(feature, userId); // o Administrador conclui qualquer pedido

    if (!(await this.repo.updateStatus(featureId, status, null, feature.status))) throw new InvalidStateError('Este pedido já mudou de estado');
    await this.notifier?.notifyOutcome({ feature, actorId: userId, message: `O pedido “${feature.title}” foi concluído.` });
    return this.repo.findById(featureId);
  }

  // shortcut: um pedido em desenvolvimento sem equipa (anterior às equipas) pode ser concluído por qualquer developer.
  async #ensureAllowed(feature, userId) {
    if (!feature.teamId) return;
    if (feature.assigneeId) {
      if (feature.assigneeId === userId) return;
      throw new ForbiddenError('Só o developer atribuído conclui este pedido');
    }
    const team = await this.teams.findById(feature.teamId);
    if (!team?.memberIds.includes(userId)) throw new ForbiddenError('Só os developers da equipa concluem este pedido');
  }
}

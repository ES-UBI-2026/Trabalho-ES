import { FeatureStatus, Role } from '../domain/enums.js';
import { DuplicateError, ForbiddenError, InvalidStateError, NotFoundError } from '../domain/errors.js';
import { editFeatureRequest, normalizeTitle } from '../domain/FeatureRequest.js';
import { isUuid } from '../domain/ids.js';

// I-04: editar um pedido mantendo o histórico de versões anteriores.
// Regra (Passo 0): o autor edita enquanto está EM_ANALISE; a PO (e o Admin) edita em qualquer estado exceto CONCLUIDA.
export class EditFeature {
  constructor(featureRepository, notifier = null) {
    this.repo = featureRepository;
    this.notifier = notifier;
  }

  async execute({ featureId, userId, role, ...changes }, { confirmDuplicate = false } = {}) {
    const feature = await this.repo.findById(featureId);
    if (!feature) throw new NotFoundError('Funcionalidade não encontrada');

    if (role === Role.PRODUCT_OWNER || role === Role.ADMIN) {
      if (feature.status === FeatureStatus.CONCLUIDA) {
        throw new InvalidStateError('Não é possível editar um pedido já concluído');
      }
    } else if (role === Role.CUSTOMER) {
      if (feature.submitterId !== userId) {
        throw new ForbiddenError('Só pode editar os seus próprios pedidos');
      }
      if (feature.status !== FeatureStatus.EM_ANALISE) {
        throw new InvalidStateError('Só pode editar o pedido enquanto está em análise');
      }
    } else {
      throw new ForbiddenError('Sem permissão para editar este pedido');
    }

    const validated = editFeatureRequest(feature, changes);

    if (!confirmDuplicate) {
      const key = normalizeTitle(validated.title);
      const duplicates = (await this.repo.list()).filter((f) => f.id !== feature.id && normalizeTitle(f.title) === key);
      if (duplicates.length) {
        throw new DuplicateError(duplicates.map(({ id, title }) => ({ id, title })));
      }
    }

    const updated = await this.repo.updateFeature(feature.id, validated, userId);

    if (this.notifier) {
      const recipients = new Set(await this.repo.listVoterIds(feature.id));
      if (feature.submitterId) recipients.add(feature.submitterId);
      recipients.delete(userId);
      for (const recipientId of recipients) {
        await this.notifier.notify({
          userId: recipientId,
          featureId: feature.id,
          message: `O pedido “${updated.title}” foi editado.`,
        });
      }
    }

    return updated;
  }
}

// Histórico de versões anteriores de um pedido (I-04).
export class ListFeatureVersions {
  constructor(featureRepository, userRepository = null) {
    this.repo = featureRepository;
    this.users = userRepository;
  }

  async execute({ featureId, userId, role }) {
    const feature = await this.repo.findById(featureId);
    if (!feature) throw new NotFoundError('Funcionalidade não encontrada');
    if (role === Role.CUSTOMER && feature.status === FeatureStatus.REJEITADO && feature.submitterId !== userId) {
      throw new NotFoundError('Funcionalidade não encontrada');
    }

    const versions = await this.repo.listVersions(featureId);
    if (!this.users) return versions;

    const names = new Map();
    for (const v of versions) {
      if (isUuid(v.editedBy) && !names.has(v.editedBy)) {
        const user = await this.users.findById(v.editedBy);
        names.set(v.editedBy, user?.name ?? null);
      }
    }
    return versions.map((v) => ({ ...v, editedByName: names.get(v.editedBy) ?? null }));
  }
}

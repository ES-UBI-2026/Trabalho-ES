import { FeatureStatus, Role } from '../domain/enums.js';
import { DuplicateError, ForbiddenError, InvalidStateError, NotFoundError } from '../domain/errors.js';
import { editFeatureRequest, findDuplicateTitles } from '../domain/FeatureRequest.js';
import { isUuid } from '../domain/ids.js';

const EDITS_ANY_STATE = [Role.PRODUCT_OWNER, Role.ADMIN];

// Quem pode editar o pedido, e em que estado; lança o erro da regra que falhar.
function ensureCanEdit(feature, { userId, role }) {
  if (EDITS_ANY_STATE.includes(role)) {
    if (feature.status === FeatureStatus.CONCLUIDA) throw new InvalidStateError('Não é possível editar um pedido já concluído');
    return;
  }
  if (role !== Role.CUSTOMER) throw new ForbiddenError('Sem permissão para editar este pedido');
  if (feature.submitterId !== userId) throw new ForbiddenError('Só pode editar os seus próprios pedidos');
  if (feature.status !== FeatureStatus.EM_ANALISE) throw new InvalidStateError('Só pode editar o pedido enquanto está em análise');
}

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
    ensureCanEdit(feature, { userId, role });

    const validated = editFeatureRequest(feature, changes);
    if (!confirmDuplicate) {
      const duplicates = findDuplicateTitles(await this.repo.list(), validated.title, { ignoreId: feature.id });
      if (duplicates.length) throw new DuplicateError(duplicates);
    }

    const updated = await this.repo.updateFeature(feature.id, validated, userId);
    await this.#notifyFollowers(feature, updated, userId);
    return updated;
  }

  // Avisa quem votou e o autor (menos quem editou) de que o pedido mudou.
  async #notifyFollowers(feature, updated, editorId) {
    if (!this.notifier) return;
    const recipients = new Set(await this.repo.listVoterIds(feature.id));
    if (feature.submitterId) recipients.add(feature.submitterId);
    recipients.delete(editorId);
    for (const recipientId of recipients) {
      await this.notifier.notify({ userId: recipientId, featureId: feature.id, message: `O pedido “${updated.title}” foi editado.` });
    }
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

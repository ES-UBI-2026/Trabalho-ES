import { createFeatureRequest, normalizeTitle } from '../domain/FeatureRequest.js';
import { DuplicateError } from '../domain/errors.js';
import { createAttachment } from '../domain/Attachment.js';

// Caso de uso UC1 / US2 (SubmitFeature da arquitetura).
// Os repositórios e o Notification Service chegam pelo construtor (a ligação faz-se em http/app.js): o caso de uso não
// conhece a infraestrutura. Sem attachmentRepository não se aceitam anexos; sem notifier não há confirmação.
export class SubmitFeature {
  constructor(featureRepository, attachmentRepository = null, notifier = null) {
    this.repo = featureRepository;
    this.attachments = attachmentRepository;
    this.notifier = notifier;
  }

  // confirmDuplicate=true: o utilizador viu o aviso e quer avançar na mesma (US2 CA3).
  async execute(input, { confirmDuplicate = false } = {}) {
    const feature = createFeatureRequest(input); // lança ValidationError (US2 CA2)
    const attachment = input.attachment == null ? null : createAttachment(input.attachment); // US2 CA4
    if (attachment && !this.attachments) throw new Error('SubmitFeature sem repositório de anexos');

    if (!confirmDuplicate) {
      const key = normalizeTitle(feature.title);
      const duplicates = (await this.repo.list()).filter((f) => normalizeTitle(f.title) === key);
      if (duplicates.length) {
        throw new DuplicateError(duplicates.map(({ id, title }) => ({ id, title })));
      }
    }

    await this.repo.add(feature);
    if (attachment) await this.attachments.add(feature.id, attachment);
    // Confirmação ao cliente (UC1 "Enviar Confirmação"; fork do diagrama de atividades). Uma falha não desfaz a submissão.
    if (feature.submitterId) {
      await this.notifier?.notify({
        userId: feature.submitterId,
        featureId: feature.id,
        message: `Recebemos o seu pedido “${feature.title}”. Está em análise; avisamos quando houver uma decisão.`,
      });
    }
    return feature;
  }
}

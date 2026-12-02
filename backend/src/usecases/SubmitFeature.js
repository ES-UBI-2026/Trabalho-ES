import { createFeatureRequest, normalizeTitle } from '../domain/FeatureRequest.js';
import { DuplicateError } from '../domain/errors.js';
import { createAttachment } from '../domain/Attachment.js';
import { InMemoryAttachmentRepository } from '../infrastructure/InMemoryAttachmentRepository.js';

// Caso de uso UC1 / US2 (SubmitFeature da arquitetura).
export class SubmitFeature {
  constructor(featureRepository, attachmentRepository = new InMemoryAttachmentRepository()) {
    this.repo = featureRepository;
    this.attachments = attachmentRepository;
  }

  // confirmDuplicate=true: o utilizador viu o aviso e quer avançar na mesma (US2 CA3).
  async execute(input, { confirmDuplicate = false } = {}) {
    const feature = createFeatureRequest(input); // lança ValidationError (US2 CA2)
    const attachment = input.attachment == null ? null : createAttachment(input.attachment); // US2 CA4

    if (!confirmDuplicate) {
      const key = normalizeTitle(feature.title);
      const duplicates = (await this.repo.list()).filter((f) => normalizeTitle(f.title) === key);
      if (duplicates.length) {
        throw new DuplicateError(duplicates.map(({ id, title }) => ({ id, title })));
      }
    }

    await this.repo.add(feature);
    if (attachment) await this.attachments.add(feature.id, attachment);
    return feature;
  }
}

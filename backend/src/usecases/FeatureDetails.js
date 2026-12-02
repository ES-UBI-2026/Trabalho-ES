import { createFeatureDetails } from '../domain/FeatureDetails.js';
import { NotFoundError } from '../domain/errors.js';

// M7: a PO ou um developer escreve a história, os critérios e as ligações do pedido.
export class UpdateFeatureDetails {
  constructor(featureRepository) {
    this.repo = featureRepository;
  }

  async execute({ featureId, ...input }) {
    const details = createFeatureDetails(input);
    if (!(await this.repo.findById(featureId))) throw new NotFoundError('Funcionalidade não encontrada');
    await this.repo.setDetails(featureId, details);
    return this.repo.findById(featureId);
  }
}

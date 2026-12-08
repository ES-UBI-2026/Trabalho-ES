import { NotFoundError } from '../domain/errors.js';

// M7: sugere a história e os critérios de um pedido. Não grava: a pessoa revê e guarda com o PUT /details.
export class GenerateUserStory {
  constructor(featureRepository, storyGenerator) {
    this.repo = featureRepository;
    this.generator = storyGenerator;
  }

  async execute({ featureId }) {
    const feature = await this.repo.findById(featureId);
    if (!feature) throw new NotFoundError('Funcionalidade não encontrada');
    return this.generator.generate(feature);
  }
}

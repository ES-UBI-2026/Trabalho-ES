import { NotFoundError } from '../domain/errors.js';

export class ListComments {
  constructor(commentRepository, featureRepository) {
    this.comments = commentRepository;
    this.features = featureRepository;
  }

  async execute({ featureId }) {
    if (!(await this.features.findById(featureId))) throw new NotFoundError('Funcionalidade não encontrada');
    return this.comments.listByFeature(featureId);
  }
}

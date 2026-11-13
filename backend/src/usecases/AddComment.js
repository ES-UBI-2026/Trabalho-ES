import { createComment } from '../domain/Comment.js';
import { NotFoundError } from '../domain/errors.js';

// Caso de uso UC7 / US7: comentar numa funcionalidade.
export class AddComment {
  constructor(commentRepository, featureRepository) {
    this.comments = commentRepository;
    this.features = featureRepository;
  }

  async execute({ featureId, authorId, authorName, text }) {
    if (!(await this.features.findById(featureId))) throw new NotFoundError('Funcionalidade não encontrada');
    const comment = createComment({ featureId, authorId, authorName, text });
    await this.comments.add(comment);
    return comment;
  }
}

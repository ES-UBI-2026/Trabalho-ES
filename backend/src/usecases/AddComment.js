import { createComment } from '../domain/Comment.js';
import { STAFF_ROLES } from '../domain/enums.js';
import { NotFoundError } from '../domain/errors.js';
import { findMentions } from '../domain/Mentions.js';

// Caso de uso UC7 / US7: comentar numa funcionalidade.
// CA2: as menções com @ a utilizadores da equipa ficam no comentário (a interface faz delas ligações ao perfil) e cada pessoa
// mencionada recebe uma notificação. Sem users e notifier, os comentários guardam-se sem menções.
export class AddComment {
  constructor(commentRepository, featureRepository, { users, notifier } = {}) {
    this.comments = commentRepository;
    this.features = featureRepository;
    this.users = users;
    this.notifier = notifier;
  }

  async execute({ featureId, authorId, authorName, text }) {
    const feature = await this.features.findById(featureId);
    if (!feature) throw new NotFoundError('Funcionalidade não encontrada');
    const mentions = typeof text === 'string' ? findMentions(text, await this.#people()) : [];
    const comment = createComment({ featureId, authorId, authorName, text, mentions });
    await this.comments.add(comment);

    for (const { id } of mentions) {
      if (id === authorId) continue; // quem se menciona a si próprio não precisa de aviso
      await this.notifier.notify({ userId: id, featureId, message: `${authorName ?? 'Alguém'} mencionou-o num comentário em “${feature.title}”.` });
    }
    return comment;
  }

  // Só a equipa pode ser mencionada: são os perfis que veem os comentários e as notificações.
  async #people() {
    if (!this.users) return [];
    const groups = await Promise.all(STAFF_ROLES.map((role) => this.users.listByRole(role)));
    return groups.flat().map(({ id, name }) => ({ id, name }));
  }
}

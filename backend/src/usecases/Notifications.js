import { NotFoundError } from '../domain/errors.js';

// Ecrã "Notificações": as do próprio utilizador, com o total por ler.
export class ListNotifications {
  constructor(notificationRepository) {
    this.repo = notificationRepository;
  }

  async execute({ userId }) {
    const items = await this.repo.listByUser(userId);
    return { unread: items.filter((n) => !n.readAt).length, items };
  }
}

export class MarkNotificationRead {
  constructor(notificationRepository) {
    this.repo = notificationRepository;
  }

  async execute({ id, userId }) {
    if (!(await this.repo.markRead(id, userId))) throw new NotFoundError('Notificação não encontrada');
  }
}

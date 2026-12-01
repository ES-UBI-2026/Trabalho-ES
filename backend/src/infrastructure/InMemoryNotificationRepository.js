// shortcut: em memória (perde os dados ao reiniciar); é o que corre quando DATABASE_URL não está definido.
export class InMemoryNotificationRepository {
  #notifications = [];

  async add(notification) {
    this.#notifications.push({ ...notification });
    return notification;
  }

  async listByUser(userId) {
    return this.#notifications.filter((n) => n.userId === userId).map((n) => ({ ...n })).sort((a, b) => b.createdAt - a.createdAt);
  }

  // Só o dono marca como lida. Devolve se encontrou a notificação.
  async markRead(id, userId, now = new Date()) {
    const n = this.#notifications.find((x) => x.id === id && x.userId === userId);
    if (!n) return false;
    n.readAt ??= now;
    return true;
  }
}

import { isUuid } from '../../domain/ids.js';

const toNotification = (r) => ({ id: r.id, userId: r.user_id, featureId: r.feature_id, message: r.message, createdAt: r.created_at, readAt: r.read_at });

// Mesma interface do InMemoryNotificationRepository.
export class PostgresNotificationRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async add(n) {
    await this.pool.query('INSERT INTO notifications (id, user_id, feature_id, message, created_at) VALUES ($1, $2, $3, $4, $5)', [n.id, n.userId, n.featureId, n.message, n.createdAt]);
    return n;
  }

  // user_id é UUID (I-13): um id que não é UUID (tokens de desenvolvimento) não tem notificações.
  async listByUser(userId) {
    if (!isUuid(userId)) return [];
    const { rows } = await this.pool.query('SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC', [userId]);
    return rows.map(toNotification);
  }

  async markRead(id, userId) {
    if (!isUuid(userId)) return false;
    const { rowCount } = await this.pool.query('UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE id = $1 AND user_id = $2', [id, userId]);
    return rowCount > 0;
  }
}

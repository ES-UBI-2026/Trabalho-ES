// Mesma interface do InMemoryPasswordResetRepository.
export class PostgresPasswordResetRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async add({ tokenHash, userId, expiresAt }) {
    await this.deleteForUser(userId);
    await this.pool.query('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [tokenHash, userId, expiresAt]);
    await this.pool.query('DELETE FROM password_resets WHERE expires_at <= now()'); // limpeza dos expirados
  }

  // Um só comando: apaga e devolve, por isso dois pedidos em simultâneo não gastam o mesmo token duas vezes.
  async consume(tokenHash) {
    const { rows } = await this.pool.query('DELETE FROM password_resets WHERE token_hash = $1 RETURNING user_id, expires_at', [tokenHash]);
    return rows[0] && rows[0].expires_at > new Date() ? rows[0].user_id : null;
  }

  async deleteForUser(userId) {
    await this.pool.query('DELETE FROM password_resets WHERE user_id = $1', [userId]);
  }
}

// Mesma interface do InMemoryRevokedTokenRepository; na base de dados o "Sair" continua válido depois de a API reiniciar.
export class PostgresRevokedTokenRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async add(jti, expiresAt) {
    await this.pool.query('DELETE FROM revoked_tokens WHERE expires_at <= now()');
    await this.pool.query('INSERT INTO revoked_tokens (jti, expires_at) VALUES ($1, $2) ON CONFLICT (jti) DO NOTHING', [jti, expiresAt]);
  }

  async has(jti) {
    const { rowCount } = await this.pool.query('SELECT 1 FROM revoked_tokens WHERE jti = $1', [jti]);
    return rowCount > 0;
  }
}

import { EmailTakenError } from '../../domain/errors.js';

const UNIQUE_VIOLATION = '23505';

const toUser = (r) => ({
  id: r.id,
  name: r.name,
  email: r.email,
  role: r.role,
  passwordHash: r.password_hash,
  passwordChangedAt: r.password_changed_at ?? null,
  createdAt: r.created_at,
});

// Mesma interface do InMemoryUserRepository. O índice único em lower(email) garante um email por conta.
export class PostgresUserRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async add(u) {
    try {
      await this.pool.query('INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES ($1, $2, $3, $4, $5, $6)', [
        u.id,
        u.name,
        u.email,
        u.passwordHash,
        u.role,
        u.createdAt,
      ]);
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) throw new EmailTakenError();
      throw err;
    }
    return u;
  }

  async findByEmail(email) {
    const { rows } = await this.pool.query('SELECT * FROM users WHERE lower(email) = lower($1)', [email]);
    return rows[0] ? toUser(rows[0]) : null;
  }

  async listByRole(role) {
    const { rows } = await this.pool.query('SELECT * FROM users WHERE role = $1 ORDER BY name', [role]);
    return rows.map(toUser);
  }

  async listAll() {
    const { rows } = await this.pool.query('SELECT * FROM users ORDER BY name');
    return rows.map(toUser);
  }

  async updatePassword(id, passwordHash) {
    await this.pool.query('UPDATE users SET password_hash = $2, password_changed_at = now() WHERE id = $1', [id, passwordHash]);
  }

  async updateRole(id, role) {
    await this.pool.query('UPDATE users SET role = $2 WHERE id = $1', [id, role]);
  }

  async findById(id) {
    const { rows } = await this.pool.query('SELECT * FROM users WHERE id = $1', [id]);
    return rows[0] ? toUser(rows[0]) : null;
  }
}

// release_date::text devolve 'AAAA-MM-DD' (evita o fuso horário do tipo Date do JavaScript).
const SELECT = 'SELECT id, title, release_date::text AS release_date, created_at FROM milestones';

const toMilestone = (r) => ({ id: r.id, title: r.title, releaseDate: r.release_date, createdAt: r.created_at });

// Mesma interface do InMemoryMilestoneRepository.
export class PostgresMilestoneRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async add(m) {
    await this.pool.query('INSERT INTO milestones (id, title, release_date, created_at) VALUES ($1, $2, $3, $4)', [
      m.id,
      m.title,
      m.releaseDate,
      m.createdAt,
    ]);
    return m;
  }

  async list() {
    const { rows } = await this.pool.query(`${SELECT} ORDER BY release_date, created_at`);
    return rows.map(toMilestone);
  }

  async findById(id) {
    const { rows } = await this.pool.query(`${SELECT} WHERE id = $1`, [id]);
    return rows[0] ? toMilestone(rows[0]) : null;
  }

  async update(id, { title, releaseDate }) {
    const { rows } = await this.pool.query(
      'UPDATE milestones SET title = $2, release_date = $3 WHERE id = $1 RETURNING id, title, release_date::text AS release_date, created_at',
      [id, title, releaseDate],
    );
    return rows[0] ? toMilestone(rows[0]) : null;
  }

  async remove(id) {
    await this.pool.query('DELETE FROM milestones WHERE id = $1', [id]);
  }
}

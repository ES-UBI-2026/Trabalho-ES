// starts_on::text devolve 'AAAA-MM-DD' (evita o fuso horário do tipo Date do JavaScript).
const SELECT = 'SELECT id, name, starts_on::text AS starts_on, ends_on::text AS ends_on, created_at FROM sprints';
const toSprint = (r) => ({ id: r.id, name: r.name, startsOn: r.starts_on, endsOn: r.ends_on, createdAt: r.created_at });

// Mesma interface do InMemorySprintRepository.
export class PostgresSprintRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async add(s) {
    await this.pool.query('INSERT INTO sprints (id, name, starts_on, ends_on, created_at) VALUES ($1, $2, $3, $4, $5)', [s.id, s.name, s.startsOn, s.endsOn, s.createdAt]);
    return s;
  }

  async list() {
    const { rows } = await this.pool.query(`${SELECT} ORDER BY starts_on, created_at`);
    return rows.map(toSprint);
  }

  async update(s) {
    await this.pool.query('UPDATE sprints SET name = $2, starts_on = $3, ends_on = $4 WHERE id = $1', [s.id, s.name, s.startsOn, s.endsOn]);
  }

  async remove(id) {
    await this.pool.query('DELETE FROM sprints WHERE id = $1', [id]);
  }

  async findById(id) {
    const { rows } = await this.pool.query(`${SELECT} WHERE id = $1`, [id]);
    return rows[0] ? toSprint(rows[0]) : null;
  }
}

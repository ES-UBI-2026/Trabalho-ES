// Mesma interface do InMemoryTeamRepository.
const toTeam = (r) => ({ id: r.id, name: r.name, capacityPoints: r.capacity_points, memberIds: r.member_ids ?? [], createdAt: r.created_at });
const SELECT = `SELECT t.*, COALESCE(array_agg(m.user_id ORDER BY m.user_id) FILTER (WHERE m.user_id IS NOT NULL), '{}') AS member_ids
                FROM teams t LEFT JOIN team_members m ON m.team_id = t.id`;

export class PostgresTeamRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async add(team) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('INSERT INTO teams (id, name, capacity_points, created_at) VALUES ($1, $2, $3, $4)', [team.id, team.name, team.capacityPoints, team.createdAt]);
      for (const userId of team.memberIds) await client.query('INSERT INTO team_members (team_id, user_id) VALUES ($1, $2)', [team.id, userId]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    return team;
  }

  async list() {
    const { rows } = await this.pool.query(`${SELECT} GROUP BY t.id ORDER BY t.name`);
    return rows.map(toTeam);
  }

  async findById(id) {
    const { rows } = await this.pool.query(`${SELECT} WHERE t.id = $1 GROUP BY t.id`, [id]);
    return rows[0] ? toTeam(rows[0]) : null;
  }
}

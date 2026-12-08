// Mesma interface do InMemoryTeamRepository.
const toTeam = (r) => ({ id: r.id, name: r.name, capacityPoints: r.capacity_points, memberIds: r.member_ids ?? [], createdAt: r.created_at });
// Os membros vêm ordenados pelo id, byte a byte (COLLATE "C"), como o sort() do InMemoryTeamRepository (I-21).
// user_id é UUID (I-13): passa a texto para a ordenação e para o array chegar ao JavaScript como uma lista de strings.
const SELECT = `SELECT t.*, COALESCE(array_agg(m.user_id::text ORDER BY m.user_id::text COLLATE "C") FILTER (WHERE m.user_id IS NOT NULL), '{}') AS member_ids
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

  async update(team) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('UPDATE teams SET name = $2, capacity_points = $3 WHERE id = $1', [team.id, team.name, team.capacityPoints]);
      await client.query('DELETE FROM team_members WHERE team_id = $1', [team.id]);
      for (const userId of team.memberIds) await client.query('INSERT INTO team_members (team_id, user_id) VALUES ($1, $2)', [team.id, userId]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async remove(id) {
    await this.pool.query('DELETE FROM teams WHERE id = $1', [id]);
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

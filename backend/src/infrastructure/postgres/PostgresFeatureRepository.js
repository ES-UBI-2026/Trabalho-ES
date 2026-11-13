const toFeature = (r) => ({
  id: r.id,
  title: r.title,
  description: r.description,
  category: r.category,
  tags: r.tags ?? [],
  status: r.status,
  decisionNote: r.decision_note ?? null,
  priorityScore: r.priority_score,
  effort: r.effort,
  impact: r.impact,
  submitterId: r.submitter_id,
  createdAt: r.created_at,
  startedAt: r.started_at,
  completedAt: r.completed_at,
  milestoneId: r.milestone_id,
});

// Mesma interface do InMemoryFeatureRepository.
export class PostgresFeatureRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async #inTransaction(work) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async add(f) {
    await this.#inTransaction(async (client) => {
      await client.query(
        `INSERT INTO features (id, title, description, category, tags, status, priority_score, effort, impact, submitter_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [f.id, f.title, f.description, f.category, f.tags, f.status, f.priorityScore, f.effort, f.impact, f.submitterId, f.createdAt],
      );
      await client.query(
        'INSERT INTO state_transition_logs (feature_id, from_state, to_state, changed_at) VALUES ($1, NULL, $2, $3)',
        [f.id, f.status, f.createdAt],
      );
    });
    return f;
  }

  async list() {
    const { rows } = await this.pool.query('SELECT * FROM features ORDER BY created_at DESC');
    return rows.map(toFeature);
  }

  async findById(id) {
    const { rows } = await this.pool.query('SELECT * FROM features WHERE id = $1', [id]);
    return rows[0] ? toFeature(rows[0]) : null;
  }

  async updateScores(entries) {
    await this.#inTransaction(async (client) => {
      for (const { id, effort, impact, priorityScore } of entries) {
        await client.query('UPDATE features SET effort = $2, impact = $3, priority_score = $4 WHERE id = $1', [
          id,
          effort,
          impact,
          priorityScore,
        ]);
      }
    });
  }

  // Muda o estado e regista a transição (base do Lead Time e do Cycle Time).
  async updateStatus(id, status, decisionNote = null) {
    await this.#inTransaction(async (client) => {
      const { rows } = await client.query('SELECT status FROM features WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) return;
      await client.query('UPDATE features SET status = $2, decision_note = $3 WHERE id = $1', [id, status, decisionNote]);
      await client.query('INSERT INTO state_transition_logs (feature_id, from_state, to_state) VALUES ($1, $2, $3)', [
        id,
        rows[0].status,
        status,
      ]);
    });
  }

  async setMilestone(featureId, milestoneId) {
    await this.pool.query('UPDATE features SET milestone_id = $2 WHERE id = $1', [featureId, milestoneId]);
  }

  async hasVoted(featureId, userId) {
    const { rowCount } = await this.pool.query('SELECT 1 FROM votes WHERE feature_id = $1 AND user_id = $2', [featureId, userId]);
    return rowCount > 0;
  }

  async addVote(featureId, userId) {
    await this.pool.query('INSERT INTO votes (feature_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [featureId, userId]);
  }

  async removeVote(featureId, userId) {
    await this.pool.query('DELETE FROM votes WHERE feature_id = $1 AND user_id = $2', [featureId, userId]);
  }

  async countVotes(featureId) {
    const { rows } = await this.pool.query('SELECT count(*)::int AS n FROM votes WHERE feature_id = $1', [featureId]);
    return rows[0].n;
  }

  async countVotesByFeature() {
    const { rows } = await this.pool.query('SELECT feature_id, count(*)::int AS n FROM votes GROUP BY feature_id');
    return new Map(rows.map((r) => [r.feature_id, r.n]));
  }

  async votedFeatureIds(userId) {
    const { rows } = await this.pool.query('SELECT feature_id FROM votes WHERE user_id = $1', [userId]);
    return new Set(rows.map((r) => r.feature_id));
  }
}

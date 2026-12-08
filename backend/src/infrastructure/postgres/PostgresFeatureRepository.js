import { isUuid } from '../../domain/ids.js';

const toFeature = (r) => ({
  id: r.id,
  title: r.title,
  description: r.description,
  category: r.category,
  tags: r.tags ?? [],
  status: r.status,
  decisionNote: r.decision_note ?? null,
  priorityScore: r.priority_score,
  manualPriority: r.manual_priority ?? false,
  effort: r.effort,
  impact: r.impact,
  submitterId: r.submitter_id,
  createdAt: r.created_at,
  startedAt: r.started_at,
  completedAt: r.completed_at,
  milestoneId: r.milestone_id,
  teamId: r.team_id ?? null,
  sprintId: r.sprint_id ?? null,
  assigneeId: r.assignee_id ?? null,
  story: r.story ?? null,
  criteria: r.criteria ?? [],
  links: r.links ?? [],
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

  // Histórico de estados de todos os pedidos, do mais antigo para o mais recente (base das métricas).
  async listTransitions() {
    const { rows } = await this.pool.query('SELECT feature_id, from_state, to_state, changed_at FROM state_transition_logs ORDER BY changed_at, id');
    return rows.map((r) => ({ featureId: r.feature_id, fromState: r.from_state, toState: r.to_state, changedAt: r.changed_at }));
  }

  async list() {
    // O id desempata os pedidos com a mesma data; a mesma ordem do InMemoryFeatureRepository (I-21).
    const { rows } = await this.pool.query('SELECT * FROM features ORDER BY created_at DESC, id');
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

  // US3: atribui o pedido a uma equipa e sprint e começa-o (EM_DESENVOLVIMENTO). Só se ainda estiver em "from"; devolve se mudou.
  async assignFeature(id, { teamId, sprintId, assigneeId, effort, impact }, from) {
    return this.#inTransaction(async (client) => {
      const { rows } = await client.query('SELECT status FROM features WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0] || rows[0].status !== from) return false;
      await client.query(
        `UPDATE features SET team_id = $2, sprint_id = $3, assignee_id = $4, status = 'EM_DESENVOLVIMENTO',
           started_at = COALESCE(started_at, now()), effort = COALESCE($5, effort), impact = COALESCE($6, impact)
         WHERE id = $1`,
        [id, teamId, sprintId, assigneeId, effort ?? null, impact ?? null],
      );
      await client.query("INSERT INTO state_transition_logs (feature_id, from_state, to_state) VALUES ($1, $2, 'EM_DESENVOLVIMENTO')", [id, rows[0].status]);
      return true;
    });
  }

  // Desfaz a atribuição: o pedido volta a APROVADO, sem equipa, sprint, developer nem data de início (o Cycle Time recomeça).
  async unassignFeature(id, from) {
    return this.#inTransaction(async (client) => {
      const { rows } = await client.query('SELECT status FROM features WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0] || rows[0].status !== from) return false;
      await client.query("UPDATE features SET team_id = NULL, sprint_id = NULL, assignee_id = NULL, status = 'APROVADO', started_at = NULL WHERE id = $1", [id]);
      await client.query("INSERT INTO state_transition_logs (feature_id, from_state, to_state) VALUES ($1, $2, 'APROVADO')", [id, from]);
      return true;
    });
  }

  // M7: história, critérios e ligações do pedido.
  async setDetails(id, { story, criteria, links }) {
    await this.pool.query("UPDATE features SET story = $2, criteria = $3, links = $4 WHERE id = $1", [id, story, criteria, links]);
  }

  // I-04: guarda a versão anterior e aplica as alterações numa única transação.
  async updateFeature(id, { title, description, category, tags }, editedBy) {
    return this.#inTransaction(async (client) => {
      const { rows } = await client.query('SELECT * FROM features WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) return null;
      const current = rows[0];
      const { rows: ver } = await client.query(
        'SELECT COALESCE(MAX(version), 0)::int + 1 AS next FROM feature_versions WHERE feature_id = $1',
        [id],
      );
      await client.query(
        `INSERT INTO feature_versions (feature_id, version, title, description, category, tags, edited_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, ver[0].next, current.title, current.description, current.category, current.tags ?? [], editedBy],
      );
      const { rows: updated } = await client.query(
        'UPDATE features SET title = $2, description = $3, category = $4, tags = $5 WHERE id = $1 RETURNING *',
        [id, title, description, category, tags],
      );
      return toFeature(updated[0]);
    });
  }

  async listVersions(id) {
    const { rows } = await this.pool.query(
      'SELECT feature_id, version, title, description, category, tags, edited_by, edited_at FROM feature_versions WHERE feature_id = $1 ORDER BY version',
      [id],
    );
    return rows.map((r) => ({
      featureId: r.feature_id,
      version: r.version,
      title: r.title,
      description: r.description,
      category: r.category,
      tags: r.tags ?? [],
      editedBy: r.edited_by,
      editedAt: r.edited_at,
    }));
  }

  // US4: dependências entre pedidos ("featureId depende de dependsOnId").
  async listDependencies() {
    const { rows } = await this.pool.query('SELECT feature_id, depends_on_id FROM feature_dependencies');
    return rows.map((r) => ({ featureId: r.feature_id, dependsOnId: r.depends_on_id }));
  }

  async addDependency(featureId, dependsOnId) {
    await this.pool.query('INSERT INTO feature_dependencies (feature_id, depends_on_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [featureId, dependsOnId]);
  }

  async removeDependency(featureId, dependsOnId) {
    await this.pool.query('DELETE FROM feature_dependencies WHERE feature_id = $1 AND depends_on_id = $2', [featureId, dependsOnId]);
  }

  async setManualPriority(id, priorityScore, userId) {
    await this.#inTransaction(async (client) => {
      const { rows } = await client.query('SELECT priority_score FROM features WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0]) return;
      await client.query('UPDATE features SET priority_score = $2, manual_priority = true WHERE id = $1', [id, priorityScore]);
      await client.query('INSERT INTO priority_adjustments (feature_id, user_id, previous_score, new_score) VALUES ($1, $2, $3, $4)', [
        id,
        userId,
        rows[0].priority_score,
        priorityScore,
      ]);
    });
  }

  async listPriorityAdjustments(featureId) {
    const { rows } = await this.pool.query('SELECT * FROM priority_adjustments WHERE feature_id = $1 ORDER BY id', [featureId]);
    return rows.map((r) => ({ featureId: r.feature_id, userId: r.user_id, previousScore: r.previous_score, newScore: r.new_score, createdAt: r.created_at }));
  }

  // Muda o estado e regista a transição (base do Lead Time e do Cycle Time).
  // "from": só muda se o pedido ainda estiver nesse estado (dois pedidos em simultâneo não passam os dois). Devolve se mudou.
  async updateStatus(id, status, decisionNote = null, from = undefined) {
    return this.#inTransaction(async (client) => {
      const { rows } = await client.query('SELECT status FROM features WHERE id = $1 FOR UPDATE', [id]);
      if (!rows[0] || (from !== undefined && rows[0].status !== from)) return false;
      await client.query(
        `UPDATE features SET status = $2, decision_note = $3,
           started_at = CASE WHEN $4 THEN COALESCE(started_at, now()) ELSE started_at END,
           completed_at = CASE WHEN $5 THEN now() ELSE completed_at END
         WHERE id = $1`,
        [id, status, decisionNote, status === 'EM_DESENVOLVIMENTO', status === 'CONCLUIDA'],
      );
      await client.query('INSERT INTO state_transition_logs (feature_id, from_state, to_state) VALUES ($1, $2, $3)', [
        id,
        rows[0].status,
        status,
      ]);
      return true;
    });
  }

  async setMilestone(featureId, milestoneId) {
    await this.pool.query('UPDATE features SET milestone_id = $2 WHERE id = $1', [featureId, milestoneId]);
  }

  // user_id é UUID (I-13): um id que não é UUID (tokens de desenvolvimento, "dev-po") não tem votos, e não se pergunta à base.
  async hasVoted(featureId, userId) {
    if (!isUuid(userId)) return false;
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
    if (!isUuid(userId)) return new Set();
    const { rows } = await this.pool.query('SELECT feature_id FROM votes WHERE user_id = $1', [userId]);
    return new Set(rows.map((r) => r.feature_id));
  }

  async listVoterIds(featureId) {
    const { rows } = await this.pool.query('SELECT user_id FROM votes WHERE feature_id = $1 ORDER BY user_id', [featureId]);
    return rows.map((r) => r.user_id);
  }
}

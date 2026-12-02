// Mesma interface do InMemoryAttachmentRepository.
export class PostgresAttachmentRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async add(featureId, { name, type, data }) {
    await this.pool.query('INSERT INTO attachments (feature_id, name, type, data) VALUES ($1, $2, $3, $4)', [featureId, name, type, data]);
  }

  async find(featureId) {
    const { rows } = await this.pool.query('SELECT name, type, data FROM attachments WHERE feature_id = $1', [featureId]);
    return rows[0] ?? null;
  }

  async listMeta() {
    const { rows } = await this.pool.query('SELECT feature_id, name, type, octet_length(data) AS size FROM attachments');
    return new Map(rows.map((r) => [r.feature_id, { name: r.name, type: r.type, size: Number(r.size) }]));
  }
}

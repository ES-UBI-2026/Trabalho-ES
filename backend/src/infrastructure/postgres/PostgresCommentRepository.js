const toComment = (r) => ({
  id: r.id,
  featureId: r.feature_id,
  authorId: r.author_id,
  authorName: r.author_name,
  text: r.text,
  mentions: r.mentions ?? [],
  createdAt: r.created_at,
});

// Mesma interface do InMemoryCommentRepository.
export class PostgresCommentRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async add(c) {
    await this.pool.query(
      'INSERT INTO comments (id, feature_id, author_id, author_name, text, mentions, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
      [c.id, c.featureId, c.authorId, c.authorName, c.text, JSON.stringify(c.mentions ?? []), c.createdAt],
    );
    return c;
  }

  async listByFeature(featureId) {
    const { rows } = await this.pool.query('SELECT * FROM comments WHERE feature_id = $1 ORDER BY created_at, id', [featureId]);
    return rows.map(toComment);
  }
}

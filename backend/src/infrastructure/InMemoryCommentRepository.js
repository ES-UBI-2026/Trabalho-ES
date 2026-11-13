// shortcut: em memória (perde os dados ao reiniciar); é o que corre quando DATABASE_URL não está definido.
export class InMemoryCommentRepository {
  #comments = [];

  async add(comment) {
    this.#comments.push({ ...comment });
    return comment;
  }

  async listByFeature(featureId) {
    return this.#comments
      .filter((c) => c.featureId === featureId)
      .map((c) => ({ ...c }))
      .sort((a, b) => a.createdAt - b.createdAt);
  }
}

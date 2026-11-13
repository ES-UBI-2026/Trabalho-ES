// shortcut: repositório em memória (perde os dados ao reiniciar); é o que corre quando DATABASE_URL não está definido.
export class InMemoryFeatureRepository {
  #features = new Map();
  #votes = new Map(); // featureId -> Set de userId

  async add(feature) {
    this.#features.set(feature.id, { ...feature });
    return feature;
  }

  async list() {
    return [...this.#features.values()].map((f) => ({ ...f }));
  }

  async findById(id) {
    const f = this.#features.get(id);
    return f ? { ...f } : null;
  }

  async updateScores(entries) {
    for (const { id, effort, impact, priorityScore } of entries) {
      const f = this.#features.get(id);
      if (f) Object.assign(f, { effort, impact, priorityScore });
    }
  }

  async updateStatus(id, status, decisionNote = null) {
    const f = this.#features.get(id);
    if (f) Object.assign(f, { status, decisionNote });
  }

  async setMilestone(featureId, milestoneId) {
    const f = this.#features.get(featureId);
    if (f) f.milestoneId = milestoneId;
  }

  async hasVoted(featureId, userId) {
    return this.#votes.get(featureId)?.has(userId) ?? false;
  }

  async addVote(featureId, userId) {
    if (!this.#votes.has(featureId)) this.#votes.set(featureId, new Set());
    this.#votes.get(featureId).add(userId);
  }

  async removeVote(featureId, userId) {
    this.#votes.get(featureId)?.delete(userId);
  }

  async countVotes(featureId) {
    return this.#votes.get(featureId)?.size ?? 0;
  }

  async countVotesByFeature() {
    return new Map([...this.#votes].map(([id, users]) => [id, users.size]));
  }

  async votedFeatureIds(userId) {
    return new Set([...this.#votes].filter(([, users]) => users.has(userId)).map(([id]) => id));
  }
}

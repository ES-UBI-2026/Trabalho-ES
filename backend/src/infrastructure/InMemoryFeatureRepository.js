// shortcut: repositório em memória (perde os dados ao reiniciar); é o que corre quando DATABASE_URL não está definido.

// created_at DESC, id ASC, como no Postgres (os UUID em minúsculas comparam-se como texto pela mesma ordem).
const byNewestFirst = (a, b) => new Date(b.createdAt) - new Date(a.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export class InMemoryFeatureRepository {
  #features = new Map();
  #votes = new Map(); // featureId -> Set de userId
  #adjustments = [];
  #dependencies = []; // { featureId, dependsOnId }
  #transitions = []; // histórico de estados, como a tabela state_transition_logs do Postgres
  #versions = []; // histórico de edições, como a tabela feature_versions do Postgres

  #log(featureId, fromState, toState, changedAt = new Date()) {
    this.#transitions.push({ featureId, fromState, toState, changedAt });
  }

  async add(feature) {
    this.#features.set(feature.id, { ...feature });
    this.#log(feature.id, null, feature.status, feature.createdAt);
    return feature;
  }

  // Histórico de estados de todos os pedidos, do mais antigo para o mais recente (base das métricas).
  async listTransitions() {
    return this.#transitions.map((t) => ({ ...t }));
  }

  // Do mais recente para o mais antigo e, na mesma data, pelo id: a mesma ordem do PostgresFeatureRepository (I-21).
  async list() {
    return [...this.#features.values()].map((f) => ({ ...f })).sort(byNewestFirst);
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

  // US3: atribui o pedido a uma equipa e sprint e começa-o (EM_DESENVOLVIMENTO). Só se ainda estiver em "from"; devolve se mudou.
  async assignFeature(id, { teamId, sprintId, assigneeId, effort, impact }, from) {
    const f = this.#features.get(id);
    if (!f || f.status !== from) return false;
    Object.assign(f, { teamId, sprintId, assigneeId, status: 'EM_DESENVOLVIMENTO', startedAt: f.startedAt ?? new Date() });
    this.#log(id, from, 'EM_DESENVOLVIMENTO');
    if (effort != null) f.effort = effort;
    if (impact != null) f.impact = impact;
    return true;
  }

  // Desfaz a atribuição: o pedido volta a APROVADO, sem equipa, sprint, developer nem data de início (o Cycle Time recomeça).
  async unassignFeature(id, from) {
    const f = this.#features.get(id);
    if (!f || f.status !== from) return false;
    Object.assign(f, { teamId: null, sprintId: null, assigneeId: null, status: 'APROVADO', startedAt: null });
    this.#log(id, from, 'APROVADO');
    return true;
  }

  // M7: história, critérios e ligações do pedido.
  async setDetails(id, { story, criteria, links }) {
    const f = this.#features.get(id);
    if (f) Object.assign(f, { story, criteria, links });
  }

  // I-04: guarda a versão anterior do pedido e aplica as alterações de título, descrição, categoria e tags.
  async updateFeature(id, { title, description, category, tags }, editedBy) {
    const f = this.#features.get(id);
    if (!f) return null;
    const version = this.#versions.filter((v) => v.featureId === id).length + 1;
    this.#versions.push({
      featureId: id,
      version,
      title: f.title,
      description: f.description,
      category: f.category,
      tags: [...(f.tags ?? [])],
      editedBy,
      editedAt: new Date(),
    });
    Object.assign(f, { title, description, category, tags: [...tags] });
    return { ...f, tags: [...f.tags] };
  }

  async listVersions(id) {
    return this.#versions
      .filter((v) => v.featureId === id)
      .sort((a, b) => a.version - b.version)
      .map((v) => ({ ...v, tags: [...v.tags] }));
  }

  // US4: dependências entre pedidos ("featureId depende de dependsOnId").
  async listDependencies() {
    return this.#dependencies.map((d) => ({ ...d }));
  }

  async addDependency(featureId, dependsOnId) {
    if (!this.#dependencies.some((d) => d.featureId === featureId && d.dependsOnId === dependsOnId)) this.#dependencies.push({ featureId, dependsOnId });
  }

  async removeDependency(featureId, dependsOnId) {
    this.#dependencies = this.#dependencies.filter((d) => !(d.featureId === featureId && d.dependsOnId === dependsOnId));
  }

  // Ajuste manual da prioridade (US1 CA3): grava a pontuação, marca-a como manual e regista o ajuste.
  async setManualPriority(id, priorityScore, userId) {
    const f = this.#features.get(id);
    if (!f) return;
    this.#adjustments.push({ featureId: id, userId, previousScore: f.priorityScore, newScore: priorityScore, createdAt: new Date() });
    Object.assign(f, { priorityScore, manualPriority: true });
  }

  async listPriorityAdjustments(featureId) {
    return this.#adjustments.filter((a) => a.featureId === featureId).map((a) => ({ ...a }));
  }

  // "from": só muda se o pedido ainda estiver nesse estado (dois pedidos em simultâneo não passam os dois). Devolve se mudou.
  async updateStatus(id, status, decisionNote = null, from = undefined) {
    const f = this.#features.get(id);
    if (!f || (from !== undefined && f.status !== from)) return false;
    const now = new Date();
    this.#log(id, f.status, status, now);
    Object.assign(f, { status, decisionNote });
    if (status === 'EM_DESENVOLVIMENTO') f.startedAt ??= now; // início do Cycle Time
    if (status === 'CONCLUIDA') f.completedAt = now;
    return true;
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

  // Pela ordem do id, como o PostgresFeatureRepository (ORDER BY user_id).
  async listVoterIds(featureId) {
    return [...(this.#votes.get(featureId) ?? [])].sort();
  }
}

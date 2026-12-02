// shortcut: em memória (perde os dados ao reiniciar); é o que corre quando DATABASE_URL não está definido.
export class InMemorySprintRepository {
  #sprints = new Map();

  async add(sprint) {
    this.#sprints.set(sprint.id, { ...sprint });
    return sprint;
  }

  async list() {
    return [...this.#sprints.values()].map((s) => ({ ...s })).sort((a, b) => a.startsOn.localeCompare(b.startsOn) || a.createdAt - b.createdAt);
  }

  async update(sprint) {
    if (this.#sprints.has(sprint.id)) this.#sprints.set(sprint.id, { ...sprint });
  }

  async remove(id) {
    this.#sprints.delete(id);
  }

  async findById(id) {
    const s = this.#sprints.get(id);
    return s ? { ...s } : null;
  }
}

// shortcut: em memória (perde os dados ao reiniciar); é o que corre quando DATABASE_URL não está definido.
export class InMemoryMilestoneRepository {
  #milestones = new Map();

  async add(milestone) {
    this.#milestones.set(milestone.id, { ...milestone });
    return milestone;
  }

  async list() {
    return [...this.#milestones.values()]
      .map((m) => ({ ...m }))
      .sort((a, b) => a.releaseDate.localeCompare(b.releaseDate) || a.createdAt - b.createdAt);
  }

  async findById(id) {
    const m = this.#milestones.get(id);
    return m ? { ...m } : null;
  }

  async update(id, { title, releaseDate }) {
    const m = this.#milestones.get(id);
    if (!m) return null;
    Object.assign(m, { title, releaseDate });
    return { ...m };
  }

  async remove(id) {
    this.#milestones.delete(id);
  }
}

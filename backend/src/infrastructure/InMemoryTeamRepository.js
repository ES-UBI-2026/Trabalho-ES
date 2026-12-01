// shortcut: em memória (perde os dados ao reiniciar); é o que corre quando DATABASE_URL não está definido.
export class InMemoryTeamRepository {
  #teams = new Map();

  async add(team) {
    this.#teams.set(team.id, { ...team, memberIds: [...team.memberIds] });
    return team;
  }

  async list() {
    return [...this.#teams.values()].map((t) => ({ ...t, memberIds: [...t.memberIds] })).sort((a, b) => a.name.localeCompare(b.name));
  }

  async findById(id) {
    const t = this.#teams.get(id);
    return t ? { ...t, memberIds: [...t.memberIds] } : null;
  }
}

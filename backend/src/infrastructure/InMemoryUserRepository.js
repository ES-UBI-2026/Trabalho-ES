import { EmailTakenError } from '../domain/errors.js';

// shortcut: contas em memória (perdem-se ao reiniciar); é o que corre quando DATABASE_URL não está definido.
export class InMemoryUserRepository {
  #users = new Map();

  async add(user) {
    if (await this.findByEmail(user.email)) throw new EmailTakenError();
    this.#users.set(user.id, { ...user });
    return user;
  }

  async findByEmail(email) {
    const key = email.toLowerCase();
    const found = [...this.#users.values()].find((u) => u.email.toLowerCase() === key);
    return found ? { ...found } : null;
  }

  async listByRole(role) {
    return [...this.#users.values()].filter((u) => u.role === role).map((u) => ({ ...u })).sort((a, b) => a.name.localeCompare(b.name));
  }

  async listAll() {
    return [...this.#users.values()].map((u) => ({ ...u })).sort((a, b) => a.name.localeCompare(b.name));
  }

  // Muda o hash e regista quando, para que as sessões iniciadas antes deixem de valer.
  async updatePassword(id, passwordHash) {
    const u = this.#users.get(id);
    if (u) Object.assign(u, { passwordHash, passwordChangedAt: new Date() });
  }

  async updateRole(id, role) {
    const u = this.#users.get(id);
    if (u) u.role = role;
  }

  async findById(id) {
    const found = this.#users.get(id);
    return found ? { ...found } : null;
  }
}

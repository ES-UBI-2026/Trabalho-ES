// shortcut: em memória (perdem-se ao reiniciar); é o que corre sem DATABASE_URL.
export class InMemoryPasswordResetRepository {
  #byHash = new Map(); // tokenHash -> { userId, expiresAt }

  // Um pedido novo anula os anteriores da mesma conta.
  async add({ tokenHash, userId, expiresAt }) {
    await this.deleteForUser(userId);
    this.#byHash.set(tokenHash, { userId, expiresAt });
  }

  // Gasta o token (vale uma vez): devolve a conta, ou null se não existe ou expirou.
  async consume(tokenHash) {
    const found = this.#byHash.get(tokenHash);
    this.#byHash.delete(tokenHash);
    return found && found.expiresAt > new Date() ? found.userId : null;
  }

  async deleteForUser(userId) {
    for (const [hash, r] of this.#byHash) if (r.userId === userId) this.#byHash.delete(hash);
  }
}

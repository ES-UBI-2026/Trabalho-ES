// Tokens anulados pelo "Sair". Só é preciso guardá-los até expirarem.
export class InMemoryRevokedTokenRepository {
  constructor() {
    this.expiries = new Map();
  }

  async add(jti, expiresAt) {
    for (const [id, expiry] of this.expiries) if (expiry <= new Date()) this.expiries.delete(id);
    this.expiries.set(jti, expiresAt);
  }

  async has(jti) {
    return this.expiries.has(jti);
  }
}

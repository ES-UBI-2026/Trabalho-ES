// shortcut: em memória (perde os anexos ao reiniciar); é o que corre sem DATABASE_URL.
export class InMemoryAttachmentRepository {
  #byFeature = new Map();

  async add(featureId, attachment) {
    this.#byFeature.set(featureId, attachment);
  }

  async find(featureId) {
    return this.#byFeature.get(featureId) ?? null;
  }

  // Nome, tipo e tamanho de cada anexo, sem o conteúdo (para as listas).
  async listMeta() {
    return new Map([...this.#byFeature].map(([id, a]) => [id, { name: a.name, type: a.type, size: a.data.length }]));
  }
}

// Lista pública de pedidos (US5) e backlog: cada pedido com o total de votos e se o utilizador já votou.
export class ListFeatures {
  constructor(featureRepository) {
    this.repo = featureRepository;
  }

  async execute({ userId }) {
    const [features, counts, mine] = await Promise.all([
      this.repo.list(),
      this.repo.countVotesByFeature(),
      this.repo.votedFeatureIds(userId),
    ]);
    return features.map((f) => ({ ...f, votes: counts.get(f.id) ?? 0, votedByMe: mine.has(f.id) }));
  }
}

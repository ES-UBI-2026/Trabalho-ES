// shortcut: estimativas fixas por categoria; trocar por uma chamada à LLM API (worker assíncrono da arquitetura) quando a integração existir.
const BY_CATEGORY = {
  IDEA: { impact: 60, effort: 5 },
  ENHANCEMENT: { impact: 70, effort: 8 },
  BUG: { impact: 40, effort: 2 },
};

export class HeuristicEstimator {
  async estimate(feature) {
    return BY_CATEGORY[feature.category] ?? BY_CATEGORY.IDEA;
  }
}

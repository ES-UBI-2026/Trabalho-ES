// shortcut: estimativas fixas por categoria; trocar por uma chamada à LLM API (worker assíncrono da arquitetura) quando a integração existir.
// O esforço está em pontos (como "5 pts" nos ecrãs M3, M7 e M8 do protótipo).
const BY_CATEGORY = {
  INTERFACE: { impact: 70, effort: 3 },
  SECURITY: { impact: 80, effort: 5 },
  INTEGRATIONS: { impact: 80, effort: 8 },
  REPORTS: { impact: 50, effort: 5 },
};

export class HeuristicEstimator {
  async estimate(feature) {
    return BY_CATEGORY[feature.category] ?? BY_CATEGORY.INTERFACE;
  }
}

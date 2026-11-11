// Fórmula de prioridade (vinda do backend do José): pondera o impacto e os votos
// (com teto de 30 pontos) e desconta o esforço. O resultado fica entre 1 e 100.
export function calculatePriorityScore({ impact, effort, votes }) {
  const raw = Math.round(impact * 0.65 + Math.min(votes * 0.25, 30) - effort * 1.2);
  return Math.max(1, Math.min(100, raw));
}

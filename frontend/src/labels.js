export const STATUS_LABEL = {
  EM_ANALISE: 'Em análise',
  APROVADO: 'Aprovado',
  REJEITADO: 'Rejeitado',
  EM_DESENVOLVIMENTO: 'Em desenvolvimento',
  CONCLUIDA: 'Concluída',
};

// Categoria (uma por pedido) e tags (várias), como no ecrã "Submeter" (M2).
export const CATEGORIES = [
  { value: 'INTERFACE', label: 'Interface' },
  { value: 'SECURITY', label: 'Segurança' },
  { value: 'INTEGRATIONS', label: 'Integrações' },
  { value: 'REPORTS', label: 'Relatórios' },
];
export const TAGS = [
  { value: 'UI', label: 'UI' },
  { value: 'ACCESSIBILITY', label: 'Acessibilidade' },
  { value: 'MOBILE', label: 'Mobile' },
  { value: 'PERFORMANCE', label: 'Desempenho' },
];
export const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map(({ value, label }) => [value, label]));
export const TAG_LABEL = Object.fromEntries(TAGS.map(({ value, label }) => [value, label]));

// Perfis do ecrã "Criar conta" e a legenda do utilizador na sidebar.
export const REGISTER_ROLES = [
  { value: 'CUSTOMER', label: 'Cliente' },
  { value: 'PRODUCT_OWNER', label: 'Product Owner' },
  { value: 'SOFTWARE_DEVELOPER', label: 'Developer' },
  { value: 'SCRUM_MASTER', label: 'Scrum Master' },
];
export const ROLE_TITLE = {
  CUSTOMER: 'Cliente',
  PRODUCT_OWNER: 'Product Owner',
  SOFTWARE_DEVELOPER: 'Software Developer',
  SCRUM_MASTER: 'Scrum Master',
};

// Impacto (0 a 100) e esforço (pontos) em três níveis, como na tabela do backlog (M1).
export const impactLevel = (n) => (n == null ? '—' : n >= 70 ? 'Alto' : n >= 45 ? 'Médio' : 'Baixo');
export const effortLevel = (n) => (n == null ? '—' : n >= 7 ? 'Alto' : n >= 4 ? 'Médio' : 'Baixo');
export const points = (n) => `${n ?? 0} pts`;

// Texto de pesquisa: título, descrição e rótulos de categoria e tags (sem maiúsculas nem acentos).
const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const matchesQuery = (feature, query) => {
  const q = fold(query.trim());
  if (!q) return true;
  const haystack = [feature.title, feature.description, CATEGORY_LABEL[feature.category], ...(feature.tags ?? []).map((t) => TAG_LABEL[t])];
  return fold(haystack.filter(Boolean).join(' ')).includes(q);
};

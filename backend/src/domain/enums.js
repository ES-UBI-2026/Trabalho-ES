// Estados e categorias do diagrama de classes (enum FeatureStatus).
export const FeatureStatus = Object.freeze({
  EM_ANALISE: 'EM_ANALISE',
  APROVADO: 'APROVADO',
  REJEITADO: 'REJEITADO',
  EM_DESENVOLVIMENTO: 'EM_DESENVOLVIMENTO',
  CONCLUIDA: 'CONCLUIDA',
});

// Categoria (uma por pedido) e tags (várias) do ecrã "Submeter" do protótipo (M2).
export const FeatureCategory = Object.freeze({
  INTERFACE: 'INTERFACE',
  SECURITY: 'SECURITY',
  INTEGRATIONS: 'INTEGRATIONS',
  REPORTS: 'REPORTS',
});

export const FeatureTag = Object.freeze({
  UI: 'UI',
  ACCESSIBILITY: 'ACCESSIBILITY',
  MOBILE: 'MOBILE',
  PERFORMANCE: 'PERFORMANCE',
});

// Perfis da arquitetura (JWT + RBAC): P1 a P4.
export const Role = Object.freeze({
  CUSTOMER: 'CUSTOMER',
  PRODUCT_OWNER: 'PRODUCT_OWNER',
  SOFTWARE_DEVELOPER: 'SOFTWARE_DEVELOPER',
  SCRUM_MASTER: 'SCRUM_MASTER',
  ADMIN: 'ADMIN', // acesso a tudo e atribui os perfis aos outros
});

export const STAFF_ROLES = Object.freeze([Role.PRODUCT_OWNER, Role.SOFTWARE_DEVELOPER, Role.SCRUM_MASTER, Role.ADMIN]);

// Estados e categorias do diagrama de classes (enum FeatureStatus).
export const FeatureStatus = Object.freeze({
  EM_ANALISE: 'EM_ANALISE',
  APROVADO: 'APROVADO',
  REJEITADO: 'REJEITADO',
  EM_DESENVOLVIMENTO: 'EM_DESENVOLVIMENTO',
  CONCLUIDA: 'CONCLUIDA',
});

export const FeatureCategory = Object.freeze({
  IDEA: 'IDEA',
  ENHANCEMENT: 'ENHANCEMENT',
  BUG: 'BUG',
});

// Perfis da arquitetura (JWT + RBAC): P1 a P4.
export const Role = Object.freeze({
  CUSTOMER: 'CUSTOMER',
  PRODUCT_OWNER: 'PRODUCT_OWNER',
  SOFTWARE_DEVELOPER: 'SOFTWARE_DEVELOPER',
  SCRUM_MASTER: 'SCRUM_MASTER',
});

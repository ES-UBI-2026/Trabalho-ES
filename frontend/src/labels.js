export const STATUS_LABEL = {
  EM_ANALISE: 'Em análise',
  APROVADO: 'Aprovado',
  REJEITADO: 'Rejeitado',
  EM_DESENVOLVIMENTO: 'Em desenvolvimento',
  CONCLUIDA: 'Concluída',
};

export const CATEGORIES = [
  { value: 'IDEA', label: 'Nova ideia' },
  { value: 'ENHANCEMENT', label: 'Melhoria' },
  { value: 'BUG', label: 'Bug' },
];

export const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map(({ value, label }) => [value, label]));

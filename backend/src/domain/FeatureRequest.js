import { randomUUID } from 'node:crypto';
import { FeatureStatus, FeatureCategory, FeatureTag } from './enums.js';
import { ValidationError } from './errors.js';

export const MAX_TITLE = 100;
export const MAX_DESCRIPTION = 500;

const validTags = (tags) =>
  Array.isArray(tags) && new Set(tags).size === tags.length && tags.every((t) => Object.values(FeatureTag).includes(t));

// Validação comum à submissão e à edição de um pedido (título, descrição, categoria e tags).
function validateFeatureFields({ title, description, category = FeatureCategory.INTERFACE, tags = [] }) {
  const t = typeof title === 'string' ? title.trim() : '';
  const d = typeof description === 'string' ? description.trim() : '';
  const fields = {};
  if (!t) fields.title = 'obrigatório';
  else if (t.length > MAX_TITLE) fields.title = `máximo ${MAX_TITLE} caracteres`;
  if (!d) fields.description = 'obrigatório';
  else if (d.length > MAX_DESCRIPTION) fields.description = `máximo ${MAX_DESCRIPTION} caracteres`;
  if (!Object.values(FeatureCategory).includes(category)) fields.category = 'inválida';
  if (!validTags(tags)) fields.tags = 'inválidas';
  if (Object.keys(fields).length) throw new ValidationError(fields);

  return { title: t, description: d, category, tags: [...tags] };
}

// US2 CA1/CA2: título e descrição são obrigatórios; o pedido nasce EM_ANALISE.
// effort e impact NÃO vêm do cliente: são estimados pela IA (US1) ou ajustados pela PO.
export function createFeatureRequest(
  { title, description, category = FeatureCategory.INTERFACE, tags = [], submitterId },
  now = new Date(),
) {
  const validated = validateFeatureFields({ title, description, category, tags });

  return {
    id: randomUUID(),
    ...validated,
    status: FeatureStatus.EM_ANALISE,
    decisionNote: null, // motivo da rejeição, mostrado ao cliente em "Os meus pedidos" (M11)
    priorityScore: 0,
    manualPriority: false, // true quando a PO fixou a prioridade à mão (US1 CA3): a IA deixa de a recalcular
    effort: null,
    impact: null,
    milestoneId: null, // no máximo uma milestone (US8)
    teamId: null, // equipa, sprint e developer a quem a PO atribuiu o pedido (US3)
    sprintId: null,
    assigneeId: null,
    story: null, // M7: história, critérios e ligações (PR) que a equipa acrescenta ao pedido
    criteria: [],
    links: [],
    createdAt: now,
    startedAt: null, // preenchido ao passar a EM_DESENVOLVIMENTO (início do Cycle Time)
    completedAt: null, // preenchido ao passar a CONCLUIDA
    submitterId,
  };
}

// I-04: editar um pedido valida os campos novos com as mesmas regras da submissão e ignora campos fora do formulário.
export function editFeatureRequest(feature, changes = {}) {
  const input = changes ?? {};
  // O valor novo, se veio na edição; senão o que o pedido já tinha.
  const newOrCurrent = (field, current = feature[field]) => (Object.hasOwn(input, field) && input[field] !== undefined ? input[field] : current);
  return validateFeatureFields({
    title: newOrCurrent('title'),
    description: newOrCurrent('description'),
    category: newOrCurrent('category'),
    tags: newOrCurrent('tags', feature.tags ?? []),
  });
}

// shortcut: "título igual" = igualdade após normalizar maiúsculas, acentos e espaços; trocar por uma medida de similaridade (ex.: Jaccard) se for preciso apanhar "muito semelhante".
export const normalizeTitle = (s) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

// US2 CA3: os pedidos com o mesmo título (depois de normalizado), menos o ignoreId (o próprio pedido, ao editar).
export function findDuplicateTitles(features, title, { ignoreId = null } = {}) {
  const key = normalizeTitle(title);
  return features.filter((f) => f.id !== ignoreId && normalizeTitle(f.title) === key).map(({ id, title }) => ({ id, title }));
}

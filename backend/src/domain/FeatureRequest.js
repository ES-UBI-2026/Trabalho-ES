import { randomUUID } from 'node:crypto';
import { FeatureStatus, FeatureCategory } from './enums.js';
import { ValidationError } from './errors.js';

export const MAX_TITLE = 100;
export const MAX_DESCRIPTION = 500;

// US2 CA1/CA2: título e descrição são obrigatórios; o pedido nasce EM_ANALISE.
// effort e impact NÃO vêm do cliente: são estimados pela IA (US1) ou ajustados pela PO.
export function createFeatureRequest(
  { title, description, category = FeatureCategory.IDEA, submitterId },
  now = new Date(),
) {
  const t = typeof title === 'string' ? title.trim() : '';
  const d = typeof description === 'string' ? description.trim() : '';
  const fields = {};
  if (!t) fields.title = 'obrigatório';
  else if (t.length > MAX_TITLE) fields.title = `máximo ${MAX_TITLE} caracteres`;
  if (!d) fields.description = 'obrigatório';
  else if (d.length > MAX_DESCRIPTION) fields.description = `máximo ${MAX_DESCRIPTION} caracteres`;
  if (!Object.values(FeatureCategory).includes(category)) fields.category = 'inválida';
  if (Object.keys(fields).length) throw new ValidationError(fields);

  return {
    id: randomUUID(),
    title: t,
    description: d,
    category,
    status: FeatureStatus.EM_ANALISE,
    priorityScore: 0,
    effort: null,
    impact: null,
    milestoneId: null, // no máximo uma milestone (US8)
    createdAt: now,
    startedAt: null, // preenchido ao passar a EM_DESENVOLVIMENTO (início do Cycle Time)
    completedAt: null, // preenchido ao passar a CONCLUIDA
    submitterId,
  };
}

// shortcut: "título igual" = igualdade após normalizar maiúsculas, acentos e espaços; trocar por uma medida de similaridade (ex.: Jaccard) se for preciso apanhar "muito semelhante".
export const normalizeTitle = (s) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

import { randomUUID } from 'node:crypto';
import { ValidationError } from './errors.js';

export const MAX_COMMENT = 1000;

// US7 CA1: o comentário guarda o texto, o autor (id e nome) e a data e hora.
// US7 CA2: "mentions" são os utilizadores mencionados com @ (id e nome na altura do comentário).
export function createComment({ featureId, authorId, authorName = null, text, mentions = [] }, now = new Date()) {
  const t = typeof text === 'string' ? text.trim() : '';
  if (!t) throw new ValidationError({ text: 'obrigatório' });
  if (t.length > MAX_COMMENT) throw new ValidationError({ text: `máximo ${MAX_COMMENT} caracteres` });
  return { id: randomUUID(), featureId, authorId, authorName, text: t, mentions, createdAt: now };
}

import { randomUUID } from 'node:crypto';
import { ValidationError } from './errors.js';

export const MAX_MILESTONE_TITLE = 100;

export const MIN_YEAR = 2020;
export const MAX_YEAR = 2100;
export const DATE_ERROR = `inválida (use AAAA-MM-DD, entre ${MIN_YEAR} e ${MAX_YEAR})`;

// Data real no formato AAAA-MM-DD, com o ano entre 2000 e 2100 (recusa 2026-02-30 e também 0002-03-12).
export function isRealDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  if (year < MIN_YEAR || year > MAX_YEAR) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// US8 CA1: título e data de release são obrigatórios.
export function createMilestone({ title, releaseDate }, now = new Date()) {
  const t = typeof title === 'string' ? title.trim() : '';
  const fields = {};
  if (!t) fields.title = 'obrigatório';
  else if (t.length > MAX_MILESTONE_TITLE) fields.title = `máximo ${MAX_MILESTONE_TITLE} caracteres`;
  if (releaseDate === undefined || releaseDate === null || releaseDate === '') fields.releaseDate = 'obrigatória';
  else if (!isRealDate(releaseDate)) fields.releaseDate = DATE_ERROR;
  if (Object.keys(fields).length) throw new ValidationError(fields);

  return { id: randomUUID(), title: t, releaseDate, createdAt: now };
}

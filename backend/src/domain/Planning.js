import { randomUUID } from 'node:crypto';
import { ValidationError } from './errors.js';
import { DATE_ERROR, isRealDate } from './Milestone.js';

export const MAX_NAME = 60;
export const MAX_CAPACITY = 200;
const cleanName = (name) => (typeof name === 'string' ? name.trim() : '');

// US3: uma equipa tem developers e uma capacidade em pontos por sprint (a mesma unidade do esforço dos pedidos).
export function createTeam({ name, capacityPoints, memberIds }, now = new Date()) {
  const n = cleanName(name);
  const fields = {};
  if (!n) fields.name = 'obrigatório';
  else if (n.length > MAX_NAME) fields.name = `máximo ${MAX_NAME} caracteres`;
  if (!Number.isInteger(capacityPoints) || capacityPoints < 1 || capacityPoints > MAX_CAPACITY) fields.capacityPoints = `número inteiro de 1 a ${MAX_CAPACITY}`;
  if (!Array.isArray(memberIds) || memberIds.length === 0 || memberIds.some((id) => typeof id !== 'string') || new Set(memberIds).size !== memberIds.length) {
    fields.memberIds = 'pelo menos um developer, sem repetidos';
  }
  if (Object.keys(fields).length) throw new ValidationError(fields);
  return { id: randomUUID(), name: n, capacityPoints, memberIds: [...memberIds], createdAt: now };
}

export function createSprint({ name, startsOn, endsOn }, now = new Date()) {
  const n = cleanName(name);
  const fields = {};
  if (!n) fields.name = 'obrigatório';
  else if (n.length > MAX_NAME) fields.name = `máximo ${MAX_NAME} caracteres`;
  if (!isRealDate(startsOn)) fields.startsOn = DATE_ERROR;
  if (!isRealDate(endsOn)) fields.endsOn = DATE_ERROR;
  else if (isRealDate(startsOn) && endsOn < startsOn) fields.endsOn = 'anterior ao início';
  if (Object.keys(fields).length) throw new ValidationError(fields);
  return { id: randomUUID(), name: n, startsOn, endsOn, createdAt: now };
}

// Pontos que um conjunto de pedidos ocupa (soma do esforço; um pedido sem esforço conta 0).
export const sumEffort = (features) => features.reduce((sum, f) => sum + (f.effort ?? 0), 0);

// Notificação de um utilizador (Notification Service). readAt é null enquanto não for lida.
export function createNotification({ userId, featureId = null, message }, now = new Date()) {
  return { id: randomUUID(), userId, featureId, message, createdAt: now, readAt: null };
}

import { randomUUID } from 'node:crypto';
import { Role } from './enums.js';
import { ValidationError } from './errors.js';

export const MAX_NAME = 100;
export const MIN_PASSWORD = 8; // "Pelo menos 8 caracteres" no ecrã Criar conta
export const MAX_PASSWORD = 128; // limita o trabalho do scrypt

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const normalizeEmail = (email) => (typeof email === 'string' ? email.trim().toLowerCase() : '');
export const toPublicUser = ({ id, name, email, role }) => ({ id, name, email, role });

// Ecrã "Criar conta": nome, email, palavra-passe e perfil. A palavra-passe não faz parte do utilizador:
// só é validada aqui e guardada com hash (RegisterUser).
// shortcut: o perfil é escolhido por quem cria a conta, como no protótipo; num sistema real seria atribuído por um administrador.
export function createUser({ name, email, password, role }, now = new Date()) {
  const n = typeof name === 'string' ? name.trim() : '';
  const e = normalizeEmail(email);
  const fields = {};
  if (!n) fields.name = 'obrigatório';
  else if (n.length > MAX_NAME) fields.name = `máximo ${MAX_NAME} caracteres`;
  if (!e) fields.email = 'obrigatório';
  else if (e.length > 254 || !EMAIL.test(e)) fields.email = 'inválido';
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) fields.password = `pelo menos ${MIN_PASSWORD} caracteres`;
  else if (password.length > MAX_PASSWORD) fields.password = `máximo ${MAX_PASSWORD} caracteres`;
  if (!Object.values(Role).includes(role)) fields.role = 'inválido';
  if (Object.keys(fields).length) throw new ValidationError(fields);

  return { id: randomUUID(), name: n, email: e, role, createdAt: now };
}

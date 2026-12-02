import { ValidationError } from './errors.js';

export const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;
const MAX_NAME = 100;

// Tipos aceites e o início dos bytes de cada um: o tipo que o browser diz não chega, confirma-se o conteúdo.
const SIGNATURES = {
  'image/png': [0x89, 0x50, 0x4e, 0x47],
  'image/jpeg': [0xff, 0xd8, 0xff],
  'application/pdf': [0x25, 0x50, 0x44, 0x46],
  'text/plain': null, // texto: sem assinatura; vai sempre como descarga, nunca é aberto no browser
};

// US2 CA4: valida o anexo { name, type, data (base64) } e devolve { name, type, data: Buffer }.
export function createAttachment(input) {
  const bad = (reason) => new ValidationError({ attachment: reason });
  const { name, type, data } = input ?? {};
  if (typeof name !== 'string' || !name.trim() || name.length > MAX_NAME) throw bad('nome inválido');
  if (!Object.hasOwn(SIGNATURES, type)) throw bad('tipo não aceite (PNG, JPEG, PDF ou texto)');
  if (typeof data !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw bad('conteúdo inválido');
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length === 0) throw bad('ficheiro vazio');
  if (bytes.length > MAX_ATTACHMENT_BYTES) throw bad('máximo 2 MB');
  const signature = SIGNATURES[type];
  if (signature && !signature.every((b, i) => bytes[i] === b)) throw bad('o conteúdo não corresponde ao tipo');
  return { name: name.trim().replace(/[\r\n"\\/]/g, '_'), type, data: bytes };
}

import { randomBytes } from 'node:crypto';

const MIN_LENGTH = 32;
const HOW = 'Gere um com: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'base64url\'))"';

// Quem souber o segredo cria tokens com qualquer perfil: não pode ser curto nem um valor de exemplo do repositório.
export function resolveJwtSecret(value, { production = false } = {}) {
  if (!value) {
    if (production) throw new Error(`JWT_SECRET é obrigatório em produção. ${HOW}`);
    return { secret: randomBytes(48).toString('base64url'), generated: true };
  }
  if (value.length < MIN_LENGTH || value === 'dev-secret-change-me') {
    throw new Error(`JWT_SECRET é fraco (mínimo ${MIN_LENGTH} caracteres, sem valores de exemplo). ${HOW}`);
  }
  return { secret: value, generated: false };
}

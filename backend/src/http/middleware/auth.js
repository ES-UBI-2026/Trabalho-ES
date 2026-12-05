import jwt from 'jsonwebtoken';
import { isUuid } from '../../domain/ids.js';

// No browser o JWT vai num cookie HttpOnly, que o JavaScript da página não consegue ler.
export const SESSION_COOKIE = 'roadflow_token';
const FROM_COOKIE = new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`);

export function readToken(req) {
  const header = req.get('authorization') ?? '';
  return header.startsWith('Bearer ') ? header.slice(7) : FROM_COOKIE.exec(req.get('cookie') ?? '')?.[1];
}

// Valida o JWT (cookie de sessão, ou Authorization: Bearer para testes e outros clientes) e põe o utilizador em req.user ({ sub, role }).
// allowUnrevocable: aceita tokens sem identificador (assinados à mão nos testes); o "Sair" não os consegue anular.
// users (opcional): o perfil e o nome são lidos da base de dados em cada pedido, por isso quando o Admin muda o perfil de alguém
// a mudança vale logo, e não só quando o token expira (8 horas). Um token de uma conta que não existe (testes) mantém o que traz.
export function authenticate(secret, revokedTokens, { allowUnrevocable = false, users = null } = {}) {
  const refuse = (res) => res.status(401).json({ error: 'UNAUTHENTICATED' });
  return async (req, res, next) => {
    const token = readToken(req);
    if (!token) return refuse(res);
    try {
      req.user = jwt.verify(token, secret, { algorithms: ['HS256'] });
    } catch {
      return refuse(res);
    }
    // A assinatura continua válida depois do "Sair": é esta lista que anula o token e as cópias dele.
    if (!req.user.jti ? !allowUnrevocable : await revokedTokens.has(req.user.jti)) return refuse(res);
    // Só se procura a conta se o sub for um UUID: os tokens de desenvolvimento usam "dev-po" e afins, que no PostgreSQL
    // (coluna UUID) rebentavam a consulta e davam 500 em todas as rotas (I-19). Esses tokens mantêm o que trazem.
    const account = users && isUuid(req.user.sub) ? await users.findById(req.user.sub) : null;
    // A palavra-passe mudou depois deste token ser emitido (recuperação): a sessão antiga deixa de valer.
    // Compara-se em segundos, por isso uma entrada logo a seguir à mudança, no mesmo segundo, não é recusada.
    if (account?.passwordChangedAt && req.user.iat < Math.floor(new Date(account.passwordChangedAt).getTime() / 1000)) return refuse(res);
    if (account) req.user = { ...req.user, role: account.role, name: account.name };
    next();
  };
}

// RBAC: só os perfis indicados passam, e o Administrador passa sempre (acesso total).
export const requireRole =
  (...roles) =>
  (req, res, next) =>
    req.user?.role === 'ADMIN' || roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'FORBIDDEN' });

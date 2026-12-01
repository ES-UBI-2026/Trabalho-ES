import jwt from 'jsonwebtoken';

// No browser o JWT vai num cookie HttpOnly, que o JavaScript da página não consegue ler.
export const SESSION_COOKIE = 'roadflow_token';
const FROM_COOKIE = new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`);

export function readToken(req) {
  const header = req.get('authorization') ?? '';
  return header.startsWith('Bearer ') ? header.slice(7) : FROM_COOKIE.exec(req.get('cookie') ?? '')?.[1];
}

// Valida o JWT (cookie de sessão, ou Authorization: Bearer para testes e outros clientes) e põe o utilizador em req.user ({ sub, role }).
// allowUnrevocable: aceita tokens sem identificador (assinados à mão nos testes); o "Sair" não os consegue anular.
export function authenticate(secret, revokedTokens, { allowUnrevocable = false } = {}) {
  const refuse = (res) => res.status(401).json({ error: 'UNAUTHENTICATED' });
  return async (req, res, next) => {
    const token = readToken(req);
    if (!token) return refuse(res);
    try {
      req.user = jwt.verify(token, secret);
    } catch {
      return refuse(res);
    }
    // A assinatura continua válida depois do "Sair": é esta lista que anula o token e as cópias dele.
    if (!req.user.jti ? !allowUnrevocable : await revokedTokens.has(req.user.jti)) return refuse(res);
    next();
  };
}

// RBAC: só os perfis indicados passam.
export const requireRole =
  (...roles) =>
  (req, res, next) =>
    roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'FORBIDDEN' });

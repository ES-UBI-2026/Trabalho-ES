import jwt from 'jsonwebtoken';

// Valida o JWT (Authorization: Bearer ...) e põe o utilizador em req.user ({ sub, role }).
export function authenticate(secret) {
  return (req, res, next) => {
    const header = req.get('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'UNAUTHENTICATED' });
    try {
      req.user = jwt.verify(token, secret);
      next();
    } catch {
      res.status(401).json({ error: 'UNAUTHENTICATED' });
    }
  };
}

// RBAC: só os perfis indicados passam.
export const requireRole =
  (...roles) =>
  (req, res, next) =>
    roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'FORBIDDEN' });

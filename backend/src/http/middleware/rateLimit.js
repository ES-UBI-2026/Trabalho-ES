// Limite de pedidos por chave numa janela de tempo (por omissão, o IP).
// shortcut: contadores em memória deste processo (várias instâncias não os partilham); trocar por Redis se a API passar a correr em várias.
export function rateLimit({ windowMs, max, key = (req) => req.ip }) {
  const hits = new Map(); // chave -> { count, resetAt }
  return (req, res, next) => {
    const now = Date.now();
    if (hits.size > 10_000) for (const [k, h] of hits) if (h.resetAt <= now) hits.delete(k);

    const k = key(req);
    const hit = hits.get(k);
    if (!hit || hit.resetAt <= now) {
      hits.set(k, { count: 1, resetAt: now + windowMs });
      return next();
    }
    hit.count += 1;
    if (hit.count <= max) return next();
    res.set('Retry-After', String(Math.ceil((hit.resetAt - now) / 1000)));
    res.status(429).json({ error: 'TOO_MANY_REQUESTS', message: 'Demasiadas tentativas. Tente mais tarde.' });
  };
}

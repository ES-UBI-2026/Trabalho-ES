// A interface já não guarda nada sobre a sessão no browser (nem no localStorage nem no sessionStorage): quem és vem do servidor,
// pelo cookie HttpOnly, e fica só em memória. Isto apaga o que versões antigas deixaram (id, nome, email e perfil).
const KEY = 'roadflow.session';

export function clearLegacySession() {
  for (const store of [globalThis.localStorage, globalThis.sessionStorage]) {
    try {
      store?.removeItem(KEY);
    } catch {
      // armazenamento indisponível
    }
  }
}

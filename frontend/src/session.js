const KEY = 'roadflow.session';

// "Manter sessão iniciada" guarda no localStorage; sem isso, só até fechar o separador (sessionStorage).
const stores = () => [globalThis.localStorage, globalThis.sessionStorage].filter(Boolean);

export function loadSession() {
  for (const store of stores()) {
    try {
      const session = JSON.parse(store.getItem(KEY));
      if (typeof session?.token === 'string' && session.user?.role && session.user?.id) return session;
    } catch {
      // armazenamento indisponível ou conteúdo inválido: segue para o seguinte
    }
  }
  return null;
}

export function clearSession() {
  for (const store of stores()) {
    try {
      store.removeItem(KEY);
    } catch {
      // armazenamento indisponível
    }
  }
}

export function saveSession(session, remember) {
  clearSession();
  try {
    (remember ? globalThis.localStorage : globalThis.sessionStorage).setItem(KEY, JSON.stringify(session));
  } catch {
    // sem armazenamento a sessão dura só enquanto a página estiver aberta
  }
}

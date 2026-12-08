import { useCallback, useEffect, useState } from 'react';

// Navegação pelo endereço (I-28): #/ecrã, #/ecrã/pedido/ID e #/ecrã/pedido/ID/perfil/ID.
// Os botões Retroceder e Avançar do browser mudam de ecrã, e recarregar a página abre o mesmo ecrã.
// O ecrã que o perfil não pode abrir é decidido por quem usa o hook (o endereço pode ser escrito à mão).

const safeDecode = (s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

export function parseHash(hash) {
  const [page = '', ...rest] = String(hash).replace(/^#\/?/, '').split('/').map(safeDecode);
  const route = { page: page || null, feature: null, profile: null };
  for (let i = 0; i + 1 < rest.length; i += 2) {
    if (rest[i] === 'pedido') route.feature = rest[i + 1];
    if (rest[i] === 'perfil') route.profile = rest[i + 1];
  }
  return route;
}

export function toHash({ page, feature, profile }) {
  let hash = `#/${encodeURIComponent(page)}`;
  if (feature != null) hash += `/pedido/${encodeURIComponent(feature)}`;
  if (profile != null) hash += `/perfil/${encodeURIComponent(profile)}`;
  return hash;
}

export function useHashRoute() {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));

  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  // Mudar de ecrã acrescenta uma entrada ao histórico do browser.
  const go = useCallback(({ page, feature = null, profile = null }) => {
    const next = { page, feature: feature == null ? null : String(feature), profile: profile == null ? null : String(profile) };
    const hash = toHash(next);
    if (window.location.hash !== hash) window.location.hash = hash;
    setRoute(next);
  }, []);

  return [route, go];
}

// Ao sair, o endereço volta a não ter ecrã, para a conta seguinte não abrir onde a anterior estava.
export function clearHash() {
  if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search);
}

// Chamadas à API. Todas devolvem { status, body } (nunca lançam por causa do estado HTTP).
async function request(method, path, { token, body } = {}) {
  const res = await fetch(path, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    // resposta sem corpo
  }
  return { status: res.status, body: data };
}

// shortcut: não há login; em desenvolvimento pede-se um token ao endpoint /api/dev/token (ENABLE_DEV_TOKENS no backend). Trocar pelo login real.
export const fetchDevToken = (role, user) => request('GET', `/api/dev/token?role=${role}&user=${user}`);

// API já ligada ao token do utilizador atual.
export const makeApi = (token) => ({
  listFeatures: () => request('GET', '/api/features', { token }),
  submitFeature: (data, { confirm = false } = {}) =>
    request('POST', `/api/features${confirm ? '?confirm=true' : ''}`, { token, body: data }),
  vote: (id) => request('POST', `/api/features/${id}/votes`, { token }),
  prioritizeBacklog: () => request('POST', '/api/backlog/ai-prioritize', { token }),
});

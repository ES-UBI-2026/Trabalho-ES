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

// Ecrãs "Entrar" e "Criar conta": devolvem { token, user }.
export const login = (data) => request('POST', '/api/auth/login', { body: data });
export const register = (data) => request('POST', '/api/auth/register', { body: data });

// API já ligada ao token do utilizador atual. Se o servidor recusar o token (expirou), chama onUnauthorized.
export const makeApi = (token, onUnauthorized) => {
  const call = async (method, path, body) => {
    const result = await request(method, path, { token, body });
    if (result.status === 401) onUnauthorized?.();
    return result;
  };
  return {
    listFeatures: () => call('GET', '/api/features'),
    submitFeature: (data, { confirm = false } = {}) => call('POST', `/api/features${confirm ? '?confirm=true' : ''}`, data),
    vote: (id) => call('POST', `/api/features/${id}/votes`),
    // apply false: só sugere a ordem ("Sugerir ordem"); apply true: grava-a ("Aplicar").
    prioritizeBacklog: ({ apply = true } = {}) => call('POST', '/api/backlog/ai-prioritize', { apply }),
    setStatus: (id, status, reason) => call('PATCH', `/api/features/${id}/status`, reason ? { status, reason } : { status }),
    listMilestones: () => call('GET', '/api/milestones'),
    createMilestone: (data) => call('POST', '/api/milestones', data),
    assignToMilestone: (milestoneId, featureId) => call('POST', `/api/milestones/${milestoneId}/features`, { featureId }),
    listComments: (featureId) => call('GET', `/api/features/${featureId}/comments`),
    addComment: (featureId, text) => call('POST', `/api/features/${featureId}/comments`, { text }),
  };
};

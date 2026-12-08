// Chamadas à API. Todas devolvem { status, body } (nunca lançam por causa do estado HTTP).
// O token vai num cookie HttpOnly: o browser envia-o sozinho (mesma origem) e este código nunca o vê.
async function request(method, path, { body } = {}) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : {},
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

// Ecrãs "Entrar" e "Criar conta": devolvem { user }.
export const login = (data) => request('POST', '/api/auth/login', { body: data });
export const register = (data) => request('POST', '/api/auth/register', { body: data });
export const endSession = () => request('POST', '/api/auth/logout');
// Recuperar a palavra-passe: o servidor responde sempre 202, exista a conta ou não; a ligação vai por email.
export const forgotPassword = (email) => request('POST', '/api/auth/forgot-password', { body: { email } });
export const resetPassword = (token, password) => request('POST', '/api/auth/reset-password', { body: { token, password } });

// API do utilizador com sessão iniciada. Se o servidor recusar a sessão (expirou), chama onUnauthorized.
export const makeApi = (onUnauthorized) => {
  const call = async (method, path, body) => {
    const result = await request(method, path, { body });
    if (result.status === 401) onUnauthorized?.();
    return result;
  };
  return {
    me: () => call('GET', '/api/auth/me'),
    myProfile: () => call('GET', '/api/auth/profile'), // menu do utilizador: o meu perfil
    // US3: sprints, equipas e atribuição (a Product Owner planeia; a equipa consulta).
    listSprints: () => call('GET', '/api/sprints'),
    createSprint: (data) => call('POST', '/api/sprints', data),
    listTeams: (sprintId) => call('GET', sprintId ? `/api/teams?sprintId=${sprintId}` : '/api/teams'),
    createTeam: (data) => call('POST', '/api/teams', data),
    // Editar e apagar (a Product Owner): um sprint ou equipa com pedidos atribuídos não se apaga.
    updateSprint: (id, data) => call('PUT', `/api/sprints/${id}`, data),
    deleteSprint: (id) => call('DELETE', `/api/sprints/${id}`),
    updateTeam: (id, data) => call('PUT', `/api/teams/${id}`, data),
    deleteTeam: (id) => call('DELETE', `/api/teams/${id}`),
    listDevelopers: () => call('GET', '/api/developers'),
    unassignFeature: (id) => call('DELETE', `/api/features/${id}/assignment`),
    // M7: história, critérios e ligações do pedido.
    saveDetails: (id, data) => call('PUT', `/api/features/${id}/details`, data),
    suggestStory: (id) => call('POST', `/api/features/${id}/story-suggestion`),
    assignFeature: (id, data) => call('POST', `/api/features/${id}/assignment`, data),
    // US4: dependências e Roadmap.
    getRoadmap: (sprintId) => call('GET', sprintId ? `/api/roadmap?sprintId=${sprintId}` : '/api/roadmap'),
    addDependency: (id, dependsOnId) => call('POST', `/api/features/${id}/dependencies`, { dependsOnId }),
    removeDependency: (id, dependsOnId) => call('DELETE', `/api/features/${id}/dependencies/${dependsOnId}`),
    // Notificações do próprio utilizador.
    listNotifications: () => call('GET', '/api/notifications'),
    markNotificationRead: (id) => call('POST', `/api/notifications/${id}/read`),
    listFeatures: () => call('GET', '/api/features'),
    submitFeature: (data, { confirm = false } = {}) => call('POST', `/api/features${confirm ? '?confirm=true' : ''}`, data),
    editFeature: (id, data, { confirm = false } = {}) => call('PUT', `/api/features/${id}${confirm ? '?confirm=true' : ''}`, data),
    listVersions: (id) => call('GET', `/api/features/${id}/versions`),
    vote: (id) => call('POST', `/api/features/${id}/votes`),
    // apply false: só sugere a ordem ("Sugerir ordem"); apply true: grava-a ("Aplicar").
    prioritizeBacklog: ({ apply = true } = {}) => call('POST', '/api/backlog/ai-prioritize', { apply }),
    // US1 CA3: a Product Owner fixa a prioridade de um pedido (1 a 100).
    setPriority: (id, priorityScore) => call('PATCH', `/api/features/${id}/priority`, { priorityScore }),
    // A Product Owner corrige o esforço (1 a 13 pontos) e o impacto (BAIXO, MEDIO, ALTO).
    setEstimate: (id, effort, impact) => call('PATCH', `/api/features/${id}/estimate`, { effort, impact }),
    setStatus: (id, status, reason) => call('PATCH', `/api/features/${id}/status`, reason ? { status, reason } : { status }),
    // O developer conclui o pedido que lhe foi atribuído (alimenta as métricas); o Scrum Master vê as métricas (US6).
    advanceFeature: (id, status) => call('PATCH', `/api/features/${id}/progress`, { status }),
    // Administração (só o Administrador): as contas e o perfil de cada uma.
    listUsers: () => call('GET', '/api/admin/users'),
    setUserRole: (id, role) => call('PATCH', `/api/admin/users/${id}/role`, { role }),
    // US6 CA3: com equipa e/ou sprint só contam os pedidos dessa equipa ou sprint.
    getMetrics: ({ teamId, sprintId } = {}) => {
      const query = new URLSearchParams({ ...(teamId ? { teamId } : {}), ...(sprintId ? { sprintId } : {}) }).toString();
      return call('GET', `/api/metrics${query ? `?${query}` : ''}`);
    },
    // A equipa (para o "@" nos comentários) e o perfil de cada pessoa.
    listPeople: () => call('GET', '/api/users'),
    getPerson: (id) => call('GET', `/api/users/${id}`),
    listMilestones: () => call('GET', '/api/milestones'),
    createMilestone: (data) => call('POST', '/api/milestones', data),
    updateMilestone: (id, data) => call('PUT', `/api/milestones/${id}`, data),
    deleteMilestone: (id) => call('DELETE', `/api/milestones/${id}`),
    assignToMilestone: (milestoneId, featureId) => call('POST', `/api/milestones/${milestoneId}/features`, { featureId }),
    unassignFromMilestone: (milestoneId, featureId) => call('DELETE', `/api/milestones/${milestoneId}/features/${featureId}`),
    listComments: (featureId) => call('GET', `/api/features/${featureId}/comments`),
    addComment: (featureId, text) => call('POST', `/api/features/${featureId}/comments`, { text }),
  };
};

import { randomUUID } from 'node:crypto';
import express from 'express';
import jwt from 'jsonwebtoken';
import { SubmitFeature } from '../usecases/SubmitFeature.js';
import { EditFeature, ListFeatureVersions } from '../usecases/EditFeature.js';
import { ListFeatures } from '../usecases/ListFeatures.js';
import { VoteFeature } from '../usecases/VoteFeature.js';
import { PrioritizeBacklogAI } from '../usecases/PrioritizeBacklogAI.js';
import { ReviewFeature } from '../usecases/ReviewFeature.js';
import { AdvanceFeature } from '../usecases/AdvanceFeature.js';
import { SetManualPriority } from '../usecases/SetManualPriority.js';
import { SetEstimate } from '../usecases/SetEstimate.js';
import { CreateSprint, CreateTeam, DeleteSprint, DeleteTeam, ListDevelopers, ListSprints, ListTeams, UpdateSprint, UpdateTeam } from '../usecases/Teams.js';
import { AssignFeatureToTeam } from '../usecases/AssignFeatureToTeam.js';
import { UnassignFeature } from '../usecases/UnassignFeature.js';
import { UpdateFeatureDetails } from '../usecases/FeatureDetails.js';
import { AddDependency, GetRoadmap, RemoveDependency } from '../usecases/Roadmap.js';
import { Notifier } from '../usecases/Notifier.js';
import { GetPerson, ListPeople } from '../usecases/People.js';
import { ListNotifications, MarkNotificationRead } from '../usecases/Notifications.js';
import { InMemoryTeamRepository } from '../infrastructure/InMemoryTeamRepository.js';
import { InMemorySprintRepository } from '../infrastructure/InMemorySprintRepository.js';
import { InMemoryNotificationRepository } from '../infrastructure/InMemoryNotificationRepository.js';
import { InMemoryAttachmentRepository } from '../infrastructure/InMemoryAttachmentRepository.js';
import { MAX_ATTACHMENT_BYTES } from '../domain/Attachment.js';
import { LogEmailSender } from '../infrastructure/LogEmailSender.js';
import { GetMetrics } from '../usecases/GetMetrics.js';
import { ChangeUserRole, ListUsers } from '../usecases/Admin.js';
import { GetMyProfile } from '../usecases/MyProfile.js';
import { RequestPasswordReset, ResetPassword } from '../usecases/PasswordReset.js';
import { InMemoryPasswordResetRepository } from '../infrastructure/InMemoryPasswordResetRepository.js';
import { CreateMilestone } from '../usecases/CreateMilestone.js';
import { DeleteMilestone, UpdateMilestone } from '../usecases/ManageMilestones.js';
import { ListMilestones } from '../usecases/ListMilestones.js';
import { AssignFeatureToMilestone, UnassignFeatureFromMilestone } from '../usecases/AssignFeatureToMilestone.js';
import { AddComment } from '../usecases/AddComment.js';
import { ListComments } from '../usecases/ListComments.js';
import { RegisterUser } from '../usecases/RegisterUser.js';
import { LoginUser } from '../usecases/LoginUser.js';
import {
  ValidationError,
  DuplicateError,
  NotFoundError,
  InvalidStateError,
  EmailTakenError,
  InvalidCredentialsError,
  ForbiddenError,
  CapacityExceededError,
  InvalidResetTokenError,
} from '../domain/errors.js';
import { Role, STAFF_ROLES } from '../domain/enums.js';
import { HeuristicEstimator } from '../infrastructure/ai/HeuristicEstimator.js';
import { TemplateStoryGenerator } from '../infrastructure/ai/TemplateStoryGenerator.js';
import { GenerateUserStory } from '../usecases/GenerateUserStory.js';
import { InMemoryMilestoneRepository } from '../infrastructure/InMemoryMilestoneRepository.js';
import { InMemoryCommentRepository } from '../infrastructure/InMemoryCommentRepository.js';
import { InMemoryUserRepository } from '../infrastructure/InMemoryUserRepository.js';
import { InMemoryRevokedTokenRepository } from '../infrastructure/InMemoryRevokedTokenRepository.js';
import * as passwordHasher from '../infrastructure/passwordHasher.js';
import { authenticate, readToken, requireRole, SESSION_COOKIE } from './middleware/auth.js';
import { rateLimit } from './middleware/rateLimit.js';
import { isUuid } from '../domain/ids.js';

const DEV_USER = /^[a-z0-9_-]{1,30}$/i;
const COMMENTERS = [Role.SOFTWARE_DEVELOPER, Role.PRODUCT_OWNER, Role.SCRUM_MASTER];

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const SESSION_HOURS = 8;

// Tentativas de entrada por IP e email (15 minutos), por IP (15 minutos), contas novas por IP (1 hora) e recuperação da palavra-passe.
const DEFAULT_RATE_LIMITS = {
  login: { windowMs: 15 * MINUTE_MS, max: 10 },
  loginIp: { windowMs: 15 * MINUTE_MS, max: 60 },
  register: { windowMs: HOUR_MS, max: 10 },
  recovery: { windowMs: 15 * MINUTE_MS, max: 5 },
};

// Chave dos limites que contam por IP e por email (o email em minúsculas, para "Ana@x.pt" e "ana@x.pt" contarem juntos).
const byIpAndEmail = (req) => `${req.ip}|${String(req.body?.email ?? '').toLowerCase()}`;

const uuidParam = (value) => {
  if (!isUuid(value)) throw new NotFoundError();
  return value;
};

// Filtro opcional na query: um valor que não é UUID é ignorado (como se não viesse).
const optionalUuid = (value) => (isUuid(value) ? value : undefined);

// Ids que vêm no corpo ou na query: junta todos os inválidos num só ValidationError (400).
// messages: { campo: mensagem }; com optional, um campo que não vem (undefined) não é erro.
function assertUuids(values, messages, { optional = false } = {}) {
  const fields = {};
  for (const [name, message] of Object.entries(messages)) {
    const value = values?.[name];
    if (optional && value === undefined) continue;
    if (!isUuid(value)) fields[name] = message;
  }
  if (Object.keys(fields).length) throw new ValidationError(fields);
}

// Cada erro do domínio e a resposta HTTP que lhe corresponde.
const DOMAIN_ERROR_RESPONSES = [
  [ValidationError, 400, (err) => ({ error: 'VALIDATION', fields: err.fields })],
  [DuplicateError, 409, (err) => ({ error: 'DUPLICATE', duplicates: err.duplicates })],
  [InvalidStateError, 409, (err) => ({ error: 'INVALID_STATE', message: err.message })],
  [EmailTakenError, 409, (err) => ({ error: 'EMAIL_TAKEN', message: err.message })],
  [InvalidResetTokenError, 400, (err) => ({ error: 'INVALID_TOKEN', message: err.message })],
  [InvalidCredentialsError, 401, (err) => ({ error: 'INVALID_CREDENTIALS', message: err.message })],
  [ForbiddenError, 403, (err) => ({ error: 'FORBIDDEN', message: err.message })],
  [CapacityExceededError, 409, (err) => ({ error: 'CAPACITY_EXCEEDED', message: err.message, used: err.used, capacity: err.capacity, needed: err.needed })],
  [NotFoundError, 404, () => ({ error: 'NOT_FOUND' })],
];

// Erros do Express (corpo do pedido) pelo campo "type".
const BODY_ERROR_RESPONSES = {
  'entity.parse.failed': [400, { error: 'BAD_JSON' }],
  'entity.too.large': [413, { error: 'VALIDATION', fields: { attachment: 'máximo 2 MB' } }],
};

// PostgreSQL (I-13): os ids de utilizador são UUID com chave estrangeira para users(id). Um id que não é UUID (22P02)
// ou que não é de uma conta (23503) vem de um token sem conta (os de desenvolvimento, "dev-po"): é recusado, não é um 500.
const UNKNOWN_USER_CODES = new Set(['22P02', '23503']);

// A resposta HTTP de um erro conhecido ({ status, body }), ou null se for inesperado (500).
function toHttpError(err) {
  const known = DOMAIN_ERROR_RESPONSES.find(([type]) => err instanceof type);
  if (known) return { status: known[1], body: known[2](err) };
  if (Object.hasOwn(BODY_ERROR_RESPONSES, err.type ?? '')) {
    const [status, body] = BODY_ERROR_RESPONSES[err.type];
    return { status, body };
  }
  if (UNKNOWN_USER_CODES.has(err.code)) return { status: 409, body: { error: 'UNKNOWN_USER', message: 'Esta sessão não corresponde a uma conta.' } };
  return null;
}

// enableDevTokens: atalho só para desenvolvimento e testes (o login real está em /api/auth); nunca ligar em produção.
export function createApp({
  featureRepository,
  milestoneRepository = new InMemoryMilestoneRepository(),
  commentRepository = new InMemoryCommentRepository(),
  userRepository = new InMemoryUserRepository(),
  teamRepository = new InMemoryTeamRepository(),
  sprintRepository = new InMemorySprintRepository(),
  notificationRepository = new InMemoryNotificationRepository(),
  attachmentRepository = new InMemoryAttachmentRepository(),
  emailSender = new LogEmailSender(),
  revokedTokenRepository = new InMemoryRevokedTokenRepository(),
  passwordResetRepository = new InMemoryPasswordResetRepository(),
  appUrl = 'http://localhost:5173', // endereço da interface, para a ligação do email de recuperação
  jwtSecret,
  estimator = new HeuristicEstimator(),
  storyGenerator = new TemplateStoryGenerator(),
  enableDevTokens = false,
  secureCookies = false, // true só com HTTPS (produção)
  allowUnrevocableTokens = false, // só para testes: aceita tokens sem identificador
  trustProxy = false, // número de proxies à frente da API (para o IP certo nos limites); 0/false se não há
  rateLimits = DEFAULT_RATE_LIMITS,
}) {
  const app = express();
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', trustProxy);
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'", // a API só devolve JSON e descargas
      ...(secureCookies ? { 'Strict-Transport-Security': 'max-age=15552000; includeSubDomains' } : {}), // só com HTTPS (produção)
    });
    next();
  });
  // O anexo vai em base64 dentro do JSON (+33%): o limite do corpo cobre os 2 MB do ficheiro. shortcut: upload multipart/em streaming se os anexos crescerem.
  // Só a submissão de pedidos aceita corpos grandes; nas outras rotas fica o limite normal (100 kB).
  const bigJson = express.json({ limit: Math.ceil((MAX_ATTACHMENT_BYTES * 4) / 3) + 4096 });
  const smallJson = express.json();
  app.use((req, res, next) => (req.method === 'POST' && req.path === '/api/features' ? next() : smallJson(req, res, next)));

  const auth = authenticate(jwtSecret, revokedTokenRepository, { allowUnrevocable: allowUnrevocableTokens, users: userRepository });
  const limitLogin = rateLimit({ ...rateLimits.login, key: byIpAndEmail });
  // Tentar muitos emails diferentes a partir do mesmo IP também tem limite.
  const limitLoginIp = rateLimit(rateLimits.loginIp ?? DEFAULT_RATE_LIMITS.loginIp);
  const limitRegister = rateLimit(rateLimits.register);
  // Recuperar a palavra-passe: poucos pedidos por IP e email (evita encher a caixa de alguém), e poucas tentativas de adivinhar a ligação.
  const recovery = rateLimits.recovery ?? DEFAULT_RATE_LIMITS.recovery;
  const limitForgot = rateLimit({ ...recovery, key: byIpAndEmail });
  const limitReset = rateLimit({ ...recovery, max: recovery.max * 2 });
  const registerUser = new RegisterUser(userRepository, passwordHasher);
  const loginUser = new LoginUser(userRepository, passwordHasher);
  // SameSite=Strict: o browser não envia o cookie em pedidos vindos de outros sites (CSRF).
  const cookie = { httpOnly: true, sameSite: 'strict', secure: secureCookies, path: '/api' };
  // O token nunca vai no corpo da resposta. Sem "Manter sessão iniciada", o cookie acaba quando o browser fecha.
  const startSession = (res, user, remember) => {
    const token = jwt.sign({ sub: user.id, role: user.role, name: user.name }, jwtSecret, { algorithm: 'HS256', expiresIn: `${SESSION_HOURS}h`, jwtid: randomUUID() });
    res.cookie(SESSION_COOKIE, token, remember === true ? { ...cookie, maxAge: SESSION_HOURS * HOUR_MS } : cookie);
    return { user };
  };
  const listFeatures = new ListFeatures(featureRepository, attachmentRepository);
  const voteFeature = new VoteFeature(featureRepository);
  const prioritizeBacklog = new PrioritizeBacklogAI(featureRepository, estimator);
  const setManualPriority = new SetManualPriority(featureRepository);
  const setEstimate = new SetEstimate(featureRepository);
  const generateStory = new GenerateUserStory(featureRepository, storyGenerator);
  const notifier = new Notifier(notificationRepository, userRepository, emailSender);
  const submitFeature = new SubmitFeature(featureRepository, attachmentRepository, notifier); // o cliente recebe a confirmação
  const editFeature = new EditFeature(featureRepository, notifier);
  const listFeatureVersions = new ListFeatureVersions(featureRepository, userRepository);
  const reviewFeature = new ReviewFeature(featureRepository, notifier);
  const advanceFeature = new AdvanceFeature(featureRepository, teamRepository, notifier);
  const assignToTeam = new AssignFeatureToTeam({ featureRepository, teamRepository, sprintRepository, estimator, notifier });
  const unassignFeature = new UnassignFeature({ featureRepository, notifier });
  const updateDetails = new UpdateFeatureDetails(featureRepository);
  const createSprint = new CreateSprint(sprintRepository);
  const updateSprint = new UpdateSprint(sprintRepository);
  const deleteSprint = new DeleteSprint(sprintRepository, featureRepository);
  const updateTeam = new UpdateTeam(teamRepository, userRepository, featureRepository);
  const deleteTeam = new DeleteTeam(teamRepository, featureRepository);
  const listSprints = new ListSprints(sprintRepository);
  const createTeam = new CreateTeam(teamRepository, userRepository);
  const listTeams = new ListTeams(teamRepository, userRepository, featureRepository);
  const listDevelopers = new ListDevelopers(userRepository);
  const addDependency = new AddDependency(featureRepository);
  const removeDependency = new RemoveDependency(featureRepository);
  const getRoadmap = new GetRoadmap(featureRepository, sprintRepository, milestoneRepository);
  const listNotifications = new ListNotifications(notificationRepository);
  const markNotificationRead = new MarkNotificationRead(notificationRepository);
  const getMetrics = new GetMetrics(featureRepository, teamRepository, milestoneRepository);
  const listUsers = new ListUsers(userRepository);
  const getMyProfile = new GetMyProfile({ userRepository, teamRepository, featureRepository });
  const requestPasswordReset = new RequestPasswordReset({ userRepository, resetRepository: passwordResetRepository, emailSender, appUrl });
  const resetPassword = new ResetPassword({ userRepository, resetRepository: passwordResetRepository, hasher: passwordHasher });
  const changeUserRole = new ChangeUserRole({ userRepository, teamRepository, featureRepository });
  const createMilestone = new CreateMilestone(milestoneRepository);
  const updateMilestone = new UpdateMilestone(milestoneRepository);
  const deleteMilestone = new DeleteMilestone(milestoneRepository, featureRepository);
  const listMilestones = new ListMilestones(milestoneRepository, featureRepository);
  const assignToMilestone = new AssignFeatureToMilestone(milestoneRepository, featureRepository);
  const unassignFromMilestone = new UnassignFeatureFromMilestone(featureRepository);
  const addComment = new AddComment(commentRepository, featureRepository, { users: userRepository, notifier });
  const listPeople = new ListPeople(userRepository);
  const getPerson = new GetPerson(userRepository, teamRepository);
  const listComments = new ListComments(commentRepository, featureRepository);

  // Express 5 encaminha para o middleware de erros as exceções dos handlers async.

  // Ecrãs "Criar conta" e "Entrar": põem o token num cookie e devolvem o utilizador (sem a palavra-passe).
  app.post('/api/auth/register', limitRegister, async (req, res) => {
    // O perfil pedido é ignorado: quem cria a conta é sempre Cliente. Os outros perfis são atribuídos pela equipa.
    const user = await registerUser.execute({ ...req.body, role: Role.CUSTOMER });
    res.status(201).json(startSession(res, user, req.body?.remember));
  });

  app.post('/api/auth/login', limitLoginIp, limitLogin, async (req, res) => {
    const user = await loginUser.execute(req.body ?? {});
    res.json(startSession(res, user, req.body?.remember));
  });

  // Quem é o utilizador da sessão deste browser: o ecrã confirma que ainda é o que mostra (o cookie é partilhado entre separadores).
  app.get('/api/auth/me', auth, (req, res) => {
    res.json({ user: { id: req.user.sub, name: req.user.name, role: req.user.role } });
  });

  // "Esqueci-me da palavra-passe": responde sempre 202, exista a conta ou não, e sem esperar pelo envio do email
  // (assim nem a resposta nem o tempo que demora revelam se o email tem conta).
  app.post('/api/auth/forgot-password', limitForgot, (req, res) => {
    requestPasswordReset.execute({ email: req.body?.email }).catch((err) => console.error('Falha ao enviar o email de recuperação:', err.message));
    res.status(202).json({ ok: true });
  });

  // A ligação do email: define a palavra-passe nova.
  app.post('/api/auth/reset-password', limitReset, async (req, res) => {
    await resetPassword.execute({ token: req.body?.token, password: req.body?.password });
    res.status(204).end();
  });

  // O perfil de quem tem a sessão iniciada (qualquer perfil): o menu do utilizador abre este ecrã.
  app.get('/api/auth/profile', auth, async (req, res) => {
    res.json(await getMyProfile.execute({ userId: req.user.sub }));
  });

  // "Sair": anula o token no servidor (uma cópia deixa de funcionar) e manda o browser apagar o cookie,
  // que o JavaScript não consegue apagar por ser HttpOnly. As outras sessões da mesma conta continuam.
  app.post('/api/auth/logout', async (req, res) => {
    let session = null;
    try {
      session = jwt.verify(readToken(req), jwtSecret, { algorithms: ['HS256'] });
    } catch {
      // sem sessão válida não há nada para anular
    }
    if (session?.jti) await revokedTokenRepository.add(session.jti, new Date(session.exp * 1000));
    res.clearCookie(SESSION_COOKIE, cookie).status(204).end();
  });

  // Lista de pedidos com votos (US5) e backlog.
  app.get('/api/features', auth, async (req, res) => {
    res.json(await listFeatures.execute({ userId: req.user.sub, role: req.user.role }));
  });

  // UC1 / US2: só o Customer submete. ?confirm=true avança apesar do aviso de duplicado.
  app.post('/api/features', auth, requireRole(Role.CUSTOMER), bigJson, async (req, res) => {
    const feature = await submitFeature.execute(
      { ...req.body, submitterId: req.user.sub },
      { confirmDuplicate: req.query.confirm === 'true' },
    );
    res.status(201).json(feature);
  });

  // I-04: editar pedido com histórico de versões (o autor em EM_ANALISE; a PO/Admin exceto CONCLUIDA).
  app.put('/api/features/:id', auth, requireRole(Role.CUSTOMER, Role.PRODUCT_OWNER), async (req, res) => {
    const feature = await editFeature.execute(
      { ...req.body, featureId: uuidParam(req.params.id), userId: req.user.sub, role: req.user.role },
      { confirmDuplicate: req.query.confirm === 'true' },
    );
    res.json(feature);
  });

  // I-04: histórico de versões anteriores do pedido.
  app.get('/api/features/:id/versions', auth, async (req, res) => {
    res.json(await listFeatureVersions.execute({ featureId: uuidParam(req.params.id), userId: req.user.sub, role: req.user.role }));
  });

  // US2 CA4: descarregar o anexo. Só a equipa e quem submeteu o pedido; sai sempre como descarga, nunca é aberto no browser.
  app.get('/api/features/:id/attachment', auth, async (req, res) => {
    const feature = await featureRepository.findById(uuidParam(req.params.id));
    const allowed = feature && (req.user.role !== Role.CUSTOMER || feature.submitterId === req.user.sub);
    const attachment = allowed && (await attachmentRepository.find(feature.id));
    if (!attachment) throw new NotFoundError();
    res.attachment(attachment.name).type(attachment.type).send(attachment.data); // attachment() trata acentos e símbolos no nome
  });

  // UC5 / US5: votar (ou retirar o voto se já tinha votado).
  app.post('/api/features/:id/votes', auth, requireRole(Role.CUSTOMER), async (req, res) => {
    res.json(await voteFeature.execute({ featureId: uuidParam(req.params.id), userId: req.user.sub }));
  });

  // Aprovar ou rejeitar um pedido em análise: a Product Owner e o Scrum Master.
  app.patch('/api/features/:id/status', auth, requireRole(Role.PRODUCT_OWNER, Role.SCRUM_MASTER), async (req, res) => {
    res.json(await reviewFeature.execute({ featureId: uuidParam(req.params.id), status: req.body?.status, reason: req.body?.reason, userId: req.user.sub }));
  });

  // O developer começa e conclui pedidos aprovados; as datas alimentam as métricas (US6).
  app.patch('/api/features/:id/progress', auth, requireRole(Role.SOFTWARE_DEVELOPER), async (req, res) => {
    res.json(await advanceFeature.execute({ featureId: uuidParam(req.params.id), status: req.body?.status, userId: req.user.sub, role: req.user.role }));
  });

  // US1 CA3: a Product Owner fixa a prioridade de um pedido à mão.
  app.patch('/api/features/:id/priority', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    res.json(await setManualPriority.execute({ featureId: uuidParam(req.params.id), priorityScore: req.body?.priorityScore, userId: req.user.sub }));
  });

  // A Product Owner corrige o esforço e o impacto de um pedido por decidir ou por começar.
  app.patch('/api/features/:id/estimate', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    res.json(await setEstimate.execute({ featureId: uuidParam(req.params.id), effort: req.body?.effort, impact: req.body?.impact }));
  });

  // UC6 / US6: as métricas do Dashboard (pedidos, decisões, releases, roadmap, Lead e Cycle Time, carga), só para o Scrum Master.
  app.get('/api/metrics', auth, requireRole(Role.SCRUM_MASTER), async (req, res) => {
    const { teamId, sprintId } = req.query;
    assertUuids(req.query, { teamId: 'inválida', sprintId: 'inválido' }, { optional: true });
    res.json(await getMetrics.execute({ teamId, sprintId }));
  });

  // UC2 / US1: só a Product Owner aciona a priorização por IA.
  // Com { "apply": false } só sugere a ordem ("Sugerir ordem"); sem corpo, ou com apply true, grava-a ("Aplicar").
  app.post('/api/backlog/ai-prioritize', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    res.json(await prioritizeBacklog.execute({ apply: req.body?.apply !== false }));
  });

  // UC8 / US8: milestones do Roadmap. Qualquer utilizador autenticado vê; só a PO cria e associa.
  app.get('/api/milestones', auth, async (req, res) => {
    res.json(await listMilestones.execute({ role: req.user.role, userId: req.user.sub }));
  });

  app.post('/api/milestones', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    res.status(201).json(await createMilestone.execute(req.body ?? {}));
  });

  app.put('/api/milestones/:id', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    res.json(await updateMilestone.execute({ ...(req.body ?? {}), id: uuidParam(req.params.id) }));
  });

  app.delete('/api/milestones/:id', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    await deleteMilestone.execute({ id: uuidParam(req.params.id) });
    res.status(204).end();
  });

  app.post('/api/milestones/:id/features', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    const milestoneId = uuidParam(req.params.id);
    const featureId = req.body?.featureId;
    assertUuids(req.body, { featureId: 'inválido' });
    res.json(await assignToMilestone.execute({ milestoneId, featureId }));
  });

  app.delete('/api/milestones/:id/features/:featureId', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    await unassignFromMilestone.execute({ milestoneId: uuidParam(req.params.id), featureId: uuidParam(req.params.featureId) });
    res.status(204).end();
  });

  // UC7 / US7: comentários numa funcionalidade (developer, Product Owner e Scrum Master).
  app.get('/api/features/:id/comments', auth, requireRole(...COMMENTERS), async (req, res) => {
    res.json(await listComments.execute({ featureId: uuidParam(req.params.id) }));
  });

  app.post('/api/features/:id/comments', auth, requireRole(...COMMENTERS), async (req, res) => {
    const comment = await addComment.execute({
      featureId: uuidParam(req.params.id),
      authorId: req.user.sub,
      authorName: req.user.name,
      text: req.body?.text,
    });
    res.status(201).json(comment);
  });

  // US3: sprints, equipas e atribuição (a PO planeia; a equipa consulta).
  app.get('/api/sprints', auth, requireRole(...STAFF_ROLES), async (req, res) => {
    res.json(await listSprints.execute());
  });
  app.post('/api/sprints', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    res.status(201).json(await createSprint.execute(req.body));
  });
  app.put('/api/sprints/:id', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    res.json(await updateSprint.execute({ ...req.body, id: uuidParam(req.params.id) }));
  });
  app.delete('/api/sprints/:id', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    await deleteSprint.execute({ id: uuidParam(req.params.id) });
    res.status(204).end();
  });
  app.put('/api/teams/:id', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    res.json(await updateTeam.execute({ ...req.body, id: uuidParam(req.params.id) }));
  });
  app.delete('/api/teams/:id', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    await deleteTeam.execute({ id: uuidParam(req.params.id) });
    res.status(204).end();
  });
  app.get('/api/teams', auth, requireRole(...STAFF_ROLES), async (req, res) => {
    res.json(await listTeams.execute({ sprintId: optionalUuid(req.query.sprintId) }));
  });
  app.post('/api/teams', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    res.status(201).json(await createTeam.execute(req.body));
  });
  app.get('/api/developers', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    res.json(await listDevelopers.execute());
  });
  app.post('/api/features/:id/assignment', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    const { teamId, sprintId, assigneeId } = req.body ?? {};
    assertUuids(req.body, { teamId: 'obrigatória', sprintId: 'obrigatório' });
    res.json(await assignToTeam.execute({ featureId: uuidParam(req.params.id), teamId, sprintId, assigneeId: assigneeId ?? null }));
  });

  // US3: desfazer a atribuição (o pedido volta a Aprovado).
  app.delete('/api/features/:id/assignment', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    res.json(await unassignFeature.execute({ featureId: uuidParam(req.params.id) }));
  });

  // M7: história, critérios e ligações do pedido (a PO e os developers).
  app.put('/api/features/:id/details', auth, requireRole(Role.PRODUCT_OWNER, Role.SOFTWARE_DEVELOPER), async (req, res) => {
    // O id vem sempre da URL: um featureId no corpo não o pode substituir (I-17).
    res.json(await updateDetails.execute({ ...req.body, featureId: uuidParam(req.params.id) }));
  });

  // Sugere a história e os critérios (não grava); quem os pode escrever pode pedir a sugestão.
  app.post('/api/features/:id/story-suggestion', auth, requireRole(Role.PRODUCT_OWNER, Role.SOFTWARE_DEVELOPER), async (req, res) => {
    res.json(await generateStory.execute({ featureId: uuidParam(req.params.id) }));
  });

  // A equipa: nomes para o "@" nos comentários e o perfil de quem é mencionado.
  app.get('/api/users', auth, requireRole(...STAFF_ROLES), async (req, res) => {
    res.json(await listPeople.execute());
  });
  app.get('/api/users/:id', auth, requireRole(...STAFF_ROLES), async (req, res) => {
    res.json(await getPerson.execute({ id: uuidParam(req.params.id) }));
  });

  // US4: dependências e Roadmap (a PO e os developers ligam os pedidos; a equipa consulta).
  app.post('/api/features/:id/dependencies', auth, requireRole(Role.PRODUCT_OWNER, Role.SOFTWARE_DEVELOPER), async (req, res) => {
    const dependsOnId = req.body?.dependsOnId;
    assertUuids(req.body, { dependsOnId: 'obrigatório' });
    await addDependency.execute({ featureId: uuidParam(req.params.id), dependsOnId });
    res.status(201).json({ featureId: req.params.id, dependsOnId });
  });
  app.delete('/api/features/:id/dependencies/:dependsOnId', auth, requireRole(Role.PRODUCT_OWNER, Role.SOFTWARE_DEVELOPER), async (req, res) => {
    await removeDependency.execute({ featureId: uuidParam(req.params.id), dependsOnId: uuidParam(req.params.dependsOnId) });
    res.status(204).end();
  });
  app.get('/api/roadmap', auth, requireRole(...STAFF_ROLES), async (req, res) => {
    res.json(await getRoadmap.execute({ sprintId: optionalUuid(req.query.sprintId) }));
  });

  // Notificações do próprio utilizador.
  app.get('/api/notifications', auth, requireRole(...STAFF_ROLES, Role.CUSTOMER), async (req, res) => {
    res.json(await listNotifications.execute({ userId: req.user.sub }));
  });
  app.post('/api/notifications/:id/read', auth, requireRole(...STAFF_ROLES, Role.CUSTOMER), async (req, res) => {
    await markNotificationRead.execute({ id: uuidParam(req.params.id), userId: req.user.sub });
    res.status(204).end();
  });

  // Administração: só o Administrador. Lista as contas (com email) e atribui o perfil a cada uma.
  app.get('/api/admin/users', auth, requireRole(Role.ADMIN), async (req, res) => {
    res.json(await listUsers.execute());
  });
  app.patch('/api/admin/users/:id/role', auth, requireRole(Role.ADMIN), async (req, res) => {
    res.json(await changeUserRole.execute({ actorId: req.user.sub, userId: uuidParam(req.params.id), role: req.body?.role }));
  });

  if (enableDevTokens) {
    app.get('/api/dev/token', (req, res) => {
      const { role, user } = req.query;
      if (!Object.values(Role).includes(role)) return res.status(400).json({ error: 'ROLE_INVALID' });
      if (user !== undefined && !DEV_USER.test(user)) return res.status(400).json({ error: 'USER_INVALID' });
      const sub = `dev-${user ?? role.toLowerCase()}`;
      res.json({ token: jwt.sign({ sub, role }, jwtSecret, { algorithm: 'HS256', expiresIn: `${SESSION_HOURS}h`, jwtid: randomUUID() }), sub, role });
    });
  }

  // Uma rota /api que não existe responde em JSON, como as outras, e não com a página HTML do Express (I-20).
  app.use('/api', (req, res) => res.status(404).json({ error: 'NOT_FOUND' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const response = toHttpError(err);
    if (response) return res.status(response.status).json(response.body);
    console.error(err);
    res.status(500).json({ error: 'INTERNAL' });
  });

  return app;
}

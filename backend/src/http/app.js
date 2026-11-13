import express from 'express';
import jwt from 'jsonwebtoken';
import { SubmitFeature } from '../usecases/SubmitFeature.js';
import { ListFeatures } from '../usecases/ListFeatures.js';
import { VoteFeature } from '../usecases/VoteFeature.js';
import { PrioritizeBacklogAI } from '../usecases/PrioritizeBacklogAI.js';
import { ReviewFeature } from '../usecases/ReviewFeature.js';
import { CreateMilestone } from '../usecases/CreateMilestone.js';
import { ListMilestones } from '../usecases/ListMilestones.js';
import { AssignFeatureToMilestone } from '../usecases/AssignFeatureToMilestone.js';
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
} from '../domain/errors.js';
import { Role } from '../domain/enums.js';
import { HeuristicEstimator } from '../infrastructure/ai/HeuristicEstimator.js';
import { InMemoryMilestoneRepository } from '../infrastructure/InMemoryMilestoneRepository.js';
import { InMemoryCommentRepository } from '../infrastructure/InMemoryCommentRepository.js';
import { InMemoryUserRepository } from '../infrastructure/InMemoryUserRepository.js';
import { authenticate, requireRole } from './middleware/auth.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEV_USER = /^[a-z0-9_-]{1,30}$/i;
const COMMENTERS = [Role.SOFTWARE_DEVELOPER, Role.PRODUCT_OWNER, Role.SCRUM_MASTER];

const isUuid = (value) => typeof value === 'string' && UUID.test(value);
const uuidParam = (value) => {
  if (!isUuid(value)) throw new NotFoundError();
  return value;
};

// enableDevTokens: atalho só para desenvolvimento e testes (o login real está em /api/auth); nunca ligar em produção.
export function createApp({
  featureRepository,
  milestoneRepository = new InMemoryMilestoneRepository(),
  commentRepository = new InMemoryCommentRepository(),
  userRepository = new InMemoryUserRepository(),
  jwtSecret,
  estimator = new HeuristicEstimator(),
  enableDevTokens = false,
}) {
  const app = express();
  app.use(express.json());

  const auth = authenticate(jwtSecret);
  const registerUser = new RegisterUser(userRepository);
  const loginUser = new LoginUser(userRepository);
  const sessionFor = (user) => ({ token: jwt.sign({ sub: user.id, role: user.role, name: user.name }, jwtSecret, { expiresIn: '8h' }), user });
  const submitFeature = new SubmitFeature(featureRepository);
  const listFeatures = new ListFeatures(featureRepository);
  const voteFeature = new VoteFeature(featureRepository);
  const prioritizeBacklog = new PrioritizeBacklogAI(featureRepository, estimator);
  const reviewFeature = new ReviewFeature(featureRepository);
  const createMilestone = new CreateMilestone(milestoneRepository);
  const listMilestones = new ListMilestones(milestoneRepository, featureRepository);
  const assignToMilestone = new AssignFeatureToMilestone(milestoneRepository, featureRepository);
  const addComment = new AddComment(commentRepository, featureRepository);
  const listComments = new ListComments(commentRepository, featureRepository);

  // Express 5 encaminha para o middleware de erros as exceções dos handlers async.

  // Ecrãs "Criar conta" e "Entrar": devolvem o token e o utilizador (sem a palavra-passe).
  app.post('/api/auth/register', async (req, res) => {
    res.status(201).json(sessionFor(await registerUser.execute(req.body ?? {})));
  });

  app.post('/api/auth/login', async (req, res) => {
    res.json(sessionFor(await loginUser.execute(req.body ?? {})));
  });

  // Lista de pedidos com votos (US5) e backlog.
  app.get('/api/features', auth, async (req, res) => {
    res.json(await listFeatures.execute({ userId: req.user.sub }));
  });

  // UC1 / US2: só o Customer submete. ?confirm=true avança apesar do aviso de duplicado.
  app.post('/api/features', auth, requireRole(Role.CUSTOMER), async (req, res) => {
    const feature = await submitFeature.execute(
      { ...req.body, submitterId: req.user.sub },
      { confirmDuplicate: req.query.confirm === 'true' },
    );
    res.status(201).json(feature);
  });

  // UC5 / US5: votar (ou retirar o voto se já tinha votado).
  app.post('/api/features/:id/votes', auth, requireRole(Role.CUSTOMER), async (req, res) => {
    res.json(await voteFeature.execute({ featureId: uuidParam(req.params.id), userId: req.user.sub }));
  });

  // Aprovar ou rejeitar um pedido em análise: só a Product Owner.
  app.patch('/api/features/:id/status', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    res.json(await reviewFeature.execute({ featureId: uuidParam(req.params.id), status: req.body?.status, reason: req.body?.reason }));
  });

  // UC2 / US1: só a Product Owner aciona a priorização por IA.
  // Com { "apply": false } só sugere a ordem ("Sugerir ordem"); sem corpo, ou com apply true, grava-a ("Aplicar").
  app.post('/api/backlog/ai-prioritize', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    res.json(await prioritizeBacklog.execute({ apply: req.body?.apply !== false }));
  });

  // UC8 / US8: milestones do Roadmap. Qualquer utilizador autenticado vê; só a PO cria e associa.
  app.get('/api/milestones', auth, async (req, res) => {
    res.json(await listMilestones.execute());
  });

  app.post('/api/milestones', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    res.status(201).json(await createMilestone.execute(req.body ?? {}));
  });

  app.post('/api/milestones/:id/features', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    const milestoneId = uuidParam(req.params.id);
    const featureId = req.body?.featureId;
    if (!isUuid(featureId)) throw new ValidationError({ featureId: 'inválido' });
    res.json(await assignToMilestone.execute({ milestoneId, featureId }));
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

  if (enableDevTokens) {
    app.get('/api/dev/token', (req, res) => {
      const { role, user } = req.query;
      if (!Object.values(Role).includes(role)) return res.status(400).json({ error: 'ROLE_INVALID' });
      if (user !== undefined && !DEV_USER.test(user)) return res.status(400).json({ error: 'USER_INVALID' });
      const sub = `dev-${user ?? role.toLowerCase()}`;
      res.json({ token: jwt.sign({ sub, role }, jwtSecret, { expiresIn: '8h' }), sub, role });
    });
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof ValidationError) return res.status(400).json({ error: 'VALIDATION', fields: err.fields });
    if (err instanceof DuplicateError) return res.status(409).json({ error: 'DUPLICATE', duplicates: err.duplicates });
    if (err instanceof InvalidStateError) return res.status(409).json({ error: 'INVALID_STATE', message: err.message });
    if (err instanceof EmailTakenError) return res.status(409).json({ error: 'EMAIL_TAKEN', message: err.message });
    if (err instanceof InvalidCredentialsError) return res.status(401).json({ error: 'INVALID_CREDENTIALS', message: err.message });
    if (err instanceof NotFoundError) return res.status(404).json({ error: 'NOT_FOUND' });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'BAD_JSON' });
    console.error(err);
    res.status(500).json({ error: 'INTERNAL' });
  });

  return app;
}

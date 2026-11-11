import express from 'express';
import jwt from 'jsonwebtoken';
import { SubmitFeature } from '../usecases/SubmitFeature.js';
import { ListFeatures } from '../usecases/ListFeatures.js';
import { VoteFeature } from '../usecases/VoteFeature.js';
import { PrioritizeBacklogAI } from '../usecases/PrioritizeBacklogAI.js';
import { ValidationError, DuplicateError, NotFoundError } from '../domain/errors.js';
import { Role } from '../domain/enums.js';
import { HeuristicEstimator } from '../infrastructure/ai/HeuristicEstimator.js';
import { authenticate, requireRole } from './middleware/auth.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEV_USER = /^[a-z0-9_-]{1,30}$/i;

// enableDevTokens: só para desenvolvimento (não há login ainda); nunca ligar em produção.
export function createApp({
  featureRepository,
  jwtSecret,
  estimator = new HeuristicEstimator(),
  enableDevTokens = false,
}) {
  const app = express();
  app.use(express.json());

  const auth = authenticate(jwtSecret);
  const submitFeature = new SubmitFeature(featureRepository);
  const listFeatures = new ListFeatures(featureRepository);
  const voteFeature = new VoteFeature(featureRepository);
  const prioritizeBacklog = new PrioritizeBacklogAI(featureRepository, estimator);

  // Express 5 encaminha para o middleware de erros as exceções dos handlers async.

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
    if (!UUID.test(req.params.id)) throw new NotFoundError('Funcionalidade não encontrada');
    res.json(await voteFeature.execute({ featureId: req.params.id, userId: req.user.sub }));
  });

  // UC2 / US1: só a Product Owner aciona a priorização por IA.
  app.post('/api/backlog/ai-prioritize', auth, requireRole(Role.PRODUCT_OWNER), async (req, res) => {
    res.json(await prioritizeBacklog.execute());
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
    if (err instanceof NotFoundError) return res.status(404).json({ error: 'NOT_FOUND' });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'BAD_JSON' });
    console.error(err);
    res.status(500).json({ error: 'INTERNAL' });
  });

  return app;
}

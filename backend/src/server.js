import path from 'node:path';
import express from 'express';
import { createApp } from './http/app.js';
import { InMemoryFeatureRepository } from './infrastructure/InMemoryFeatureRepository.js';
import { InMemoryMilestoneRepository } from './infrastructure/InMemoryMilestoneRepository.js';
import { InMemoryCommentRepository } from './infrastructure/InMemoryCommentRepository.js';
import { InMemoryUserRepository } from './infrastructure/InMemoryUserRepository.js';
import { createPool, initSchema } from './infrastructure/postgres/db.js';
import { PostgresFeatureRepository } from './infrastructure/postgres/PostgresFeatureRepository.js';
import { PostgresMilestoneRepository } from './infrastructure/postgres/PostgresMilestoneRepository.js';
import { PostgresCommentRepository } from './infrastructure/postgres/PostgresCommentRepository.js';
import { PostgresUserRepository } from './infrastructure/postgres/PostgresUserRepository.js';
import { InMemoryRevokedTokenRepository } from './infrastructure/InMemoryRevokedTokenRepository.js';
import { PostgresRevokedTokenRepository } from './infrastructure/postgres/PostgresRevokedTokenRepository.js';
import { DEMO_USERS, seedDemoPlanning, seedDemoUsers } from './seedDemoUsers.js';
import { InMemoryTeamRepository } from './infrastructure/InMemoryTeamRepository.js';
import { InMemorySprintRepository } from './infrastructure/InMemorySprintRepository.js';
import { InMemoryNotificationRepository } from './infrastructure/InMemoryNotificationRepository.js';
import { PostgresTeamRepository } from './infrastructure/postgres/PostgresTeamRepository.js';
import { PostgresSprintRepository } from './infrastructure/postgres/PostgresSprintRepository.js';
import { PostgresNotificationRepository } from './infrastructure/postgres/PostgresNotificationRepository.js';
import { InMemoryAttachmentRepository } from './infrastructure/InMemoryAttachmentRepository.js';
import { PostgresAttachmentRepository } from './infrastructure/postgres/PostgresAttachmentRepository.js';
import { resolveJwtSecret } from './jwtSecret.js';
import { LogEmailSender } from './infrastructure/LogEmailSender.js';
import { SmtpEmailSender } from './infrastructure/SmtpEmailSender.js';
import { InMemoryPasswordResetRepository } from './infrastructure/InMemoryPasswordResetRepository.js';
import { PostgresPasswordResetRepository } from './infrastructure/postgres/PostgresPasswordResetRepository.js';

const { NODE_ENV, JWT_SECRET, DATABASE_URL, ENABLE_DEV_TOKENS, SEED_DEMO_USERS, DEMO_PASSWORD, PORT = 3000, HOST = '127.0.0.1' } = process.env;
const { TRUST_PROXY, FRONTEND_DIST } = process.env;
const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, SMTP_FROM, APP_URL = 'http://localhost:5173' } = process.env;

const production = NODE_ENV === 'production';
const { secret: jwtSecret, generated } = resolveJwtSecret(JWT_SECRET, { production });
if (generated) console.warn('JWT_SECRET não definido: gerado um aleatório (as sessões acabam ao reiniciar a API)');
if (NODE_ENV === 'production' && ENABLE_DEV_TOKENS === 'true') throw new Error('ENABLE_DEV_TOKENS não pode estar ligado em produção');
if (ENABLE_DEV_TOKENS === 'true') console.warn('ENABLE_DEV_TOKENS ligado: qualquer pessoa pode pedir um token de qualquer perfil, Administrador incluído. Só para desenvolvimento.');
if (NODE_ENV === 'production' && SEED_DEMO_USERS === 'true') throw new Error('SEED_DEMO_USERS não pode estar ligado em produção');

let repositories;
if (DATABASE_URL) {
  const pool = createPool(DATABASE_URL);
  await initSchema(pool);
  repositories = {
    featureRepository: new PostgresFeatureRepository(pool),
    milestoneRepository: new PostgresMilestoneRepository(pool),
    commentRepository: new PostgresCommentRepository(pool),
    userRepository: new PostgresUserRepository(pool),
    revokedTokenRepository: new PostgresRevokedTokenRepository(pool),
    teamRepository: new PostgresTeamRepository(pool),
    sprintRepository: new PostgresSprintRepository(pool),
    notificationRepository: new PostgresNotificationRepository(pool),
    attachmentRepository: new PostgresAttachmentRepository(pool),
    passwordResetRepository: new PostgresPasswordResetRepository(pool),
  };
  console.log('PostgreSQL ligado');
} else {
  repositories = {
    featureRepository: new InMemoryFeatureRepository(),
    milestoneRepository: new InMemoryMilestoneRepository(),
    commentRepository: new InMemoryCommentRepository(),
    userRepository: new InMemoryUserRepository(),
    revokedTokenRepository: new InMemoryRevokedTokenRepository(),
    teamRepository: new InMemoryTeamRepository(),
    sprintRepository: new InMemorySprintRepository(),
    notificationRepository: new InMemoryNotificationRepository(),
    attachmentRepository: new InMemoryAttachmentRepository(),
    passwordResetRepository: new InMemoryPasswordResetRepository(),
  };
  console.warn('DATABASE_URL não definido: a usar memória (os dados perdem-se ao reiniciar)');
}

if (SEED_DEMO_USERS === 'true') {
  if (!DEMO_PASSWORD) throw new Error('DEMO_PASSWORD é obrigatório com SEED_DEMO_USERS=true');
  await seedDemoUsers(repositories.userRepository, DEMO_PASSWORD);
  await seedDemoPlanning(repositories);
  console.log(`Contas de demonstração: ${DEMO_USERS.map((u) => u.email).join(', ')}`);
}

// Email: com SMTP_HOST envia a sério; sem ele escreve na consola (incluindo a ligação de recuperação da palavra-passe).
let emailSender = new LogEmailSender();
if (SMTP_HOST) {
  emailSender = new SmtpEmailSender({ host: SMTP_HOST, port: Number(SMTP_PORT) || 587, secure: SMTP_SECURE === 'true', user: SMTP_USER, pass: SMTP_PASS, from: SMTP_FROM || SMTP_USER });
  console.log(`Email por SMTP (${SMTP_HOST})`);
} else {
  console.warn('SMTP_HOST não definido: os emails (notificações e recuperação da palavra-passe) escrevem-se na consola');
}

const app = createApp({
  ...repositories,
  emailSender,
  appUrl: APP_URL,
  jwtSecret,
  secureCookies: production,
  trustProxy: TRUST_PROXY === undefined ? false : Number.isNaN(Number(TRUST_PROXY)) ? TRUST_PROXY : Number(TRUST_PROXY), // por exemplo 1, se há um proxy à frente
  enableDevTokens: ENABLE_DEV_TOKENS === 'true',
});

// Produção: a API serve também a interface já compilada (npm run build no frontend), no mesmo endereço, para o cookie ser do mesmo site.
// Com HTTPS à frente (proxy), defina NODE_ENV=production e TRUST_PROXY=1.
if (FRONTEND_DIST) {
  const dist = path.resolve(FRONTEND_DIST);
  const SPA_CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
  app.use((req, res, next) => {
    if (!req.path.startsWith('/api')) res.set({ 'Content-Security-Policy': SPA_CSP, 'Cache-Control': 'no-cache' });
    next();
  });
  app.use(express.static(dist, { index: false, setHeaders: (res, file) => file.includes(`${path.sep}assets${path.sep}`) && res.set('Cache-Control', 'public, max-age=31536000, immutable') }));
  app.get(/^\/(?!api(\/|$)).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
  console.log(`A servir a interface de ${dist}`);
}

app.listen(PORT, HOST, () => console.log(`RoadFlow API em http://${HOST}:${PORT}`));

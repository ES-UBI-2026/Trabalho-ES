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
import { DEMO_USERS, seedDemoUsers } from './seedDemoUsers.js';

const { NODE_ENV, JWT_SECRET, DATABASE_URL, ENABLE_DEV_TOKENS, SEED_DEMO_USERS, DEMO_PASSWORD, PORT = 3000, HOST = '127.0.0.1' } = process.env;

if (NODE_ENV === 'production' && !JWT_SECRET) throw new Error('JWT_SECRET é obrigatório em produção');
if (NODE_ENV === 'production' && ENABLE_DEV_TOKENS === 'true') throw new Error('ENABLE_DEV_TOKENS não pode estar ligado em produção');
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
  };
  console.log('PostgreSQL ligado');
} else {
  repositories = {
    featureRepository: new InMemoryFeatureRepository(),
    milestoneRepository: new InMemoryMilestoneRepository(),
    commentRepository: new InMemoryCommentRepository(),
    userRepository: new InMemoryUserRepository(),
  };
  console.warn('DATABASE_URL não definido: a usar memória (os dados perdem-se ao reiniciar)');
}

if (SEED_DEMO_USERS === 'true') {
  if (!DEMO_PASSWORD) throw new Error('DEMO_PASSWORD é obrigatório com SEED_DEMO_USERS=true');
  await seedDemoUsers(repositories.userRepository, DEMO_PASSWORD);
  console.log(`Contas de demonstração: ${DEMO_USERS.map((u) => u.email).join(', ')}`);
}

createApp({
  ...repositories,
  jwtSecret: JWT_SECRET ?? 'dev-secret-change-me', // o valor por omissão é só para desenvolvimento
  enableDevTokens: ENABLE_DEV_TOKENS === 'true',
}).listen(PORT, HOST, () => console.log(`RoadFlow API em http://${HOST}:${PORT}`));

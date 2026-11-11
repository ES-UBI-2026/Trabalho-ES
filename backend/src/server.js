import { createApp } from './http/app.js';
import { InMemoryFeatureRepository } from './infrastructure/InMemoryFeatureRepository.js';
import { createPool, initSchema } from './infrastructure/postgres/db.js';
import { PostgresFeatureRepository } from './infrastructure/postgres/PostgresFeatureRepository.js';

const { NODE_ENV, JWT_SECRET, DATABASE_URL, ENABLE_DEV_TOKENS, PORT = 3000 } = process.env;

if (NODE_ENV === 'production' && !JWT_SECRET) throw new Error('JWT_SECRET é obrigatório em produção');
if (NODE_ENV === 'production' && ENABLE_DEV_TOKENS === 'true') throw new Error('ENABLE_DEV_TOKENS não pode estar ligado em produção');

let featureRepository;
if (DATABASE_URL) {
  const pool = createPool(DATABASE_URL);
  await initSchema(pool);
  featureRepository = new PostgresFeatureRepository(pool);
  console.log('PostgreSQL ligado');
} else {
  featureRepository = new InMemoryFeatureRepository();
  console.warn('DATABASE_URL não definido: a usar memória (os dados perdem-se ao reiniciar)');
}

createApp({
  featureRepository,
  jwtSecret: JWT_SECRET ?? 'dev-secret-change-me', // o valor por omissão é só para desenvolvimento
  enableDevTokens: ENABLE_DEV_TOKENS === 'true',
}).listen(PORT, () => console.log(`RoadFlow API em http://localhost:${PORT}`));

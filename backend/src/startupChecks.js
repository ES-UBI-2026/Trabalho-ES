// Verificações de arranque: atalhos de desenvolvimento que nunca podem chegar a um servidor acessível por outras pessoas.
// As contas de demonstração incluem um Administrador com a palavra-passe pública do .env.example, e os tokens de
// desenvolvimento dão qualquer perfil a quem os pedir. Por isso só se aceitam com a API a escutar nesta máquina e fora de produção:
// um deploy em que alguém se esqueça do NODE_ENV=production fica protegido pelo HOST (e vice-versa).
const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);

export const isLoopback = (host) => LOOPBACK.has(String(host).trim().toLowerCase());

// Devolve a lista de problemas (vazia se o arranque é seguro).
export function startupProblems({ NODE_ENV, HOST = '127.0.0.1', ENABLE_DEV_TOKENS, SEED_DEMO_USERS, DEMO_PASSWORD } = {}) {
  const problems = [];
  const production = NODE_ENV === 'production';
  const exposed = !isLoopback(HOST);
  const where = production ? 'em produção' : `com HOST=${HOST} (a API fica acessível na rede)`;
  if (ENABLE_DEV_TOKENS === 'true' && (production || exposed)) problems.push(`ENABLE_DEV_TOKENS não pode estar ligado ${where}`);
  if (SEED_DEMO_USERS === 'true' && (production || exposed)) problems.push(`SEED_DEMO_USERS não pode estar ligado ${where}: cria um Administrador com a palavra-passe de demonstração`);
  if (SEED_DEMO_USERS === 'true' && !DEMO_PASSWORD) problems.push('DEMO_PASSWORD é obrigatório com SEED_DEMO_USERS=true');
  return problems;
}

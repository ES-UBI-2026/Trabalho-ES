import { RegisterUser } from './usecases/RegisterUser.js';

// Contas de demonstração (as personas do protótipo). Só se criam quando o arranque o pede (SEED_DEMO_USERS).
export const DEMO_USERS = [
  { name: 'Helena Ribeiro', email: 'helena@roadflow.pt', role: 'CUSTOMER' },
  { name: 'Sofia Almeida', email: 'sofia@roadflow.pt', role: 'PRODUCT_OWNER' },
  { name: 'Tiago Silva', email: 'tiago@roadflow.pt', role: 'SOFTWARE_DEVELOPER' },
  { name: 'Ricardo Neves', email: 'ricardo@roadflow.pt', role: 'SCRUM_MASTER' },
];

export async function seedDemoUsers(userRepository, password) {
  const register = new RegisterUser(userRepository);
  for (const user of DEMO_USERS) {
    if (!(await userRepository.findByEmail(user.email))) await register.execute({ ...user, password });
  }
}

import { RegisterUser } from './usecases/RegisterUser.js';
import * as passwordHasher from './infrastructure/passwordHasher.js';
import { createSprint, createTeam } from './domain/Planning.js';

// Contas de demonstração (as personas do protótipo). Só se criam quando o arranque o pede (SEED_DEMO_USERS).
export const DEMO_USERS = [
  { name: 'Helena Ribeiro', email: 'helena@roadflow.pt', role: 'CUSTOMER' },
  { name: 'Sofia Almeida', email: 'sofia@roadflow.pt', role: 'PRODUCT_OWNER' },
  { name: 'Tiago Silva', email: 'tiago@roadflow.pt', role: 'SOFTWARE_DEVELOPER' },
  { name: 'Ricardo Neves', email: 'ricardo@roadflow.pt', role: 'SCRUM_MASTER' },
  { name: 'Administrador RoadFlow', email: 'admin@roadflow.pt', role: 'ADMIN' },
];

export async function seedDemoUsers(userRepository, password) {
  const register = new RegisterUser(userRepository, passwordHasher);
  for (const user of DEMO_USERS) {
    if (!(await userRepository.findByEmail(user.email))) await register.execute({ ...user, password });
  }
}

const isoDay = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

// Uma equipa (a do Tiago) e um sprint de duas semanas, para a demonstração começar com algo para atribuir.
export async function seedDemoPlanning({ userRepository, teamRepository, sprintRepository }) {
  const tiago = await userRepository.findByEmail('tiago@roadflow.pt');
  if (tiago && (await teamRepository.list()).length === 0) {
    await teamRepository.add(createTeam({ name: 'Equipa Alfa', capacityPoints: 20, memberIds: [tiago.id] }));
  }
  if ((await sprintRepository.list()).length === 0) {
    await sprintRepository.add(createSprint({ name: 'Sprint 5', startsOn: isoDay(0), endsOn: isoDay(13) }));
  }
}

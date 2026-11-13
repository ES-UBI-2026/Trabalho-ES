import { createUser, toPublicUser } from '../domain/User.js';
import { EmailTakenError } from '../domain/errors.js';
import { hashPassword } from '../infrastructure/passwordHasher.js';

// Ecrã "Criar conta". Devolve o utilizador sem a palavra-passe.
export class RegisterUser {
  constructor(userRepository) {
    this.users = userRepository;
  }

  async execute(input) {
    const user = createUser(input); // lança ValidationError
    if (await this.users.findByEmail(user.email)) throw new EmailTakenError();
    await this.users.add({ ...user, passwordHash: await hashPassword(input.password) });
    return toPublicUser(user);
  }
}

import { createUser, toPublicUser } from '../domain/User.js';
import { EmailTakenError } from '../domain/errors.js';

// Ecrã "Criar conta". Devolve o utilizador sem a palavra-passe.
// hasher: { hashPassword(password) } (em produção, o scrypt de infrastructure/passwordHasher.js, ligado em http/app.js).
export class RegisterUser {
  constructor(userRepository, hasher) {
    if (!hasher?.hashPassword) throw new Error('RegisterUser precisa de um hasher');
    this.users = userRepository;
    this.hasher = hasher;
  }

  async execute(input) {
    const user = createUser(input); // lança ValidationError
    if (await this.users.findByEmail(user.email)) throw new EmailTakenError();
    await this.users.add({ ...user, passwordHash: await this.hasher.hashPassword(input.password) });
    return toPublicUser(user);
  }
}

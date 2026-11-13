import { normalizeEmail, toPublicUser } from '../domain/User.js';
import { InvalidCredentialsError } from '../domain/errors.js';
import { hashPassword, verifyPassword } from '../infrastructure/passwordHasher.js';

// Hash de uma palavra-passe que ninguém tem: quando o email não existe, faz-se na mesma uma verificação,
// para a resposta não demorar menos e revelar que a conta não existe.
const NO_ACCOUNT_HASH = hashPassword('sem-conta-sem-conta');

// Ecrã "Entrar".
// shortcut: sem limite de tentativas por email ou IP; acrescentar um limitador antes de expor a API.
export class LoginUser {
  constructor(userRepository) {
    this.users = userRepository;
  }

  async execute({ email, password } = {}) {
    const user = await this.users.findByEmail(normalizeEmail(email));
    const valid = typeof password === 'string' && (await verifyPassword(password, user?.passwordHash ?? (await NO_ACCOUNT_HASH)));
    if (!user || !valid) throw new InvalidCredentialsError();
    return toPublicUser(user);
  }
}

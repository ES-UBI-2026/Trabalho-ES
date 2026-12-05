import { normalizeEmail, toPublicUser } from '../domain/User.js';
import { InvalidCredentialsError } from '../domain/errors.js';

// Ecrã "Entrar".
// O limite de tentativas está na rota (http/app.js).
// hasher: { hashPassword, verifyPassword } (em produção, o scrypt de infrastructure/passwordHasher.js, ligado em http/app.js).
export class LoginUser {
  constructor(userRepository, hasher) {
    if (!hasher?.hashPassword || !hasher?.verifyPassword) throw new Error('LoginUser precisa de um hasher');
    this.users = userRepository;
    this.hasher = hasher;
    // Hash de uma palavra-passe que ninguém tem: quando o email não existe, faz-se na mesma uma verificação,
    // para a resposta não demorar menos e revelar que a conta não existe.
    this.noAccountHash = hasher.hashPassword('sem-conta-sem-conta');
  }

  async execute({ email, password } = {}) {
    const user = await this.users.findByEmail(normalizeEmail(email));
    const valid = typeof password === 'string' && (await this.hasher.verifyPassword(password, user?.passwordHash ?? (await this.noAccountHash)));
    if (!user || !valid) throw new InvalidCredentialsError();
    return toPublicUser(user);
  }
}

import { createHash, randomBytes } from 'node:crypto';
import { passwordProblem, normalizeEmail } from '../domain/User.js';
import { InvalidResetTokenError, ValidationError } from '../domain/errors.js';

export const RESET_HOURS = 1;
const hashToken = (token) => createHash('sha256').update(token).digest('hex');

// "Esqueci-me da palavra-passe": se a conta existe, guarda o hash de um token novo e envia por email a ligação para repor.
// Quem pede não fica a saber se a conta existe: o que o chamador vê é igual nos dois casos.
export class RequestPasswordReset {
  constructor({ userRepository, resetRepository, emailSender, appUrl }) {
    this.users = userRepository;
    this.resets = resetRepository;
    this.email = emailSender;
    this.appUrl = appUrl.replace(/\/$/, '');
  }

  async execute({ email } = {}) {
    const user = await this.users.findByEmail(normalizeEmail(email));
    if (!user) return;
    const token = randomBytes(32).toString('base64url');
    await this.resets.add({ tokenHash: hashToken(token), userId: user.id, expiresAt: new Date(Date.now() + RESET_HOURS * 3_600_000) });
    await this.email.send({
      to: user.email,
      subject: 'RoadFlow: repor a palavra-passe',
      text:
        `Olá, ${user.name}.\n\nRecebemos um pedido para repor a palavra-passe da sua conta. ` +
        `Abra esta ligação (vale uma vez e durante ${RESET_HOURS} hora):\n\n${this.appUrl}/?reset=${token}\n\n` +
        'Se não foi você, ignore este email: a palavra-passe não muda.',
    });
  }
}

// A ligação do email: define a palavra-passe nova. O token gasta-se ao usar, e as sessões iniciadas antes deixam de valer.
export class ResetPassword {
  // hasher: { hashPassword } (o scrypt de infrastructure/passwordHasher.js, ligado em http/app.js).
  constructor({ userRepository, resetRepository, hasher }) {
    if (!hasher?.hashPassword) throw new Error('ResetPassword precisa de um hasher');
    this.hasher = hasher;
    this.users = userRepository;
    this.resets = resetRepository;
  }

  async execute({ token, password } = {}) {
    const problem = passwordProblem(password);
    if (problem) throw new ValidationError({ password: problem }); // antes de gastar o token: dá para tentar outra vez
    if (typeof token !== 'string' || !token) throw new InvalidResetTokenError();
    const passwordHash = await this.hasher.hashPassword(password); // antes de gastar o token: só falta gravar
    const userId = await this.resets.consume(hashToken(token));
    if (!userId) throw new InvalidResetTokenError();
    await this.users.updatePassword(userId, passwordHash);
    await this.resets.deleteForUser(userId);
  }
}

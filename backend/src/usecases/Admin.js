import { Role } from '../domain/enums.js';
import { ForbiddenError, InvalidStateError, NotFoundError, ValidationError } from '../domain/errors.js';

// Administração: só o Administrador vê as contas e atribui os perfis. Quem cria conta fica sempre Cliente (RegisterUser).
export class ListUsers {
  constructor(userRepository) {
    this.users = userRepository;
  }

  async execute() {
    return (await this.users.listAll()).map(({ id, name, email, role, createdAt }) => ({ id, name, email, role, createdAt }));
  }
}

export class ChangeUserRole {
  constructor({ userRepository, teamRepository, featureRepository }) {
    this.users = userRepository;
    this.teams = teamRepository;
    this.features = featureRepository;
  }

  async execute({ actorId, userId, role }) {
    if (!Object.values(Role).includes(role)) throw new ValidationError({ role: 'inválido' });
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundError('Utilizador não encontrado');
    // Ninguém muda o próprio perfil: assim há sempre pelo menos um Administrador (quem faz a mudança).
    if (user.id === actorId) throw new ForbiddenError('Não pode alterar o seu próprio perfil');
    if (user.role === role) return this.#view(user);

    // Um developer que está numa equipa ou tem pedidos atribuídos não deixa de o ser sem os libertar primeiro.
    if (user.role === Role.SOFTWARE_DEVELOPER) {
      const inTeam = (await this.teams.list()).some((t) => t.memberIds.includes(userId));
      const assigned = (await this.features.list()).some((f) => f.assigneeId === userId && f.status === 'EM_DESENVOLVIMENTO');
      if (inTeam || assigned) throw new InvalidStateError('Este developer está numa equipa ou tem pedidos atribuídos: retire-o da equipa e desatribua-os primeiro');
    }
    await this.users.updateRole(userId, role);
    return this.#view({ ...user, role });
  }

  #view({ id, name, email, role }) {
    return { id, name, email, role };
  }
}

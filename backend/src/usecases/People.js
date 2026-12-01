import { STAFF_ROLES } from '../domain/enums.js';
import { NotFoundError } from '../domain/errors.js';

// A equipa (sem emails): serve para sugerir nomes ao escrever "@" e para o perfil de quem foi mencionado.
export class ListPeople {
  constructor(userRepository) {
    this.users = userRepository;
  }

  async execute() {
    const groups = await Promise.all(STAFF_ROLES.map((role) => this.users.listByRole(role)));
    return groups.flat().map(({ id, name, role }) => ({ id, name, role })).sort((a, b) => a.name.localeCompare(b.name));
  }
}

// Perfil de um membro da equipa: nome, perfil e equipas. Os Clientes não têm perfil público.
export class GetPerson {
  constructor(userRepository, teamRepository) {
    this.users = userRepository;
    this.teams = teamRepository;
  }

  async execute({ id }) {
    const user = await this.users.findById(id);
    if (!user || !STAFF_ROLES.includes(user.role)) throw new NotFoundError('Utilizador não encontrado');
    const teams = (await this.teams.list()).filter((t) => t.memberIds.includes(id)).map(({ id: teamId, name }) => ({ id: teamId, name }));
    return { id: user.id, name: user.name, role: user.role, teams };
  }
}

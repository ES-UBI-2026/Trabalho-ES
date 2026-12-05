import { Role } from '../domain/enums.js';
import { InvalidStateError, NotFoundError, ValidationError } from '../domain/errors.js';
import { createSprint, createTeam } from '../domain/Planning.js';
import { isUuid } from '../domain/ids.js';

async function ensureDevelopers(users, memberIds) {
  for (const id of memberIds) {
    // Um id que não é UUID não é de ninguém; no PostgreSQL, procurá-lo dava 500 em vez de 400 (I-18).
    if (!isUuid(id) || (await users.findById(id))?.role !== Role.SOFTWARE_DEVELOPER) throw new ValidationError({ memberIds: 'só developers' });
  }
}

export class CreateSprint {
  constructor(sprintRepository) {
    this.repo = sprintRepository;
  }

  async execute(input) {
    const sprint = createSprint(input ?? {});
    await this.repo.add(sprint);
    return sprint;
  }
}

export class ListSprints {
  constructor(sprintRepository) {
    this.repo = sprintRepository;
  }

  execute() {
    return this.repo.list();
  }
}

// US3: a PO cria equipas só com developers.
export class CreateTeam {
  constructor(teamRepository, userRepository) {
    this.teams = teamRepository;
    this.users = userRepository;
  }

  async execute(input) {
    const team = createTeam(input ?? {});
    await ensureDevelopers(this.users, team.memberIds);
    await this.teams.add(team);
    return team;
  }
}

// Equipas com os membros e, se houver sprint, os pontos já ocupados nele (soma do esforço dos pedidos atribuídos).
export class ListTeams {
  constructor(teamRepository, userRepository, featureRepository) {
    this.teams = teamRepository;
    this.users = userRepository;
    this.features = featureRepository;
  }

  async execute({ sprintId } = {}) {
    const [teams, features] = await Promise.all([this.teams.list(), this.features.list()]);
    const result = [];
    for (const team of teams) {
      const members = [];
      for (const id of team.memberIds) {
        const u = await this.users.findById(id);
        if (u) members.push({ id: u.id, name: u.name });
      }
      const usedPoints = sprintId
        ? features.filter((f) => f.teamId === team.id && f.sprintId === sprintId).reduce((sum, f) => sum + (f.effort ?? 0), 0)
        : 0;
      result.push({ id: team.id, name: team.name, capacityPoints: team.capacityPoints, members, usedPoints });
    }
    return result;
  }
}

export class ListDevelopers {
  constructor(userRepository) {
    this.users = userRepository;
  }

  async execute() {
    return (await this.users.listByRole(Role.SOFTWARE_DEVELOPER)).map(({ id, name, email }) => ({ id, name, email }));
  }
}

// Editar e apagar sprints e equipas. A validação é a mesma de criar (createSprint e createTeam).
// Não se apaga o que já tem pedidos atribuídos (o histórico e as métricas dependem disso); uma equipa não perde
// developers que ainda têm pedidos nem fica com menos capacidade do que já ocupa num sprint.
export class UpdateSprint {
  constructor(sprintRepository) {
    this.repo = sprintRepository;
  }

  async execute({ id, ...input }) {
    const current = await this.repo.findById(id);
    if (!current) throw new NotFoundError('Sprint não encontrado');
    const { name, startsOn, endsOn } = createSprint(input);
    const sprint = { ...current, name, startsOn, endsOn };
    await this.repo.update(sprint);
    return sprint;
  }
}

export class DeleteSprint {
  constructor(sprintRepository, featureRepository) {
    this.repo = sprintRepository;
    this.features = featureRepository;
  }

  async execute({ id }) {
    if (!(await this.repo.findById(id))) throw new NotFoundError('Sprint não encontrado');
    if ((await this.features.list()).some((f) => f.sprintId === id)) throw new InvalidStateError('Este sprint tem pedidos atribuídos: desatribua-os primeiro');
    await this.repo.remove(id);
  }
}

export class UpdateTeam {
  constructor(teamRepository, userRepository, featureRepository) {
    this.teams = teamRepository;
    this.users = userRepository;
    this.features = featureRepository;
  }

  async execute({ id, ...input }) {
    const current = await this.teams.findById(id);
    if (!current) throw new NotFoundError('Equipa não encontrada');
    const { name, capacityPoints, memberIds } = createTeam(input);
    await ensureDevelopers(this.users, memberIds);

    const mine = (await this.features.list()).filter((f) => f.teamId === id);
    if (current.memberIds.some((m) => !memberIds.includes(m) && mine.some((f) => f.assigneeId === m))) {
      throw new InvalidStateError('Um developer que sai da equipa ainda tem pedidos atribuídos: desatribua-os primeiro');
    }
    const usedBySprint = new Map();
    for (const f of mine) if (f.sprintId) usedBySprint.set(f.sprintId, (usedBySprint.get(f.sprintId) ?? 0) + (f.effort ?? 0));
    const mostUsed = Math.max(0, ...usedBySprint.values());
    if (capacityPoints < mostUsed) throw new InvalidStateError(`A capacidade não pode ser inferior aos ${mostUsed} pontos que a equipa já tem num sprint`);

    const team = { ...current, name, capacityPoints, memberIds };
    await this.teams.update(team);
    return team;
  }
}

export class DeleteTeam {
  constructor(teamRepository, featureRepository) {
    this.teams = teamRepository;
    this.features = featureRepository;
  }

  async execute({ id }) {
    if (!(await this.teams.findById(id))) throw new NotFoundError('Equipa não encontrada');
    if ((await this.features.list()).some((f) => f.teamId === id)) throw new InvalidStateError('Esta equipa tem pedidos atribuídos: desatribua-os primeiro');
    await this.teams.remove(id);
  }
}

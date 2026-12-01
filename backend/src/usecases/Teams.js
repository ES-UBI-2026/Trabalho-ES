import { Role } from '../domain/enums.js';
import { ValidationError } from '../domain/errors.js';
import { createSprint, createTeam } from '../domain/Planning.js';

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
    for (const id of team.memberIds) {
      if ((await this.users.findById(id))?.role !== Role.SOFTWARE_DEVELOPER) throw new ValidationError({ memberIds: 'só developers' });
    }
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

import { NotFoundError } from '../domain/errors.js';

const RECENT = 10;

// O perfil de quem tem a sessão iniciada (menu do utilizador): nome, email, perfil, equipas e o trabalho recente.
// "recent": os últimos pedidos em que participa, atribuídos a si (developers) ou submetidos por si (Clientes),
// do mais recente para o mais antigo. "at" é a última atividade: conclusão, início ou submissão.
export class GetMyProfile {
  constructor({ userRepository, teamRepository, featureRepository }) {
    this.users = userRepository;
    this.teams = teamRepository;
    this.features = featureRepository;
  }

  async execute({ userId }) {
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundError('Utilizador não encontrado');
    const [teams, features] = await Promise.all([this.teams.list(), this.features.list()]);

    const recent = features
      .filter((f) => f.assigneeId === userId || f.submitterId === userId)
      .map((f) => ({ id: f.id, title: f.title, status: f.status, at: f.completedAt ?? f.startedAt ?? f.createdAt, relation: f.assigneeId === userId ? 'assigned' : 'submitted' }))
      .sort((a, b) => new Date(b.at) - new Date(a.at))
      .slice(0, RECENT);
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      teams: teams.filter((t) => t.memberIds.includes(userId)).map(({ id, name }) => ({ id, name })),
      recent,
    };
  }
}

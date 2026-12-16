import { FeatureStatus } from '../domain/enums.js';
import { InvalidStateError, NotFoundError, ValidationError } from '../domain/errors.js';

const ON_ROADMAP = [FeatureStatus.APROVADO, FeatureStatus.EM_DESENVOLVIMENTO, FeatureStatus.CONCLUIDA];

// true se "from" depende de "to", direta ou indiretamente (pesquisa em profundidade pelas ligações).
function dependsOn(edges, from, to) {
  const seen = new Set();
  const stack = [from];
  while (stack.length) {
    const current = stack.pop();
    if (current === to) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    for (const e of edges) if (e.featureId === current) stack.push(e.dependsOnId);
  }
  return false;
}

// US4: dependências entre pedidos ("featureId depende de dependsOnId"), sem ciclos e só entre pedidos que não foram rejeitados.
export class AddDependency {
  constructor(featureRepository) {
    this.repo = featureRepository;
  }

  async execute({ featureId, dependsOnId }) {
    if (typeof dependsOnId !== 'string') throw new ValidationError({ dependsOnId: 'obrigatório' });
    if (featureId === dependsOnId) throw new ValidationError({ dependsOnId: 'um pedido não depende de si próprio' });
    for (const id of [featureId, dependsOnId]) {
      const f = await this.repo.findById(id);
      if (!f) throw new NotFoundError('Funcionalidade não encontrada');
      if (f.status === FeatureStatus.REJEITADO) throw new InvalidStateError('Um pedido rejeitado não entra nas dependências');
    }
    // Ciclo: se dependsOnId já depende (direta ou indiretamente) de featureId, a nova ligação fecharia um ciclo.
    if (dependsOn(await this.repo.listDependencies(), dependsOnId, featureId)) throw new InvalidStateError('Esta dependência criaria um ciclo');
    await this.repo.addDependency(featureId, dependsOnId);
  }
}

export class RemoveDependency {
  constructor(featureRepository) {
    this.repo = featureRepository;
  }

  async execute({ featureId, dependsOnId }) {
    await this.repo.removeDependency(featureId, dependsOnId);
  }
}

// Roadmap (M4): os pedidos aprovados, em desenvolvimento e concluídos, com as dependências.
// "blocking": ainda por concluir e outro pedido por concluir depende dele (é o que impede o trabalho de começar).
// Com sprintId só entram os pedidos desse sprint e o que bloqueia as suas tarefas (US4 CA2).
// Para a linha do tempo, cada pedido leva as datas (início e conclusão) e a milestone, e a resposta traz as milestones com a data de release.
export class GetRoadmap {
  constructor(featureRepository, sprintRepository, milestoneRepository = { list: async () => [] }) {
    this.features = featureRepository;
    this.sprints = sprintRepository;
    this.milestones = milestoneRepository;
  }

  async execute({ sprintId } = {}) {
    const [all, edges, sprints, milestones] = await Promise.all([this.features.list(), this.features.listDependencies(), this.sprints.list(), this.milestones.list()]);
    const byId = new Map(all.filter((f) => ON_ROADMAP.includes(f.status)).map((f) => [f.id, f]));
    let links = edges.filter((e) => byId.has(e.featureId) && byId.has(e.dependsOnId));
    let ids = new Set([...byId.values()].filter((f) => !sprintId || f.sprintId === sprintId).map((f) => f.id));
    if (sprintId) {
      links = links.filter((e) => ids.has(e.featureId));
      for (const e of links) ids.add(e.dependsOnId);
    }
    const open = (id) => byId.get(id).status !== FeatureStatus.CONCLUIDA;
    const features = [...ids].map((id) => {
      const f = byId.get(id);
      const blockedBy = links.filter((e) => e.featureId === id && open(e.dependsOnId)).map((e) => e.dependsOnId);
      return {
        id,
        title: f.title,
        status: f.status,
        sprintId: f.sprintId,
        teamId: f.teamId,
        assigneeId: f.assigneeId,
        milestoneId: f.milestoneId ?? null,
        startedAt: f.startedAt ?? null,
        completedAt: f.completedAt ?? null,
        blockedBy,
        blocked: blockedBy.length > 0 && open(id),
        blocking: open(id) && links.some((e) => e.dependsOnId === id && open(e.featureId)),
      };
    });
    return { sprints, milestones: milestones.map(({ id, title, releaseDate }) => ({ id, title, releaseDate })), features, dependencies: links };
  }
}

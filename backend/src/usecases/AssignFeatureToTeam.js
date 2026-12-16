import { FeatureStatus } from '../domain/enums.js';
import { CapacityExceededError, InvalidStateError, NotFoundError, ValidationError } from '../domain/errors.js';
import { sumEffort } from '../domain/Planning.js';
import { hasEstimates } from '../domain/priorityScore.js';

// shortcut: a fila é por processo; com várias instâncias da API a capacidade teria de ser verificada na base de dados.
const queues = new Map();
const inLine = (key, task) => {
  const run = (queues.get(key) ?? Promise.resolve()).then(task, task);
  const tail = run.catch(() => {});
  queues.set(key, tail);
  tail.then(() => queues.get(key) === tail && queues.delete(key));
  return run;
};

// UC3 / US3: a PO atribui um pedido aprovado a uma equipa num sprint.
// CA1: o pedido passa a "Em desenvolvimento". CA2: a equipa não pode passar a capacidade do sprint.
// CA3: se houver developer atribuído, recebe uma notificação (e o email).
export class AssignFeatureToTeam {
  constructor({ featureRepository, teamRepository, sprintRepository, estimator, notifier }) {
    this.features = featureRepository;
    this.teams = teamRepository;
    this.sprints = sprintRepository;
    this.estimator = estimator;
    this.notifier = notifier;
  }

  // Uma atribuição de cada vez por equipa e sprint: duas em simultâneo não passam as duas o limite de pontos.
  execute(input) {
    return inLine(`${input?.teamId}|${input?.sprintId}`, () => this.#assign(input));
  }

  async #assign({ featureId, teamId, sprintId, assigneeId: requested = null }) {
    if (requested !== null && typeof requested !== 'string') throw new ValidationError({ assigneeId: 'inválido' });
    const assigneeId = requested || null; // texto vazio é o mesmo que sem developer
    const feature = await this.features.findById(featureId);
    if (!feature) throw new NotFoundError('Funcionalidade não encontrada');
    if (feature.status !== FeatureStatus.APROVADO) throw new InvalidStateError('Só se atribuem pedidos aprovados');
    const team = await this.teams.findById(teamId);
    if (!team) throw new NotFoundError('Equipa não encontrada');
    const sprint = await this.sprints.findById(sprintId);
    if (!sprint) throw new NotFoundError('Sprint não encontrado');
    if (assigneeId && !team.memberIds.includes(assigneeId)) throw new ValidationError({ assigneeId: 'não pertence à equipa' });

    // O pedido que ainda não foi priorizado não tem esforço: usa-se a estimativa, como na priorização por IA.
    const estimate = hasEstimates(feature) ? feature : await this.estimator.estimate(feature);
    const effort = feature.effort ?? estimate.effort;
    const impact = feature.impact ?? estimate.impact;
    const used = sumEffort((await this.features.list()).filter((f) => f.teamId === teamId && f.sprintId === sprintId));
    if (used + effort > team.capacityPoints) throw new CapacityExceededError({ teamName: team.name, used, capacity: team.capacityPoints, needed: effort });

    const assigned = await this.features.assignFeature(featureId, { teamId, sprintId, assigneeId, effort, impact }, FeatureStatus.APROVADO);
    if (!assigned) throw new InvalidStateError('Este pedido já foi atribuído');

    if (assigneeId) {
      await this.notifier.notify({ userId: assigneeId, featureId, message: `Foi-lhe atribuído o pedido “${feature.title}” (${team.name}, ${sprint.name}).` });
    }
    await this.notifier.notifyAdmins({ featureId, except: [assigneeId], message: `O pedido “${feature.title}” foi atribuído à ${team.name} (${sprint.name}).` });
    return this.features.findById(featureId);
  }
}

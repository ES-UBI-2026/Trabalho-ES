import { NotFoundError } from '../domain/errors.js';

// Caso de uso UC5 / US5 (VoteFeature da arquitetura).
// Cada utilizador tem no máximo 1 voto por pedido: votar de novo retira o voto (US5 CA1 e CA2).
export class VoteFeature {
  constructor(featureRepository) {
    this.repo = featureRepository;
  }

  async execute({ featureId, userId }) {
    if (!(await this.repo.findById(featureId))) {
      throw new NotFoundError('Funcionalidade não encontrada');
    }
    const alreadyVoted = await this.repo.hasVoted(featureId, userId);
    if (alreadyVoted) await this.repo.removeVote(featureId, userId);
    else await this.repo.addVote(featureId, userId);

    return { featureId, votes: await this.repo.countVotes(featureId), voted: !alreadyVoted };
  }
}

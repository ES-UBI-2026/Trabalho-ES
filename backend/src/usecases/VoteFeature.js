import { FeatureStatus } from '../domain/enums.js';
import { InvalidStateError, NotFoundError } from '../domain/errors.js';

// Caso de uso UC5 / US5 (VoteFeature da arquitetura).
// Cada utilizador tem no máximo 1 voto por pedido: votar de novo retira o voto (US5 CA1 e CA2).
// Um pedido rejeitado já não vai ser desenvolvido, por isso deixa de aceitar votos.
export class VoteFeature {
  constructor(featureRepository) {
    this.repo = featureRepository;
  }

  async execute({ featureId, userId }) {
    const feature = await this.repo.findById(featureId);
    if (!feature) throw new NotFoundError('Funcionalidade não encontrada');
    if (feature.status === FeatureStatus.REJEITADO) {
      throw new InvalidStateError('Pedidos rejeitados não aceitam votos');
    }
    if (feature.submitterId === userId) throw new InvalidStateError('Não pode votar no seu próprio pedido');
    const alreadyVoted = await this.repo.hasVoted(featureId, userId);
    if (alreadyVoted) await this.repo.removeVote(featureId, userId);
    else await this.repo.addVote(featureId, userId);

    return { featureId, votes: await this.repo.countVotes(featureId), voted: !alreadyVoted };
  }
}

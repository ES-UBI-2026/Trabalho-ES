import { FeatureStatus, Role } from '../domain/enums.js';
import { InMemoryAttachmentRepository } from '../infrastructure/InMemoryAttachmentRepository.js';

const STAFF = [Role.PRODUCT_OWNER, Role.SOFTWARE_DEVELOPER, Role.SCRUM_MASTER, Role.ADMIN];
// O que um Cliente pode ver de um pedido: nada interno (pontuação, impacto, esforço, quem o submeteu).
const PUBLIC_FIELDS = ['id', 'title', 'description', 'category', 'tags', 'status', 'createdAt', 'milestoneId'];
const pick = (feature) => Object.fromEntries(PUBLIC_FIELDS.map((field) => [field, feature[field]]));

// Lista de pedidos com o total de votos e se o utilizador já votou (US5 e backlog).
// A equipa vê tudo. O Cliente só vê os pedidos que não foram rejeitados e os seus (com o motivo da rejeição, ecrã M11):
// o filtro é feito aqui, e não só no ecrã, porque quem abrir as ferramentas do browser vê tudo o que a API devolver.
export class ListFeatures {
  constructor(featureRepository, attachmentRepository = new InMemoryAttachmentRepository()) {
    this.repo = featureRepository;
    this.attachments = attachmentRepository;
  }

  async execute({ userId, role }) {
    const [features, counts, mine, attached] = await Promise.all([
      this.repo.list(),
      this.repo.countVotesByFeature(),
      this.repo.votedFeatureIds(userId),
      this.attachments.listMeta(),
    ]);
    // "mine": os pedidos do próprio utilizador, para o ecrã "Os meus pedidos" (M11).
    // "attachment": nome, tipo e tamanho do anexo (o conteúdo só se descarrega à parte); só a equipa e o autor o veem.
    const all = features.map((f) => ({ ...f, votes: counts.get(f.id) ?? 0, votedByMe: mine.has(f.id), mine: f.submitterId === userId, attachment: attached.get(f.id) ?? null }));
    if (STAFF.includes(role)) return all;
    return all
      .filter((f) => f.mine || f.status !== FeatureStatus.REJEITADO)
      .map((f) => ({ ...pick(f), votes: f.votes, votedByMe: f.votedByMe, mine: f.mine, ...(f.mine ? { decisionNote: f.decisionNote, attachment: f.attachment } : {}) }));
  }
}

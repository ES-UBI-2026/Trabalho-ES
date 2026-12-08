// shortcut: modelo de texto por categoria e tags, sem LLM; trocar por uma chamada à LLM API com a mesma interface generate().
const PROFILE = {
  INTERFACE: 'utilizador da aplicação',
  SECURITY: 'utilizador preocupado com a segurança',
  INTEGRATIONS: 'utilizador que trabalha com outras ferramentas',
  REPORTS: 'utilizador que acompanha resultados',
};
const BY_CATEGORY = {
  INTERFACE: 'Dado que estou na aplicação, quando uso a novidade, então o ecrã responde de forma clara e coerente com o resto.',
  SECURITY: 'Dado um utilizador sem permissão, quando tenta usar a funcionalidade, então o acesso é recusado.',
  INTEGRATIONS: 'Dado que o serviço externo não responde, quando uso a funcionalidade, então vejo um erro claro e não perco dados.',
  REPORTS: 'Dado que não há dados no período escolhido, quando abro o relatório, então vejo essa indicação em vez de um erro.',
};
const BY_TAG = {
  ACCESSIBILITY: 'Dado que uso um leitor de ecrã, quando percorro a funcionalidade, então todos os controlos têm um nome que é lido.',
  MOBILE: 'Dado um ecrã de telemóvel, quando abro a funcionalidade, então tudo se lê e usa sem deslocar para os lados.',
  PERFORMANCE: 'Dado um volume normal de dados, quando uso a funcionalidade, então a resposta aparece em menos de 2 segundos.',
  UI: 'Dado que o sistema está a processar, quando espero pela resposta, então vejo que está em curso.',
};

export class TemplateStoryGenerator {
  async generate({ title, description, category, tags = [] }) {
    const need = description.trim().split(/(?<=[.!?])\s|\n/)[0].replace(/[.!?]+$/, '');
    const story = `Como ${PROFILE[category] ?? PROFILE.INTERFACE}, quero “${title}”, para responder a esta necessidade: ${need}`;
    const criteria = [
      `Dado que “${title}” está disponível, quando a utilizo, então obtenho o resultado descrito no pedido.`,
      BY_CATEGORY[category] ?? BY_CATEGORY.INTERFACE,
      ...tags.map((t) => BY_TAG[t]).filter(Boolean),
    ].slice(0, 4);
    return { story: `${story.slice(0, 499)}.`, criteria };
  }
}

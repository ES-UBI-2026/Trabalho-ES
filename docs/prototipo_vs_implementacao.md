# Protótipo vs implementação (Sprint 5)

O protótipo final do RoadFlow tem 14 ecrãs: Entrar, Criar conta, M1 a M8, M11, o fluxo por persona, os estados da interface e a sidebar. Este documento diz, ecrã a ecrã, o que a aplicação faz, o que faz de forma diferente e o que ficou como atalho consciente.

**Legenda:** feito = bate com o ecrã; feito, com diferenças = faz o que o ecrã pede, de outra forma ou com mais coisas; parcial = falta parte do ecrã.

## Ecrãs

| Ecrã | Persona | Estado | O que há e o que falta |
|---|---|---|---|
| **Entrar** | todas | feito | Email, palavra-passe com "Mostrar", "Manter sessão iniciada", "Criar conta". "Esqueci-me da palavra-passe" pede o email e envia uma ligação de uso único (válida uma hora) para escolher a palavra-passe nova; a resposta é igual exista a conta ou não. |
| **Criar conta** | todas | feito | Nome, email e palavra-passe (pelo menos 8 caracteres). A conta nova é sempre de Cliente, por isso o ecrã já não tem a escolha de perfil que o protótipo mostra. |
| **M1 · Backlog** | Product Owner | feito, com diferenças | Tabela com #, funcionalidade, votos, impacto, esforço e estado; "Sugerir ordem" mostra a sugestão com ↑ e ↓ e os botões Aplicar e Descartar; filtros de estado, categoria e tag. **Diferenças:** não há o filtro "Equipa" (a equipa de cada pedido vê-se no ecrã Sprint e o Dashboard filtra por equipa); acrescentámos a coluna "Ações" (Aprovar e Rejeitar, com motivo), que o protótipo não mostra mas o fluxo precisa. O Scrum Master também vê o Backlog e aprova ou rejeita, mas não prioriza. |
| **M2 · Submeter** | Customer | feito | Título, descrição, categoria (lista) e tags (botões de escolha). Acrescentámos o aviso de título duplicado, a mensagem de sucesso (critérios da US2) e a notificação de confirmação no ecrã "Avisos". Anexo opcional (US2 CA4): PNG, JPEG, PDF ou texto, até 2 MB. |
| **M5 · Lista pública** | Customer | feito | "Mais votados", "Recentes", "Aprovados", pesquisa e voto. Os pedidos rejeitados não aparecem e não se vota no próprio pedido. |
| **M11 · Os meus pedidos** | Customer | feito | Estado, há quanto tempo, votos, "previsto para a Release 1.2" e, nos rejeitados, o motivo. "Novo pedido". Nos pedidos em análise, "Editar" abre o formulário de submeter já preenchido (a versão anterior fica guardada). |
| **M8 · Milestones** | Product Owner | feito, com diferenças | "Sem milestone" com os pontos, uma coluna por milestone, "Nova milestone"; arrasta-se a funcionalidade para a coluna da milestone (ou escolhe-se a funcionalidade e depois a milestone) e tira-se de uma milestone. Aceita pedidos Aprovados, Em desenvolvimento e Concluídos. Cada coluna tem "Editar" (título e data) e "Apagar" (só se não tiver funcionalidades). **Diferença:** mostramos também a barra de progresso (US8 CA2), que o protótipo não tem. |
| **M7 · Detalhe da tarefa** | Developer | feito | Título, descrição, comentários com autor e tempo, caixa para comentar e o painel com estado, categoria, tags, votos, impacto, estimativa e milestone. O painel mostra também a equipa, o sprint e o developer atribuídos. **Já tem:** a história, os critérios de aceitação e as ligações (PR), que a PO e os developers escrevem e editam (só ligações http ou https); "Depende de" (com a opção de ligar e desligar), as menções com `@` (com sugestões de nomes, ligação ao perfil e notificação) e o botão de concluir, para o developer atribuído. A Product Owner edita o pedido com "Editar" (o autor edita-o em "Os meus pedidos", enquanto está em análise), e o "Histórico de versões" mostra as versões anteriores, com quem editou e quando. |
| **M3 · Sprint Backlog** | Product Owner | feito, com diferenças | Sprints, equipas com capacidade em pontos (barra "3 de 20 pontos"), pedidos aprovados por atribuir e, em cada um, escolher equipa e developer. Ao atribuir, o pedido passa a "Em desenvolvimento" e o developer é notificado. Se a equipa não tem capacidade, a atribuição é recusada com um aviso. **Diferenças:** desenhámos o ecrã a partir da descrição e dos critérios; a capacidade conta o esforço estimado dos pedidos. A Product Owner também edita e apaga sprints e equipas; não se apaga o que tem pedidos atribuídos, uma equipa não fica com menos capacidade do que já ocupa e um developer com pedidos não sai dela. |
| **M4 · Roadmap** | Developer | feito, com diferenças | Duas vistas: **Linha do tempo** (por datas: eixo com meses e semanas, os sprints como faixas, as milestones na data de release, uma barra por pedido, a linha de hoje e setas nas dependências) e **Por sprint** (uma coluna por sprint, com setas a ligar os pedidos dependentes); os que impedem outros de começar têm a borda a vermelho e os bloqueados o fundo rosa. Filtro por sprint. As dependências ligam-se no detalhe do pedido ("Depende de"), sem ciclos. Um pedido sem sprint e sem início não tem barra e aparece em "Sem datas". |
| **M6 · Dashboard** | Scrum Master | feito, com diferenças | As 7 métricas: pedidos submetidos (total e por estado), aprovados vs rejeitados, progresso do roadmap, Lead Time e Cycle Time médios e por pedido (com barras), tabela "Features por release" e carga por equipa (pontos ocupados face à capacidade, pedidos em desenvolvimento e concluídos). Filtros por equipa e por sprint (CA3); exportar em CSV e em PDF, com os filtros que estiverem escolhidos (CA2). O PDF é só texto. Os números saem do histórico de estados. |
| **Fluxo por persona** | todas | feito, com diferenças | Helena: M5 → M2 → M11 (completo). Sofia: M1 → M3 → M8 (completo). Tiago: M4 → M7 (entra pelo Backlog, já com o filtro "Os meus", e abre o M7). Ricardo: M6 → M4 (entra pelo Backlog, onde também aprova e rejeita, e abre o Dashboard e o Roadmap na sidebar). |
| **Estados da interface** | todas | parcial | Vazio, erro e "sem resultados" (com "Limpar filtros") têm as mensagens do protótipo. Falta "Partilhar portal de pedidos" no estado vazio e o esqueleto de carregamento (hoje aparece "A carregar…"). |
| **Componente · Sidebar** | PO, Developer, Scrum Master, Administrador | feito | Pesquisa (a tecla `/` põe o foco), Backlog, Sprint, Roadmap, Milestones, Dashboard, Notificações (com o total por ler), Portal de pedidos, nome e perfil, Sair. Os itens de outro perfil aparecem desativados, com o aviso "Só a Product Owner" ou "Só o Scrum Master". O Administrador vê tudo e ainda "Novo pedido", "Os meus pedidos" e "Administração". |
| **Administração** (não está no protótipo) | Administrador | feito | Lista das contas e escolha do perfil de cada uma (UC9). Substitui a escolha de perfil que o protótipo tinha no "Criar conta". |

## O que mudou no sistema para bater com o protótipo

| Antes | Agora (protótipo) |
|---|---|
| Categoria: ideia, melhoria ou bug | Categoria: Interface, Segurança, Integrações ou Relatórios, e tags: UI, Acessibilidade, Mobile ou Desempenho. |
| "Sugerir prioridades (IA)" reordenava logo | "Sugerir ordem" mostra a sugestão; só "Aplicar" a grava. |
| Impacto e esforço em números | Níveis Alto, Médio e Baixo; o esforço em pontos nas milestones e no detalhe. |
| Escolher o utilizador numa lista de desenvolvimento | Criar conta e Entrar de verdade (palavra-passe com hash, sessão de 8 horas). |
| Cliente com um ecrã de cartões | Telemóvel com barra inferior (Pedidos, Submeter, Os meus); os outros perfis têm a sidebar. |
| Rejeitar sem explicar | Rejeitar com um motivo opcional, que o cliente vê em "Os meus pedidos". |
| Associar à milestone com uma lista | Escolher a funcionalidade e depois a milestone, como no M8. |

## Atalhos conscientes face ao protótipo

- **Perfil no registo:** o protótipo deixa escolher o perfil, mas deixava qualquer pessoa criar uma conta de Product Owner. A conta nova é sempre de Cliente; os outros perfis são atribuídos pelo Administrador, na área "Administração".
- **Decisão sobre o pedido:** os botões Aprovar e Rejeitar não estão no M1; ficaram na coluna "Ações" porque sem eles não há pedidos aprovados para as milestones. Usam-nos a Product Owner e o Scrum Master.
- **Pedidos rejeitados:** saem da lista pública (o M5 só mostra Aprovado e Em análise) e a API também recusa votos neles.
- **Dados de exemplo do protótipo** (248 pedidos, Lead Time de 18 dias, equipas Alfa, Beta e Gama) não existem na aplicação: ela mostra só os dados que as pessoas criam.
- **Notificações:** o cliente é notificado ao submeter e quando o pedido é decidido (ecrã "Avisos"); o developer, quando lhe atribuem um pedido; quem é mencionado com `@` num comentário também (US7 CA2). A equipa vê-as em "Notificações", com o total por ler na sidebar. O email vai pelo SMTP configurado no `backend/.env`; sem ele, escreve-se na consola da API (chega para a demonstração).

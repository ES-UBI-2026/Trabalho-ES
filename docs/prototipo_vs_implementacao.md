# Protótipo vs implementação (Sprint 4)

O protótipo final do RoadFlow tem 14 ecrãs: Entrar, Criar conta, M1 a M8, M11, o fluxo por persona, os estados da interface e a sidebar. Este documento diz, ecrã a ecrã, o que a aplicação já faz, o que faz de forma diferente e o que fica para o Sprint 5.

**Legenda:** feito = bate com o ecrã; parcial = falta parte; por fazer = só está desenhado (na aplicação aparece desativado, com "Sprint 5").

## Ecrãs

| Ecrã | Persona | Estado | O que há e o que falta |
|---|---|---|---|
| **Entrar** | todas | feito | Email, palavra-passe com "Mostrar", "Manter sessão iniciada", "Criar conta". Falta "Esqueci-me da palavra-passe", que aparece desativado. |
| **Criar conta** | todas | feito | Nome, email, palavra-passe (pelo menos 8 caracteres) e perfil: Cliente, Product Owner, Developer, Scrum Master. |
| **M1 · Backlog** | Product Owner | feito, com diferenças | Tabela com #, funcionalidade, votos, impacto, esforço e estado; "Sugerir ordem" mostra a sugestão com ↑ e ↓ e os botões Aplicar e Descartar; filtros de estado, categoria e tag. **Diferenças:** não há o filtro "Equipa" (depende da US3); acrescentámos a coluna "Ações" (Aprovar e Rejeitar, com motivo), que o protótipo não mostra mas o fluxo precisa. |
| **M2 · Submeter** | Customer | feito | Título, descrição, categoria (lista) e tags (botões de escolha). Acrescentámos o aviso de título duplicado e a mensagem de sucesso (critérios da US2). Falta o anexo (US2 CA4). |
| **M5 · Lista pública** | Customer | feito | "Mais votados", "Recentes", "Aprovados", pesquisa e voto. Os pedidos rejeitados não aparecem. |
| **M11 · Os meus pedidos** | Customer | feito | Estado, há quanto tempo, votos, "previsto para a Release 1.2" e, nos rejeitados, o motivo. "Novo pedido". |
| **M8 · Milestones** | Product Owner | feito, com diferenças | "Sem milestone" com os pontos, uma coluna por milestone, "Nova milestone" e mover escolhendo a funcionalidade e depois a milestone. **Diferença:** mostramos também a barra de progresso (US8 CA2), que o protótipo não tem. |
| **M7 · Detalhe da tarefa** | Developer | parcial | Título, descrição, comentários com autor e tempo, caixa para comentar e o painel com estado, categoria, tags, votos, impacto, estimativa e milestone. **Falta:** o texto da história, a lista de critérios de aceitação, "Atribuída a", "Sprint", "Depende de", "Ligações" (PR) e as menções com `@`. |
| **M3 · Sprint Backlog** | Product Owner | por fazer | Equipas, capacidade em pontos e atribuir (US3). |
| **M4 · Roadmap** | Developer | por fazer | Linha do tempo com dependências e bloqueios (US4). |
| **M6 · Dashboard** | Scrum Master | por fazer | Lead Time, Cycle Time e carga por equipa (US6). |
| **Fluxo por persona** | todas | parcial | Helena: M5 → M2 → M11 (completo). Sofia: M1 → M3 → M8 (falta o M3). Tiago: M4 → M7 (entra pelo Backlog e abre o M7). Ricardo: M6 → M4 (entra pelo Backlog; falta tudo o resto). |
| **Estados da interface** | todas | parcial | Vazio, erro e "sem resultados" (com "Limpar filtros") têm as mensagens do protótipo. Falta "Partilhar portal de pedidos" no estado vazio e o esqueleto de carregamento (hoje aparece "A carregar…"). |
| **Componente · Sidebar** | PO, Developer, Scrum Master | feito | Pesquisa (a tecla `/` põe o foco), Backlog, Sprint, Roadmap, Milestones, Dashboard, Notificações, Portal de pedidos, nome e perfil, Sair. Os itens por fazer ficam desativados e o das Milestones só abre para a Product Owner. Notificações aparece sem contador, porque ainda não há notificações. |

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

- **Perfil no registo:** como no protótipo, quem cria a conta escolhe o perfil. Num sistema real seria atribuído por um administrador.
- **Decisão da PO:** os botões Aprovar e Rejeitar não estão no M1; ficaram na coluna "Ações" porque sem eles não há pedidos aprovados para as milestones.
- **Pedidos rejeitados:** saem da lista pública (o M5 só mostra Aprovado e Em análise) e a API também recusa votos neles.
- **Dados de exemplo do protótipo** (248 pedidos, Lead Time de 18 dias, equipas Alfa, Beta e Gama) não existem na aplicação: ela mostra só os dados que as pessoas criam.
- **Notificações:** o item existe na sidebar mas está desativado até haver o Notification Service (US3 CA3 e US7 CA2).

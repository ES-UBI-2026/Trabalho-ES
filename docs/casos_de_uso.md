# Casos de uso do RoadFlow

Formato dos slides de Engenharia de Software (T07): um **diagrama único do sistema** e uma **descrição tabular** de cada caso de uso (atores, descrição, dados, estímulo, resposta, comentários).

## Diagrama

O código-fonte está em [casos_de_uso.puml](casos_de_uso.puml) (PlantUML). Para gerar a imagem, cola o código em https://www.plantuml.com/plantuml/uml/ e descarrega o PNG como `casos_de_uso_RoadFlow.png`.

Convenções do diagrama:
- A caixa tem o nome do sistema (**RoadFlow**); os atores ficam fora, os casos de uso dentro.
- Atores primários à esquerda; sistemas externos (atores secundários: **LLM API** e **Email Service**) à direita.
- `«include»`: passo obrigatório do caso de uso base. `«extend»`: passo opcional, com a condição entre parênteses retos. A seta do `extend` vai do caso base para o extensor, como nos slides.
- Todos os casos de uso exigem autenticação (nota no diagrama, em vez de um `include` em cada um).
- **Administrador:** é uma especialização de todos os outros atores (generalização no diagrama). Pode fazer todos os casos de uso (no código, `requireRole` deixa-o sempre passar) e tem um caso de uso só seu, o UC9.

## Rastreabilidade

| Caso de uso | História | Cenário | Ecrã do protótipo | Ator principal | Estado no código |
|---|---|---|---|---|---|
| UC1 Submeter Pedido de Funcionalidade | US2 | C2 | M2, M11 | Customer | implementado |
| UC2 Priorizar Backlog com IA | US1 | C1 | M1 | Product Owner | implementado (CA1, CA2; a IA é uma estimativa fixa) |
| UC3 Atribuir Funcionalidade a uma Equipa | US3 | C3 | M3 | Product Owner | implementado |
| UC4 Visualizar Dependências no Roadmap | US4 | C4 | M4 | Software Developer | implementado |
| UC5 Votar em Funcionalidade | US5 | C5 | M5 | Customer | implementado |
| UC6 Consultar Métricas de Desempenho | US6 | C6 | M6 | Scrum Master | implementado |
| UC7 Comentar Funcionalidade | US7 | C7 | M7 | Software Developer | implementado |
| UC8 Criar e Gerir Milestones | US8 | C8 | M8 | Product Owner | implementado (arrasta ou escolhe e move) |
| UC9 Gerir Perfis das Contas | (R2) | — | Administração | Administrador | implementado |
| UC10 Editar Pedido de Funcionalidade | (R3) | — | M11, M7 | Customer, Product Owner | implementado |

**Regras decididas pela equipa (iguais em todos os documentos e no código):**
- **Quem aprova e rejeita pedidos:** a Product Owner **e** o Scrum Master (`app.js`, `requireRole(Role.PRODUCT_OWNER, Role.SCRUM_MASTER)`). A ordem do backlog, a atribuição e as milestones continuam só da Product Owner.
- **Votar no próprio pedido:** não é permitido (`VoteFeature.js`, a API responde 409).
- **Milestone:** associa-se um pedido Aprovado, Em desenvolvimento ou Concluído (`MILESTONE_STATUSES` em `AssignFeatureToMilestone.js`); a ordem entre atribuir a uma equipa e associar à milestone é indiferente.

O UC1 corresponde à US2 e o UC2 à US1, porque os casos de uso seguem a ordem do fluxo (primeiro o cliente submete, depois a PO prioriza). Do UC3 ao UC8 a numeração coincide com a das histórias.

---

## UC1 — Submeter Pedido de Funcionalidade

| | |
|---|---|
| **Atores** | Customer (primário); Email Service (secundário) |
| **Descrição** | O Customer submete um pedido através de um formulário curto, com a categoria e, se quiser, tags. O sistema valida os dados, avisa se já existe um pedido semelhante e regista o pedido. |
| **Dados** | Título (obrigatório, até 100 caracteres), descrição (obrigatória, até 500), categoria (Interface, Segurança, Integrações ou Relatórios), tags (UI, Acessibilidade, Mobile, Desempenho; opcionais), anexo (opcional) |
| **Estímulo** | O Customer carrega em "Submeter pedido". |
| **Resposta** | Pedido registado com o estado "Em análise" e mensagem de sucesso ao utilizador. O cliente recebe uma notificação de confirmação (ecrã "Avisos" e, com o SMTP configurado, por email). |
| **Comentários** | Exige autenticação com o perfil Customer (ecrãs "Entrar" e "Criar conta"). O cliente acompanha o pedido em "Os meus pedidos" (M11). **Validar Pedido** (`include`): se faltar o título ou a descrição, o pedido não é registado e aparece uma mensagem de erro (US2 CA2). **Avisar de Pedido Duplicado** (`extend`): se o título for igual ou muito semelhante ao de um pedido existente, o sistema avisa e o utilizador escolhe entre cancelar e avançar (CA3). **Anexar Ficheiro ou Imagem** (`extend`): CA4; PNG, JPEG, PDF ou texto até 2 MB, confirmado no servidor. **Enviar Confirmação** (`extend`): implementado; o Notification Service guarda a notificação e envia o email (`SmtpEmailSender`, ou `LogEmailSender`, que escreve na consola, quando não há SMTP). Quando a PO ou o Scrum Master aprovam ou rejeitam, o cliente também é notificado. |

## UC2 — Priorizar Backlog com IA

| | |
|---|---|
| **Atores** | Product Owner (primário); LLM API (secundário) |
| **Descrição** | A Product Owner pede uma sugestão de prioridades. O sistema estima o impacto e o esforço de cada pedido pendente, calcula uma pontuação com os votos e reordena o backlog. |
| **Dados** | Pedidos pendentes (em análise ou aprovados), votos de cada pedido, impacto e esforço |
| **Estímulo** | A PO carrega em "Sugerir ordem". |
| **Resposta** | O sistema mostra a ordem sugerida, com o que sobe e desce e uma pontuação de 1 a 100 em cada pedido, e avisa que ainda não foi aplicada. A PO aplica-a (fica gravada) ou descarta-a (US1 CA1). Se não houver pedidos pendentes, aparece a mensagem "Sem dados suficientes para análise" (CA2). |
| **Comentários** | Só a PO pode acionar (controlo de acesso por perfil). O impacto e o esforço são calculados no servidor e nunca vêm do cliente. A pontuação soma ao impacto os votos (com teto) e desconta o esforço. **Ajustar Prioridade Manualmente** (`extend`): CA3, implementado (`PATCH /api/features/:id/priority`; a IA deixa de a recalcular e o ajuste fica registado). A PO também corrige o impacto e o esforço estimados. A estimativa da IA é fixa por categoria (`HeuristicEstimator`); a LLM API é um atalho consciente (ver `arquitetura.md`, secção 7). |

## UC3 — Atribuir Funcionalidade a uma Equipa

| | |
|---|---|
| **Atores** | Product Owner (primário); Email Service (secundário) |
| **Descrição** | A PO atribui uma funcionalidade aprovada a uma equipa de desenvolvimento, no Sprint Backlog atual. |
| **Dados** | Funcionalidade com o estado "Aprovado", equipa, capacidade da equipa no sprint (em pontos) |
| **Estímulo** | A PO escolhe a equipa e confirma a atribuição. |
| **Resposta** | O estado da funcionalidade passa a "Em desenvolvimento" (US3 CA1) e o developer recebe uma notificação por email (CA3). |
| **Comentários** | **Verificar Capacidade da Equipa** (`include`): se a equipa já atingiu o limite do sprint, o sistema impede a atribuição e avisa da sobrecarga (CA2). **Notificar Developer** (`extend`): só se a tarefa for associada a um developer. Implementado (notificação e email). |

## UC4 — Visualizar Dependências no Roadmap

| | |
|---|---|
| **Atores** | Software Developer |
| **Descrição** | O developer vê graficamente as dependências entre funcionalidades, para saber o que bloqueia o seu trabalho. |
| **Dados** | Funcionalidades, relações de dependência entre elas, sprints |
| **Estímulo** | O developer abre a vista de Roadmap. |
| **Resposta** | Setas a ligar as funcionalidades dependentes, com destaque para as tarefas que impedem o início do trabalho (US4 CA1). |
| **Comentários** | **Filtrar por Sprint** (`extend`): mostra só as dependências das tarefas desse sprint (CA2). Implementado. Na lista de pedidos, o developer tem o filtro "Os meus" (ligado por omissão), para consultar os pedidos que lhe foram atribuídos (cenário C4); o detalhe do pedido mostra a equipa, o sprint e o developer atribuídos. |

## UC5 — Votar em Funcionalidade

| | |
|---|---|
| **Atores** | Customer |
| **Descrição** | O Customer vota numa ideia para influenciar o que a equipa vai desenvolver a seguir. Votar outra vez no mesmo pedido retira o voto. |
| **Dados** | Identificador da funcionalidade e do utilizador |
| **Estímulo** | O Customer toca no botão de votar. |
| **Resposta** | O contador de votos sobe e fica registado que o utilizador já votou (US5 CA1). Se já tinha votado, o voto é retirado e o contador desce (CA2). |
| **Comentários** | **Verificar Voto Existente** (`include`): cada utilizador tem no máximo um voto por pedido; a base de dados garante-o com uma chave primária. **Remover Voto** (`extend`): quando o utilizador já tinha votado. Implementado. Os pedidos rejeitados deixam de aparecer na lista pública e a API recusa votos neles (409). Ninguém vota no seu próprio pedido (409). |

## UC6 — Consultar Métricas de Desempenho

| | |
|---|---|
| **Atores** | Scrum Master |
| **Descrição** | O Scrum Master consulta dashboards com o Lead Time, o Cycle Time, a carga por equipa, os pedidos submetidos, os aprovados vs rejeitados, as features por release e o progresso do roadmap, para avaliar a capacidade de entrega e a velocidade da equipa. |
| **Dados** | Histórico das transições de estado (`listTransitions()`, igual em memória e no PostgreSQL), equipas, sprints, milestones |
| **Estímulo** | O Scrum Master abre o separador de dashboards. |
| **Resposta** | Gráficos de Lead Time e Cycle Time e as restantes métricas (US6 CA1 e CA4). |
| **Comentários** | O Lead Time conta da submissão ("Em análise") até "Concluída"; o Cycle Time, da **primeira** passagem a "Em desenvolvimento" até "Concluída". **Filtrar por Equipa ou Sprint** (`extend`): CA3. **Exportar Relatório** (`extend`): PDF ou CSV, CA2. Implementado: os filtros atualizam os números e o que se exporta, em CSV ou PDF. |

## UC7 — Comentar Funcionalidade

| | |
|---|---|
| **Atores** | Software Developer (primário); Email Service (secundário) |
| **Descrição** | O developer comenta diretamente numa funcionalidade atribuída, para esclarecer dúvidas técnicas sem usar aplicações externas. |
| **Dados** | Texto do comentário, data e hora, utilizadores mencionados |
| **Estímulo** | O developer submete o comentário. |
| **Resposta** | O comentário fica guardado com data e hora e visível para os restantes intervenientes da funcionalidade (US7 CA1). |
| **Comentários** | **Mencionar Utilizador** (`extend`): com `@` e o nome de um utilizador, o sistema cria uma ligação ao perfil. **Notificar Utilizador Mencionado** (`extend` do anterior): envia-lhe uma notificação depois de o comentário ser submetido (CA2). A Product Owner também comenta, como no cenário C7, por isso o autor de um comentário é qualquer utilizador. Implementado o CA1 (o developer, a PO e o Scrum Master comentam; o Customer não) e o CA2: ao escrever `@` aparecem as sugestões da equipa, o `@Nome` mencionado passa a ligação ao perfil e a pessoa recebe uma notificação (só se mencionam developers, Product Owners e Scrum Masters; quem se menciona a si próprio não é notificado). |

## UC8 — Criar e Gerir Milestones

| | |
|---|---|
| **Atores** | Product Owner |
| **Descrição** | A PO cria uma milestone no Roadmap, com título e data de release, e agrupa nela funcionalidades aprovadas (ou já em desenvolvimento ou concluídas). Também edita o título e a data e apaga uma milestone sem funcionalidades. |
| **Dados** | Título, data de release, funcionalidades aprovadas, em desenvolvimento ou concluídas |
| **Estímulo** | A PO guarda a milestone e arrasta funcionalidades para ela. |
| **Resposta** | A milestone aparece no Roadmap (US8 CA1). |
| **Comentários** | **Associar Funcionalidades** (`extend`): ao arrastar uma funcionalidade aprovada, fica agrupada na release e a barra de progresso atualiza-se (CA2). Exige pelo menos uma milestone ativa. Implementado: associam-se funcionalidades Aprovadas, Em desenvolvimento ou Concluídas (não as Em análise nem as Rejeitadas); depois de associada, a milestone mantém-se quando o pedido muda de estado. A milestone mostra as suas funcionalidades e o progresso (percentagem de concluídas). A funcionalidade arrasta-se para a coluna da milestone ou, em alternativa, escolhe-se a funcionalidade e depois a milestone de destino (como no ecrã M8 do protótipo). Também se tira uma funcionalidade da milestone. **Editar e apagar:** o título e a data validam-se como ao criar; só se apaga uma milestone sem funcionalidades associadas (senão o sistema recusa e pede para as retirar primeiro). |

## UC9 — Gerir Perfis das Contas

| | |
|---|---|
| **Atores** | Administrador |
| **Descrição** | O Administrador vê todas as contas e atribui o perfil de cada uma (Cliente, Product Owner, Software Developer, Scrum Master ou Administrador). |
| **Dados** | Contas (nome, email, perfil, data de criação), perfil novo |
| **Estímulo** | O Administrador escolhe o perfil de uma conta na área "Administração". |
| **Resposta** | O perfil muda e vale logo na sessão dessa pessoa. |
| **Comentários** | Quem cria conta fica sempre Cliente (R2 CA1); só o Administrador muda perfis (`GET /api/admin/users`, `PATCH /api/admin/users/:id/role`). Ninguém muda o próprio perfil, por isso há sempre pelo menos um Administrador. Um developer numa equipa ou com pedidos atribuídos só muda de perfil depois de os libertar. O Administrador pode também fazer todos os outros casos de uso. |

## UC10 — Editar Pedido de Funcionalidade

| | |
|---|---|
| **Atores** | Customer, Product Owner (primários); Email Service (secundário) |
| **Descrição** | Quem submeteu o pedido corrige-o enquanto está em análise; a Product Owner edita-o em qualquer estado, menos depois de concluído. Cada edição guarda a versão anterior. |
| **Dados** | Título, descrição, categoria e tags (com as mesmas regras do UC1) |
| **Estímulo** | O Customer carrega em "Editar" em "Os meus pedidos"; a Product Owner, no detalhe do pedido. Altera o formulário já preenchido e guarda. |
| **Resposta** | O pedido fica com os dados novos e a versão anterior aparece em "Histórico de versões", no detalhe, com quem editou e quando. Quem votou no pedido e quem o submeteu recebem uma notificação. |
| **Comentários** | **Validar Pedido** (`include`): as mesmas validações do UC1 (título até 100 caracteres, descrição até 500, categoria e tags válidas). **Guardar Versão Anterior** (`include`): título, descrição, categoria, tags, quem editou e quando (tabela `feature_versions`). **Avisar de Pedido Duplicado** (`extend`): se o título novo for igual ao de outro pedido, como no UC1. O Customer só edita os seus pedidos e só em "Em análise"; a PO não edita pedidos concluídos (409); os outros perfis recebem 403. |

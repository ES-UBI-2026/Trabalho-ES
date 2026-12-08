# Critérios de aceitação (versão revista, Sprint 5)

Formato: *Considerando / Se / Então*, como na versão do Sprint 2. O texto mantém-se, exceto nas alterações da tabela seguinte. Cada critério tem o **estado no código**; os implementados têm um teste (ver `backend/test` e `frontend/src/*.test.jsx`).

## O que mudou face à versão anterior

| # | Alteração | Porquê |
|---|---|---|
| 1 | **US6: o ator passa a ser o Scrum Master** (antes Product Owner), nos três critérios | É o que dizem a especificação revista, os cenários, o UC6, os wireframes e a persona P4. |
| 2 | **US2 CA1: o estado inicial é "Em análise"** (antes "Pendente") | Um só vocabulário de estados (ver `arquitetura.md`). |
| 3 | **US3 CA3 e US7 CA2: "Serviço de Notificações"** (antes "Serviço de Email") | A arquitetura passa a ter um serviço de notificações, que envia por email. |
| 4 | **US5 CA3 (novo): pedidos rejeitados não aceitam votos** | Regra implementada e testada no Sprint 4. |
| 5 | **R1 (novo, transversal): decisão da Product Owner** | Aprovar e rejeitar existe no diagrama de atividades ("Classificar Estado") e no código, mas não tinha história nem critérios. |
| 6 | **US7 CA1: a Product Owner e o Scrum Master também comentam** | Como no cenário C7; o Customer não. |
| 7 | **US1: nota sobre quando a IA calcula** | Os critérios dizem que recalcula ao clicar; o diagrama de atividades mostrava o cálculo automático na submissão. Ficam as duas fases, ver a nota na US1. |
| 8 | **US1 CA1: "Sugerir ordem" mostra a sugestão e a PO aplica-a ou descarta-a** | Como no ecrã M1 do protótipo: a ordem só fica gravada ao carregar em "Aplicar". |
| 9 | **US2: categoria e tags** (Interface, Segurança, Integrações, Relatórios; UI, Acessibilidade, Mobile, Desempenho) | Como no ecrã M2; substituem "ideia, melhoria ou bug". |
| 10 | **US5 CA3: os rejeitados saem da lista pública** | O ecrã M5 só mostra pedidos Aprovados e Em análise. |
| 11 | **R1 CA2: motivo opcional ao rejeitar**, visível em "Os meus pedidos" | Ecrã M11 ("Fora do âmbito desta versão"). |
| 12 | **R2 (novo): conta e sessão** (Criar conta, Entrar, Sair) | Ecrãs de entrada do protótipo; substituem os tokens de desenvolvimento. |
| 13 | **R1: o Scrum Master também aprova e rejeita** (Sprint 5) | Decisão da equipa: é o que o código faz (`requireRole(Role.PRODUCT_OWNER, Role.SCRUM_MASTER)`) e o que o README já dizia. |
| 14 | **US5 CA4 (novo): ninguém vota no próprio pedido** | Regra do código (`VoteFeature.js`), que não estava escrita. |
| 15 | **US6 CA4 (novo): pedidos submetidos, aprovados vs rejeitados, features por release e progresso do roadmap** | As 7 métricas do enunciado. |
| 16 | **US8 CA2: arrastar e largar; milestone também para pedidos em desenvolvimento ou concluídos** | Já se arrasta no ecrã M8; a associação já não exige o estado Aprovado. |
| 17 | **Notificações:** confirmação ao submeter e aviso da decisão ao cliente; email real com SMTP | O Notification Service usa o `SmtpEmailSender` (ou o `LogEmailSender`, sem SMTP). |
| 18 | **R2: o Administrador atribui os perfis** (UC9) | Perfil `ADMIN` e área "Administração". |
| 19 | **R3 (novo): editar pedidos com histórico de versões** (UC10) | O enunciado pede a edição e o versionamento dos pedidos. |
| 20 | **US8 CA3 (novo): editar e apagar uma milestone** | Já não era preciso criar outra milestone para corrigir um erro. |

---

## US1 — Prioridades sugeridas por IA (C1)

**Enquanto** Product Owner **pretendo** gerar uma lista de prioridades sugerida por IA **para** poupar tempo na análise e ordenação manual do backlog.

**CA1 — Ordenação com sucesso** *(implementado)*
- Considerando que a Product Owner tem uma sessão ativa
- E existem funcionalidades pendentes no Product Backlog
- Se clicar em "Sugerir ordem"
- Então o sistema recalcula o esforço e impacto de cada pedido
- E mostra a ordem sugerida, com o que sobe e desce, avisando que ainda não foi aplicada
- E, se a Product Owner carregar em "Aplicar", reordena a lista e grava a ordem (com "Descartar" nada é gravado)

**CA2 — Backlog sem pedidos pendentes** *(implementado)*
- Considerando que a Product Owner tem uma sessão ativa
- E não existem funcionalidades no Product Backlog
- Se clicar em "Sugerir ordem"
- Então o sistema exibe uma mensagem informativa de que não há dados suficientes para análise

**CA3 — Ajuste manual de prioridade** *(implementado)*
- Considerando que a Product Owner tem uma sessão ativa
- E a IA sugeriu uma ordenação para o backlog
- Se a Product Owner alterar manualmente a ordem de um pedido
- Então o sistema grava a nova prioridade definida
- E regista o ajuste manual para fornecer feedback ao modelo de IA

> **Nota (duas fases):** o impacto e o esforço são calculados quando a PO carrega no botão (CA1); um pedido acabado de submeter fica com pontuação 0 até lá. O cálculo automático logo na submissão, que o diagrama de atividades mostra, ficou como atalho consciente. A estimativa é fixa por categoria (`HeuristicEstimator`) e a PO pode corrigir o impacto e o esforço; a ligação à LLM API é um atalho consciente (ver `arquitetura.md`, secção 7).

## US2 — Submissão de funcionalidade (C2)

**Enquanto** Customer **pretendo** submeter um novo pedido de funcionalidade através de um formulário simples **para** permitir que a equipa avalie as minhas necessidades.

**CA1 — Submissão válida** *(implementado)*
- Considerando que o Customer tem uma sessão ativa no sistema
- E preencheu os campos obrigatórios de título e descrição
- E escolheu a categoria (Interface por omissão) e, se quiser, tags
- Se clicar no botão de submeter
- Então o pedido é registado no sistema com o estado **"Em análise"**, a categoria e as tags
- E é apresentada uma mensagem de sucesso ao utilizador
- E o cliente recebe uma notificação de confirmação (ecrã "Avisos" e email)

**CA2 — Dados obrigatórios em falta** *(implementado)*
- Considerando que o Customer tem uma sessão ativa
- E deixou o campo do título ou da descrição vazio
- Se clicar no botão de submeter
- Então o sistema não regista o pedido
- E é apresentada uma mensagem de erro a pedir o preenchimento dos campos obrigatórios

**CA3 — Título duplicado** *(implementado)*
- Considerando que o Customer tem uma sessão ativa
- E preencheu um título que é igual ou muito semelhante a um pedido já existente
- Se clicar no botão de submeter
- Então o sistema exibe um aviso de possível duplicação
- E permite ao utilizador escolher entre cancelar a submissão ou avançar na mesma

**CA4 — Anexo de ficheiro ou imagem** *(implementado)*
- Considerando que o Customer tem uma sessão ativa
- E preencheu os campos obrigatórios do formulário
- Se anexar um ficheiro ou imagem válida e submeter o pedido
- Então o sistema guarda a funcionalidade com o respetivo anexo incluído para consulta futura

> Aceita PNG, JPEG, PDF ou texto, um por pedido e até 2 MB. O servidor confirma o tipo pelo início do ficheiro (não confia no que o browser diz) e recusa o pedido inteiro se o anexo for inválido. O anexo guarda-se na base de dados; só a equipa e quem submeteu o pedido o descarregam, e sai sempre como descarga.

## US3 — Atribuição de funcionalidades (C3) *(implementado)*

**Enquanto** Product Owner **pretendo** atribuir funcionalidades aprovadas a equipas específicas **para** garantir que o Sprint Backlog fica fechado e pronto a iniciar.

**CA1 — Atribuição com sucesso** *(implementado)*
- Considerando que a Product Owner tem uma sessão ativa
- E selecionou uma funcionalidade com o estado "Aprovado"
- Se atribuir a funcionalidade a uma equipa com disponibilidade no Sprint Backlog
- Então o estado da funcionalidade passa a "Em Desenvolvimento"

**CA2 — Falta de capacidade na equipa** *(implementado: a capacidade é em pontos de esforço por sprint)*
- Considerando que a Product Owner tem uma sessão ativa
- E selecionou uma funcionalidade
- Se tentar atribuir a funcionalidade a uma equipa que já atingiu o limite de capacidade no Sprint
- Então o sistema impede a atribuição
- E exibe uma mensagem de aviso sobre a sobrecarga da equipa

**CA3 — Notificação de atribuição** *(implementado; o email vai pelo SMTP configurado, ou escreve-se na consola da API quando não há SMTP)*
- Considerando que a atribuição de uma funcionalidade foi guardada com sucesso no Sprint Backlog
- Se a tarefa for associada a um Software Developer
- Então o sistema aciona o **Serviço de Notificações** e envia automaticamente uma notificação por email ao developer correspondente

## US4 — Visualização de dependências (C4) *(implementado)*

**Enquanto** Software Developer **pretendo** visualizar graficamente as dependências entre funcionalidades no Roadmap **para** saber exatamente o que bloqueia o meu trabalho técnico.

**CA1 — Dependências apresentadas** *(implementado)*
- Considerando que o Software Developer tem uma sessão ativa
- E existem funcionalidades com requisitos técnicos dependentes
- Se aceder à vista de Roadmap
- Então o sistema exibe setas visuais a ligar as funcionalidades dependentes
- E destaca as tarefas que impedem o início do trabalho

**CA2 — Filtragem de dependências** *(implementado)*
- Considerando que o Software Developer está na vista de Roadmap
- Se aplicar o filtro para um Sprint específico
- Então o sistema atualiza o diagrama temporal para exibir apenas as dependências das tarefas planeadas para esse Sprint

## US5 — Votação em ideias (C5)

**Enquanto** Customer **pretendo** votar nas ideias submetidas por outros utilizadores **para** influenciar o que a equipa de desenvolvimento vai implementar a seguir.

**CA1 — Voto registado com sucesso** *(implementado)*
- Considerando que o Customer tem uma sessão ativa
- E ainda não votou na funcionalidade selecionada
- Se clicar no botão de votar
- Então o sistema incrementa o contador de votos da funcionalidade
- E guarda o registo de que o utilizador já votou

**CA2 — Remoção de voto** *(implementado)*
- Considerando que o Customer tem uma sessão ativa
- E já votou anteriormente na funcionalidade selecionada
- Se clicar novamente no botão de votar
- Então o sistema decrementa o contador de votos da funcionalidade
- E apaga o registo do voto associado a esse utilizador

**CA3 — Pedido rejeitado não aceita votos** *(novo, implementado)*
- Considerando que o Customer tem uma sessão ativa
- E a funcionalidade tem o estado "Rejeitado"
- Se tentar votar nela (por exemplo, com um pedido feito diretamente à API)
- Então o sistema recusa o voto (a API responde 409) e o contador não muda
- E a funcionalidade já não aparece na lista pública de pedidos

**CA4 — Não se vota no próprio pedido** *(novo, implementado)*
- Considerando que o Customer tem uma sessão ativa
- E a funcionalidade foi submetida por ele
- Se tentar votar nela
- Então o sistema recusa o voto (a API responde 409) e o contador não muda

## US6 — Consulta de métricas (C6) *(CA1, CA2, CA3 e CA4 implementados)*

**Enquanto** **Scrum Master** **pretendo** visualizar dashboards automáticos com o Cycle Time e Lead Time **para** medir a capacidade de entrega e velocidade da equipa.

**CA1 — Apresentação dos dashboards** *(implementado)*
- Considerando que o **Scrum Master** tem uma sessão ativa
- E existem Sprints concluídos com tarefas finalizadas
- Se aceder ao separador de Dashboards analíticos
- Então o sistema gera e apresenta gráficos detalhados para Lead Time e Cycle Time
- E mostra a carga por equipa (pontos ocupados face à capacidade)

**CA2 — Exportação de métricas** *(implementado em CSV e em PDF; o PDF é só texto)*
- Considerando que o **Scrum Master** está no separador de Dashboards analíticos
- Se clicar na opção de exportar relatório
- Então o sistema descarrega automaticamente um documento em PDF ou CSV com as métricas apresentadas

**CA3 — Filtragem de métricas** *(implementado)*
- Considerando que o **Scrum Master** visualiza os dashboards analíticos
- Se aplicar filtros específicos por Equipa ou por Sprint
- Então os gráficos atualizam instantaneamente para refletir apenas os dados correspondentes aos parâmetros selecionados

**CA4 — Métricas de pedidos, releases e roadmap** *(implementado)*
- Considerando que o **Scrum Master** visualiza os dashboards analíticos
- Então o sistema mostra o número de pedidos submetidos (no total e por estado), os aprovados vs rejeitados, as features por release (pedidos e concluídos de cada milestone) e o progresso do roadmap (concluídos face aos pedidos com sprint ou milestone)
- E estes valores respeitam os filtros do CA3 e entram na exportação do CA2

> **Definições:** Lead Time = da submissão ("Em análise") até "Concluída". Cycle Time = da **primeira** passagem a "Em desenvolvimento" até "Concluída" (desatribuir e voltar a atribuir não o recomeça). Saem do histórico de estados (`listTransitions()`, igual em memória e no PostgreSQL). Aprovados vs rejeitados contam as decisões do histórico (de "Em análise" para "Aprovado" ou "Rejeitado").

## US7 — Comentários em tarefas (C7)

**Enquanto** Software Developer **pretendo** comentar diretamente nas funcionalidades atribuídas **para** esclarecer dúvidas técnicas sem ter de usar aplicações externas.

**CA1 — Inserção de comentário** *(implementado)*
- Considerando que o Software Developer tem uma sessão ativa
- E escreveu texto na caixa de comentários de uma tarefa
- Se submeter o comentário
- Então o sistema guarda o texto, a data e a hora de publicação
- E o comentário fica visível para os restantes intervenientes da funcionalidade
- *O mesmo vale para a Product Owner e o Scrum Master (cenário C7). O Customer não comenta.*

**CA2 — Menção de outros utilizadores** *(implementado: ao escrever `@` aparecem sugestões; só se mencionam developers, Product Owners e Scrum Masters)*
- Considerando que o Software Developer tem uma sessão ativa
- Se inserir o caractere '@' seguido do nome de outro utilizador registado durante a escrita do comentário
- Então o sistema cria uma hiperligação para o perfil do utilizador
- E envia-lhe uma notificação de que foi mencionado após a submissão do comentário, através do **Serviço de Notificações**

## US8 — Criação de milestones (C8)

**Enquanto** Product Owner **pretendo** criar milestones no Roadmap visual **para** agrupar funcionalidades e planear corretamente o calendário de releases.

**CA1 — Criação de Milestone com sucesso** *(implementado)*
- Considerando que a Product Owner tem uma sessão ativa
- E preencheu o título e a data pretendida para a release
- Se guardar a Milestone
- Então a Milestone é apresentada graficamente no Roadmap da aplicação

**CA2 — Adição de funcionalidade à Milestone** *(implementado: arrasta-se a funcionalidade, ou escolhe-se a funcionalidade e depois a milestone)*
- Considerando que a Product Owner tem uma sessão ativa
- E existe pelo menos uma Milestone ativa no Roadmap
- Se arrastar uma funcionalidade aprovada para cima da área da Milestone
- Então a funcionalidade fica imediatamente agrupada a essa release
- E a Milestone atualiza a barra de progresso em conformidade
- *Também se associam funcionalidades Em desenvolvimento ou Concluídas; as Em análise e as Rejeitadas não.*

**CA3 — Editar e apagar uma Milestone** *(novo, implementado)*
- Considerando que a Product Owner tem uma sessão ativa
- Se alterar o título ou a data de release de uma Milestone e guardar
- Então a Milestone fica com os dados novos, validados como ao criar
- E, se apagar uma Milestone sem funcionalidades, ela deixa de aparecer no Roadmap
- *Uma Milestone com funcionalidades não se apaga: o sistema recusa (409) e pede para as retirar primeiro.*

## R1 — Decisão sobre o pedido: Product Owner ou Scrum Master (novo, transversal)

Não tem história própria: faz parte do fluxo "Classificar Estado" do diagrama de atividades. É o que torna possível o "estado Aprovado" da US3 e da US8.

**CA1 — Aprovar** *(implementado)*
- Considerando que a Product Owner ou o Scrum Master tem uma sessão ativa
- E um pedido está "Em análise"
- Se clicar em "Aprovar"
- Então o estado do pedido passa a "Aprovado"
- E o cliente que o submeteu recebe uma notificação

**CA2 — Rejeitar** *(implementado)*
- Considerando que a Product Owner ou o Scrum Master tem uma sessão ativa
- E um pedido está "Em análise"
- Se clicar em "Rejeitar" e confirmar
- Então o estado do pedido passa a "Rejeitado" e deixa de aceitar votos (US5 CA3)
- E pode indicar o motivo (opcional, até 200 caracteres), que o cliente vê em "Os meus pedidos" e na notificação que recebe

**CA3 — Só se decide uma vez** *(implementado)*
- Considerando que um pedido já foi aprovado ou rejeitado
- Se a Product Owner ou o Scrum Master tentarem decidi-lo outra vez
- Então o sistema recusa (a API responde 409) e o estado não muda
- *Só a Product Owner e o Scrum Master decidem (e o Administrador, que pode tudo); o Customer e o developer recebem 403.*

---

## R3 — Edição de pedidos com versões (novo, transversal)

Corresponde ao UC10. O enunciado pede que os pedidos se possam editar e que as versões anteriores fiquem guardadas.

**CA1 — O autor edita enquanto está em análise** *(implementado)*
- Considerando que o Customer tem uma sessão ativa
- E submeteu um pedido que está "Em análise"
- Se carregar em "Editar", alterar o título, a descrição, a categoria ou as tags e guardar
- Então o pedido fica com os dados novos
- *Num pedido de outra pessoa recebe 403; num pedido que já saiu de "Em análise", 409.*

**CA2 — A Product Owner edita em qualquer estado, menos concluído** *(implementado)*
- Considerando que a Product Owner tem uma sessão ativa
- Se editar um pedido que não está "Concluída"
- Então o pedido fica com os dados novos
- *Num pedido concluído o sistema recusa (409).*

**CA3 — A versão anterior fica guardada** *(implementado)*
- Considerando que um pedido foi editado
- Se alguém abrir o detalhe do pedido
- Então vê o "Histórico de versões", com o título, a descrição, a categoria e as tags de cada versão anterior, quem editou e quando

**CA4 — Validação e duplicados** *(implementado)*
- Considerando que o utilizador edita um pedido
- Se deixar o título ou a descrição vazios, ou exceder os limites, o sistema não grava e mostra o erro (como na US2 CA2)
- Se o título novo for igual ao de outro pedido, o sistema avisa e deixa cancelar ou avançar (como na US2 CA3)

**CA5 — Aviso aos interessados** *(implementado)*
- Considerando que um pedido foi editado
- Então quem votou nele e quem o submeteu (menos quem editou) recebem uma notificação

---

## R2 — Conta e sessão (novo, transversal)

É a base do "Autenticar Utilizador" que está incluído em todos os casos de uso.

**CA1 — Criar conta** *(implementado)*
- Considerando que a pessoa ainda não tem conta
- E preencheu o nome, um email e uma palavra-passe com pelo menos 8 caracteres
- Se clicar em "Criar conta"
- Então a conta é criada como Cliente (os outros perfis não se escolhem), a palavra-passe fica guardada só com hash e sal, e a sessão fica iniciada
- *Um email só pode ter uma conta: se já existir, o sistema recusa (409).*

**CA2 — Entrar** *(implementado)*
- Considerando que a pessoa tem conta
- Se escrever o email e a palavra-passe certos e clicar em "Entrar"
- Então a sessão fica iniciada com o perfil da conta e vê os ecrãs desse perfil
- E, com "Manter sessão iniciada", a sessão continua ao reabrir o browser

**CA3 — Credenciais erradas** *(implementado)*
- Considerando que a pessoa tem conta
- Se escrever um email ou uma palavra-passe errados
- Então o sistema recusa (401) com a mesma mensagem nos dois casos, sem dizer qual falhou

**CA4 — Sair e sessão expirada** *(implementado)*
- Se clicar em "Sair", ou se o servidor recusar o token (expira ao fim de 8 horas)
- Então a sessão é apagada e volta ao ecrã "Entrar"

> A palavra-passe recupera-se por email: uma ligação de uso único, válida uma hora, e a resposta é igual exista a conta ou não. Há limite de tentativas de entrada e de pedidos de recuperação. O protótipo deixa escolher o perfil, mas isso deixava qualquer pessoa ser Product Owner: a conta nova é sempre de Cliente e os outros perfis são atribuídos pelo Administrador (UC9).

---

## R4 — Geração de user stories (enunciado)

*(implementado; a sugestão usa um modelo de texto por categoria e tags, não uma LLM)*

- **CA1:** considerando que a Product Owner ou o Developer está no detalhe de um pedido, se carregar em "Gerar com IA", então os campos da história e dos critérios ficam preenchidos com uma sugestão
- **CA2:** a sugestão só é gravada se a pessoa carregar em "Guardar" (pode editá-la antes)
- **CA3:** um Cliente não pode pedir sugestões (403)

## Resumo do estado

| História | Implementados | Por fazer |
|---|---|---|
| US1 | CA1, CA2, CA3 | — |
| US2 | CA1, CA2, CA3, CA4 | — |
| US3 | CA1, CA2, CA3 | — |
| US4 | CA1, CA2 | — |
| US5 | CA1, CA2, CA3, CA4 | — |
| US6 | CA1, CA2, CA3, CA4 | — |
| US7 | CA1, CA2 | — |
| US8 | CA1, CA2 (com arrastar e largar), CA3 | — |
| R1 | CA1, CA2, CA3 | — |
| R3 | CA1, CA2, CA3, CA4, CA5 | — |
| R4 | CA1, CA2, CA3 | — |
| R2 | CA1, CA2, CA3, CA4, recuperar a palavra-passe, limitar tentativas, perfis atribuídos pelo Administrador | — |

Atalhos conscientes (não são critérios por cumprir): a IA é uma estimativa fixa por categoria, sem LLM API, e não calcula na submissão (nota da US1); o PDF das métricas é só texto.

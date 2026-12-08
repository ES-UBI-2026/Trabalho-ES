# Documento de Arquitetura (versão revista, Sprint 5)

**Sistema:** Feature Request & Product Roadmap Management System (RoadFlow)

Esta versão atualiza o documento do Sprint 2 (SWEBOK v4). As secções 1 e 2 mantêm-se; o que mudou está na tabela seguinte.

| # | Alteração | Porquê |
|---|---|---|
| 1 | A secção 3 estava **cortada a meio da frase** ("Feature & Voting Service (criação de pedidos,"). Ficou completa, com os cinco serviços. | A lista só aparecia no diagrama. |
| 2 | **Novo: Notification Service** (serviço de apoio, com o Email Service como sistema externo). | O UC1, o UC3 (CA3), o UC7 (CA2) e a rejeição no diagrama de atividades exigem notificações, e a arquitetura não tinha onde as fazer. |
| 3 | **Métricas passam ao Scrum Master (P4)**, com um módulo próprio no front-end. | A US6, o UC6, os wireframes e a persona P4 já diziam Scrum Master. |
| 4 | **Vocabulário de estados único** (secção 4). | Havia três (Pendente / Em análise / SUBMITTED) e o estado "Rejeitado" não existia na arquitetura. |
| 5 | **Endpoints:** acrescentados os que o código já tem e propostos os de métricas (secção 5). | A tabela do desenho não tinha o UC6 nem a decisão da PO. |
| 6 | **Desenho vs implementação** (secção 7). | Registar o que ficou como atalho. |
| 7 | **Contas reais** (`/api/auth`, tabela `users`). | Ecrãs "Entrar" e "Criar conta" do protótipo. |
| 8 | **"Sugerir ordem" em duas etapas** (`apply=false` sugere, `apply=true` grava). | Ecrã M1: a PO vê a sugestão antes de a aplicar. |
| 9 | **Categoria e tags** nos pedidos; motivo da rejeição. | Ecrãs M2 e M11. |
| 10 | **Sprint 5: perfil Administrador**, decisão da PO **e** do Scrum Master, métricas a partir do histórico de estados, email real (SMTP), controlo no arranque e lint (secções 1, 2, 3, 4, 5 e 7). | O documento tem de dizer o mesmo que o código. |

## 1. Estilo e padrão arquitetural

**Cliente-Servidor N-Tier com Clean Architecture no back-end.** Com 5 sprints e uma equipa de 5 elementos evita-se a complexidade dos microserviços: o N-Tier isola a interface, o motor computacional e a persistência. No back-end, a Clean Architecture liga os controladores REST aos casos de uso do negócio (`SubmitFeature`, `VoteFeature`, `PrioritizeBacklogAI`, `ReviewFeature`, `CreateMilestone`, `ListMilestones`, `AssignFeatureToMilestone`, `AssignFeatureToTeam`, `GetMetrics`, `AddComment`, `ListComments`, `RegisterUser`, `LoginUser`, `PasswordReset`, `ChangeUserRole`, entre outros, em `backend/src/usecases/`), com forte coesão e independência das frameworks.

No código, as camadas são `domain` (entidades e regras), `usecases`, `infrastructure` (repositórios em memória e PostgreSQL, estimador de IA, hash das palavras-passe e envio de email) e `http` (rotas, JWT e perfis).

**Regra de dependência:** `domain` e `usecases` nunca importam de `infrastructure` nem de `http`. O que vem de fora (repositórios, hasher, estimador, `EmailSender`) entra pelo construtor e é ligado em `backend/src/http/app.js` e `server.js`. **Não há exceções** (as que existiam foram corrigidas a 5/12), e o teste `backend/test/architecture.test.js` falha se alguém a violar.

## 2. Stack tecnológico

| Camada | Tecnologia | Responsabilidade |
|---|---|---|
| Front-end | React (SPA) | Renderização por persona: workspace denso para a PO (P1), portal mobile-first para o Customer (P2), vista técnica para o Developer (P3) e dashboards para o Scrum Master (P4). |
| Back-end | Node.js + Express | API REST, orquestração assíncrona dos módulos. |
| Autenticação | JWT + RBAC | Sessão com JWT num cookie `HttpOnly` e permissões por perfil: a PO prioriza com IA, planeia o sprint e gere as milestones; a PO **e** o Scrum Master aprovam e rejeitam; o Administrador pode tudo e atribui os perfis. Contas na tabela `users`, com a palavra-passe guardada com scrypt. |
| Base de dados | PostgreSQL (ACID) | Integridade entre pedidos, votos, dependências, equipas e histórico de estados. |
| IA | LLM API externa | Sugestão de prioridades (esforço vs impacto), sem bloquear a thread principal (US1). |
| Notificações | Email Service externo | Envio de emails pelo Notification Service (`SmtpEmailSender`; sem SMTP, `LogEmailSender` escreve na consola). |
| Qualidade | ESLint + `node --test` / Vitest + GitHub Actions | `npm run lint` e `npm test` nas duas pastas; o CI corre-os em cada PR, com PostgreSQL 16. |

## 3. Modelo de componentes

**Apresentação (React SPA por persona), em quatro módulos:** (1) Customer Mobile Portal: formulário curto (US2) e votação (US5); (2) PO Management Workspace: triagem, botão da IA (US1), atribuição a equipas (US3) e editor de milestones (US8); (3) Developer Sprint View: grafo de dependências (US4) e comentários (US7); (4) **Scrum Master Dashboard**: Lead Time, Cycle Time, carga por equipa, pedidos submetidos, aprovados vs rejeitados, features por release e progresso do roadmap (US6). O **Administrador** tem ainda a área "Administração" (perfis das contas).

**API e segurança:** os controladores recebem HTTP/JSON, validam os dados e aplicam o RBAC por JWT antes de chamar os serviços.

**Lógica de negócio (5 serviços core + 1 de apoio):**

| Serviço | Responsabilidade | Histórias |
|---|---|---|
| Feature & Voting Service | Criação, edição com versões e triagem de pedidos, decisão aprovar/rejeitar (PO ou Scrum Master), contagem de votos | US2, US5 |
| Roadmap & Milestone Service | Equipas, grafo de dependências, releases e milestones | US3, US4, US8 |
| Collaboration Service | Comentários técnicos contextuais (Dev, PO e SM) | US7 |
| Agile Metrics Engine | As 7 métricas a partir do histórico de estados (`listTransitions()`) | US6 |
| AI Prioritization Orchestrator | Recolhe o backlog pendente, isola a latência externa e reordena por esforço e impacto | US1 |
| **Notification Service** (novo) | Confirmação da submissão, decisão (aprovação ou rejeição) ao cliente, atribuição ao developer, comentários e menções num pedido | US2, US3, US7 |

```mermaid
flowchart LR
    subgraph PERS["Personas"]
        P1["P1 Product Owner<br/>Desktop"]
        P2["P2 Customer<br/>Mobile"]
        P3["P3 Developer<br/>Multi-monitor"]
        P4["P4 Scrum Master<br/>Desktop"]
    end

    subgraph FE["Front-end (React SPA)"]
        F1["PO Management Workspace<br/>US1, US3, US8"]
        F2["Customer Mobile Portal<br/>US2, US5"]
        F3["Developer Sprint View<br/>US4, US7"]
        F4["Scrum Master Dashboard<br/>US6"]
    end

    subgraph BE["Back-end API (Node + Express, Clean Architecture)"]
        API["REST Controllers<br/>JWT + RBAC"]
        S1["Feature & Voting Service<br/>US2, US5"]
        S2["Roadmap & Milestone Service<br/>US3, US4, US8"]
        S3["Collaboration Service<br/>US7"]
        S4["Agile Metrics Engine<br/>US6"]
        S5["AI Prioritization Orchestrator<br/>US1"]
        S6["Notification Service<br/>(novo)"]
    end

    DB[("PostgreSQL<br/>features, votes, milestones,<br/>comments, state_transition_logs,<br/>teams, feature_dependencies")]
    LLM["LLM API<br/>(externo)"]
    EM["Email Service<br/>(externo)"]

    P1 --> F1
    P2 --> F2
    P3 --> F3
    P4 --> F4
    F1 --> API
    F2 --> API
    F3 --> API
    F4 --> API
    API --> S1
    API --> S2
    API --> S3
    API --> S4
    API --> S5
    S1 --> DB
    S2 --> DB
    S3 --> DB
    S4 --> DB
    S5 --> DB
    S5 --> LLM
    S1 -.-> S6
    S2 -.-> S6
    S3 -.-> S6
    S6 --> EM
```

## 4. Ciclo de vida do estado (vocabulário único)

O código e a interface usam os valores da coluna da esquerda. Os outros nomes deixam de se usar.

| Valor (código e base de dados) | Interface (PT) | Substitui | Quando |
|---|---|---|---|
| `EM_ANALISE` | Em análise | `SUBMITTED`, "Pendente" | Pedido submetido; **arranca o Lead Time** |
| `APROVADO` | Aprovado | `APPROVED` | A PO ou o Scrum Master aprovam (o cliente é notificado) |
| `REJEITADO` | Rejeitado | (não existia) | A PO ou o Scrum Master rejeitam e o cliente é notificado; deixa de aceitar votos |
| `EM_DESENVOLVIMENTO` | Em desenvolvimento | `IN_PROGRESS`, "Em curso" | Atribuído a uma equipa; a **primeira** passagem **arranca o Cycle Time** |
| `CONCLUIDA` | Concluída | `DONE` | Fecha o Lead Time e o Cycle Time |

Transições permitidas: `EM_ANALISE` → `APROVADO` ou `REJEITADO` (a PO ou o Scrum Master, uma vez); `APROVADO` → `EM_DESENVOLVIMENTO` (a PO atribui a uma equipa) → `CONCLUIDA` (o developer atribuído conclui). A PO pode desfazer a atribuição (`EM_DESENVOLVIMENTO` → `APROVADO`). Todas existem no código e cada uma fica em `state_transition_logs` (em memória, numa lista com o mesmo formato). No diagrama de classes o `status` é a enumeração `FeatureStatus`.

## 5. Casos de uso, serviços e endpoints

| Caso de uso | Caso de uso (Clean Arch.) · serviço | Endpoint | Tabela | Estado no código |
|---|---|---|---|---|
| Conta | `RegisterUser`, `LoginUser`, `PasswordReset` · Autenticação | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` | `users`, `password_resets`, `revoked_tokens` | implementado |
| Administração (UC9) | `ListUsers`, `ChangeUserRole` | `GET /api/admin/users`, `PATCH /api/admin/users/:id/role` (só o Administrador) | `users` | implementado |
| UC1 (US2) | `SubmitFeature` · Feature & Voting | `GET`, `POST /api/features` (corpo com categoria e tags) | `features`, `state_transition_logs` | implementado |
| UC2 (US1) | `PrioritizeBacklogAI` · AI Orchestrator | `POST /api/backlog/ai-prioritize` (corpo `apply`: `false` só sugere, `true` ou sem corpo grava) e `PATCH /api/features/:id/priority` (a PO fixa a prioridade à mão; a IA já não a recalcula) | `features` (pontuação, impacto, esforço, `manual_priority`), `priority_adjustments` | implementado (síncrono) |
| Decisão (R1) | `ReviewFeature` · Feature & Voting | `PATCH /api/features/:id/status` (corpo `status` e, ao rejeitar, `reason`; PO ou Scrum Master) | `features`, `state_transition_logs` | implementado |
| UC3 (US3) | Roadmap & Milestone (equipas) | `POST /api/features/:id/assignment` (equipa, sprint e developer), `GET, POST /api/teams`, `GET, POST /api/sprints`, `GET /api/developers` | `teams`, `team_members`, `sprints`, `features` (`team_id`, `sprint_id`, `assignee_id`) | implementado |
| UC4 (US4) | Roadmap & Milestone (grafo) | `GET /api/roadmap?sprintId`, `POST /api/features/:id/dependencies`, `DELETE /api/features/:id/dependencies/:dependsOnId` | `feature_dependencies` | implementado |
| UC5 (US5) | `VoteFeature` · Feature & Voting | `POST /api/features/:id/votes` | `votes` | implementado |
| UC6 (US6) | `GetMetrics` · Agile Metrics Engine | `GET /api/metrics?teamId&sprintId` (a exportação em CSV e em PDF é feita no ecrã) | `state_transition_logs` (lido com `listTransitions()`), `features`, `teams`, `milestones` | implementado |
| UC7 (US7) | `AddComment`, `ListComments`, `ListPeople`, `GetPerson` · Collaboration | `GET`, `POST /api/features/:id/comments`, `GET /api/users` (nomes para o `@`) e `GET /api/users/:id` (perfil) | `comments` (com as menções) | implementado |
| UC8 (US8) | `CreateMilestone`, `ListMilestones`, `AssignFeatureToMilestone` · Roadmap & Milestone | `GET`, `POST /api/milestones`, `POST /api/milestones/:id/features`, `DELETE /api/milestones/:id/features/:featureId`, `PUT` e `DELETE /api/milestones/:id` (`UpdateMilestone`, `DeleteMilestone`; só se apaga sem pedidos) | `milestones`, `features.milestone_id` | implementado |
| Editar pedido (UC10) | `EditFeature`, `ListFeatureVersions` · Feature & Voting | `PUT /api/features/:id` (Customer ou PO; `?confirm=true` para avançar com um título duplicado) e `GET /api/features/:id/versions` | `features`, `feature_versions` | implementado |
| Notificações | `Notifier` · Notification Service | `GET /api/notifications` e `POST /api/notifications/:id/read` (criam-se ao submeter, ao decidir, ao editar, ao atribuir e ao comentar ou mencionar) | `notifications` | implementado (email por SMTP, ou na consola sem SMTP) |

Notas: o desenho previa `ManageMilestones` e `PATCH /api/features/:id/milestone`; no código o caso de uso ficou dividido em três e a associação parte da milestone. A tabela dos comentários chama-se `comments` (no desenho, `Task_Comments`).

## 6. Fluxo de dados crítico (do pedido ao roadmap)

1. **Submissão e votação (C2, C5):** a Helena (P2) submete "Modo Escuro" no portal mobile (`POST /api/features`). O Feature & Voting Service valida, grava com o estado `EM_ANALISE` e regista o instante inicial (início do Lead Time). O Notification Service envia a confirmação. Outros clientes votam (`POST /api/features/:id/votes`); um voto por utilizador, votar outra vez retira-o e ninguém vota no próprio pedido.
2. **Priorização com IA (C1):** a Sofia (P1) aciona `POST /api/backlog/ai-prioritize`. O orquestrador recolhe os pedidos pendentes e os votos, obtém impacto e esforço da LLM API e grava a pontuação. *Duas fases:* o cálculo corre só quando a PO carrega no botão; o cálculo automático na submissão, que o diagrama de atividades mostra, ficou como atalho consciente (secção 7).
3. **Decisão, alocação e milestone (C3, C8):** a PO (ou o Scrum Master) aprova ou rejeita (`PATCH /api/features/:id/status`). Uma funcionalidade `APROVADO` associa-se a uma milestone e atribui-se a uma equipa (`EM_DESENVOLVIMENTO`, início do Cycle Time). A ordem das duas ações é indiferente: a milestone aceita pedidos `APROVADO`, `EM_DESENVOLVIMENTO` e `CONCLUIDA`.
4. **Execução e métricas (C4, C6, C7):** o Tiago (P3) vê as dependências (`GET /api/roadmap`) e comenta com a PO (`POST /api/features/:id/comments`). Quando o pedido passa a `CONCLUIDA`, `state_transition_logs` regista o fecho e o Agile Metrics Engine atualiza os gráficos do **Scrum Master** (P4).

## 7. Desenho vs implementação (atalhos conscientes)

| Desenho | No código (Sprint 5) | Para ficar como o desenho |
|---|---|---|
| IA assíncrona, num worker, com uma LLM API | `HeuristicEstimator`: impacto e esforço fixos por categoria; corre dentro do pedido; a PO vê a sugestão e só a grava ao carregar em "Aplicar" | Chamar a LLM API a partir de um worker; o ciclo é sequencial de propósito. |
| Editor drag-and-drop de milestones | Arrastar e largar entre colunas, ou escolher a funcionalidade e depois a milestone | Já está. |
| Autenticação com login | Login real (`/api/auth`): palavra-passe com scrypt, JWT de 8 horas num cookie `HttpOnly` e `SameSite=Strict`, que o JavaScript não lê; "Sair" anula o token no servidor. O registo cria sempre um Cliente e o **Administrador** atribui os outros perfis. Há limite de tentativas (429) e recuperação da palavra-passe por email (ligação de uso único, válida uma hora). Os tokens de desenvolvimento (`ENABLE_DEV_TOKENS`) ficam só para testes e vêm desligados. | Já está. Os contadores dos limites são em memória e perdem-se ao reiniciar. |
| Notification Service | Guarda a notificação e chama um `EmailSender`: `SmtpEmailSender` com `SMTP_HOST` configurado, ou `LogEmailSender` (escreve na consola), sem ele. Notificam a submissão, a decisão, a atribuição (US3 CA3), os comentários e as menções (US7 CA2). | Já está; para a demonstração basta a consola. |
| Equipas, dependências, métricas | Existem: US3, US4 e US6 (as 7 métricas, a partir do histórico de estados). | Já está. |
| Persistência PostgreSQL | repositórios em memória (sem `DATABASE_URL`) ou PostgreSQL, com os mesmos métodos | Já está; o esquema é o do José Baltazar, adaptado. |
| Controlo no arranque | `src/startupChecks.js`: com a API exposta fora de `127.0.0.1` (`HOST`) ou com `NODE_ENV=production`, recusa arrancar se `SEED_DEMO_USERS` ou `ENABLE_DEV_TOKENS` estiverem ligados. O `JWT_SECRET` é verificado em `src/jwtSecret.js` (obrigatório e forte em produção). | Já está. |

## 8. Implantação

A secção 6 do documento do Sprint 2 (implantação cloud-native: CDN e web tier, contentores, PostgreSQL primário com réplica, LLM Provider) **mantém-se**. Em desenvolvimento, o `docker-compose.yml` arranca só o PostgreSQL.

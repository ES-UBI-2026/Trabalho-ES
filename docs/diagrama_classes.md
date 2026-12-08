# Diagrama de classes (versão revista, Sprint 4)

Esta versão corrige as lacunas que a comparação com os casos de uso, os critérios de aceitação e a arquitetura mostrou na versão entregue no Jira. As classes e as operações continuam a vir dos casos de uso; o que mudou está na tabela no fim.

**Como obter a imagem:** abre https://mermaid.live, cola o código de um dos dois diagramas (o do domínio, logo a seguir, ou o dos casos de uso e repositórios, mais abaixo) e usa *Actions → PNG*. Também renderiza no GitHub.

```mermaid
classDiagram
    direction TB

    class User {
        <<abstract>>
        -id: String
        -name: String
        -email: String
        -passwordHash: String
        +login() void
        +logout() void
        +commentOnFeature(f: FeatureRequest, text: String) Comment
    }
    note for User "O Customer não comenta: o controlo de acesso por perfil recusa (403)."
    class Customer {
        +submitFeatureRequest(title: String, description: String, category: FeatureCategory, tags: FeatureTag[]) FeatureRequest
        +voteOnFeature(f: FeatureRequest) Vote
    }
    class ProductOwner {
        +generateAIPriority() void
        +reviewFeature(f: FeatureRequest, decision: FeatureStatus, reason: String) void
        +assignFeature(f: FeatureRequest, t: Team) void
    }
    class SoftwareDeveloper {
        +viewDependencies(s: SprintBacklog) void
    }
    class ScrumMaster {
        +viewMetrics(t: Team, period: String) Metrics
    }

    class ProductBacklog {
        +prioritizeFeatures() void
    }
    class SprintBacklog {
        -sprintNumber: Int
        +addFeature(f: FeatureRequest) void
    }
    class Roadmap {
        +addMilestone(title: String, releaseDate: Date) Milestone
    }
    class Milestone {
        -title: String
        -releaseDate: Date
        +linkFeature(f: FeatureRequest) void
        +progress() Int
    }
    class Team {
        -name: String
        -capacity: Int
        +hasCapacityFor(f: FeatureRequest) Boolean
    }

    class FeatureRequest {
        -id: String
        -title: String
        -description: String
        -category: FeatureCategory
        -tags: FeatureTag[]
        -status: FeatureStatus
        -decisionNote: String
        -priorityScore: Int
        -impact: Int
        -effort: Int
        -createdAt: Date
        -startedAt: Date
        -completedAt: Date
        +calculateImpact() Int
        +updateStatus(s: FeatureStatus) void
        +addDependency(f: FeatureRequest) void
    }
    class Vote {
        -createdAt: Date
    }
    note for Vote "O par (Customer, FeatureRequest) é único: é isso que impede o voto duplicado."
    class Comment {
        -text: String
        -createdAt: Date
    }
    class StateTransition {
        -fromState: FeatureStatus
        -toState: FeatureStatus
        -changedAt: Date
    }
    class Metrics {
        -periodStart: Date
        -periodEnd: Date
        -avgLeadTime: Float
        -avgCycleTime: Float
        -throughput: Int
    }
    class Notification {
        -message: String
        -channel: String
        -createdAt: Date
    }

    class FeatureStatus {
        <<enumeration>>
        EM_ANALISE
        APROVADO
        REJEITADO
        EM_DESENVOLVIMENTO
        CONCLUIDA
    }
    class FeatureCategory {
        <<enumeration>>
        INTERFACE
        SECURITY
        INTEGRATIONS
        REPORTS
    }
    class FeatureTag {
        <<enumeration>>
        UI
        ACCESSIBILITY
        MOBILE
        PERFORMANCE
    }

    User <|-- Customer
    User <|-- ProductOwner
    User <|-- SoftwareDeveloper
    User <|-- ScrumMaster

    ProductOwner "1" -- "1" Roadmap : owns
    ProductOwner "1" -- "1" ProductBacklog : manages
    ProductOwner "1" -- "0..*" SprintBacklog : plans
    Roadmap "1" *-- "0..*" Milestone : contains
    ProductBacklog "1" o-- "0..*" FeatureRequest : holds
    Milestone "0..1" -- "0..*" FeatureRequest : delivers
    SprintBacklog "0..1" -- "0..*" FeatureRequest : scheduled in

    Team "1" -- "0..*" SprintBacklog : owns
    Team "0..1" -- "0..*" FeatureRequest : assigned to
    Team "1" o-- "1..*" SoftwareDeveloper : has member
    SoftwareDeveloper "0..*" -- "0..*" FeatureRequest : assigned to
    ScrumMaster "1" -- "1..*" Team : facilitates
    ScrumMaster "1" -- "0..*" Metrics : views
    Team "1" -- "0..*" Metrics : measured by
    Metrics ..> StateTransition : computed from

    Customer "1" -- "0..*" FeatureRequest : submits
    Customer "1" -- "0..*" Vote : casts
    FeatureRequest "1" -- "0..*" Vote : receives
    FeatureRequest "0..*" -- "0..*" FeatureRequest : depends on
    FeatureRequest "1" *-- "0..*" Comment : has
    User "1" -- "0..*" Comment : writes
    FeatureRequest "1" *-- "0..*" StateTransition : logs
    User "1" -- "0..*" Notification : receives
    FeatureRequest "1" -- "0..*" Notification : triggers

    FeatureRequest ..> FeatureStatus : uses
    FeatureRequest ..> FeatureCategory : uses
    FeatureRequest ..> FeatureTag : uses
```

## Casos de uso e repositórios (o que os diagramas de sequência mostram)

Os diagramas de sequência (UC1, UC2 e UC5) têm como participantes classes que não são do domínio: os casos de uso, o repositório e o estimador. Por isso este segundo diagrama mostra a camada de aplicação e a infraestrutura **como estão no código**, e a ligação ao domínio (`FeatureRequest`).

```mermaid
classDiagram
    direction LR

    class SubmitFeature {
        <<caso_de_uso>>
        +execute(pedido, confirmDuplicate) FeatureRequest
    }
    class VoteFeature {
        <<caso_de_uso>>
        +execute(featureId, userId) votos e voted
    }
    class ReviewFeature {
        <<caso_de_uso>>
        +execute(featureId, status, reason) FeatureRequest
    }
    class ListFeatures {
        <<caso_de_uso>>
        +execute(userId) FeatureRequest[]
    }
    class PrioritizeBacklogAI {
        <<caso_de_uso>>
        +execute(apply) ordem sugerida
    }
    class HeuristicEstimator {
        <<infraestrutura>>
        +estimate(pedido) impacto e esforço
    }
    class calculatePriorityScore {
        <<função_do_domínio>>
        +calculatePriorityScore(impact, effort, votes) int
    }
    class FeatureRepository {
        <<contrato_implícito>>
        +add(pedido)
        +list()
        +findById(id)
        +updateScores(pontuações)
        +updateStatus(id, status, decisionNote)
        +setMilestone(featureId, milestoneId)
        +hasVoted(featureId, userId)
        +addVote(featureId, userId)
        +removeVote(featureId, userId)
        +countVotes(featureId)
        +countVotesByFeature()
        +votedFeatureIds(userId)
    }
    class PostgresFeatureRepository {
        <<infraestrutura>>
    }
    class InMemoryFeatureRepository {
        <<infraestrutura>>
    }
    class FeatureRequest

    SubmitFeature ..> FeatureRepository : list, add
    VoteFeature ..> FeatureRepository : findById, hasVoted, addVote, removeVote, countVotes
    ReviewFeature ..> FeatureRepository : findById, updateStatus
    ListFeatures ..> FeatureRepository : list, countVotesByFeature, votedFeatureIds
    PrioritizeBacklogAI ..> FeatureRepository : list, countVotesByFeature, updateScores
    PrioritizeBacklogAI ..> HeuristicEstimator : estimate
    PrioritizeBacklogAI ..> calculatePriorityScore : usa
    PostgresFeatureRepository ..|> FeatureRepository
    InMemoryFeatureRepository ..|> FeatureRepository
    FeatureRepository ..> FeatureRequest : guarda
```

- **O repositório é um contrato implícito.** O JavaScript não tem interfaces: `FeatureRepository` não existe como ficheiro, mas `PostgresFeatureRepository` e `InMemoryFeatureRepository` têm exatamente os mesmos métodos. Sem `DATABASE_URL` a API usa o segundo, o que permite correr os testes sem base de dados.
- **A "IA" é o `HeuristicEstimator`:** dá impacto e esforço fixos por categoria (Interface 70/3, Segurança 80/5, Integrações 80/8, Relatórios 50/5). A pontuação sai de `calculatePriorityScore`, que está no domínio.
- **Os restantes casos de uso** seguem o mesmo padrão e não estão no diagrama para não o encher:

| Casos de uso | Repositórios que usam | História |
|---|---|---|
| `CreateMilestone`, `ListMilestones`, `AssignFeatureToMilestone` | `MilestoneRepository` (`add`, `list`, `findById`); os dois últimos usam também o `FeatureRepository` | US8 |
| `AddComment`, `ListComments` | `CommentRepository` (`add`, `listByFeature`) e o `FeatureRepository` (`findById`) | US7 |
| `RegisterUser`, `LoginUser` | `UserRepository` (`add`, `findByEmail`, `findById`) e o gerador de hashes (scrypt) | contas |

> **Sem exceções à regra de dependência:** nenhum caso de uso importa da camada `infrastructure`. O gerador de hashes (`{ hash, verify }`) e o repositório de anexos entram pelo construtor de `RegisterUser`, `LoginUser`, `PasswordReset` e `SubmitFeature`, e são ligados em `app.js`. O teste `backend/test/architecture.test.js` garante-o.

## O que mudou face à versão do Jira

| # | Lacuna | Como ficou |
|---|---|---|
| 1 | **Vote** não era uma classe (só uma associação muitos-para-muitos) | `Customer` 1 — 0..* `Vote` 0..* — 1 `FeatureRequest`. No código é a tabela `votes`, com chave primária `(feature_id, user_id)`. |
| 2 | **`Team`–`SprintBacklog`**: a sprint só pertencia à PO | `Team` 1 — 0..* `SprintBacklog` (*owns*). A PO continua a planear (*plans*). |
| 3 | **Ator das métricas**: a US6 e os critérios diziam Product Owner | `ScrumMaster` 1 — 0..* `Metrics` (*views*) e `Team` 1 — 0..* `Metrics`. A PO **não** está ligada às métricas (ver a decisão abaixo). |
| 4 | Sem equipas | `Team` (nome, capacidade): `Team` *has member* `SoftwareDeveloper`, `FeatureRequest` *assigned to* `Team`, `ScrumMaster` *facilitates* `Team`. |
| 5 | Sem dependências (UC4) | Associação reflexiva `FeatureRequest` 0..* *depends on* 0..* e a operação `addDependency()`. |
| 6 | Só o developer escrevia `Comment` | `User` 1 — 0..* `Comment` (*writes*): a PO também comenta, como no cenário C7. |
| 7 | `status` era `String`, sem datas | Enumeração `FeatureStatus` (5 valores) e `createdAt`, `startedAt`, `completedAt`. |
| 8 | Sem histórico de estados | `StateTransition` (de, para, quando): é a base do Lead Time e do Cycle Time. No código é `state_transition_logs`. |
| 9 | Sem notificações | `Notification`: `User` *receives* e `FeatureRequest` *triggers*. |
| 10 | Rótulos em português misturados ("depende em") | Todos os rótulos em inglês, como nos slides ("owns", "contains"). |
| 11 | Faltava a decisão aprovar/rejeitar | `ProductOwner.reviewFeature()`, que é o passo "Classificar Estado" do diagrama de atividades e já está implementado. |
| 12 | Categoria "ideia, melhoria ou bug" | Enumerações `FeatureCategory` (Interface, Segurança, Integrações, Relatórios) e `FeatureTag` (UI, Acessibilidade, Mobile, Desempenho), como no ecrã M2 do protótipo. |
| 13 | Rejeição sem motivo | `FeatureRequest.decisionNote`: o motivo que a PO escreve, que o cliente vê em "Os meus pedidos" (M11). |
| 14 | Contas sem palavra-passe | `User.passwordHash` (scrypt). O registo e o login existem no código (ecrãs "Criar conta" e "Entrar"). |
| 15 | Os diagramas de sequência usam casos de uso e repositórios que o diagrama de classes não tinha | Segundo diagrama, **Casos de uso e repositórios**: `SubmitFeature`, `VoteFeature`, `ReviewFeature`, `ListFeatures`, `PrioritizeBacklogAI`, `HeuristicEstimator`, `calculatePriorityScore` e o contrato `FeatureRepository` com as suas duas implementações. |

### Decisão a confirmar com a equipa: quem vê as métricas

A especificação revista (personas, cenários e histórias) põe a US6 no **Scrum Master**, e o UC6 e os wireframes também. Só os critérios de aceitação e a arquitetura diziam Product Owner, e já foram corrigidos (ver `criterios_aceitacao.md` e `arquitetura.md`). Por isso o diagrama liga as métricas ao `ScrumMaster`. Se a equipa quiser que a PO também as veja, acrescenta-se `ProductOwner` 1 — 0..* `Metrics` (*views*).

## Cardinalidades (as que mudaram ou são novas)

| Associação | Cardinalidade | Porquê |
|---|---|---|
| `Team` *owns* `SprintBacklog` | 1 — 0..* | Cada sprint backlog pertence a uma equipa; uma equipa tem vários sprints. |
| `Team` *assigned to* `FeatureRequest` | 0..1 — 0..* | Uma funcionalidade vai para no máximo uma equipa. |
| `Team` ◇ *has member* `SoftwareDeveloper` | 1 — 1..* | Agregação: o developer existe sem a equipa. |
| `ScrumMaster` *facilitates* `Team` | 1 — 1..* | Um Scrum Master acompanha uma ou mais equipas. |
| `ScrumMaster` *views* `Metrics` | 1 — 0..* | Pode ainda não ter gerado nenhum relatório. |
| `Customer` *casts* `Vote` / `FeatureRequest` *receives* `Vote` | 1 — 0..* e 1 — 0..* | `Vote` resolve o muitos-para-muitos. O par é único. |
| `FeatureRequest` *depends on* `FeatureRequest` | 0..* — 0..* | Um pedido pode depender de vários e vários podem depender dele. |
| `User` *writes* `Comment` | 1 — 0..* | Cada comentário tem exatamente um autor. |
| `FeatureRequest` ◆ *logs* `StateTransition` | 1 — 0..* | Composição: o histórico morre com o pedido. |

## Correspondência com o código

| Classe | No código | Estado |
|---|---|---|
| `User` e os quatro perfis | `domain/User.js`; tabela `users`; `RegisterUser`, `LoginUser` | implementado (o registo cria sempre um Cliente) |
| `FeatureRequest`, `FeatureStatus`, `FeatureCategory`, `FeatureTag` | `domain/FeatureRequest.js`, `enums.js`; tabela `features` | implementado (sem `addDependency`) |
| `Vote` | tabela `votes`; `VoteFeature` | implementado |
| `StateTransition` | tabela `state_transition_logs` com PostgreSQL; em memória, uma lista com o mesmo formato. Escrita ao criar o pedido e a cada mudança de estado, lida por `listTransitions()` | implementado (é a base das métricas) |
| `Milestone`, `Roadmap` | `domain/Milestone.js`; tabela `milestones`; `CreateMilestone`, `ListMilestones`, `AssignFeatureToMilestone` | implementado (o `Roadmap` é implícito: há um só) |
| `Comment` | `domain/Comment.js`; tabela `comments`; `AddComment`, `ListComments` | implementado |
| `ProductOwner.generateAIPriority`, `reviewFeature` | `PrioritizeBacklogAI`, `ReviewFeature` | implementado |
| `FeatureRepository` (contrato implícito) | `InMemoryFeatureRepository`, `PostgresFeatureRepository` (mesmos 24 métodos); não existe como ficheiro | implementado |
| `HeuristicEstimator`, `calculatePriorityScore` | `infrastructure/ai/HeuristicEstimator.js`, `domain/priorityScore.js` | implementado |
| `Team`, `SprintBacklog`, `Notification`, dependências | `domain/Planning.js` (`createTeam`, `createSprint`, `createNotification`); `AssignFeatureToTeam`, `AddDependency`, `GetRoadmap`, `Notifier`; tabelas `teams`, `team_members`, `sprints`, `feature_dependencies`, `notifications` | implementado (o "SprintBacklog" é o sprint e os pedidos que lhe foram atribuídos) |
| `FeatureVersion` | tabela `feature_versions`; `EditFeature`, `ListFeatureVersions`; repositório `updateFeature`, `listVersions` | implementado (entra na versão final do diagrama) |
| `Metrics` | `GetMetrics` (calculado em cada pedido, sem tabela, a partir do histórico de estados) | implementado (as 7 métricas, com filtros por equipa e sprint) |

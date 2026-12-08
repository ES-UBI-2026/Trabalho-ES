# Diagramas de sequência (Sprint 4)

Os três diagramas de sequência estão em PlantUML, com o PNG ao lado, na pasta [uml/](uml/). Foram revistos contra o código (rotas, casos de uso, repositórios, códigos HTTP e o que o ecrã mostra) e mostram **o que a aplicação faz hoje**, só com o essencial, como pedem os slides da aula (T07):

| Diagrama | Caso de uso · história · cenário | Ficheiros |
|---|---|---|
| Submeter pedido | UC1 · US2 · C2 | [seq_UC1_submeter.puml](uml/seq_UC1_submeter.puml), [PNG](uml/seq_UC1_submeter.png) |
| Votar / retirar voto | UC5 · US5 · C5 | [seq_UC5_votar.puml](uml/seq_UC5_votar.puml), [PNG](uml/seq_UC5_votar.png) |
| Sugerir e aplicar a ordem do backlog (IA heurística) | UC2 · US1 · C1 | [seq_UC2_priorizar_ia.puml](uml/seq_UC2_priorizar_ia.puml), [PNG](uml/seq_UC2_priorizar_ia.png) |

**Como obter a imagem outra vez:** abre o `.puml`, cola o código em https://www.plantuml.com/plantuml/uml e descarrega o PNG.

## O que mostram

- **Camadas:** React → API (JWT e perfis) → caso de uso → repositório (PostgreSQL ou memória). O caso de uso só conhece os métodos do repositório (`add`, `list`, `findById`…), que são os mesmos no `PostgresFeatureRepository` e no `InMemoryFeatureRepository` (usado quando não há `DATABASE_URL`). Como o JavaScript não tem interfaces, este contrato é implícito.
- **Submeter:** só o Customer (403 nos outros). Valida no servidor (400), compara o título normalizado com os existentes (409 `DUPLICATE`) e, se o cliente avançar, repete com `?confirm=true`. Ao criar, grava o pedido em `EM_ANALISE` (com PostgreSQL regista também a transição `NULL → EM_ANALISE`, que o diagrama não desenha).
- **Votar:** só o Customer. Pedido inexistente dá 404; pedido rejeitado ou submetido pelo próprio cliente dá 409 `INVALID_STATE`; nos três casos o ecrã diz apenas "Não foi possível registar o voto". Nos outros, `hasVoted` decide entre `addVote` e `removeVote`, e `countVotes` devolve o total (`count(*)` na tabela `votes`).
- **Sugerir e aplicar:** o mesmo endpoint (`POST /api/backlog/ai-prioritize`) com `apply: false` (só sugere, nada é gravado) ou `apply: true` (grava com `updateScores`). A pontuação sai de `calculatePriorityScore(impacto, esforço, votos)`; o impacto e o esforço vêm do que a PO já definiu ou do `HeuristicEstimator`.

## O que não está desenhado

- **Notificação de confirmação ao submeter:** existe (o `SubmitFeature` chama o `Notifier`, que guarda a notificação e a envia por email com o `SmtpEmailSender`, ou a escreve na consola sem SMTP). Não está no diagrama de submeter para o manter só com o essencial; acontece depois de gravar e uma falha não desfaz a submissão.
- **LLM API e worker assíncrono:** não existem. A "IA" é uma heurística dentro do backend (`HeuristicEstimator`), um atalho consciente descrito em `arquitetura.md` (secção 7). O desenho original previa a LLM e o worker; os diagramas anteriores (em Mermaid) mostravam-nos, e foram substituídos por estes.

*Critérios cobertos: US2 CA1, CA2 e CA3; US5 CA1, CA2, CA3 e CA4; US1 CA1 e CA2.*

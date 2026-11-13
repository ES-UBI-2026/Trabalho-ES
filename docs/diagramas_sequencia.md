# Diagramas de sequência (Sprint 4) — rascunho em Mermaid

**Como obter a imagem:** abre https://mermaid.live, cola o código de um diagrama e usa *Actions → PNG* (ou SVG). Também renderizam no GitHub, se colares o bloco num `.md` do repositório. Guarda o PNG em `docs/uml/` e liga-o no Jira (quadro "Artifacts").

**Formato dos slides (T07):** atores primários à esquerda, sistemas externos (atores secundários) à direita, linhas de vida verticais, barras de ativação, mensagens numeradas de cima para baixo, retornos a tracejado e um fragmento `alt` para as condições. Os três diagramas abaixo seguem isso. Cada um corresponde a **um cenário**, como os slides pedem.

**Alinhamento com o resto:** os nomes dos casos de uso (`SubmitFeature`, `VoteFeature`, `PrioritizeBacklogAI`), os endpoints e os estados vêm do documento de arquitetura; as condições do `alt` vêm dos critérios de aceitação. Revê os nomes das mensagens com a equipa antes de entregar.

---

## 1. Submeter um pedido (UC1 · US2 · C2)

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    participant UI as React SPA<br/>(Portal do Cliente)
    participant API as API REST<br/>(Controller + JWT/RBAC)
    participant UC as SubmitFeature<br/>(caso de uso)
    participant DB as PostgreSQL
    box rgb(240,230,255) Sistemas externos
    participant EM as Email Service
    end

    C->>UI: preencher e submeter pedido (título, descrição, categoria e tags)
    activate UI
    UI->>API: POST /api/features (JWT)
    activate API
    API->>API: validar sessão e perfil
    API->>UC: execute(título, descrição, categoria, tags)
    activate UC
    alt dados válidos
        UC->>DB: guardar FeatureRequest (estado EM_ANALISE, createdAt)
        activate DB
        DB-->>UC: pedido guardado (id)
        deactivate DB
        UC-)EM: enviar confirmação ao cliente
        UC-->>API: pedido criado
        API-->>UI: 201 Created
        UI-->>C: mostrar "Pedido enviado"
    else título ou descrição em falta
        UC-->>API: erro de validação
        API-->>UI: 400 Bad Request
        UI-->>C: mostrar mensagem de erro
    end
    deactivate UC
    deactivate API
    deactivate UI
```

*Critérios cobertos: US2 CA1 (submissão válida) e CA2 (dados em falta). O envio de confirmação por email mostra que falta um serviço de notificações na arquitetura.*

---

## 2. Votar numa funcionalidade (UC5 · US5 · C5)

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    participant UI as React SPA<br/>(Portal do Cliente)
    participant API as API REST<br/>(Controller + JWT/RBAC)
    participant UC as VoteFeature<br/>(caso de uso)
    participant DB as PostgreSQL

    C->>UI: tocar no botão de votar
    activate UI
    UI->>API: POST /api/features/:id/votes (JWT)
    activate API
    API->>UC: execute(utilizadorId, funcionalidadeId)
    activate UC
    UC->>DB: existe voto deste utilizador?
    activate DB
    DB-->>UC: sim ou não
    deactivate DB
    alt ainda não votou
        UC->>DB: guardar voto e incrementar contador
    else já votou
        UC->>DB: apagar voto e decrementar contador
    end
    DB-->>UC: contador atualizado
    UC-->>API: total de votos e estado do voto
    deactivate UC
    API-->>UI: 200 OK
    deactivate API
    UI-->>C: atualizar contador e botão
    deactivate UI
```

*Critérios cobertos: US5 CA1 (voto registado) e CA2 (remoção ao clicar de novo).*

---

## 3. Priorizar o backlog com IA (UC2 · US1 · C1)

Como no protótipo (M1), a IA **sugere** uma ordem e a PO decide: só ao carregar em "Aplicar" é que a ordem fica gravada.

```mermaid
sequenceDiagram
    autonumber
    actor PO as Product Owner
    participant UI as React SPA<br/>(Backlog da PO)
    participant API as API REST<br/>(Controller + JWT/RBAC)
    participant UC as PrioritizeBacklogAI<br/>(caso de uso)
    participant DB as PostgreSQL
    box rgb(240,230,255) Sistemas externos
    participant LLM as LLM API
    end

    PO->>UI: acionar "Sugerir ordem"
    activate UI
    UI->>API: POST /api/backlog/ai-prioritize (apply=false, JWT, perfil PO)
    activate API
    API->>UC: execute(apply=false)
    activate UC
    UC->>DB: obter pedidos pendentes e votos
    DB-->>UC: lista de pedidos
    alt backlog sem pedidos pendentes
        UC-->>API: sem dados suficientes
        API-->>UI: 200 OK (mensagem informativa)
        UI-->>PO: mostrar "Sem dados suficientes para análise"
    else existem pedidos pendentes
        Note over UC,LLM: na arquitetura esta chamada corre num worker assíncrono
        UC->>LLM: analisar pedidos e votos (impacto e esforço)
        activate LLM
        LLM-->>UC: pontuações de impacto e esforço
        deactivate LLM
        UC-->>API: ordem sugerida (ainda sem gravar)
        API-->>UI: 200 OK (applied=false)
        UI-->>PO: mostrar a ordem sugerida, com as subidas e descidas, e "Ainda não foi aplicada"
    end
    deactivate UC
    deactivate API
    deactivate UI

    opt a PO decide sobre a sugestão
        alt Aplicar
            PO->>UI: carregar em "Aplicar"
            UI->>API: POST /api/backlog/ai-prioritize (apply=true)
            API->>UC: execute(apply=true)
            UC->>DB: guardar impacto, esforço e priorityScore de cada pedido
            UC-->>API: ordem aplicada
            API-->>UI: 200 OK (applied=true)
            UI-->>PO: mostrar o backlog reordenado
        else Descartar
            PO->>UI: carregar em "Descartar"
            UI-->>PO: deitar fora a sugestão (nada é gravado)
        end
    end
```

*Critérios cobertos: US1 CA1 (ordenação com sucesso, agora em duas etapas: sugerir e aplicar) e CA2 (backlog vazio). O ajuste manual (CA3) é um quarto diagrama, se houver tempo.*

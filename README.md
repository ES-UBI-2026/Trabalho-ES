# RoadFlow

Feature Request & Product Roadmap Management System (Engenharia de Software 2026/27, UBI).

## Estado (Sprint 4)

| História | Backend | Frontend | Testes |
|---|---|---|---|
| US2 Submeter pedido (UC1) | feito (CA1, CA2, CA3) | feito | sim |
| US5 Votar (UC5) | feito (CA1, CA2) | feito | sim |
| US1 Priorizar com IA (UC2) | feito (CA1, CA2) | feito (CA1, CA2) | sim |
| Aprovar ou rejeitar pedidos (passo das atividades) | feito | feito (no backlog da PO) | sim |
| US8 Milestones (UC8) | feito (CA1, CA2) | feito (CA1, CA2) | sim |
| US7 Comentários (UC7) | feito (CA1) | feito (CA1) | sim |
| US3, US4, US6 | por fazer | por fazer | |

Por fazer dentro das histórias feitas: anexo de ficheiro (US2 CA4), ajuste manual da prioridade (US1 CA3), menções com `@` (US7 CA2) e login real.

**Perfis:** o Customer submete e vota; a Product Owner vê o backlog, aprova ou rejeita, prioriza com IA, e gere as milestones; o developer vê as funcionalidades e comenta (a PO e o Scrum Master também comentam).

**Testes:** backend 93 a passar sem base de dados e 101 com o PostgreSQL ligado (os 8 de integração só correm com `TEST_DATABASE_URL`); frontend 42 a passar. A API com PostgreSQL foi verificada de ponta a ponta, e o fluxo completo (submeter, votar, aprovar, priorizar, milestone, comentários) foi percorrido na interface, com os dados a ficarem guardados na base de dados.

## Estrutura

```
backend/            Node + Express, Clean Architecture
  src/domain/         entidades e regras (FeatureRequest, prioridade, enums, erros)
  src/usecases/       SubmitFeature, VoteFeature, PrioritizeBacklogAI, ReviewFeature, milestones, comentários
  src/infrastructure/ repositórios (memória e PostgreSQL) e estimador de IA
  src/http/           rotas, JWT e perfis (RBAC)
  test/               testes (cada critério de aceitação vira um teste)
frontend/           React + Vite (um conjunto de ecrãs por perfil: Customer, Product Owner e developer)
docs/               cenários (formato da aula), casos de uso, diagramas de sequência (Mermaid) e refactoring
docker-compose.yml  PostgreSQL de desenvolvimento
```

## Correr

Dois terminais:

```bash
cd backend
npm install
cp .env.example .env      # JWT_SECRET e ENABLE_DEV_TOKENS (só desenvolvimento)
npm run dev               # API em http://localhost:3000
```

```bash
cd frontend
npm install
npm run dev               # http://localhost:5173 (o Vite reencaminha /api para a API)
```

Testes: `npm test` em cada pasta.

### Com PostgreSQL (opcional)

Sem `DATABASE_URL` a API guarda tudo em memória (perde os dados ao reiniciar). Para usar a base de dados:

```bash
docker compose up -d      # precisa do Docker Desktop a correr
```

Depois descomenta `DATABASE_URL` no `backend/.env`. Para correr os testes de PostgreSQL:

```powershell
$env:TEST_DATABASE_URL="postgres://roadflow_user:roadflow_password@localhost:5432/roadflow_db"; npm test
```

## Atalhos conscientes (marcados no código com `shortcut:`)

- **Sem login:** em desenvolvimento a app pede um token a `GET /api/dev/token` (só existe com `ENABLE_DEV_TOKENS=true`; o servidor recusa arrancar assim em produção).
- **IA simulada:** `HeuristicEstimator` dá impacto e esforço fixos por categoria; a fórmula de prioridade é real. Trocar por uma chamada à LLM API.
- **Títulos duplicados:** comparação por igualdade (sem maiúsculas, acentos e espaços extra).
- **Milestones:** a funcionalidade associa-se com uma lista de escolha, em vez de arrastar e largar como no wireframe M8.
- **Comentários:** o autor aparece pelo identificador (sem nome de perfil) e as menções com `@` ainda não são tratadas.

## Origem

A base de dados (esquema), a fórmula de prioridade e o `docker-compose` vêm do backend do José Baltazar; foram adaptados (autenticação e perfis, votos por utilizador, impacto e esforço calculados no servidor).

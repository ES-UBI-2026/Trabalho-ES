# RoadFlow

Feature Request & Product Roadmap Management System (Engenharia de Software 2026/27, UBI).

## Estado (Sprint 4)

A interface segue o protótipo final (14 ecrãs). A comparação ecrã a ecrã está em [docs/prototipo_vs_implementacao.md](docs/prototipo_vs_implementacao.md).

| História / ecrã | Backend | Frontend | Testes |
|---|---|---|---|
| Criar conta e Entrar | feito (palavra-passe com scrypt, JWT) | feito | sim |
| US2 Submeter pedido (UC1, M2) | feito (CA1, CA2, CA3; categoria e tags) | feito | sim |
| M11 Os meus pedidos | feito (estado, motivo da rejeição) | feito | sim |
| US5 Votar (UC5, M5) | feito (CA1, CA2) | feito | sim |
| US1 Priorizar com IA (UC2, M1) | feito (CA1, CA2; sugerir e aplicar) | feito | sim |
| Aprovar ou rejeitar pedidos (passo das atividades) | feito | feito (coluna "Ações" do M1) | sim |
| US8 Milestones (UC8, M8) | feito (CA1, CA2) | feito | sim |
| US7 Comentários (UC7, M7) | feito (CA1) | feito (parte do M7) | sim |
| US3 Sprint (M3), US4 Roadmap (M4), US6 Dashboard (M6) | por fazer | desenhados na sidebar, desativados | |

Por fazer dentro do que já existe: anexo de ficheiro (US2 CA4), ajuste manual da prioridade (US1 CA3), menções com `@` e notificações (US7 CA2), recuperar a palavra-passe, e do M7 o texto da história, a lista de critérios e as ligações.

**Perfis** (escolhidos ao criar a conta): o Cliente submete, vota e vê os seus pedidos, no telemóvel; a Product Owner vê o backlog, sugere e aplica a ordem, aprova ou rejeita e gere as milestones; o Developer e o Scrum Master veem o backlog e comentam (a Product Owner também comenta).

**Testes:** backend 117 a passar sem base de dados e 129 com o PostgreSQL ligado (os 12 de integração só correm com `TEST_DATABASE_URL`); frontend 85 a passar. A interface foi percorrida no browser com os quatro perfis e dados de exemplo.

## Estrutura

```
backend/            Node + Express, Clean Architecture
  src/domain/         entidades e regras (FeatureRequest, User, prioridade, enums, erros)
  src/usecases/       SubmitFeature, VoteFeature, PrioritizeBacklogAI, ReviewFeature, milestones, comentários, RegisterUser, LoginUser
  src/infrastructure/ repositórios (memória e PostgreSQL), estimador de IA e hash de palavras-passe
  src/http/           rotas, JWT e perfis (RBAC)
  test/               testes (cada critério de aceitação vira um teste)
frontend/           React + Vite (Entrar e Criar conta; telemóvel para o Customer, sidebar para os outros perfis)
docs/               protótipo vs implementação, casos de uso, cenários, critérios, classes, arquitetura, sequência (Mermaid) e refactoring
docker-compose.yml  PostgreSQL de desenvolvimento
```

## Correr

Dois terminais:

```bash
cd backend
npm install
cp .env.example .env      # JWT_SECRET, contas de demonstração e HOST (só desenvolvimento)
npm run dev               # API em http://127.0.0.1:3000
```

```bash
cd frontend
npm install
npm run dev               # http://localhost:5173 (o Vite reencaminha /api para a API)
```

Testes: `npm test` em cada pasta.

**Contas:** com `SEED_DEMO_USERS=true` (já vem no `.env.example`) a API cria as quatro personas do protótipo: `helena@roadflow.pt` (Cliente), `sofia@roadflow.pt` (Product Owner), `tiago@roadflow.pt` (Developer) e `ricardo@roadflow.pt` (Scrum Master). A palavra-passe é a de `DEMO_PASSWORD`, no `.env`. Também se pode criar uma conta nova no ecrã "Criar conta".

### Com PostgreSQL (opcional)

Sem `DATABASE_URL` a API guarda tudo em memória (perde os dados e as contas ao reiniciar). Para usar a base de dados:

```bash
docker compose up -d      # precisa do Docker Desktop a correr
```

Depois descomenta `DATABASE_URL` no `backend/.env`. Para correr os testes de PostgreSQL:

```powershell
$env:TEST_DATABASE_URL="postgres://roadflow_user:roadflow_password@localhost:5432/roadflow_db"; npm test
```

## Atalhos conscientes (marcados no código com `shortcut:`)

- **Perfil no registo:** quem cria a conta escolhe o perfil (como no protótipo). Num sistema real seria atribuído por um administrador.
- **Entrar sem limite de tentativas** nem recuperação da palavra-passe ("Esqueci-me da palavra-passe" aparece desativado).
- **API só local:** escuta em `127.0.0.1` (`HOST`); com o registo aberto, expô-la à rede deixaria qualquer pessoa criar uma conta de Product Owner.
- **IA simulada:** `HeuristicEstimator` dá impacto e esforço fixos por categoria; a fórmula de prioridade é real. Trocar por uma chamada à LLM API.
- **Títulos duplicados:** comparação por igualdade (sem maiúsculas, acentos e espaços extra).
- **Milestones:** escolhe-se a funcionalidade e depois a milestone, em vez de arrastar e largar.
- **Comentários:** o autor aparece pelo nome da conta; as menções com `@` ainda não são tratadas.
- **Tokens de desenvolvimento** (`GET /api/dev/token`, `ENABLE_DEV_TOKENS`): só para testes, vêm desligados e o servidor recusa arrancar com eles em produção.

## Origem

A base de dados (esquema), a fórmula de prioridade e o `docker-compose` vêm do backend do José Baltazar; foram adaptados (contas e perfis, votos por utilizador, impacto e esforço calculados no servidor).

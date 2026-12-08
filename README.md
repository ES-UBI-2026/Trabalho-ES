# RoadFlow

[![CI](https://github.com/ES-UBI-2026/Trabalho-ES/actions/workflows/ci.yml/badge.svg)](https://github.com/ES-UBI-2026/Trabalho-ES/actions/workflows/ci.yml)

Feature Request & Product Roadmap Management System (Engenharia de Software 2026/27, UBI).

**CI:** cada push para o `main` e cada pull request corre no GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)): no backend, `npm run lint` e os testes com um PostgreSQL 16 (os testes de base de dados também correm), com a cobertura do código no fim do registo; no frontend, `npm run lint`, `npm test` e `npm run build`.

## Estado (Sprint 5)

A interface segue o protótipo final (14 ecrãs). A comparação ecrã a ecrã está em [docs/prototipo_vs_implementacao.md](docs/prototipo_vs_implementacao.md).

| História / ecrã | Backend | Frontend | Testes |
|---|---|---|---|
| Criar conta e Entrar | feito (palavra-passe com scrypt, JWT) | feito | sim |
| US2 Submeter pedido (UC1, M2) | feito (CA1, CA2, CA3; categoria e tags) | feito | sim |
| M11 Os meus pedidos | feito (estado, motivo da rejeição) | feito | sim |
| Editar pedidos com versões (R3, UC10) | feito (o autor em análise; a PO menos em concluídos; histórico de versões; aviso a quem votou) | feito ("Editar" e "Histórico de versões") | sim |
| US5 Votar (UC5, M5) | feito (CA1 a CA4: rejeitados e o próprio pedido não aceitam votos) | feito | sim |
| US1 Priorizar com IA (UC2, M1) | feito (CA1, CA2, CA3; sugerir, aplicar e fixar a prioridade à mão) | feito | sim |
| Aprovar ou rejeitar pedidos (R1, passo das atividades) | feito (Product Owner e Scrum Master; o cliente é notificado) | feito (coluna "Ações" do M1) | sim |
| US8 Milestones (UC8, M8) | feito (CA1, CA2, CA3; pedidos Aprovados, Em desenvolvimento ou Concluídos; editar e apagar as vazias) | feito (arrastar e largar) | sim |
| US7 Comentários (UC7, M7) | feito (CA1, CA2: menções com `@`, ligação ao perfil e notificação) | feito (parte do M7) | sim |
| US6 Dashboard (UC6, M6) | feito (CA1 a CA4: as 7 métricas a partir do histórico de estados, exportar em CSV e PDF, filtros por equipa e sprint) | feito (só o Scrum Master) | sim |
| US3 Sprint (UC3, M3) | feito (CA1, CA2, CA3: equipas, sprints, capacidade em pontos e atribuição) | feito (só a Product Owner) | sim |
| US4 Roadmap (UC4, M4) | feito (CA1, CA2: dependências sem ciclos e filtro por sprint) | feito (diagrama com setas) | sim |
| Notificações (Notification Service) | feito (confirmação ao submeter, decisão, atribuição, comentários e menções; email por SMTP ou na consola) | feito (total por ler na sidebar; "Avisos" para o Cliente) | sim |
| UC9 Administração (perfis) | feito (só o Administrador) | feito (área "Administração") | sim |

Começar um pedido é a Product Owner atribuí-lo a uma equipa (passa a "Em desenvolvimento"); o developer atribuído conclui-o no detalhe do pedido. São estas datas que dão o Lead Time e o Cycle Time do Dashboard. O pedido aceita um anexo (PNG, JPEG, PDF ou texto, até 2 MB), guardado na base de dados. O Scrum Master também aprova e rejeita pedidos em análise (a ordem do backlog e a atribuição continuam só da Product Owner). A Product Owner também edita e apaga sprints e equipas (só os que não têm pedidos atribuídos), desfaz uma atribuição (o pedido volta a Aprovado), o detalhe do pedido tem história, critérios e ligações, e o Dashboard mostra a carga por equipa. A palavra-passe recupera-se por email (ligação de uso único, válida uma hora). Por fazer: nada dos critérios; o que ficou simplificado está em "Atalhos conscientes", mais abaixo.

**Perfis** (quem cria uma conta fica sempre Cliente; as contas dos outros perfis são as de demonstração): o Cliente submete, vota e vê os seus pedidos, no telemóvel (barra inferior) ou no computador (secções em cima); a Product Owner vê o backlog, sugere e aplica a ordem, fixa prioridades, aprova ou rejeita, gere as milestones e planeia o sprint (equipas e atribuição); o Developer vê o backlog (com o filtro "Os meus") e o Roadmap, comenta, liga as dependências e conclui os pedidos que lhe foram atribuídos; o Scrum Master vê o backlog, aprova ou rejeita, comenta e consulta o Dashboard (a Product Owner também comenta); o Administrador pode tudo e atribui os perfis. Todos os perfis da equipa têm Roadmap e Notificações.

**Testes** (a 8/12/2026): backend com 347 testes, 299 sem base de dados e mais 48 que só correm com o PostgreSQL (`TEST_DATABASE_URL`; no CI correm todos); frontend com 195. `npm run lint` passa nas duas pastas. Com a base de dados, os testes do backend cobrem 99,5% das linhas de `src/`. A interface foi percorrida no browser com os quatro perfis e dados de exemplo.

## Estrutura

```
backend/            Node + Express, Clean Architecture
  src/domain/         entidades e regras (FeatureRequest, User, prioridade, enums, erros)
  src/usecases/       SubmitFeature, VoteFeature, PrioritizeBacklogAI, ReviewFeature, equipas e sprints, milestones, comentários, métricas, notificações, contas e administração
  src/infrastructure/ repositórios (memória e PostgreSQL), estimador de IA, hash de palavras-passe e envio de email (SMTP ou consola)
  src/http/           rotas, JWT e perfis (RBAC)
  test/               testes (cada critério de aceitação vira um teste)
frontend/           React + Vite (Entrar e Criar conta; Customer no telemóvel e no computador, sidebar para os outros perfis)
docs/               protótipo vs implementação, casos de uso, cenários, critérios, classes, arquitetura, sequência (PlantUML, em docs/uml) e refactoring
.github/workflows/  CI (lint, testes e build)
docker-compose.yml  PostgreSQL de desenvolvimento
```

## Correr

Dois terminais:

```bash
cd backend
npm install
cp .env.example .env      # contas de demonstração e HOST (só desenvolvimento)
npm run dev               # API em http://127.0.0.1:3000
```

```bash
cd frontend
npm install
npm run dev               # http://localhost:5173 (o Vite reencaminha /api para a API)
```

Testes e lint, em cada pasta:

```bash
npm test
npm run lint
```

**Contas:** com `SEED_DEMO_USERS=true` (já vem no `.env.example`) a API cria as quatro personas do protótipo e uma conta de Administrador (`admin@roadflow.pt`): `helena@roadflow.pt` (Cliente), `sofia@roadflow.pt` (Product Owner), `tiago@roadflow.pt` (Developer) e `ricardo@roadflow.pt` (Scrum Master). O Administrador tem acesso a tudo e, na área "Administração", atribui o perfil de cada conta (quem cria conta fica sempre Cliente); a mudança vale logo. A palavra-passe é a de `DEMO_PASSWORD`, no `.env`. Também se pode criar uma conta nova no ecrã "Criar conta".

**Email e recuperação da palavra-passe:** em "Entrar", "Esqueci-me da palavra-passe" pede o email; se a conta existir, a API envia uma ligação (`/?reset=...`) que vale **uma vez e uma hora**, e a resposta é igual exista a conta ou não. Depois de repor, as sessões abertas antes deixam de valer. Para o email ser enviado a sério, defina no `backend/.env` o `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` e `SMTP_FROM` (e o `APP_URL`, o endereço da interface); as notificações passam a ir por email também. **Sem `SMTP_HOST`** o email escreve-se na consola da API, com a ligação, o que serve para a demonstração.

### Com PostgreSQL (opcional)

Sem `DATABASE_URL` a API guarda tudo em memória (perde os dados e as contas ao reiniciar). Para usar a base de dados:

```bash
docker compose up -d      # precisa do Docker Desktop a correr
```

Depois descomenta `DATABASE_URL` no `backend/.env`. Os testes de PostgreSQL usam outra base, a `roadflow_test`, no mesmo contentor, para não se misturarem com os dados da demonstração. O `docker compose` cria-a na primeira vez que o contentor arranca; num contentor criado antes, cria-a uma vez com `docker exec roadflow_db createdb -U roadflow_user roadflow_test`. Para correr os testes de PostgreSQL:

```powershell
$env:TEST_DATABASE_URL="postgres://roadflow_user:roadflow_password@localhost:5432/roadflow_test"; npm test
```

Ou, com o `TEST_DATABASE_URL` já no `backend/.env`: `npm run test:db` (nenhum teste fica saltado). Para ver também que linhas do código os testes percorrem: `npm run test:db:coverage` (ou `npm run test:coverage`, sem base de dados; precisam de Node 22.5 ou mais recente).

**Chaves estrangeiras (I-13):** os ids de utilizador (autor do pedido, developer atribuído, votos, membros das equipas, comentários, ajustes de prioridade, notificações e autor de cada versão) são UUID com chave estrangeira para `users(id)`: a base de dados recusa dados de uma conta que não existe. O passo está no fim do `schema.sql` e corre em cada arranque, numa base nova ou numa que já tinha dados. Se uma coluna tiver valores que não são contas (por exemplo, restos de testes antigos), fica como estava e a API avisa na consola ao arrancar (`PostgreSQL: I-13: ...`); depois de apagar esses dados, o arranque seguinte converte-a.

## Deploy (preparado, não implementado)

O projeto não está publicado num servidor: dentro do âmbito do trabalho, corre localmente. Está, no entanto, preparado para o deploy, que se faz só com configuração, sem alterar código:

- **Um só serviço:** a API serve também a interface compilada (`FRONTEND_DIST`), por isso basta um serviço Node (por exemplo no Render ou no Railway) e uma base PostgreSQL, sem CORS nem um segundo endereço.
- **Base de dados:** o `schema.sql` corre em cada arranque e cria ou atualiza as tabelas sozinho, incluindo as chaves estrangeiras (I-13); não há migrações para correr à mão.
- **Configuração por variáveis de ambiente**, nunca no Git.
- **Proteções no arranque** (`src/startupChecks.js`): em produção a API recusa arrancar com as contas de demonstração ou os tokens de desenvolvimento ligados, e exige um `JWT_SECRET` forte.
- **CI:** cada alteração à `main` já passou pelo lint, pelos testes com PostgreSQL e pelo build. Um job de deploy no `ci.yml`, só na `main`, seria o passo seguinte.

Passos, se um dia se fizer:

1. Criar uma base PostgreSQL no serviço escolhido e copiar o endereço de ligação.
2. Criar um serviço Node a partir deste repositório, com:
   - comando de build: `cd frontend && npm ci && npm run build && cd ../backend && npm ci`
   - comando de arranque: `cd backend && npm start`
3. Definir as variáveis de ambiente:

| Variável | Valor |
| --- | --- |
| `NODE_ENV` | `production` |
| `HOST` | `0.0.0.0` |
| `PORT` | a porta que o serviço indicar |
| `DATABASE_URL` | o endereço da base do passo 1 |
| `JWT_SECRET` | 32 ou mais caracteres aleatórios (ver `.env.example`) |
| `FRONTEND_DIST` | `../frontend/dist` |
| `TRUST_PROXY` | `1` (o serviço põe o HTTPS à frente) |
| `APP_URL` | o endereço público, para as ligações nos emails |
| `SEED_DEMO_USERS`, `ENABLE_DEV_TOKENS` | `false` (a API recusa arrancar com eles ligados) |
| `SMTP_*` | opcional, para enviar os emails a sério |

4. Criar a primeira conta no ecrã "Criar conta" (fica Cliente) e torná-la Administrador na base de dados, uma única vez: `UPDATE users SET role = 'ADMIN' WHERE email = '...';`. A partir daí, o Administrador atribui os perfis na área "Administração".

## Atalhos conscientes (marcados no código com `shortcut:`)

- **Perfil no registo:** quem cria a conta começa sempre como Cliente; o Administrador atribui os outros perfis.
- A recuperação da palavra-passe só chega ao email se configurar o SMTP (ver abaixo); sem isso, a ligação aparece na consola da API.
- **Sessão:** o JWT vai num cookie `HttpOnly` e `SameSite=Strict` (com `Secure` em produção), que o JavaScript da página não lê. "Sair" anula o token no servidor, por isso uma cópia dele deixa de funcionar; no browser só se guardam os dados do utilizador. Há um cookie por browser: para ter duas contas abertas ao mesmo tempo, usa uma janela privada (num segundo separador normal, o primeiro volta ao ecrã Entrar em vez de agir como a conta nova).
- **Dados por perfil:** a API só devolve ao Cliente os pedidos não rejeitados e os seus; a pontuação, o impacto, o esforço e quem submeteu cada pedido ficam só para a equipa.
- **Limites:** no máximo 10 tentativas de entrada por IP e email em 15 minutos, e 10 contas novas por IP numa hora (contadores em memória; devolve 429). A API manda cabeçalhos de proteção e não anuncia a framework.
- **`JWT_SECRET`:** sem ele a API gera um aleatório em cada arranque; valores de exemplo ou com menos de 32 caracteres são recusados, e em produção é obrigatório.
- **API só local:** escuta em `127.0.0.1` (`HOST`). Com `HOST` fora desta máquina (ou `NODE_ENV=production`) a API recusa arrancar se `SEED_DEMO_USERS` ou `ENABLE_DEV_TOKENS` estiverem ligados, porque as contas de demonstração incluem um Administrador com a palavra-passe pública do `.env.example` (`src/startupChecks.js`).
- **IA simulada:** `HeuristicEstimator` dá impacto e esforço fixos por categoria; a fórmula de prioridade é real. Trocar por uma chamada à LLM API.
- **User stories:** "Gerar com IA" no detalhe do pedido sugere a história e os critérios a partir de um modelo de texto (`TemplateStoryGenerator`), não de uma LLM; só se grava depois de a pessoa rever.
- **Títulos duplicados:** comparação por igualdade (sem maiúsculas, acentos e espaços extra).
- **Milestones:** arrastam-se as funcionalidades entre colunas (ou escolhe-se a funcionalidade e depois a milestone). A Product Owner edita o título e a data; só se apaga uma milestone sem funcionalidades.
- **Produção:** `NODE_ENV=production` (cookie `Secure`, HSTS), `TRUST_PROXY=1` se há um proxy com HTTPS à frente (para o IP certo nos limites) e `FRONTEND_DIST=../frontend/dist` para a API servir a interface compilada (`npm run build` no frontend) no mesmo endereço. O limite de entradas é também por IP (60 em 15 minutos), além do de IP e email.
- **Lista de pedidos sem paginação:** a lista, as métricas e o Roadmap carregam todos os pedidos; chega para o âmbito do projeto.
- **Registo:** revela se um email já tem conta; os contadores dos limites perdem-se ao reiniciar a API.
- **Comentários:** o autor aparece pelo nome da conta. Escrever `@` sugere os nomes da equipa; quem é mencionado recebe uma notificação e o `@Nome` passa a ser uma ligação ao perfil (nome, perfil e equipas). Só se mencionam developers, Product Owners e Scrum Masters.
- **PDF das métricas:** é feito no próprio browser, só com texto (sem gráficos), para não acrescentar bibliotecas.
- **Tokens de desenvolvimento** (`GET /api/dev/token`, `ENABLE_DEV_TOKENS`): só para testes, vêm desligados e o servidor recusa arrancar com eles em produção ou com a API exposta na rede. Não correspondem a contas: com o PostgreSQL servem para ler, mas escrever (submeter, votar, comentar) dá 409 `UNKNOWN_USER`, porque a base de dados só aceita ids de contas que existem (I-13). Para escrever, entra com uma das contas de demonstração.

## Origem

A base de dados (esquema), a fórmula de prioridade e o `docker-compose` vêm do backend do José Baltazar; foram adaptados (contas e perfis, votos por utilizador, impacto e esforço calculados no servidor).

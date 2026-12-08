CREATE TABLE IF NOT EXISTS features (
  id UUID PRIMARY KEY,
  title VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(20) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'EM_ANALISE',
  priority_score INT NOT NULL DEFAULT 0,
  effort INT,
  impact INT,
  submitter_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

-- Um voto por (pedido, utilizador): a chave primária impede votos duplicados (US5 CA1).
CREATE TABLE IF NOT EXISTS votes (
  feature_id UUID NOT NULL REFERENCES features(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (feature_id, user_id)
);

-- Histórico de estados: base do Lead Time e do Cycle Time (US6).
CREATE TABLE IF NOT EXISTS state_transition_logs (
  id SERIAL PRIMARY KEY,
  feature_id UUID NOT NULL REFERENCES features(id) ON DELETE CASCADE,
  from_state VARCHAR(30),
  to_state VARCHAR(30) NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Milestones do Roadmap (US8).
CREATE TABLE IF NOT EXISTS milestones (
  id UUID PRIMARY KEY,
  title VARCHAR(100) NOT NULL,
  release_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Uma funcionalidade fica em no máximo uma milestone (a coluna é acrescentada às bases já existentes).
ALTER TABLE features ADD COLUMN IF NOT EXISTS milestone_id UUID REFERENCES milestones(id) ON DELETE SET NULL;

-- Comentários nas funcionalidades (US7).
CREATE TABLE IF NOT EXISTS comments (
  id UUID PRIMARY KEY,
  feature_id UUID NOT NULL REFERENCES features(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Alinhamento com o protótipo (Sprint 4): tags, motivo da rejeição e nome do autor dos comentários.
ALTER TABLE features ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE features ADD COLUMN IF NOT EXISTS decision_note TEXT;
ALTER TABLE comments ADD COLUMN IF NOT EXISTS author_name TEXT;

-- As categorias antigas (ideia, melhoria, bug) passam à categoria por omissão.
UPDATE features SET category = 'INTERFACE' WHERE category IN ('IDEA', 'ENHANCEMENT', 'BUG');

-- Contas (ecrãs "Entrar" e "Criar conta"): a palavra-passe guarda-se com scrypt, nunca em claro.
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(30) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (lower(email));

-- Ajuste manual da prioridade (US1 CA3): a pontuação fixada pela PO e o registo de cada ajuste, para o feedback da IA.
ALTER TABLE features ADD COLUMN IF NOT EXISTS manual_priority BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS priority_adjustments (
  id SERIAL PRIMARY KEY,
  feature_id UUID NOT NULL REFERENCES features(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  previous_score INT NOT NULL,
  new_score INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Menções com @ nos comentários (US7 CA2): lista de { id, name }.
ALTER TABLE comments ADD COLUMN IF NOT EXISTS mentions JSONB NOT NULL DEFAULT '[]';

-- Tokens anulados pelo "Sair" (apagam-se depois de expirarem).
CREATE TABLE IF NOT EXISTS revoked_tokens (
  jti TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL
);

-- Equipas, sprints, atribuição (US3), dependências (US4) e notificações.
CREATE TABLE IF NOT EXISTS teams (
  id UUID PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  capacity_points INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS team_members (
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  PRIMARY KEY (team_id, user_id)
);
CREATE TABLE IF NOT EXISTS sprints (
  id UUID PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  starts_on DATE NOT NULL,
  ends_on DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE features ADD COLUMN IF NOT EXISTS team_id UUID REFERENCES teams(id) ON DELETE SET NULL;
ALTER TABLE features ADD COLUMN IF NOT EXISTS sprint_id UUID REFERENCES sprints(id) ON DELETE SET NULL;
ALTER TABLE features ADD COLUMN IF NOT EXISTS assignee_id TEXT;
CREATE TABLE IF NOT EXISTS feature_dependencies (
  feature_id UUID NOT NULL REFERENCES features(id) ON DELETE CASCADE,
  depends_on_id UUID NOT NULL REFERENCES features(id) ON DELETE CASCADE,
  PRIMARY KEY (feature_id, depends_on_id),
  CHECK (feature_id <> depends_on_id)
);
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY,
  user_id TEXT NOT NULL,
  feature_id UUID REFERENCES features(id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, created_at DESC);

-- Anexo de um pedido (US2 CA4): no máximo um, até 2 MB, guardado na própria base de dados.
CREATE TABLE IF NOT EXISTS attachments (
  feature_id UUID PRIMARY KEY REFERENCES features(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  type VARCHAR(50) NOT NULL,
  data BYTEA NOT NULL
);

-- M7: história, critérios de aceitação e ligações (por exemplo, o pull request) de cada pedido.
ALTER TABLE features ADD COLUMN IF NOT EXISTS story TEXT;
ALTER TABLE features ADD COLUMN IF NOT EXISTS criteria TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE features ADD COLUMN IF NOT EXISTS links TEXT[] NOT NULL DEFAULT '{}';

-- Recuperar a palavra-passe: a ligação enviada por email vale uma vez e 1 hora. Só se guarda o hash do token.
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

-- Histórico de versões de cada pedido editado (I-04): guarda o estado anterior antes de aplicar cada edição.
-- edited_by é criado como TEXT, como os restantes ids de utilizador; o passo I-13, no fim, passa-o a UUID com chave para users(id).
CREATE TABLE IF NOT EXISTS feature_versions (
  feature_id UUID NOT NULL REFERENCES features(id) ON DELETE CASCADE,
  version INT NOT NULL,
  title VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(30) NOT NULL,
  tags TEXT[] NOT NULL DEFAULT '{}',
  edited_by TEXT NOT NULL,
  edited_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (feature_id, version)
);

-- I-13: os ids de utilizador passam a UUID com chave estrangeira para users(id), para a base de dados garantir que cada
-- pedido, voto, membro, comentário, notificação ou edição aponta para uma conta que existe. As tabelas acima criam estas
-- colunas como TEXT (a tabela users vem depois); este passo converte-as, tanto numa base nova como numa já existente.
-- Corre em cada arranque: uma coluna que já tem a chave fica como está. Se houver valores que não são contas (por
-- exemplo, dados de testes antigos), a coluna fica como está e o arranque avisa, em vez de a API não arrancar.
-- Sem ON DELETE: a aplicação não apaga contas, e a base de dados recusa apagar uma conta que ainda tenha dados.
CREATE OR REPLACE FUNCTION pg_temp.link_user_column(tbl TEXT, col TEXT) RETURNS VOID AS $$
DECLARE
  fk TEXT := tbl || '_' || col || '_users_fk';
  bad BIGINT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = fk AND conrelid = tbl::regclass) THEN RETURN; END IF;
  EXECUTE format(
    'SELECT count(*) FROM %I WHERE %I IS NOT NULL AND (%I::text !~* %L OR %I::text NOT IN (SELECT id::text FROM users))',
    tbl, col, col, '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', col
  ) INTO bad;
  IF bad > 0 THEN
    RAISE WARNING 'I-13: % linha(s) de %.% não apontam para uma conta: a coluna fica sem chave estrangeira. Apague esses dados (por exemplo, de testes antigos) e volte a arrancar a API.', bad, tbl, col;
    RETURN;
  END IF;
  EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE UUID USING %I::uuid', tbl, col, col);
  EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES users(id)', tbl, fk, col);
END;
$$ LANGUAGE plpgsql;

SELECT pg_temp.link_user_column('features', 'submitter_id');
SELECT pg_temp.link_user_column('features', 'assignee_id');
SELECT pg_temp.link_user_column('votes', 'user_id');
SELECT pg_temp.link_user_column('team_members', 'user_id');
SELECT pg_temp.link_user_column('comments', 'author_id');
SELECT pg_temp.link_user_column('priority_adjustments', 'user_id');
SELECT pg_temp.link_user_column('notifications', 'user_id');
SELECT pg_temp.link_user_column('feature_versions', 'edited_by');

-- Índices para as consultas que procuram por utilizador (o PostgreSQL não indexa as chaves estrangeiras sozinho):
-- os votos de quem abre a lista de pedidos e os pedidos de recuperação da palavra-passe de uma conta. As notificações
-- já têm o notifications_user_idx; as chaves primárias de votes e team_members começam pelo pedido e pela equipa.
CREATE INDEX IF NOT EXISTS votes_user_idx ON votes (user_id);
CREATE INDEX IF NOT EXISTS password_resets_user_idx ON password_resets (user_id);

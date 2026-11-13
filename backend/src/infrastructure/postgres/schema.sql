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

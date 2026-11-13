import { useCallback, useState } from 'react';
import { CATEGORY_LABEL, STATUS_LABEL, TAG_LABEL, impactLevel, points } from './labels.js';
import { timeAgo } from './time.js';
import { useList } from './useFeatures.js';

const NO_MILESTONES = () => Promise.resolve({ status: 200, body: [] });

// UC7 / US7 (M7): detalhe da funcionalidade, com o estado ao lado e os comentários.
// shortcut: as menções com @ (US7 CA2) ainda não são tratadas; o texto fica como foi escrito.
export default function FeatureComments({ api, feature, onBack, backLabel = 'Backlog' }) {
  const fetchComments = useCallback(() => api.listComments(feature.id), [api, feature.id]);
  const { items, error, reload } = useList(fetchComments);
  const milestones = useList(api.listMilestones ?? NO_MILESTONES); // só para o nome da milestone; se falhar, mostra "—"
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState(null); // 'empty' | 'failed'

  async function send() {
    setSending(true);
    setProblem(null);
    try {
      const { status } = await api.addComment(feature.id, text);
      if (status === 201) {
        setText(''); // US7 CA1: o comentário fica guardado e visível
        reload();
      } else {
        setProblem(status === 400 ? 'empty' : 'failed');
      }
    } catch {
      setProblem('failed');
    } finally {
      setSending(false);
    }
  }

  const milestone = (milestones.items ?? []).find((m) => m.id === feature.milestoneId);

  return (
    <section>
      <p className="crumb">
        <button type="button" onClick={onBack}>
          {backLabel}
        </button>{' '}
        / Detalhe
      </p>
      <div className="detail">
        <div>
          <h2>{feature.title}</h2>
          <p>{feature.description}</p>

          <h3>Comentários</h3>
          {error && (
            <div className="state" role="alert">
              <p>Não foi possível carregar os comentários.</p>
              <button type="button" onClick={reload}>
                Tentar novamente
              </button>
            </div>
          )}
          {!error && items === null && <p className="muted">A carregar comentários…</p>}
          {items?.length === 0 && <p className="muted">Ainda não há comentários.</p>}
          {items?.length > 0 && (
            <ul className="comments">
              {items.map((c) => (
                <li key={c.id} className="comment">
                  <div className="meta">
                    <strong>{c.authorName ?? c.authorId}</strong>
                    <span>{timeAgo(c.createdAt)}</span>
                  </div>
                  <p>{c.text}</p>
                </li>
              ))}
            </ul>
          )}

          <div className="field">
            <label className="sr-only" htmlFor="comment-text">
              Comentário
            </label>
            <textarea
              id="comment-text"
              rows={3}
              value={text}
              maxLength={1000}
              placeholder="Comentar…"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === 'Enter' && send()}
            />
            <p className="hint">Ctrl + Enter para enviar</p>
          </div>
          {problem === 'empty' && (
            <p className="error" role="alert">
              O comentário não pode estar vazio.
            </p>
          )}
          {problem === 'failed' && (
            <p className="error" role="alert">
              Não foi possível comentar. Tente novamente.
            </p>
          )}
          <button type="button" className="primary" disabled={sending} onClick={send}>
            {sending ? 'A enviar…' : 'Enviar'}
          </button>
        </div>

        <aside className="panel" aria-label="Detalhes">
          <dl>
            <dt>Estado</dt>
            <dd>
              <span className={`status status-${feature.status}`}>{STATUS_LABEL[feature.status] ?? feature.status}</span>
            </dd>
            <dt>Categoria</dt>
            <dd>{CATEGORY_LABEL[feature.category] ?? feature.category}</dd>
            {feature.tags?.length > 0 && (
              <>
                <dt>Tags</dt>
                <dd>{feature.tags.map((t) => TAG_LABEL[t] ?? t).join(', ')}</dd>
              </>
            )}
            <dt>Votos</dt>
            <dd>{feature.votes ?? 0}</dd>
            <dt>Impacto</dt>
            <dd>{impactLevel(feature.impact)}</dd>
            <dt>Estimativa</dt>
            <dd>{feature.effort == null ? '—' : points(feature.effort)}</dd>
            <dt>Milestone</dt>
            <dd>{milestone?.title ?? '—'}</dd>
          </dl>
        </aside>
      </div>
    </section>
  );
}

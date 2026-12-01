import { useCallback, useState } from 'react';
import { CATEGORY_LABEL, STATUS_LABEL, TAG_LABEL, impactLevel, points } from './labels.js';
import { timeAgo } from './time.js';
import { useList } from './useFeatures.js';

const NO_MILESTONES = () => Promise.resolve({ status: 200, body: [] });
const NO_ROADMAP = () => Promise.resolve({ status: 200, body: { features: [], dependencies: [] } });

// O developer atribuído conclui o pedido em desenvolvimento (alimenta o Dashboard, US6). Começar é a Product Owner atribuí-lo a uma equipa.
const NEXT_ACTION = {
  EM_DESENVOLVIMENTO: { status: 'CONCLUIDA', label: 'Marcar como concluída' },
};

// UC7 / US7 (M7): detalhe da funcionalidade, com o estado ao lado e os comentários.
// shortcut: as menções com @ (US7 CA2) ainda não são tratadas; o texto fica como foi escrito.
export default function FeatureComments({ api, feature, onBack, backLabel = 'Backlog', canAdvance = false, canLink = false, onChange }) {
  const fetchComments = useCallback(() => api.listComments(feature.id), [api, feature.id]);
  const { items, error, reload } = useList(fetchComments);
  const milestones = useList(api.listMilestones ?? NO_MILESTONES); // só para o nome da milestone; se falhar, mostra "—"
  const roadmap = useList(api.getRoadmap ?? NO_ROADMAP); // dependências (US4): "Depende de"
  const [linkTarget, setLinkTarget] = useState('');
  const [linkProblem, setLinkProblem] = useState(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState(null); // 'empty' | 'failed'
  const [advancing, setAdvancing] = useState(false);
  const [advanceFailed, setAdvanceFailed] = useState(null); // null | 'forbidden' | 'failed'
  const next = canAdvance ? NEXT_ACTION[feature.status] : null;

  async function advance() {
    setAdvancing(true);
    setAdvanceFailed(null);
    try {
      const { status, body } = await api.advanceFeature(feature.id, next.status);
      if (status === 200) onChange?.({ ...feature, ...body });
      else setAdvanceFailed(status === 403 ? 'forbidden' : 'failed');
    } catch {
      setAdvanceFailed('failed');
    } finally {
      setAdvancing(false);
    }
  }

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

  const nodes = roadmap.items?.features ?? [];
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const dependsOn = (roadmap.items?.dependencies ?? []).filter((d) => d.featureId === feature.id).map((d) => nodeById.get(d.dependsOnId)).filter(Boolean);
  const candidates = nodes.filter((n) => n.id !== feature.id && !dependsOn.some((d) => d.id === n.id));

  async function changeLink(request, failure) {
    setLinkProblem(null);
    try {
      const { status } = await request();
      if (status === 201 || status === 204) {
        setLinkTarget('');
        roadmap.reload();
      } else {
        setLinkProblem(status === 409 ? 'Esta dependência criaria um ciclo.' : failure);
      }
    } catch {
      setLinkProblem(failure);
    }
  }
  const link = () => changeLink(() => api.addDependency(feature.id, linkTarget), 'Não foi possível guardar a dependência.');
  const unlink = (id) => changeLink(() => api.removeDependency(feature.id, id), 'Não foi possível remover a dependência.');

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
            <dt>Depende de</dt>
            <dd>
              {dependsOn.length === 0 ? (
                '—'
              ) : (
                <ul className="deps">
                  {dependsOn.map((d) => (
                    <li key={d.id}>
                      {d.title} <span className={`status status-${d.status}`}>{STATUS_LABEL[d.status] ?? d.status}</span>
                      {canLink && (
                        <button type="button" className="small" aria-label={`Remover a dependência de ${d.title}`} onClick={() => unlink(d.id)}>
                          ×
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </dd>
          </dl>
          {canLink && nodeById.has(feature.id) && candidates.length > 0 && (
            <div className="actions">
              <select aria-label="Adicionar dependência" value={linkTarget} onChange={(e) => setLinkTarget(e.target.value)}>
                <option value="">Depende de…</option>
                {candidates.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title}
                  </option>
                ))}
              </select>
              <button type="button" className="small" disabled={!linkTarget} onClick={link}>
                Adicionar
              </button>
            </div>
          )}
          {linkProblem && (
            <p className="error" role="alert">
              {linkProblem}
            </p>
          )}
          {next && (
            <button type="button" className="primary" disabled={advancing} onClick={advance}>
              {advancing ? 'A guardar…' : next.label}
            </button>
          )}
          {advanceFailed && (
            <p className="error" role="alert">
              {advanceFailed === 'forbidden' ? 'Este pedido foi atribuído a outro developer ou equipa: só eles o podem concluir.' : 'Não foi possível atualizar o estado. Tente novamente.'}
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}

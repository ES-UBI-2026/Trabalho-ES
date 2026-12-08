import { useCallback, useState } from 'react';
import AttachmentLink from './AttachmentLink.jsx';
import FeatureDetails from './FeatureDetails.jsx';
import SubmitFeatureForm from './SubmitFeatureForm.jsx';
import { CATEGORY_LABEL, ROLE_TITLE, STATUS_LABEL, TAG_LABEL, impactLevel, points } from './labels.js';
import { timeAgo } from './time.js';
import { useList } from './useFeatures.js';

const NO_MILESTONES = () => Promise.resolve({ status: 200, body: [] });
const NO_PEOPLE = () => Promise.resolve({ status: 200, body: [] });
const NO_VERSIONS = () => Promise.resolve({ status: 200, body: [] });
const NO_TEAMS = () => Promise.resolve({ status: 200, body: [] });
const NO_SPRINTS = () => Promise.resolve({ status: 200, body: [] });
const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// US7 CA2: no texto do comentário, cada "@Nome" de quem foi mencionado passa a ser uma ligação ao perfil.
function CommentText({ text, mentions, onOpenProfile }) {
  if (!mentions?.length) return text;
  const people = [...mentions].sort((a, b) => b.name.length - a.name.length);
  const pattern = new RegExp(`@(${people.map((p) => escapeRe(p.name)).join('|')})(?![\\p{L}\\p{N}_])`, 'giu');
  const parts = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const person = people.find((p) => p.name.toLowerCase() === match[1].toLowerCase());
    parts.push(text.slice(last, match.index));
    parts.push(
      onOpenProfile ? (
        <button key={match.index} type="button" className="mention" onClick={() => onOpenProfile(person.id)}>
          @{match[1]}
        </button>
      ) : (
        <span key={match.index} className="mention">
          @{match[1]}
        </span>
      ),
    );
    last = match.index + match[0].length;
  }
  parts.push(text.slice(last));
  return parts;
}

const NO_ROADMAP = () => Promise.resolve({ status: 200, body: { features: [], dependencies: [] } });

// O developer atribuído conclui o pedido em desenvolvimento (alimenta o Dashboard, US6). Começar é a Product Owner atribuí-lo a uma equipa.
const NEXT_ACTION = {
  EM_DESENVOLVIMENTO: { status: 'CONCLUIDA', label: 'Marcar como concluída' },
};

// UC7 / US7 (M7): detalhe da funcionalidade, com o estado ao lado e os comentários.
// shortcut: as menções com @ (US7 CA2) ainda não são tratadas; o texto fica como foi escrito.
const EFFORTS = [1, 2, 3, 5, 8, 13];
const IMPACT_BY_LEVEL = { Baixo: 'BAIXO', Médio: 'MEDIO', Alto: 'ALTO' };

// A Product Owner corrige o impacto e o esforço que a IA estimou; a IA passa a respeitá-los.
function EstimateEditor({ api, feature, onChange }) {
  const savedImpact = IMPACT_BY_LEVEL[impactLevel(feature.impact)] ?? '';
  const savedEffort = feature.effort == null ? '' : String(feature.effort);
  const [impact, setImpact] = useState(savedImpact);
  const [effort, setEffort] = useState(savedEffort);
  const [state, setState] = useState(null); // null | 'saved' | 'failed'

  async function save() {
    setState(null);
    try {
      const { status, body } = await api.setEstimate(feature.id, Number(effort), impact);
      if (status === 200) {
        setState('saved');
        onChange?.({ ...feature, ...body });
      } else setState('failed');
    } catch {
      setState('failed');
    }
  }

  return (
    <>
      <dt>
        <label htmlFor="estimate-impact">Impacto</label>
      </dt>
      <dd>
        <select id="estimate-impact" value={impact} onChange={(e) => setImpact(e.target.value)}>
          {impact === '' && <option value="">—</option>}
          <option value="BAIXO">Baixo</option>
          <option value="MEDIO">Médio</option>
          <option value="ALTO">Alto</option>
        </select>
      </dd>
      <dt>
        <label htmlFor="estimate-effort">Estimativa</label>
      </dt>
      <dd>
        <select id="estimate-effort" value={effort} onChange={(e) => setEffort(e.target.value)}>
          {effort === '' && <option value="">—</option>}
          {EFFORTS.map((n) => (
            <option key={n} value={n}>
              {n} pts
            </option>
          ))}
        </select>
      </dd>
      <dt />
      <dd>
        <button type="button" className="small" disabled={(impact === savedImpact && effort === savedEffort) || !impact || !effort} onClick={save}>
          Guardar estimativa
        </button>
        {state === 'saved' && <span className="muted"> Guardado.</span>}
        {state === 'failed' && (
          <span className="error" role="alert">
            {' '}
            Não foi possível guardar.
          </span>
        )}
      </dd>
    </>
  );
}

export default function FeatureComments({
  api,
  feature,
  onBack,
  backLabel = 'Backlog',
  canAdvance = false,
  canLink = false,
  canEstimate = false,
  canEditFeature = false,
  onChange,
  onOpenProfile,
}) {
  const fetchComments = useCallback(() => api.listComments(feature.id), [api, feature.id]);
  const { items, error, reload } = useList(fetchComments);
  const fetchVersions = useCallback(() => (api.listVersions ? api.listVersions(feature.id) : NO_VERSIONS()), [api, feature.id]);
  const versions = useList(fetchVersions);
  const milestones = useList(api.listMilestones ?? NO_MILESTONES); // só para o nome da milestone; se falhar, mostra "—"
  const teams = useList(api.listTeams ?? NO_TEAMS); // I-30: equipa atribuída
  const sprints = useList(api.listSprints ?? NO_SPRINTS); // I-30: sprint atribuído
  const roadmap = useList(api.getRoadmap ?? NO_ROADMAP); // dependências (US4): "Depende de"
  const people = useList(api.listPeople ?? NO_PEOPLE); // nomes para "@" nos comentários e developer atribuído (I-30)
  const [editingFeature, setEditingFeature] = useState(false);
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
  const team = (teams.items ?? []).find((t) => t.id === feature.teamId);
  const sprint = (sprints.items ?? []).find((s) => s.id === feature.sprintId);
  const assignee = (people.items ?? []).find((p) => p.id === feature.assigneeId);

  // Quem está a escrever "@Ti…" no fim do texto vê os nomes da equipa que começam assim.
  const typing = /(^|\s)@([\p{L}\p{N}]*(?: [\p{L}\p{N}]*)?)$/u.exec(text);
  const suggestions = typing ? (people.items ?? []).filter((p) => fold(p.name).startsWith(fold(typing[2]))).slice(0, 5) : [];
  const pick = (person) => setText(`${text.slice(0, typing.index + typing[1].length)}@${person.name} `);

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
          {editingFeature ? (
            <SubmitFeatureForm
              key={feature.id}
              api={api}
              feature={feature}
              onCancel={() => setEditingFeature(false)}
              onSaved={(updated) => {
                onChange?.({ ...feature, ...updated });
                setEditingFeature(false);
                versions.reload();
              }}
            />
          ) : (
            <>
              <div className="row between">
                <h2>{feature.title}</h2>
                {canEditFeature && feature.status !== 'CONCLUIDA' && (
                  <button type="button" className="small" onClick={() => setEditingFeature(true)}>
                    Editar
                  </button>
                )}
              </div>
              <p>{feature.description}</p>
            </>
          )}
          <AttachmentLink feature={feature} />
          <FeatureDetails api={api} feature={feature} canEdit={canLink} onChange={onChange} />

          {versions.items?.length > 0 && (
            <section className="versions" aria-label="Histórico de versões">
              <h3>Histórico de versões</h3>
              <ul className="comments">
                {[...versions.items].reverse().map((v) => (
                  <li key={v.version} className="comment">
                    <div className="meta">
                      <strong>
                        v{v.version} · {v.title}
                      </strong>
                      <span>
                        {v.editedByName ?? v.editedBy} · {timeAgo(v.editedAt)}
                      </span>
                    </div>
                    <p>{v.description}</p>
                    <p className="muted">
                      {[CATEGORY_LABEL[v.category] ?? v.category, ...(v.tags ?? []).map((t) => TAG_LABEL[t] ?? t)].join(' · ')}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}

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
                  <p>
                    <CommentText text={c.text} mentions={c.mentions} onOpenProfile={onOpenProfile} />
                  </p>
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
            {suggestions.length > 0 && (
              <ul className="suggestions" aria-label="Sugestões de menção">
                {suggestions.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => pick(p)}>
                      @{p.name}
                    </button>{' '}
                    <span className="muted">{ROLE_TITLE[p.role] ?? p.role}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="hint">Ctrl + Enter para enviar · @ para mencionar alguém da equipa</p>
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
            {canEstimate && (feature.status === 'EM_ANALISE' || feature.status === 'APROVADO') ? (
              <EstimateEditor key={`${feature.impact}-${feature.effort}`} api={api} feature={feature} onChange={onChange} />
            ) : (
              <>
                <dt>Impacto</dt>
                <dd>{impactLevel(feature.impact)}</dd>
                <dt>Estimativa</dt>
                <dd>{feature.effort == null ? '—' : points(feature.effort)}</dd>
              </>
            )}
            <dt>Milestone</dt>
            <dd>{milestone?.title ?? '—'}</dd>
            <dt>Equipa</dt>
            <dd>{team?.name ?? '—'}</dd>
            <dt>Sprint</dt>
            <dd>{sprint?.name ?? '—'}</dd>
            <dt>Developer</dt>
            <dd>{assignee?.name ?? '—'}</dd>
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
